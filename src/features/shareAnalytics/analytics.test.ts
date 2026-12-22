import { describe, expect, it } from "vitest";
import { MOCK_SHARE_DATASET, MOCK_SHARE_EVENTS, SHARE_MOCK_TODAY } from "../../mock/shareAnalytics/data";
import { SHARE_LAST_DAY, dayToDate, setShareDataset } from "./dataset";
import {
  defaultFilters,
  buckets,
  comparisonLabel,
  contentRows,
  countBy,
  eventsInRange,
  funnel,
  previousRange,
  rangeLength,
  resolveRange,
  sharedOnly,
  sharerSegments,
  splitByBucket,
  typeRows,
  uniqueSharers,
  userRows,
} from "./analytics";
import { buildShareExport } from "./exportCsv";
import type { ShareCtx } from "./context";
import type { ShareFilters } from "../../types/shareAnalytics";

// The page loads this from GET /admin/share-analytics; tests use the seeded mock.
setShareDataset(MOCK_SHARE_DATASET);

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
    expect(fun.clicks).toBe(last30().length);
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
      expect(split.reduce((s, b) => s + b.length, 0)).toBe(eventsInRange(r, f()).length);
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

  it("platform and content type filters partition the totals", () => {
    const r = resolveRange(f());
    const all = funnel(eventsInRange(r, f())).shared;
    const android = funnel(eventsInRange(r, f({ platform: "android" }))).shared;
    const ios = funnel(eventsInRange(r, f({ platform: "ios" }))).shared;
    expect(android + ios).toBe(all);
    const types = typeRows(eventsInRange(r, f()));
    expect(types.reduce((s, t) => s + t.shared, 0)).toBe(all);
    expect(funnel(eventsInRange(r, f({ contentType: "talks" }))).shared).toBe(types.find((t) => t.type === "talks")!.shared);
  });

  it("content, user and destination breakdowns sum to the same shares", () => {
    const ev = last30();
    const total = funnel(ev).shared;
    expect(contentRows(ev).reduce((s, c) => s + c.shared, 0)).toBe(total);
    expect(userRows(ev).reduce((s, u) => s + u.shared, 0)).toBe(total);
    expect([...countBy(sharedOnly(ev), (e) => e.destination).values()].reduce((s, n) => s + n, 0)).toBe(total);
  });

  it("splits sharers into repeat and first-time", () => {
    const r = resolveRange(f());
    const ev = eventsInRange(r, f());
    const seg = sharerSegments(ev, r);
    expect(seg.repeat + seg.firstTime).toBe(uniqueSharers(ev));
    expect(seg.firstTime).toBeGreaterThan(0);
  });

  it("returns nothing for a range outside the mock calendar", () => {
    const ev = eventsInRange(resolveRange(f({ preset: "custom", customFrom: "2025-01-01", customTo: "2025-01-31" })), f());
    expect(ev).toEqual([]);
    expect(funnel(ev)).toMatchObject({ clicks: 0, shared: 0, completionRate: 0 });
  });
});

describe("CSV export", () => {
  it("labels the file with the tab and period and includes the tab's table", () => {
    const range = resolveRange(f());
    const ctx = { filters: f(), range, prevRange: previousRange(range), events: last30(), prevEvents: [], comparison: "", granularity: "day", sub: null } as unknown as ShareCtx;
    const out = buildShareExport("content", ctx);
    expect(out.fileName).toBe("share-analytics-content-performance-last30.csv");
    expect(out.rows[0]).toEqual(["Data", "Recorded share taps"]);
    expect(out.rows.some((r) => r[0] === "Content ID")).toBe(true);
    expect(out.rows.filter((r) => typeof r[0] === "string" && /^(post|talk)_/.test(r[0] as string)).length).toBeGreaterThan(10);
  });
});
