import { describe, expect, it } from "vitest";
import { MOCK_SHARE_CONTENT, MOCK_SHARE_EVENTS, MOCK_SHARE_USERS, SHARE_MOCK_TODAY, dayToDate as mockDate } from "../../mock/shareAnalytics/data";
import { createShareServer } from "../../mock/shareAnalytics/fakeServer";
import { SHARE_LAST_DAY, dayToDate, setShareDataset } from "./dataset";
import {
  defaultFilters,
  buckets,
  comparisonLabel,
  countBy,
  eventsInRange,
  funnel,
  previousRange,
  rangeLength,
  resolveRange,
  sharedOnly,
  splitByBucket,
  total,
  typeRows,
} from "./analytics";
import { buildShareExport } from "./exportCsv";
import type { ShareCtx } from "./context";
import type { ShareFilters } from "../../types/shareAnalytics";

// The page loads its figures from GET /admin/share-analytics; tests ask a fake server over the seeded mock taps.
const TAPS = MOCK_SHARE_EVENTS.map(({ day, ...t }) => ({ ...t, date: mockDate(day) }));
const server = createShareServer({ taps: TAPS, users: MOCK_SHARE_USERS, contents: MOCK_SHARE_CONTENT, today: SHARE_MOCK_TODAY });
const LAST30 = { from: "2026-11-23", to: SHARE_MOCK_TODAY };
// A long period so the loaded cube spans every test range below.
const summary = await server.getShareAnalytics({ from: "2026-06-01", to: SHARE_MOCK_TODAY });
setShareDataset(summary);

const f = (over: Partial<ShareFilters> = {}): ShareFilters => ({ ...defaultFilters(), ...over });
const last30 = () => eventsInRange(resolveRange(f()), f());

describe("share analytics mock data", () => {
  it("is generated once, sorted by day, and ends on the mock today", () => {
    expect(MOCK_SHARE_EVENTS.length).toBeGreaterThan(30_000);
    expect(SHARE_MOCK_TODAY).toBe("2026-12-22");
    expect(dayToDate(SHARE_LAST_DAY)).toBe("2026-12-22");
    for (let i = 1; i < MOCK_SHARE_EVENTS.length; i++) expect(MOCK_SHARE_EVENTS[i].day).toBeGreaterThanOrEqual(MOCK_SHARE_EVENTS[i - 1].day);
    // Only completed shares name a destination.
    expect(MOCK_SHARE_EVENTS.every((e) => (e.outcome === "shared") === (e.destination !== null))).toBe(true);
  });

  it("gives the same figures on every run (seeded, not random per render)", () => {
    // Guard rail: if the generator changes, these move together and the screens stay consistent.
    const fun = funnel(last30());
    expect(fun.clicks).toBe(TAPS.filter((t) => t.date >= LAST30.from && t.date <= LAST30.to).length);
    expect(fun.clicks).toBeGreaterThan(6000);
    expect(fun.completionRate).toBeGreaterThan(75);
    expect(fun.completionRate).toBeLessThan(92);
  });
});

describe("date ranges", () => {
  it("resolves every preset against the mock today", () => {
    const t = SHARE_LAST_DAY;
    expect(resolveRange(f({ preset: "today" }))).toEqual({ from: t, to: t });
    expect(resolveRange(f({ preset: "yesterday" }))).toEqual({ from: t - 1, to: t - 1 });
    expect(rangeLength(resolveRange(f({ preset: "last7" })))).toBe(7);
    expect(rangeLength(resolveRange(f({ preset: "last30" })))).toBe(30);
    expect(rangeLength(resolveRange(f({ preset: "last90" })))).toBe(90);
    const thisMonth = resolveRange(f({ preset: "thisMonth" }));
    expect([dayToDate(thisMonth.from), dayToDate(thisMonth.to)]).toEqual(["2026-12-01", "2026-12-22"]);
    const lastMonth = resolveRange(f({ preset: "lastMonth" }));
    expect([dayToDate(lastMonth.from), dayToDate(lastMonth.to)]).toEqual(["2026-11-01", "2026-11-30"]);
    const custom = resolveRange(f({ preset: "custom", customFrom: "2026-10-10", customTo: "2026-10-01" }));
    expect([dayToDate(custom.from), dayToDate(custom.to)]).toEqual(["2026-10-01", "2026-10-10"]);
  });

  it("compares with the same number of days just before", () => {
    const r = resolveRange(f());
    expect(previousRange(r)).toEqual({ from: r.from - 30, to: r.from - 1 });
    expect(comparisonLabel("last30", r)).toBe("vs previous 30 days");
    expect(comparisonLabel("today", { from: 1, to: 1 })).toBe("vs yesterday");
  });

  it("buckets cover the range exactly once, by day, week and month", () => {
    const r = resolveRange(f({ preset: "last90" }));
    for (const g of ["day", "week", "month"] as const) {
      const list = buckets(r, g);
      expect(list[0].from).toBe(r.from);
      expect(list[list.length - 1].to).toBe(r.to);
      for (let i = 1; i < list.length; i++) expect(list[i].from).toBe(list[i - 1].to + 1);
      const split = splitByBucket(eventsInRange(r, f()), list);
      expect(split.reduce((s, b) => s + total(b), 0)).toBe(total(eventsInRange(r, f())));
    }
  });
});

describe("aggregation adds up", () => {
  it("funnel: every opened sheet is either cancelled or shared", () => {
    const fun = funnel(last30());
    expect(fun.opened).toBe(fun.cancelled + fun.shared);
    expect(fun.clicks).toBeGreaterThanOrEqual(fun.opened);
    expect(fun.completionRate + fun.cancellationRate).toBeCloseTo(100, 6);
  });

  it("the cube's platform and content type cells partition the totals", () => {
    const ev = last30();
    const all = funnel(ev).shared;
    const by = countBy(sharedOnly(ev), (e) => e.platform);
    expect((by.get("android") ?? 0) + (by.get("ios") ?? 0)).toBe(all);
    const types = typeRows(ev, summary.current);
    expect(types.reduce((s, t) => s + t.shared, 0)).toBe(all);
    expect([...countBy(sharedOnly(ev), (e) => e.destination).values()].reduce((s, n) => s + n, 0)).toBe(all);
  });

  it("the server's rankings and distinct counts add up to the cube's figures", async () => {
    const s = await server.getShareAnalytics(LAST30);
    const ev = last30();
    let users = 0;
    let shared = 0;
    for (let page = 1; ; page++) {
      const res = await server.listShareUsers({ ...LAST30, page });
      expect(res.rows.length).toBeLessThanOrEqual(25);
      users += res.rows.filter((u) => u.shared > 0).length;
      shared += res.rows.reduce((n, u) => n + u.shared, 0);
      if (page * 25 >= res.total) break;
    }
    expect(shared).toBe(funnel(ev).shared);
    expect(users).toBe(s.current.sharers);
    expect(s.current.segments.repeat + s.current.segments.firstTime).toBe(s.current.sharers);
    expect(s.current.segments.firstTime).toBeGreaterThan(0);
  });

  it("returns nothing for a range outside the mock calendar", () => {
    const ev = eventsInRange(resolveRange(f({ preset: "custom", customFrom: "2025-01-01", customTo: "2025-01-31" })), f());
    expect(ev).toEqual([]);
    expect(funnel(ev)).toMatchObject({ clicks: 0, shared: 0, completionRate: 0 });
  });
});

describe("CSV export", () => {
  it("labels the file with the tab and period and includes the tab's table", async () => {
    const range = resolveRange(f());
    const ctx = { filters: f(), range, prevRange: previousRange(range), events: last30(), prevEvents: [], stats: summary.current, query: LAST30, comparison: "", granularity: "day", sub: null } as unknown as ShareCtx;
    const out = await buildShareExport("overview", ctx);
    expect(out.fileName).toBe("share-analytics-overview-last30.csv");
    expect(out.rows[0]).toEqual(["Data", "Recorded share taps"]);
    expect(out.rows.some((r) => r[0] === "Content type")).toBe(true);
  });
});
