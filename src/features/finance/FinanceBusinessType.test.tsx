import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { FinanceOverviewPage } from "./FinanceOverviewPage";
import { RevenueAnalyticsPage } from "./RevenueAnalyticsPage";
import { ToastProvider } from "../../components/feedback/ToastProvider";
import { tokenStore, setUnauthorizedHandler } from "../../api/client";

/**
 * Revenue by business type on both finance pages comes from one server
 * endpoint (/api/admin/finance/revenue/business-types): the same three
 * categories, amounts and percentages on Finance Overview and on the Revenue
 * tab, with New vs Renewal derived from the same figures.
 */
const summary = {
  generatedAt: "2026-12-03T06:30:00.000Z",
  totalRevenue: 180769,
  successfulPayments: 34,
  categories: [
    { key: "brandAmbassadors", label: "Brand Ambassadors", revenue: 13300, payments: 2, pct: 7.357 },
    { key: "coachingPlans", label: "Coaching Plans", revenue: 113479, payments: 22, pct: 62.776 },
    { key: "renewals", label: "Renewals", revenue: 53990, payments: 10, pct: 29.867 },
  ],
  renewingClients: 6,
  payingClients: 24,
  otherCurrencies: {},
  newVsRenewal: {
    newEnrollments: { payments: 24, revenue: 122478, clients: 24, viaAmbassador: { payments: 2, revenue: 8999 } },
    renewals: { payments: 10, revenue: 58291, clients: 6, viaAmbassador: { payments: 0, revenue: 0 } },
  },
};
const coaches = {
  generatedAt: "2026-12-03T06:30:00.000Z",
  totalRevenue: 180769,
  successfulPayments: 34,
  byRevenue: [
    { rank: 1, coachId: "c1", coachName: "Prajwal A T", coachStatus: "active", enrollments: 20, clients: 14, revenue: 120000, pct: 66.4 },
    { rank: 2, coachId: "c2", coachName: "Jyoti Singh", coachStatus: "active", enrollments: 4, clients: 4, revenue: 50000, pct: 27.7 },
  ],
  byEnrollments: [
    { rank: 1, coachId: "c1", coachName: "Prajwal A T", coachStatus: "active", enrollments: 20, clients: 14, revenue: 120000, pct: 66.4 },
    { rank: 2, coachId: "c2", coachName: "Jyoti Singh", coachStatus: "active", enrollments: 4, clients: 4, revenue: 50000, pct: 27.7 },
  ],
  unassigned: { enrollments: 10, clients: 6, revenue: 10769, pct: 5.9 },
};
const kpis = {
  generatedAt: "2026-12-03T06:30:00.000Z",
  period: { today: "2026-12-03", monthStart: "2026-12-01", comparisonStart: "2026-11-01", comparisonEnd: "2026-11-03" },
  totalRevenue: 3833305, thisMonthRevenue: 0, lastMonthSamePeriodRevenue: 0, thisMonthGrowthPct: null,
  successfulPayments: 695, paymentsRecorded: 695, successRatePct: 100,
  newEnrollmentsThisMonth: 0, newEnrollmentsLastMonthSamePeriod: 0, newEnrollmentsGrowthPct: null,
  refundsTotal: 0, refundsRecorded: 0,
  averageOrderValue: 5515.55, averageOrderValueThisMonth: 0, averageOrderValueLastMonthSamePeriod: 0, aovGrowthPct: null,
};
const packages = {
  generatedAt: "2026-12-03T06:30:00.000Z",
  totalRevenue: 180769,
  successfulPayments: 34,
  packages: [
    { rank: 1, planId: "p12", packageName: "12 WEEKS GOGETFIT PLAN", planType: "Enrollment", durationWeeks: 12, archived: false, purchases: 31, revenue: 154221, pct: 85.315 },
    { rank: 2, planId: "p24", packageName: "24 WEEKS GOGETFIT PLAN", planType: "Enrollment", durationWeeks: 24, archived: true, purchases: 3, revenue: 26548, pct: 14.686 },
  ],
};
const json = (status: number, payload: unknown) => new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
let calls = 0;
/** Business types from [handler]; packages always succeed unless [packagesHandler] says otherwise. */
const stubFetch = (handler: () => Response, packagesHandler: () => Response = () => json(200, { success: true, data: packages })) =>
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).includes("/admin/finance/revenue/packages")) return packagesHandler();
    if (String(input).includes("/admin/finance/revenue/coaches")) return json(200, { success: true, data: coaches });
    if (String(input).includes("/admin/finance/overview/kpis")) return json(200, { success: true, data: kpis });
    if (String(input).includes("/admin/finance/revenue/business-types")) calls += 1;
    return handler();
  }));
const wrap = (ui: React.ReactNode) => render(<MemoryRouter><ToastProvider>{ui}</ToastProvider></MemoryRouter>);

beforeEach(() => {
  calls = 0;
  tokenStore.set("t");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  tokenStore.clear();
  setUnauthorizedHandler(() => {});
});

const expectBreakdown = async () => {
  expect(await screen.findByText("₹13,300")).toBeTruthy();
  expect(screen.getByText("₹1,13,479")).toBeTruthy();
  expect(screen.getByText("₹53,990")).toBeTruthy();
  expect(screen.getByText("62.8%")).toBeTruthy();
  expect(screen.getByText("29.9%")).toBeTruthy();
  expect(screen.getByText("7.4%")).toBeTruthy();
  expect(screen.getAllByText("₹1,80,769").length).toBeGreaterThan(0);
  expect(screen.queryByText("Challenges")).toBeNull();
};

describe("Revenue by business type", () => {
  it("Finance Overview shows the server's three categories", async () => {
    stubFetch(() => json(200, { success: true, data: summary }));
    wrap(<FinanceOverviewPage />);
    await expectBreakdown();
    expect(calls).toBe(1);
  });

  it("Revenue tab shows the same figures, and New vs Renewal uses them", async () => {
    stubFetch(() => json(200, { success: true, data: summary }));
    wrap(<RevenueAnalyticsPage />);
    fireEvent.click(screen.getByText("By Business Type"));
    await expectBreakdown();
    cleanup();
    wrap(<RevenueAnalyticsPage />);
    fireEvent.click(screen.getByText("New vs Renewal"));
    expect(await screen.findByText("₹1,22,478")).toBeTruthy();
    expect(screen.getByText("₹58,291")).toBeTruthy();
    expect(screen.getByText(/10 renewals · 6 clients/)).toBeTruthy();
    expect(screen.getByText(/24 first purchases · 24 clients/)).toBeTruthy();
    expect(screen.getByText(/Includes 2 Brand Ambassador orders \(₹8,999\)/)).toBeTruthy();
    expect(screen.getByText(/6 of 24 paying clients have renewed/)).toBeTruthy();
  });

  it("shows an error with retry", async () => {
    let n = 0;
    stubFetch(() => (++n === 1 ? json(500, { success: false, error: { code: "X", message: "boom" } }) : json(200, { success: true, data: summary })));
    wrap(<RevenueAnalyticsPage />);
    fireEvent.click(screen.getByText("By Business Type"));
    const card = (await screen.findByText(/couldn't load revenue by business type/i)).closest("div")!;
    fireEvent.click(within(card.parentElement as HTMLElement).getByRole("button"));
    expect(await screen.findByText("₹13,300")).toBeTruthy();
  });
});

const expectPackages = async () => {
  expect(await screen.findByText("12 WEEKS GOGETFIT PLAN")).toBeTruthy();
  expect(screen.getByText("₹1,54,221")).toBeTruthy();
  expect(screen.getByText("85.3%")).toBeTruthy();
  expect(screen.getByText("31 purchases")).toBeTruthy();
  expect(screen.getByText("₹26,548")).toBeTruthy();
  expect(screen.getByText("3 purchases · archived plan")).toBeTruthy();
};

describe("Top packages by revenue", () => {
  it("Finance Overview ranks the server's packages by revenue", async () => {
    stubFetch(() => json(200, { success: true, data: summary }));
    wrap(<FinanceOverviewPage />);
    await expectPackages();
    const names = screen.getAllByText(/WEEKS GOGETFIT PLAN/).map((n) => n.textContent);
    expect(names).toEqual(["12 WEEKS GOGETFIT PLAN", "24 WEEKS GOGETFIT PLAN"]);
  });

  it("the Revenue tab shows the identical package figures", async () => {
    stubFetch(() => json(200, { success: true, data: summary }));
    wrap(<RevenueAnalyticsPage />);
    fireEvent.click(screen.getByText("By Plan"));
    await expectPackages();
  });

  it("empty and error states", async () => {
    stubFetch(() => json(200, { success: true, data: summary }), () => json(200, { success: true, data: { ...packages, packages: [], totalRevenue: 0, successfulPayments: 0 } }));
    wrap(<RevenueAnalyticsPage />);
    fireEvent.click(screen.getByText("By Plan"));
    expect(await screen.findByText("No plan revenue yet")).toBeTruthy();
    cleanup();
    stubFetch(() => json(200, { success: true, data: summary }), () => json(500, { success: false, error: { code: "X", message: "boom" } }));
    wrap(<RevenueAnalyticsPage />);
    fireEvent.click(screen.getByText("By Plan"));
    expect(await screen.findByText(/couldn't load revenue by plan/i)).toBeTruthy();
  });
});

describe("Revenue tab structure", () => {
  it("has By Plan, no acquisition source, and keeps Refund Impact", () => {
    stubFetch(() => json(200, { success: true, data: summary }));
    wrap(<RevenueAnalyticsPage />);
    const tabs = screen.getAllByRole("tab").map((t) => t.textContent);
    expect(tabs).toEqual(["Revenue Trend", "By Plan", "By Coach", "By Business Type", "New vs Renewal", "Refund Impact"]);
    expect(screen.queryByText(/Acquisition/)).toBeNull();
  });

  it("By Coach: enrollments and revenue per coach, ranked by revenue or by enrollments, unassigned shown apart", async () => {
    stubFetch(() => json(200, { success: true, data: summary }));
    wrap(<RevenueAnalyticsPage />);
    fireEvent.click(screen.getByText("By Coach"));
    expect(await screen.findByText("₹1,20,000")).toBeTruthy();
    expect(screen.getByText(/20 enrollments · 14 clients/)).toBeTruthy();
    expect(screen.getByText(/10 paid enrollments \(₹10,769\) have\s+no coach on record/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Most enrollments" }));
    expect(screen.getByText("20 enrollments")).toBeTruthy();
  });
});

describe("Finance Overview KPI cards", () => {
  it("show the server's real figures, with honest empty comparisons", async () => {
    stubFetch(() => json(200, { success: true, data: summary }));
    wrap(<FinanceOverviewPage />);
    expect(await screen.findByText("₹38,33,305")).toBeTruthy();
    expect(screen.getByText("695")).toBeTruthy();
    expect(screen.getByText("100.0% success rate")).toBeTruthy();
    expect(screen.getByText("No refunds recorded")).toBeTruthy();
    expect(screen.getByText("₹5,516")).toBeTruthy();
    expect(screen.queryByText(/-100.0%/)).toBeNull();
  });
});
