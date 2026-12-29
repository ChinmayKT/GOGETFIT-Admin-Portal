import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AccountDeletionsPage } from "./AccountDeletionsPage";
import { istStamp } from "./istStamp";
import { downloadAccountDeletionsCsv, getAccountDeletionRecords, getAccountDeletionSummary } from "../../api/accountDeletions";
import { apiRequest } from "../../api/client";
import { ToastProvider } from "../../components/feedback/ToastProvider";
import type { AccountDeletionRecordsPage, AccountDeletionSummary } from "../../types/accountDeletions";

vi.mock("../../api/accountDeletions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/accountDeletions")>()),
  getAccountDeletionSummary: vi.fn(),
  getAccountDeletionRecords: vi.fn(),
  downloadAccountDeletionsCsv: vi.fn(),
}));
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  apiRequest: vi.fn(),
}));
const summaryApi = vi.mocked(getAccountDeletionSummary);
const recordsApi = vi.mocked(getAccountDeletionRecords);
const exportApi = vi.mocked(downloadAccountDeletionsCsv);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

/** Shaped as GET /admin/account-deletions returns it (see the backend's account-deletion integration test). */
const SUMMARY: AccountDeletionSummary = {
  updatedAt: "2026-12-29T10:00:00.000Z",
  today: "2026-12-29",
  from: "2026-11-30",
  to: "2026-12-29",
  granularity: "day",
  kpis: { totalDeleted: 247, thisMonth: 18, thisWeek: 6, successRate: 98.5 },
  period: { requested: 20, deleted: 18, failed: 1, pending: 1 },
  reasons: [
    { reason: "no_longer_need_app", label: "No longer need the app", count: 9, percent: 50 },
    { reason: "not_seeing_results", label: "Not seeing expected results", count: 3, percent: 16.7 },
    { reason: "technical_issues", label: "Facing technical issues", count: 2, percent: 11.1 },
    { reason: "too_expensive", label: "Too expensive", count: 2, percent: 11.1 },
    { reason: "switching_app", label: "Switching to another app", count: 0, percent: 0 },
    { reason: "privacy_concerns", label: "Privacy concerns", count: 1, percent: 5.6 },
    { reason: "other", label: "Other", count: 1, percent: 5.6 },
  ],
  trend: Array.from({ length: 30 }, (_, i) => ({ key: `2026-12-${String(i).padStart(2, "0")}`, count: i % 3 })),
};
const RECORDS: AccountDeletionRecordsPage = {
  records: [
    { id: "a1", deletedAt: "2026-12-29T10:10:00.000Z", requestedAt: "2026-12-29T10:09:50.000Z", reason: "no_longer_need_app", reasonLabel: "No longer need the app", status: "deleted" },
    { id: "a2", deletedAt: null, requestedAt: "2026-12-29T08:45:00.000Z", reason: "technical_issues", reasonLabel: "Facing technical issues", status: "failed" },
  ],
  pagination: { page: 1, pageSize: 25, total: 2, totalPages: 1, hasMore: false },
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <ToastProvider>
        <AccountDeletionsPage />
      </ToastProvider>
    </MemoryRouter>,
  );
const kpi = (label: string) => within(screen.getByTestId(`kpi-${label}`)).getByTestId("kpi-value").textContent;

describe("Account Deletions API", () => {
  it("reads the admin endpoints through the authenticated client with the period and filters", async () => {
    const real = await vi.importActual<typeof import("../../api/accountDeletions")>("../../api/accountDeletions");
    vi.mocked(apiRequest).mockResolvedValue(SUMMARY);
    await real.getAccountDeletionSummary({ from: "2026-12-01", to: "2026-12-29", granularity: "week" });
    expect(apiRequest).toHaveBeenCalledWith("/admin/account-deletions?from=2026-12-01&to=2026-12-29&granularity=week", { signal: undefined });
    await real.getAccountDeletionRecords({ from: "2026-12-01", to: "2026-12-29", search: "privacy", status: "all", dir: "desc", page: 2 });
    expect(apiRequest).toHaveBeenLastCalledWith("/admin/account-deletions/records?from=2026-12-01&to=2026-12-29&search=privacy&dir=desc&page=2", { signal: undefined });
  });
});

describe("Account Deletions page", () => {
  it("shows the server's KPIs, reasons, trend and records - and no personal data", async () => {
    summaryApi.mockResolvedValue(SUMMARY);
    recordsApi.mockResolvedValue(RECORDS);
    renderPage();
    expect(await screen.findByText("Account Deletions")).toBeTruthy();
    expect(screen.getByText("Track account deletion trends and reasons. No personal user data is shown.")).toBeTruthy();
    await waitFor(() => expect(kpi("Total Deleted Accounts")).toBe("247"));
    expect(kpi("This Month")).toBe("18");
    expect(kpi("This Week")).toBe("6");
    expect(kpi("Deletion Success Rate")).toBe("98.5%");

    expect(screen.getByTestId("reason-no_longer_need_app").textContent).toBe("9 (50.0%)");
    expect(screen.getByTestId("reason-privacy_concerns").textContent).toBe("1 (5.6%)");
    expect(screen.getByTestId("deletion-trend").getAttribute("data-points")).toBe("30");

    const table = await screen.findByRole("table");
    expect(within(table).getByText("Deleted At (IST)")).toBeTruthy();
    expect(within(table).getByText("29 Dec 2026, 03:40 PM")).toBeTruthy();
    expect(within(table).getByText("Facing technical issues")).toBeTruthy();
    expect(within(table).getByText("Failed")).toBeTruthy();
    // A row that was not deleted shows no deletion time, only when it was requested.
    expect(within(table).getByText("Requested 29 Dec 2026, 02:15 PM")).toBeTruthy();
    expect(screen.getByText("Showing 1 – 2 of 2 records")).toBeTruthy();
    // Only When / Why / Status (plus #): no name, phone, email or user column.
    const headers = within(table).getAllByRole("columnheader").map((h) => h.textContent?.trim());
    expect(headers.filter(Boolean).join("|")).toMatch(/^SL NO\|Deleted At \(IST\)\S*\|Reason\|Status$/);
    for (const forbidden of [/phone/i, /email/i, /user id/i, /restore/i]) expect(screen.queryByText(forbidden)).toBeNull();
  });

  it("asks the server again for a new period, granularity, search and status - never computing figures itself", async () => {
    summaryApi.mockResolvedValue(SUMMARY);
    recordsApi.mockResolvedValue(RECORDS);
    renderPage();
    await waitFor(() => expect(summaryApi).toHaveBeenCalledTimes(1));
    expect(summaryApi.mock.calls[0][0]).toMatchObject({ granularity: "day" });

    fireEvent.change(screen.getByLabelText("Date range"), { target: { value: "365" } });
    await waitFor(() => expect(summaryApi.mock.lastCall?.[0]).toMatchObject({ granularity: "month" }));

    fireEvent.click(within(screen.getByRole("radiogroup", { name: "Trend granularity" })).getByRole("radio", { name: "Weekly" }));
    await waitFor(() => expect(summaryApi.mock.lastCall?.[0]).toMatchObject({ granularity: "week" }));

    fireEvent.change(screen.getByPlaceholderText("Search by reason..."), { target: { value: "privacy" } });
    await waitFor(() => expect(recordsApi.mock.lastCall?.[0]).toMatchObject({ search: "privacy", page: 1 }));

    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "failed" } });
    await waitFor(() => expect(recordsApi.mock.lastCall?.[0]).toMatchObject({ status: "failed" }));
  });

  it("exports through the server with the current filters", async () => {
    summaryApi.mockResolvedValue(SUMMARY);
    recordsApi.mockResolvedValue(RECORDS);
    exportApi.mockResolvedValue();
    renderPage();
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: /Export/ }));
    await waitFor(() => expect(exportApi).toHaveBeenCalledTimes(1));
    expect(exportApi.mock.calls[0][0]).toMatchObject({ status: "all", dir: "desc" });
  });

  it("a failed load shows an error and Retry, never stand-in figures", async () => {
    summaryApi.mockRejectedValueOnce(new Error("Insufficient permissions")).mockResolvedValue(SUMMARY);
    recordsApi.mockResolvedValue(RECORDS);
    renderPage();
    expect(await screen.findByText("Could not load Account Deletions")).toBeTruthy();
    expect(screen.queryByTestId("kpi-Total Deleted Accounts")).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: /Retry/ })[0]);
    await waitFor(() => expect(kpi("Total Deleted Accounts")).toBe("247"));
  });

  it("an empty period says so instead of drawing empty charts", async () => {
    summaryApi.mockResolvedValue({ ...SUMMARY, reasons: SUMMARY.reasons.map((r) => ({ ...r, count: 0, percent: 0 })), trend: SUMMARY.trend.map((p) => ({ ...p, count: 0 })), kpis: { ...SUMMARY.kpis, successRate: null } });
    recordsApi.mockResolvedValue({ records: [], pagination: { page: 1, pageSize: 25, total: 0, totalPages: 1, hasMore: false } });
    renderPage();
    expect((await screen.findAllByText("No accounts were deleted in this period.")).length).toBe(2);
    expect(kpi("Deletion Success Rate")).toBe("—");
  });
});

describe("istStamp", () => {
  it("shows deletion times in IST whatever the browser zone", () => {
    expect(istStamp("2026-12-28T15:00:00.000Z")).toBe("28 Dec 2026, 08:30 PM");
    expect(istStamp(null)).toBe("—");
    expect(istStamp("2026-09-05T04:00:00.000Z")).toBe("05 Sep 2026, 09:30 AM");
  });
});
