import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ToastProvider } from "../../components/feedback/ToastProvider";
import { ShareAnalyticsPage } from "./ShareAnalyticsPage";
import * as shareApi from "../../api/shareAnalytics";
import { defaultFilters, funnel } from "./analytics";
import { buildShareExport } from "./exportCsv";
import type { ShareCtx } from "./context";
import { toCells } from "./dataset";
import { createShareServer, type FakeTap } from "../../mock/shareAnalytics/fakeServer";
import type { ShareUser } from "../../types/shareAnalytics";

vi.mock("../../api/shareAnalytics", () => ({ getShareAnalytics: vi.fn(), listShareUsers: vi.fn(), listShareContents: vi.fn(), getShareContent: vi.fn(), getShareUser: vi.fn() }));

/**
 * Copy (iOS reports it as a completed share) is not an app selection: it stays
 * out of App Selected and the selection rate, and shows only as its own
 * destination.
 */
type Raw = FakeTap;
let n = 0;
const ev = (over: Partial<Raw>): Raw => ({
  id: `e${++n}`,
  at: "2026-12-22T10:00:00.000Z",
  date: "2026-12-22",
  userId: "u1",
  contentId: "feed:p1",
  contentType: "feed",
  platform: "android",
  userType: "client",
  outcome: "cancelled",
  destination: null,
  ...over,
});
const USERS: ShareUser[] = [
  { id: "u1", name: "Asha", profilePicture: "https://cdn.example/uploads/u1.jpg", type: "client", platform: "android", joinedAt: "2026-01-01T00:00:00.000Z" },
  { id: "u2", name: "Ravi", type: "user", platform: "ios", joinedAt: "2026-01-01T00:00:00.000Z" },
];
/** The fake server over [taps] answers every Share Analytics request. */
const serve = (taps: Raw[]) => {
  const s = createShareServer({ taps, users: USERS, contents: [{ id: "feed:p1", type: "feed", title: "My GOGETFIT Journey" }], today: "2026-12-22", updatedAt: "2026-12-22T10:30:00.000Z" });
  vi.mocked(shareApi.getShareAnalytics).mockImplementation(s.getShareAnalytics);
  vi.mocked(shareApi.listShareUsers).mockImplementation(s.listShareUsers);
  vi.mocked(shareApi.listShareContents).mockImplementation(s.listShareContents);
  vi.mocked(shareApi.getShareContent).mockImplementation(s.getShareContent);
  vi.mocked(shareApi.getShareUser).mockImplementation(s.getShareUser);
  return s;
};
const PERIOD = { from: "2026-11-23", to: "2026-12-22" };

// Android picks Messages; iOS copies (u2 only copies); one cancel; one sheet that never opened.
const MIXED = [
  ev({ outcome: "shared", destination: "other" }),
  ev({ userId: "u2", platform: "ios", userType: "user", outcome: "shared", destination: "copy" }),
  ev({ platform: "ios", outcome: "cancelled" }),
  ev({ outcome: "notOpened" }),
];
const asCells = async (raw: Raw[]) => toCells((await serve(raw).getShareAnalytics(PERIOD)).cube);

const renderPage = (url = "/content/share-analytics") =>
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/content/share-analytics" element={<ShareAnalyticsPage />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
const kpi = async (label: string) => within(await screen.findByTestId(`kpi-${label}`)).getByTestId("kpi-value").textContent;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("App Selected excludes Copy", () => {
  it("funnel: Copy is opened but neither selected nor cancelled", async () => {
    expect(funnel(await asCells(MIXED))).toEqual({
      clicks: 4,
      opened: 3,
      cancelled: 1,
      shared: 1,
      copied: 1,
      completionRate: (1 / 3) * 100,
      cancellationRate: (1 / 3) * 100,
    });
  });

  it("a member who only copied is not a sharer", async () => {
    expect((await serve(MIXED).getShareAnalytics(PERIOD)).current.sharers).toBe(1);
  });

  it("Overview shows App Selected and Selection Rate without Copy", async () => {
    serve(MIXED);
    renderPage();
    expect(await kpi("Share Clicks")).toBe("4");
    expect(await kpi("Share Sheet Opened")).toBe("3");
    expect(await kpi("Share Cancelled")).toBe("1");
    expect(await kpi("App Selected")).toBe("1");
    expect(await kpi("Selection Rate")).toBe("33.3%");
    expect(await kpi("Copied")).toBe("1");
    expect(await kpi("Unique Sharers")).toBe("1");
  });

  it("Destination Insights still shows Copy as its own destination", async () => {
    serve(MIXED);
    renderPage("/content/share-analytics?tab=destinations");
    expect(await kpi("Copied")).toBe("1");
    expect(await kpi("Other Apps")).toBe("1");
    expect(await kpi("Destination Selections")).toBe("2");
    expect(screen.getByText(/Copy was used 1 times/)).toBeTruthy();
  });

  it("CSV export carries the same Copied and App selected figures", async () => {
    const s = await serve(MIXED).getShareAnalytics(PERIOD);
    const ctx = { events: toCells(s.cube), stats: s.current, query: PERIOD, filters: defaultFilters(), range: { from: 0, to: 0 } } as unknown as ShareCtx;
    const csv = async (tab: Parameters<typeof buildShareExport>[0]) => (await buildShareExport(tab, ctx)).rows;
    const overview = await csv("overview");
    const metric = (name: string) => overview.find((r) => r[0] === name)?.[1];
    expect(metric("App selected (excl. Copy)")).toBe(1);
    expect(metric("Copied (iOS, not counted as app selected)")).toBe(1);
    expect(metric("Selection rate")).toBe("33.3%");
    const rows = await csv("destinations");
    const head = rows.find((r) => r.at(-1) === "Total destination selections")!;
    const total = rows.slice(rows.indexOf(head) + 1).reduce((s, r) => s + Number(r[head.indexOf("Copy")]), 0);
    expect(total).toBe(1);
  });
});

describe("zero-count insights are hidden", () => {
  it("Destination Insights names no destination with zero selections", async () => {
    serve([ev({ outcome: "shared", destination: "other" })]);
    renderPage("/content/share-analytics?tab=destinations");
    await screen.findByTestId("kpi-Destination Selections");
    const text = document.body.textContent ?? "";
    expect(text).toContain("Other Apps is the top destination with 1 selections");
    expect(text).not.toMatch(/most WhatsApp/);
    expect(text).not.toMatch(/Instagram accounts for/);
    expect(text).not.toMatch(/Copy was used/);
  });

  it("Overview drops 'had the most app selections' when nothing was selected", async () => {
    serve([ev({}), ev({ outcome: "shared", destination: "copy", platform: "ios" })]);
    renderPage();
    expect(await kpi("App Selected")).toBe("0");
    expect(document.body.textContent).not.toMatch(/had the most app selections/);
    fireEvent.click(screen.getByRole("tab", { name: "Content Performance" }));
    await screen.findByTestId("kpi-Content App Selections");
    expect(document.body.textContent).not.toMatch(/drive the most app selections/);
  });
});

describe("User pictures", () => {
  it("shows a user's profile picture, and initials for a user without one", async () => {
    serve([ev({ outcome: "shared", destination: "whatsapp" }), ev({ userId: "u2", platform: "ios", userType: "user", outcome: "shared", destination: "whatsapp" })]);
    renderPage("/content/share-analytics?tab=users");
    const pictures = (await screen.findAllByAltText("Asha")) as HTMLImageElement[];
    for (const img of pictures) expect(img.getAttribute("src")).toMatch(/\/uploads\/u1\.jpg$/);
    expect(screen.getAllByText("Ravi").length).toBeGreaterThan(0);
    expect(screen.queryAllByAltText("Ravi")).toHaveLength(0);
  });
});
