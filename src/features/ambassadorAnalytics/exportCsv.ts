/**
 * CSV export for Brand Ambassador Analytics: the filters, the headline
 * figures, the plans and one row per ambassador - the same API response the
 * screen shows. Share figures are written as "Not tracked yet", never 0.
 */
import { DATE_PRESETS, ENROLLMENT_STATUS_LABEL, NOT_TRACKED, fmtRate, rankRows } from "./analytics";
import type { AmbCtx } from "./context";
import { formatCalendarDay, formatDateTime } from "../../utils/format";

type Cell = string | number | null;

export function buildAmbassadorExport(ctx: AmbCtx): { fileName: string; header: string[]; rows: Cell[][] } {
  const { filters: f, data } = ctx;
  const t = data.totals;
  const share = data.share;
  const ambassador = f.ambassadorId === "all" ? "All ambassadors" : (data.ambassadors.find((a) => a.id === f.ambassadorId)?.name ?? f.ambassadorId);
  const plan = f.planId === "all" ? "All plans" : (data.planOptions.find((p) => p.id === f.planId)?.name ?? f.planId);
  const rows: Cell[][] = [
    ["Period", `${DATE_PRESETS.find((p) => p.key === f.preset)?.label} (${formatCalendarDay(ctx.range.from)} – ${formatCalendarDay(ctx.range.to)}, ${data.range.timezone})`],
    ["Ambassador", ambassador],
    ["Coupon code", f.couponCode === "all" ? "All codes" : f.couponCode],
    ["Plan", plan],
    ["Enrollment status", f.enrollmentStatus === "all" ? "All" : ENROLLMENT_STATUS_LABEL[f.enrollmentStatus]],
    ["Payment status", f.paymentStatus === "all" ? "All" : f.paymentStatus],
    [],
    ["Metric", "Value"],
    ["Total brand ambassadors", t.totalAmbassadors],
    ["Active brand ambassadors", t.activeAmbassadors],
    ["Total share clicks", share.tracked ? (share.clicks ?? 0) : NOT_TRACKED],
    ["Successfully shared", share.tracked ? (share.shared ?? 0) : NOT_TRACKED],
    ["Total coupon uses", t.couponUses],
    ["Unique coupon users", t.uniqueCouponUsers],
    ["Coupon-attributed enrollments", t.enrollments],
    ["Paid enrollments", t.paidEnrollments],
    ["Pending enrollments", t.pendingEnrollments],
    ["Cancelled enrollments", t.cancelledEnrollments],
    ["Coupon-attributed revenue (INR, paid only)", t.revenue],
    ["Discount granted (INR)", t.discountGranted],
    ["Coupon enrollment rate", fmtRate(t.couponEnrollmentRate)],
    ["Paid enrollment rate", fmtRate(t.paidEnrollmentRate)],
    [],
    ["Plan", "Coupon uses", "Enrollments", "Paid", "Revenue (INR)", "Discount (INR)"],
    ...data.plans.map((p): Cell[] => [p.name, p.couponUses, p.enrollments, p.paidEnrollments, p.revenue, p.discountGranted]),
    [],
    ["Rank", "Ambassador", "Ambassador ID", "Coupon code", "Status", "Share clicks", "Successfully shared", "Coupon uses", "Unique coupon users", "Enrollments", "Paid", "Pending", "Cancelled", "Revenue (INR)", "Discount (INR)"],
  ];
  rankRows(data.ambassadors, "enrollments").forEach((r, i) => {
    const s = share.tracked ? share.byAmbassador?.[r.id] : undefined;
    rows.push([i + 1, r.name, r.id, r.couponCode, r.status, s?.clicks ?? NOT_TRACKED, s?.shared ?? NOT_TRACKED, r.couponUses, r.uniqueCouponUsers, r.enrollments, r.paidEnrollments, r.pendingEnrollments, r.cancelledEnrollments, r.revenue, r.discountGranted]);
  });
  return { fileName: `brand-ambassador-analytics-${ctx.range.from}_${ctx.range.to}.csv`, header: ["Brand Ambassador Analytics", `Generated ${formatDateTime(new Date().toISOString(), { zone: true })}`], rows };
}
