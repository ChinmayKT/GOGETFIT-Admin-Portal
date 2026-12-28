import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ToastProvider } from "../../components/feedback/ToastProvider";
import { ShareAnalyticsPage } from "./ShareAnalyticsPage";
import * as shareApi from "../../api/shareAnalytics";
import { MOCK_SHARE_CONTENT, MOCK_SHARE_EVENTS, MOCK_SHARE_USERS, SHARE_MOCK_TODAY, dayToDate as mockDate } from "../../mock/shareAnalytics/data";
import { createShareServer, type FakeTap, type ShareFakeServer } from "../../mock/shareAnalytics/fakeServer";
import { fmtNumber } from "./analytics";
import type { ShareAnalyticsDataset } from "../../types/shareAnalytics";

vi.mock("../../api/shareAnalytics", () => ({ getShareAnalytics: vi.fn(), listShareUsers: vi.fn(), listShareContents: vi.fn(), getShareContent: vi.fn(), getShareUser: vi.fn() }));

/**
 * Share Analytics asks the server for every figure (here: a fake server over
 * the seeded mock taps, computing what the backend computes). The page holds
 * no taps: the tests check what it asks for and that it shows the answers.
 */
const TAPS: FakeTap[] = MOCK_SHARE_EVENTS.map(({ day, ...t }) => ({ ...t, date: mockDate(day) }));
let server: ShareFakeServer;
const serve = (s: ShareFakeServer) => {
  server = s;
  vi.mocked(shareApi.getShareAnalytics).mockImplementation(s.getShareAnalytics);
  vi.mocked(shareApi.listShareUsers).mockImplementation(s.listShareUsers);
  vi.mocked(shareApi.listShareContents).mockImplementation(s.listShareContents);
  vi.mocked(shareApi.getShareContent).mockImplementation(s.getShareContent);
  vi.mocked(shareApi.getShareUser).mockImplementation(s.getShareUser);
};
const summaries = () => server.requests.filter((r) => r.path === "");
const lists = (path: "/users" | "/contents") => server.requests.filter((r) => r.path === path);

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

// The default period: the 30 days ending the mock "today".
const LAST30 = { from: "2026-11-23", to: SHARE_MOCK_TODAY };
const inLast30 = (t: FakeTap) => t.date >= LAST30.from && t.date <= LAST30.to;
const isApp = (t: FakeTap) => t.outcome === "shared" && t.destination !== "copy";

const fetchSpy = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchSpy);
  serve(createShareServer({ taps: TAPS, users: MOCK_SHARE_USERS, contents: MOCK_SHARE_CONTENT, today: SHARE_MOCK_TODAY }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchSpy.mockReset();
});

describe("Share Analytics", () => {
  it("shows a loading state, then the Overview KPIs from one server summary of the default period", async () => {
    renderPage();
    expect(screen.getByLabelText("Loading share analytics")).toBeTruthy();
    const taps = TAPS.filter(inLast30);
    expect(await kpi("Share Clicks")).toBe(fmtNumber(taps.length));
    expect(await kpi("Share Cancelled")).toBe(fmtNumber(taps.filter((t) => t.outcome === "cancelled").length));
    expect(await kpi("App Selected")).toBe(fmtNumber(taps.filter(isApp).length));
    expect(await kpi("Unique Sharers")).toBe(fmtNumber(new Set(taps.filter(isApp).map((t) => t.userId)).size));
    expect(screen.getByRole("region", { name: "Top 10 Content Shared" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Key Insights" })).toBeTruthy();
    // Requests name only the period (no window of raw taps). The first may use
    // the browser's day; once the server's "today" is known the preset follows it.
    expect(summaries().at(-1)!.params).toEqual(LAST30);
    for (const r of summaries()) expect(Object.keys(r.params).sort()).toEqual(["from", "to"]);
  });

  it("shows the error with a Retry that loads again", async () => {
    vi.mocked(shareApi.getShareAnalytics).mockRejectedValueOnce(new Error("Network down"));
    renderPage();
    expect(await screen.findByText("Could not load Share Analytics")).toBeTruthy();
    expect(screen.getByText("Network down")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByTestId("kpi-Share Clicks")).toBeTruthy();
    expect(shareApi.getShareAnalytics).toHaveBeenCalledTimes(2);
  });

  it("explains a KPI in a tooltip", async () => {
    renderPage();
    fireEvent.mouseEnter(await screen.findByRole("button", { name: "About Selection Rate" }));
    expect(screen.getByRole("tooltip").textContent).toContain("App selected ÷ share sheet opened");
  });

  it("sends the platform filter to the server and shows its figures", async () => {
    renderPage();
    await screen.findByTestId("kpi-Share Clicks");
    fireEvent.change(screen.getByLabelText("Platform"), { target: { value: "ios" } });
    await waitFor(() => expect(summaries().at(-1)!.params).toEqual({ ...LAST30, platform: "ios" }));
    const expected = fmtNumber(TAPS.filter((t) => inLast30(t) && t.platform === "ios").length);
    await waitFor(async () => expect(await kpi("Share Clicks")).toBe(expected));
  });

  it("drops a slower answer for an older filter", async () => {
    renderPage();
    await screen.findByTestId("kpi-Share Clicks");
    let releaseOld!: (d: ShareAnalyticsDataset) => void;
    const oldAnswer = new Promise<ShareAnalyticsDataset>((r) => (releaseOld = r));
    vi.mocked(shareApi.getShareAnalytics).mockImplementationOnce(() => oldAnswer);
    fireEvent.change(screen.getByLabelText("Platform"), { target: { value: "android" } });
    fireEvent.change(screen.getByLabelText("Platform"), { target: { value: "ios" } });
    const ios = fmtNumber(TAPS.filter((t) => inLast30(t) && t.platform === "ios").length);
    await waitFor(async () => expect(await kpi("Share Clicks")).toBe(ios));
    // The Android answer arrives last: it must not replace the iOS figures.
    await act(async () => releaseOld(await server.getShareAnalytics({ ...LAST30, platform: "android" })));
    expect(await kpi("Share Clicks")).toBe(ios);
  });

  it("shows empty states for a custom range with no data", async () => {
    renderPage();
    await screen.findByTestId("kpi-Share Clicks");
    fireEvent.change(screen.getByLabelText("Date range"), { target: { value: "custom" } });
    fireEvent.change(screen.getByLabelText("From date"), { target: { value: "2026-01-01" } });
    fireEvent.change(screen.getByLabelText("To date"), { target: { value: "2026-01-31" } });
    await waitFor(() => expect(summaries().at(-1)!.params).toEqual({ from: "2026-01-01", to: "2026-01-31" }));
    expect(await kpi("Share Clicks")).toBe("0");
    expect((await screen.findAllByText("No share activity matches these filters.")).length).toBeGreaterThan(0);
  });

  it("does not ask for a custom period longer than the server allows", async () => {
    renderPage();
    await screen.findByTestId("kpi-Share Clicks");
    const before = summaries().length;
    fireEvent.change(screen.getByLabelText("Date range"), { target: { value: "custom" } });
    fireEvent.change(screen.getByLabelText("From date"), { target: { value: "2020-01-01" } });
    expect(await screen.findByText("This period is too long")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("at most 1100 days");
    expect(summaries().slice(before).some((r) => r.params.from === "2020-01-01")).toBe(false);
  });

  it("switches between the six tabs, each with its own screen", async () => {
    renderPage();
    await screen.findByTestId("kpi-Share Clicks");
    const tabs = within(screen.getByRole("tablist", { name: "Share analytics views" }));
    const expectations: [string, string][] = [
      ["Content Performance", "Unique Content Shared"],
      ["User Insights", "Repeat Sharers"],
      ["Destination Insights", "WhatsApp App Selections"],
      ["Trends", "Cancellation Rate"],
      ["User Type Insights", "Clients (Plan Purchased)"],
      ["Overview", "Share Sheet Opened"],
    ];
    for (const [tab, kpiLabel] of expectations) {
      fireEvent.click(tabs.getByRole("tab", { name: tab }));
      expect(tabs.getByRole("tab", { name: tab }).getAttribute("aria-selected")).toBe("true");
      expect(await screen.findByTestId(`kpi-${kpiLabel}`)).toBeTruthy();
    }
  });

  it("opens the content drawer from a ranking row, loading that item's figures for the period", async () => {
    renderPage();
    const top = await screen.findByRole("region", { name: "Top 10 Content Shared" });
    const best = (await server.getShareAnalytics(LAST30)).current.topContent[0];
    fireEvent.click(within(top).getByRole("button", { name: `1. ${best.title}, ${fmtNumber(best.shared)} app selections` }));
    const drawer = await screen.findByRole("dialog", { name: best.title });
    expect(await within(drawer).findByText("Android / iOS (share clicks)")).toBeTruthy();
    expect(within(drawer).getByText("Destinations (apps selected, Copy included)")).toBeTruthy();
    expect(within(drawer).getByText("Share trend")).toBeTruthy();
    expect(server.requests.find((r) => r.path === `/contents/${best.id}`)!.params).toEqual(LAST30);
  });

  it("View All: a server-paged list, 25 per page, searched on the server from page 1", async () => {
    renderPage();
    const top = await screen.findByRole("region", { name: "Top 10 Content Shared" });
    fireEvent.click(within(top).getByRole("button", { name: /View All/ }));
    const table = await screen.findByRole("region", { name: "Most App Selections" });
    expect(screen.getByRole("tab", { name: "Content Performance" }).getAttribute("aria-selected")).toBe("true");
    await waitFor(() => expect(within(table).getAllByRole("row").length).toBe(26));
    expect(lists("/contents").at(-1)!.params).toMatchObject({ ...LAST30, page: 1, sort: "shared", dir: "desc" });

    // Prev is disabled on page 1; Next asks the server for page 2.
    expect((within(table).getByRole("button", { name: "Previous page" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(table).getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(lists("/contents").at(-1)!.params.page).toBe(2));
    await waitFor(() => expect(within(table).getByText(/^26–/)).toBeTruthy());

    // A search goes to the server and starts again at page 1.
    fireEvent.change(screen.getByLabelText("Search content"), { target: { value: "Hydration" } });
    await waitFor(() => expect(lists("/contents").at(-1)!.params).toMatchObject({ search: "Hydration", page: 1 }));
    await waitFor(() => {
      const rows = within(table).getAllByRole("row").slice(1);
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) expect(row.textContent).toMatch(/Hydration/);
    });

    fireEvent.click(screen.getByRole("tab", { name: "Fewest App Selections" }));
    expect(await screen.findByRole("region", { name: "Fewest App Selections" })).toBeTruthy();
    await waitFor(() => expect(lists("/contents").at(-1)!.params).toMatchObject({ dir: "asc", page: 1 }));
    fireEvent.click(screen.getByRole("tab", { name: "Content Type Comparison" }));
    expect(await screen.findByRole("region", { name: "Content Type Comparison" })).toBeTruthy();
  });

  it("the last page disables Next; a filter change starts the list again at page 1", async () => {
    renderPage("/content/share-analytics?tab=users");
    const table = await screen.findByRole("region", { name: "Users Sharing Most" });
    await waitFor(() => expect(within(table).getAllByRole("row").length).toBe(26));
    const { total } = await server.listShareUsers({ ...LAST30, page: 1 });
    const lastPage = Math.ceil(total / 25);
    fireEvent.click(within(table).getByRole("button", { name: `Page ${lastPage}` }));
    await waitFor(() => expect(lists("/users").at(-1)!.params.page).toBe(lastPage));
    await waitFor(() => expect((within(table).getByRole("button", { name: "Next page" }) as HTMLButtonElement).disabled).toBe(true));

    fireEvent.change(screen.getByLabelText("Content type"), { target: { value: "talks" } });
    const again = await screen.findByRole("region", { name: "Users Sharing Most" });
    await waitFor(() => expect(lists("/users").at(-1)!.params).toMatchObject({ contentType: "talks", page: 1 }));
    expect(within(again).getAllByRole("row").length).toBeGreaterThan(1);
  });

  it("opens the user drawer with the member's history, 25 at a time", async () => {
    renderPage("/content/share-analytics?tab=users");
    const table = await screen.findByRole("region", { name: "Users Sharing Most" });
    const topUser = (await server.listShareUsers({ ...LAST30, page: 1 })).rows[0];
    fireEvent.click(await within(table).findByText(topUser.name));
    const drawer = await screen.findByRole("dialog", { name: topUser.name });
    expect(await within(drawer).findByText(`Content share history (${fmtNumber(topUser.clicks)})`)).toBeTruthy();
    expect(within(drawer).getByText("Top Content Type")).toBeTruthy();
    const historyRows = () => drawer.querySelectorAll('[class*="historyRow"]').length;
    expect(historyRows()).toBe(Math.min(25, topUser.clicks));
    expect(topUser.clicks).toBeGreaterThan(25);
    fireEvent.click(within(drawer).getByRole("button", { name: "Show more" }));
    await waitFor(() => expect(server.requests.at(-1)).toMatchObject({ path: `/users/${topUser.id}`, params: { page: 2 } }));
    await waitFor(() => expect(historyRows()).toBe(Math.min(50, topUser.clicks)));
  });

  it("exports the active tab as CSV; the member list walks every server page", async () => {
    const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
    URL.createObjectURL = vi.fn(() => "blob:csv");
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    try {
      renderPage("/content/share-analytics?tab=destinations");
      await screen.findByTestId("kpi-WhatsApp App Selections");
      fireEvent.click(screen.getByRole("button", { name: "Export" }));
      expect(await screen.findByText("Exported share-analytics-destination-insights-last30.csv")).toBeTruthy();

      fireEvent.click(screen.getByRole("tab", { name: "User Insights" }));
      await screen.findByTestId("kpi-Repeat Sharers");
      const { total } = await server.listShareUsers({ ...LAST30, page: 1 });
      const before = lists("/users").length;
      fireEvent.click(screen.getByRole("button", { name: "Export" }));
      expect(await screen.findByText("Exported share-analytics-user-insights-last30.csv")).toBeTruthy();
      const walked = lists("/users").slice(before).filter((r) => r.params.search === undefined && r.params.sort === undefined);
      expect(walked.map((r) => r.params.page)).toEqual(Array.from({ length: Math.ceil(total / 25) }, (_, i) => i + 1));
      expect(URL.createObjectURL).toHaveBeenCalledTimes(2);
    } finally {
      URL.createObjectURL = original.create;
      URL.revokeObjectURL = original.revoke;
      click.mockRestore();
    }
  });
});
