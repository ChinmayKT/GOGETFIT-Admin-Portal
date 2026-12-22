import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ToastProvider } from "../../components/feedback/ToastProvider";
import { ShareAnalyticsPage } from "./ShareAnalyticsPage";
import { getShareAnalytics } from "../../api/shareAnalytics";
import { MOCK_SHARE_DATASET } from "../../mock/shareAnalytics/data";
import { setShareDataset } from "./dataset";
import { defaultFilters, contentRows, eventsInRange, fmtNumber, funnel, resolveRange, uniqueSharers, userRows } from "./analytics";

vi.mock("../../api/shareAnalytics", () => ({ getShareAnalytics: vi.fn() }));
const api = vi.mocked(getShareAnalytics);

/**
 * Share Analytics loads every share tap once from GET /admin/share-analytics
 * (here: the seeded mock dataset) and filters, tabs, drawers and the export
 * all work on it. The expected figures come from the same dataset.
 */
setShareDataset(MOCK_SHARE_DATASET);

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

const fetchSpy = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchSpy);
  api.mockReset();
  api.mockResolvedValue(MOCK_SHARE_DATASET);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchSpy.mockReset();
});

describe("Share Analytics", () => {
  it("shows a loading state, then the Overview KPIs from one dataset request", async () => {
    renderPage();
    expect(screen.getByLabelText("Loading share analytics")).toBeTruthy();
    const events = eventsInRange(resolveRange(defaultFilters()), defaultFilters());
    const f = funnel(events);
    expect(await kpi("Share Clicks")).toBe(fmtNumber(f.clicks));
    expect(await kpi("Share Sheet Opened")).toBe(fmtNumber(f.opened));
    expect(await kpi("Share Cancelled")).toBe(fmtNumber(f.cancelled));
    expect(await kpi("App Selected")).toBe(fmtNumber(f.shared));
    expect(await kpi("Unique Sharers")).toBe(fmtNumber(uniqueSharers(events)));
    expect(screen.getByRole("region", { name: "Top 10 Content Shared" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Key Insights" })).toBeTruthy();
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("shows the error with a Retry that loads again", async () => {
    api.mockRejectedValueOnce(new Error("Network down"));
    renderPage();
    expect(await screen.findByText("Could not load Share Analytics")).toBeTruthy();
    expect(screen.getByText("Network down")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByTestId("kpi-Share Clicks")).toBeTruthy();
    expect(api).toHaveBeenCalledTimes(2);
  });

  it("explains a KPI in a tooltip", async () => {
    renderPage();
    fireEvent.mouseEnter(await screen.findByRole("button", { name: "About Selection Rate" }));
    expect(screen.getByRole("tooltip").textContent).toContain("App selected ÷ share sheet opened");
  });

  it("updates every figure when the platform filter changes", async () => {
    renderPage();
    await screen.findByTestId("kpi-Share Clicks");
    fireEvent.change(screen.getByLabelText("Platform"), { target: { value: "ios" } });
    const filters = { ...defaultFilters(), platform: "ios" as const };
    const expected = fmtNumber(funnel(eventsInRange(resolveRange(filters), filters)).clicks);
    expect(await kpi("Share Clicks")).toBe(expected);
  });

  it("shows empty states for a custom range with no data", async () => {
    renderPage();
    await screen.findByTestId("kpi-Share Clicks");
    fireEvent.change(screen.getByLabelText("Date range"), { target: { value: "custom" } });
    fireEvent.change(screen.getByLabelText("From date"), { target: { value: "2026-01-01" } });
    fireEvent.change(screen.getByLabelText("To date"), { target: { value: "2026-01-31" } });
    expect(await kpi("Share Clicks")).toBe("0");
    expect((await screen.findAllByText("No share activity matches these filters.")).length).toBeGreaterThan(0);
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

  it("opens the content drawer from a ranking row", async () => {
    renderPage();
    const top = await screen.findByRole("region", { name: "Top 10 Content Shared" });
    const events = eventsInRange(resolveRange(defaultFilters()), defaultFilters());
    const best = contentRows(events).sort((a, b) => b.shared - a.shared || b.clicks - a.clicks)[0];
    const title = best.title;
    fireEvent.click(within(top).getByRole("button", { name: `1. ${title}, ${fmtNumber(best.shared)} app selections` }));
    const drawer = await screen.findByRole("dialog", { name: title });
    expect(within(drawer).getByText("Android / iOS (share clicks)")).toBeTruthy();
    expect(within(drawer).getByText("Destinations (apps selected, Copy included)")).toBeTruthy();
    expect(within(drawer).getByText("Share trend")).toBeTruthy();
  });

  it("View All goes to the full, searchable and sortable content list", async () => {
    renderPage();
    const top = await screen.findByRole("region", { name: "Top 10 Content Shared" });
    fireEvent.click(within(top).getByRole("button", { name: /View All/ }));
    expect(await screen.findByRole("region", { name: "Most App Selections" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Content Performance" }).getAttribute("aria-selected")).toBe("true");

    fireEvent.change(screen.getByLabelText("Search content"), { target: { value: "Hydration" } });
    const table = screen.getByRole("region", { name: "Most App Selections" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row.textContent).toMatch(/Hydration/);

    fireEvent.click(screen.getByRole("tab", { name: "Fewest App Selections" }));
    expect(await screen.findByRole("region", { name: "Fewest App Selections" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Content Type Comparison" }));
    expect(await screen.findByRole("region", { name: "Content Type Comparison" })).toBeTruthy();
  });

  it("opens the user drawer with the member's share history", async () => {
    renderPage("/content/share-analytics?tab=users");
    const table = await screen.findByRole("region", { name: "Users Sharing Most" });
    const events = eventsInRange(resolveRange(defaultFilters()), defaultFilters());
    const topUser = userRows(events).sort((a, b) => b.shared - a.shared)[0];
    fireEvent.click(within(table).getByText(topUser.name));
    const drawer = await screen.findByRole("dialog", { name: topUser.name });
    expect(within(drawer).getByText(/Content share history/)).toBeTruthy();
    expect(within(drawer).getByText("Top Content Type")).toBeTruthy();
  });

  it("exports the active tab as CSV", async () => {
    const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
    URL.createObjectURL = vi.fn(() => "blob:csv");
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    try {
      renderPage("/content/share-analytics?tab=destinations");
      await screen.findByTestId("kpi-WhatsApp App Selections");
      fireEvent.click(screen.getByRole("button", { name: "Export" }));
      expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
      expect(click).toHaveBeenCalledTimes(1);
      expect(await screen.findByText("Exported share-analytics-destination-insights-last30.csv")).toBeTruthy();
    } finally {
      URL.createObjectURL = original.create;
      URL.revokeObjectURL = original.revoke;
      click.mockRestore();
    }
  });
});
