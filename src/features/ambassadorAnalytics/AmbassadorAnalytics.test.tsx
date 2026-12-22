import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ToastProvider } from "../../components/feedback/ToastProvider";
import type { AmbassadorAnalytics, AmbassadorAnalyticsRow, CouponMetrics } from "../../types/ambassadorAnalytics";
import { getAmbassadorAnalytics } from "../../api/ambassadorAnalytics";
import { listReferralOrders } from "../../api/ambassadors";
import { toCsv } from "../../utils/csv";
import { AmbassadorAnalyticsPage } from "./AmbassadorAnalyticsPage";
import { addDays, bucketSeries, businessToday, previousRange, resolveRange, TREND_KEYS } from "./analytics";
import { buildAmbassadorExport } from "./exportCsv";
import type { AmbCtx } from "./context";

vi.mock("../../api/ambassadorAnalytics", () => ({ getAmbassadorAnalytics: vi.fn() }));
vi.mock("../../api/ambassadors", () => ({ listReferralOrders: vi.fn() }));

const metrics = (m: Partial<CouponMetrics> = {}): CouponMetrics => ({
  couponUses: 0,
  uniqueCouponUsers: 0,
  enrollments: 0,
  paidEnrollments: 0,
  pendingEnrollments: 0,
  cancelledEnrollments: 0,
  revenue: 0,
  discountGranted: 0,
  couponEnrollmentRate: null,
  paidEnrollmentRate: null,
  ...m,
});

const row = (id: string, name: string, code: string, m: Partial<CouponMetrics>): AmbassadorAnalyticsRow => ({
  id,
  name,
  couponCode: code,
  status: "Active",
  registeredAt: "2026-10-01T00:00:00.000Z",
  ...metrics(m),
});

const today = businessToday();
const fixture = (over: Partial<AmbassadorAnalytics> = {}): AmbassadorAnalytics => ({
  range: { from: addDays(today, -29), to: today, timezone: "Asia/Kolkata" },
  share: { tracked: false, reason: "not sent" },
  totals: {
    totalAmbassadors: 3,
    activeAmbassadors: 2,
    ambassadorsWithCouponUse: 2,
    ...metrics({ couponUses: 7, uniqueCouponUsers: 6, enrollments: 6, paidEnrollments: 5, pendingEnrollments: 1, cancelledEnrollments: 1, revenue: 47500, discountGranted: 2500, couponEnrollmentRate: 100, paidEnrollmentRate: 83.33 }),
  },
  ambassadors: [
    row("a1", "Chinmay K T", "GGF0001", { couponUses: 4, uniqueCouponUsers: 4, enrollments: 4, paidEnrollments: 3, revenue: 28500 }),
    { ...row("a2", "Asha Rao", "GGF0002", { couponUses: 3, uniqueCouponUsers: 2, enrollments: 2, paidEnrollments: 2, revenue: 38000 }), profilePicture: "https://cdn.example/uploads/a2.jpg" },
    row("a3", "Dev Patel", "GGF0003", {}),
  ],
  daily: [{ day: today, ...metrics({ couponUses: 7, enrollments: 6, paidEnrollments: 5, revenue: 47500 }) }],
  plans: [{ id: "p1", name: "12 WEEKS GOGETFIT PLAN", ...metrics({ couponUses: 7, enrollments: 6, paidEnrollments: 5, revenue: 47500 }) }],
  statusBreakdown: [
    { enrollmentStatus: "notStarted", paymentStatus: "Success", count: 5 },
    { enrollmentStatus: "notStarted", paymentStatus: "Pending", count: 1 },
    { enrollmentStatus: "cancelled", paymentStatus: "Success", count: 1 },
  ],
  planOptions: [{ id: "p1", name: "12 WEEKS GOGETFIT PLAN" }],
  ...over,
});

const api = vi.mocked(getAmbassadorAnalytics);
const history = vi.mocked(listReferralOrders);

const renderPage = (url = "/ambassador-analytics") =>
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/ambassador-analytics" element={<AmbassadorAnalyticsPage />} />
          <Route path="/content/share-analytics" element={<p>Share Analytics page</p>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );

const kpi = async (label: string) => within(await screen.findByTestId(`kpi-${label}`)).getByTestId("kpi-value").textContent;

beforeEach(() => {
  api.mockResolvedValue(fixture());
  history.mockResolvedValue({ rows: [], total: 0 });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Brand Ambassador Analytics helpers", () => {
  it("resolves presets in business days and the previous period of the same length", () => {
    expect(resolveRange({ preset: "last7", customFrom: "", customTo: "" }, "2026-12-22")).toEqual({ from: "2026-12-16", to: "2026-12-22" });
    expect(resolveRange({ preset: "lastMonth", customFrom: "", customTo: "" }, "2026-03-05")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(previousRange({ from: "2026-12-16", to: "2026-12-22" })).toEqual({ from: "2026-12-09", to: "2026-12-15" });
  });

  it("fills empty days with zero and sums days into weeks", () => {
    const range = { from: "2026-12-01", to: "2026-12-14" };
    const daily = [
      { day: "2026-12-02", ...metrics({ couponUses: 2, revenue: 100 }) },
      { day: "2026-12-09", ...metrics({ couponUses: 3, revenue: 50 }) },
    ];
    expect(bucketSeries(daily, TREND_KEYS, range, "day")).toHaveLength(14);
    const weeks = bucketSeries(daily, TREND_KEYS, range, "week");
    expect(weeks.map((w) => [w.couponUses, w.revenue])).toEqual([
      [2, 100],
      [3, 50],
    ]);
  });
});

describe("Brand Ambassador Analytics page", () => {
  it("shows the API's coupon KPIs, and share figures as not tracked - never zero", async () => {
    renderPage();
    expect(screen.getByLabelText("Loading brand ambassador analytics")).toBeTruthy();
    expect(await kpi("Total Coupon Uses")).toBe("7");
    expect(await kpi("Unique Coupon Users")).toBe("6");
    expect(await kpi("Coupon-Attributed Enrollments")).toBe("6");
    expect(await kpi("Coupon-Attributed Revenue")).toBe("₹47,500");
    expect(await kpi("Total Share Clicks")).toBe("Not tracked yet");
    expect(await kpi("Successfully Shared")).toBe("Not tracked yet");
    expect(await kpi("Share-to-Coupon Usage Rate")).toBe("Not tracked yet");
    expect(screen.getByRole("region", { name: "Coupon Usage Trend" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Revenue Trend" })).toBeTruthy();
    expect(screen.queryByText("Mock data")).toBeNull();

    // The period and the same-length period before it.
    const range = resolveRange({ preset: "last30", customFrom: "", customTo: "" });
    expect(api).toHaveBeenCalledWith(expect.objectContaining(range));
    expect(api).toHaveBeenCalledWith(expect.objectContaining(previousRange(range)));
  });

  it("fills the share KPIs and funnel once the API reports share tracking", async () => {
    api.mockResolvedValue(fixture({ share: { tracked: true, clicks: 120, shared: 80, byAmbassador: {}, daily: [] } }));
    renderPage();
    expect(await kpi("Total Share Clicks")).toBe("120");
    expect(await kpi("Successfully Shared")).toBe("80");
    expect(await kpi("Share-to-Coupon Usage Rate")).toBe("7.5%");
    const funnel = screen.getByRole("table", { name: "Share-to-enrollment funnel" });
    expect(within(funnel).queryByText("Not tracked yet")).toBeNull();
  });

  it("sends every filter to the API", async () => {
    renderPage();
    await screen.findByTestId("kpi-Total Coupon Uses");
    fireEvent.change(screen.getByLabelText("Coupon code"), { target: { value: "GGF0002" } });
    fireEvent.change(screen.getByLabelText("Plan"), { target: { value: "p1" } });
    fireEvent.change(screen.getByLabelText("Enrollment status"), { target: { value: "cancelled" } });
    fireEvent.change(screen.getByLabelText("Payment status"), { target: { value: "Success" } });
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith(expect.objectContaining({ couponCode: "GGF0002", planId: "p1", enrollmentStatus: "cancelled", paymentStatus: "Success" })),
    );
  });

  it("ranks by revenue, searches, and opens an ambassador with their coupon usage history", async () => {
    history.mockResolvedValue({
      rows: [
        {
          id: "r1",
          customerName: "Rahul Verma",
          couponCode: "GGF0002",
          planName: "12 WEEKS GOGETFIT PLAN",
          paymentStatus: "Success",
          enrollmentStatus: "notStarted",
          paidAmount: 9500,
          purchasedAt: `${today}T06:00:00.000Z`,
        } as never,
      ],
      total: 1,
    });
    renderPage("/ambassador-analytics?tab=ambassadors");
    await screen.findByRole("region", { name: "Top Brand Ambassadors" });
    fireEvent.change(screen.getByLabelText("Rank ambassadors by"), { target: { value: "revenue" } });
    expect(screen.getByLabelText("Top performer").closest("tr")!.textContent).toContain("Asha Rao");

    fireEvent.change(screen.getByPlaceholderText("Search ambassadors or coupon codes"), { target: { value: "GGF0002" } });
    const rows = screen.getAllByRole("button", { name: "View Details" });
    expect(rows).toHaveLength(1);
    expect(rows[0].closest("tr")!.textContent).toContain("GGF0002");
    fireEvent.click(rows[0]);

    const drawer = await screen.findByRole("dialog");
    expect(within(drawer).getByText("Ambassador ID a2")).toBeTruthy();
    const table = await within(drawer).findByRole("table", { name: "Coupon usage history" });
    expect(within(table).getByText("Rahul Verma")).toBeTruthy();
    expect(within(table).getByText("Not started")).toBeTruthy();
    expect(history).toHaveBeenCalledWith("a2", expect.objectContaining({ from: addDays(today, -29), to: today, page: 1 }));
  });

  it("shows an ambassador's profile picture in the ranking and drawer, initials otherwise", async () => {
    renderPage("/ambassador-analytics?tab=ambassadors");
    await screen.findByRole("region", { name: "Top Brand Ambassadors" });
    const pictures = screen.getAllByAltText("Asha Rao") as HTMLImageElement[];
    expect(pictures.length).toBeGreaterThan(0);
    for (const img of pictures) expect(img.getAttribute("src")).toMatch(/\/uploads\/a2\.jpg$/);
    expect(screen.queryAllByAltText("Dev Patel")).toHaveLength(0);

    fireEvent.change(screen.getByPlaceholderText("Search ambassadors or coupon codes"), { target: { value: "GGF0002" } });
    fireEvent.click(screen.getByRole("button", { name: "View Details" }));
    const drawer = await screen.findByRole("dialog");
    expect(within(drawer).getByAltText("Asha Rao").getAttribute("src")).toMatch(/\/uploads\/a2\.jpg$/);
  });

  it("shows an error with Retry when the API fails", async () => {
    api.mockRejectedValue(new Error("Network down"));
    renderPage();
    expect(await screen.findByText("Network down")).toBeTruthy();
    api.mockResolvedValue(fixture());
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await kpi("Total Coupon Uses")).toBe("7");
  });

  it("switches tabs and links back to Share Analytics", async () => {
    renderPage();
    await screen.findByTestId("kpi-Total Coupon Uses");
    fireEvent.click(screen.getByRole("tab", { name: "Plans & Status" }));
    expect(await screen.findByRole("region", { name: "Plans Bought with Ambassador Coupons" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Share Analytics" }));
    expect(await screen.findByText("Share Analytics page")).toBeTruthy();
  });

  it("exports every ambassador with share figures written as not tracked", () => {
    const data = fixture();
    const range = { from: data.range.from, to: data.range.to };
    const ctx = { filters: { preset: "last30", customFrom: "", customTo: "", ambassadorId: "all", couponCode: "all", planId: "all", enrollmentStatus: "all", paymentStatus: "all" }, range, data } as unknown as AmbCtx;
    const { header, rows, fileName } = buildAmbassadorExport(ctx);
    const csv = toCsv(header, rows);
    for (const a of data.ambassadors) expect(csv).toContain(a.couponCode);
    expect(csv).toContain('"Total share clicks","Not tracked yet"');
    expect(fileName).toBe(`brand-ambassador-analytics-${range.from}_${range.to}.csv`);
  });
});
