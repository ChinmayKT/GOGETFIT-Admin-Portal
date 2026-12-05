import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { DashboardPage } from "./DashboardPage";
import { tokenStore, setUnauthorizedHandler } from "../../api/client";

/**
 * The dashboard on the real API (/api/admin/dashboard/analytics): the four
 * KPIs exactly as the server computed them, no sample data, an empty state
 * for charts without data, and an error that can be retried.
 */
const months = ["2026-10", "2026-11", "2026-12"];
const analytics = (over: Record<string, unknown> = {}) => ({
  generatedAt: "2026-12-03T06:30:00.000Z",
  timezoneMonths: months,
  kpis: { totalAppUsers: 0, totalClients: 568, totalEnrollments: 695, activePlans: 203, overallRevenue: 3833305, revenueByCurrency: { INR: 3833305 }, successfulPayments: 695 },
  userGrowth: months.map((month) => ({ month, newUsers: 0, totalUsers: 0, newClients: 0, totalClients: 0 })),
  enrollmentTrends: months.map((month, i) => ({ month, enrollments: [47, 27, 0][i] })),
  revenueTrends: months.map((month, i) => ({ month, revenue: [258953, 166973, 0][i], payments: [47, 27, 0][i] })),
  planStatus: { active: 203, pending: 56, completed: 436, stopped: 0 },
  ...over,
});
const json = (status: number, payload: unknown) => new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
const urls: string[] = [];
const stubFetch = (handler: () => Response) =>
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    urls.push(String(input));
    return handler();
  }));
const renderPage = () => render(<MemoryRouter><DashboardPage /></MemoryRouter>);

beforeEach(() => {
  urls.length = 0;
  tokenStore.set("t");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  tokenStore.clear();
  setUnauthorizedHandler(() => {});
});

describe("Dashboard", () => {
  it("shows the four KPIs from the API, no revenue card and no sample data", async () => {
    stubFetch(() => json(200, { success: true, data: analytics() }));
    renderPage();
    expect(await screen.findByText("568")).toBeTruthy();
    expect(screen.getByText("Total app users")).toBeTruthy();
    expect(screen.getByText("Total clients")).toBeTruthy();
    expect(screen.getByText("695")).toBeTruthy();
    expect(screen.getByText("203")).toBeTruthy();
    expect(screen.queryByText("Overall revenue")).toBeNull();
    expect(screen.queryByText("Revenue trends")).toBeNull();
    expect(screen.getByText("Enrollment trends")).toBeTruthy();
    expect(screen.getByText("Quick actions")).toBeTruthy();
    expect(screen.queryByText(/sample data/i)).toBeNull();
    expect(screen.queryByText("Recent orders")).toBeNull();
    expect(urls.some((u) => u.includes("/admin/dashboard/analytics?months=12"))).toBe(true);
  });

  it("shows an empty state for a chart with no data instead of a flat line", async () => {
    stubFetch(() => json(200, { success: true, data: analytics() }));
    renderPage();
    expect(await screen.findByText("No users yet")).toBeTruthy();
  });

  it("shows an error with retry, and loads on retry", async () => {
    let calls = 0;
    stubFetch(() => {
      calls += 1;
      return calls === 1
        ? json(500, { success: false, error: { code: "INTERNAL", message: "boom" } })
        : json(200, { success: true, data: analytics() });
    });
    renderPage();
    const retry = await screen.findByRole("button", { name: /retry|try again/i });
    fireEvent.click(retry);
    expect(await screen.findByText("568")).toBeTruthy();
  });
});
