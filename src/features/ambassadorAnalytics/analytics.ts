/**
 * Brand Ambassador Analytics: date ranges in the business timezone, chart
 * buckets over the API's daily rows, ranking and labels. Every figure comes
 * from GET /admin/ambassador-analytics; nothing here invents data.
 */
import type { AmbassadorAnalyticsQuery, AmbassadorAnalyticsRow, AmbassadorFilters, EnrollmentStatus } from "../../types/ambassadorAnalytics";
import type { ShareDatePreset } from "../../types/shareAnalytics";
import { ADMIN_TIMEZONE, businessToday, formatCalendarDay } from "../../utils/format";

/** The backend's business timezone (env.businessTimezone default): the portal's display zone. */
export const BUSINESS_TIMEZONE = ADMIN_TIMEZONE;

export interface DayRange {
  from: string;
  to: string;
}

const DAY_MS = 86_400_000;
const toUtc = (day: string) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (day: string, n: number) => fromUtc(toUtc(day) + n * DAY_MS);
export const rangeLength = (r: DayRange) => Math.round((toUtc(r.to) - toUtc(r.from)) / DAY_MS) + 1;

/** Today as yyyy-mm-dd in the business timezone (shared with the rest of the portal). */
export { businessToday };

export const DATE_PRESETS: { key: ShareDatePreset; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "last7", label: "Last 7 days" },
  { key: "last30", label: "Last 30 days" },
  { key: "last90", label: "Last 90 days" },
  { key: "thisMonth", label: "This month" },
  { key: "lastMonth", label: "Last month" },
  { key: "custom", label: "Custom range" },
];

export const DEFAULT_AMBASSADOR_FILTERS: AmbassadorFilters = {
  preset: "last30",
  customFrom: "",
  customTo: "",
  ambassadorId: "all",
  couponCode: "all",
  planId: "all",
  enrollmentStatus: "all",
  paymentStatus: "all",
};

export function resolveRange(f: Pick<AmbassadorFilters, "preset" | "customFrom" | "customTo">, today = businessToday()): DayRange {
  const monthStart = `${today.slice(0, 7)}-01`;
  switch (f.preset) {
    case "today":
      return { from: today, to: today };
    case "yesterday":
      return { from: addDays(today, -1), to: addDays(today, -1) };
    case "last7":
      return { from: addDays(today, -6), to: today };
    case "last90":
      return { from: addDays(today, -89), to: today };
    case "thisMonth":
      return { from: monthStart, to: today };
    case "lastMonth": {
      const to = addDays(monthStart, -1);
      return { from: `${to.slice(0, 7)}-01`, to };
    }
    case "custom": {
      const from = f.customFrom || addDays(today, -29);
      const to = f.customTo || today;
      return from <= to ? { from, to } : { from: to, to: from };
    }
    default:
      return { from: addDays(today, -29), to: today };
  }
}

/** The same number of days immediately before [r]. */
export const previousRange = (r: DayRange): DayRange => ({ from: addDays(r.from, -rangeLength(r)), to: addDays(r.from, -1) });

export const comparisonLabel = (r: DayRange) => `vs previous ${rangeLength(r)} ${rangeLength(r) === 1 ? "day" : "days"}`;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const shortDate = (day: string) => `${MONTHS[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8, 10))}`;
/** A period as full DD/MM/YYYY dates (the portal's date format); chart ticks keep shortDate. */
export const rangeLabel = (r: DayRange) => (r.from === r.to ? formatCalendarDay(r.from) : `${formatCalendarDay(r.from)} – ${formatCalendarDay(r.to)}`);

/** The API query for [f] over [range]. */
export const toQuery = (f: AmbassadorFilters, range: DayRange): AmbassadorAnalyticsQuery => ({
  from: range.from,
  to: range.to,
  ambassadorId: f.ambassadorId === "all" ? undefined : f.ambassadorId,
  couponCode: f.couponCode === "all" ? undefined : f.couponCode,
  planId: f.planId === "all" ? undefined : f.planId,
  enrollmentStatus: f.enrollmentStatus === "all" ? undefined : f.enrollmentStatus,
  paymentStatus: f.paymentStatus === "all" ? undefined : f.paymentStatus,
});

// ─── chart buckets ───────────────────────────────────────────────────────────

export type Granularity = "day" | "week" | "month";
export const autoGranularity = (r: DayRange): Granularity => (rangeLength(r) <= 45 ? "day" : rangeLength(r) <= 200 ? "week" : "month");

export const TREND_KEYS = ["couponUses", "enrollments", "paidEnrollments", "pendingEnrollments", "cancelledEnrollments", "revenue", "discountGranted"] as const;
export const SHARE_KEYS = ["clicks", "shared"] as const;

/**
 * Daily rows summed into [granularity] buckets covering every day of [range]
 * (days without a row are zero). Weeks start on the range's first day.
 */
export function bucketSeries<K extends string>(daily: ({ day: string } & Record<K, number>)[], keys: readonly K[], range: DayRange, granularity: Granularity): ({ label: string } & Record<K, number>)[] {
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const out: ({ label: string } & Record<K, number>)[] = [];
  const keyOf = (day: string, i: number) => (granularity === "day" ? day : granularity === "week" ? String(Math.floor(i / 7)) : day.slice(0, 7));
  const labelOf = (day: string) => (granularity === "month" ? `${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(2, 4)}` : shortDate(day));
  let lastKey: string | null = null;
  for (let i = 0; i < rangeLength(range); i++) {
    const day = addDays(range.from, i);
    const key = keyOf(day, i);
    if (key !== lastKey) {
      out.push({ label: labelOf(day), ...(Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>) });
      lastKey = key;
    }
    const d = byDay.get(day);
    if (d) for (const k of keys) (out[out.length - 1] as Record<K, number>)[k] += d[k];
  }
  return out;
}

// ─── ranking ─────────────────────────────────────────────────────────────────

export type RankBy = "enrollments" | "revenue" | "couponUses";
export const RANK_OPTIONS: { key: RankBy | "shared"; label: string }[] = [
  { key: "enrollments", label: "Highest Enrollments" },
  { key: "revenue", label: "Highest Revenue" },
  { key: "couponUses", label: "Highest Coupon Usage" },
  { key: "shared", label: "Most Successfully Shared (not tracked yet)" },
];

export const ambassadorLabel = (r: { name: string | null; couponCode: string }) => r.name ?? r.couponCode;

/** By the chosen count, then enrollments, revenue, name. Never by a rate alone. */
export function rankRows(rows: AmbassadorAnalyticsRow[], by: RankBy): AmbassadorAnalyticsRow[] {
  return [...rows].sort((a, b) => b[by] - a[by] || b.enrollments - a.enrollments || b.revenue - a.revenue || ambassadorLabel(a).localeCompare(ambassadorLabel(b)));
}

// ─── labels and formats ──────────────────────────────────────────────────────

export const ENROLLMENT_STATUSES: { key: EnrollmentStatus; label: string }[] = [
  { key: "active", label: "Active" },
  { key: "notStarted", label: "Not started" },
  { key: "stopped", label: "Stopped" },
  { key: "cancelled", label: "Cancelled" },
];
export const ENROLLMENT_STATUS_LABEL = Object.fromEntries(ENROLLMENT_STATUSES.map((s) => [s.key, s.label])) as Record<EnrollmentStatus, string>;
export const PAYMENT_STATUSES: { key: "Success" | "Pending"; label: string }[] = [
  { key: "Success", label: "Paid (Success)" },
  { key: "Pending", label: "Pending" },
];

export const NOT_TRACKED = "Not tracked yet";

export const AMB_KPI_INFO = {
  ambassadors: "Registered Brand Ambassadors, whatever their activity.",
  active: "Ambassadors whose coupon is Active on the Brand Ambassadors screen.",
  shares: "The app does not send share events for the Brand Ambassador card yet, so this is not measured. It is never estimated.",
  couponUses: "Orders bought with an ambassador's coupon in the period (one referral per order), whatever their status.",
  uniqueUsers: "Distinct customers who bought with an ambassador's coupon in the period.",
  enrollments: "Coupon uses whose enrollment is not cancelled (deleted).",
  revenue: "Actual paid amount of coupon-attributed enrollments with payment Success - the same rule as Finance revenue. Pending, failed and cancelled orders are excluded; no refund records exist.",
  shareRate: "Unique coupon users ÷ successfully shared actions × 100. A usage indicator only: a coupon user is never linked to a particular share. Needs share tracking.",
};

export const PLAN_COLORS = ["#ff6a00", "#9085e9", "#3987e5", "#4cc38a", "#e5a83b", "#b8b0a4"];

export const fmtINR = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
export const fmtINRCompact = (n: number) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(2)} L` : fmtINR(n));
export const fmtRate = (n: number | null) => (n === null ? "—" : `${n.toFixed(1)}%`);

/** Percent change; null without a previous figure. */
export const changePct = (now: number, before: number | undefined) => ({ value: before ? ((now - before) / before) * 100 : null });

export const STATUS_COLORS = { paid: "#4cc38a", pending: "#e5a83b", cancelled: "#e5484d", other: "#6f6a62" };
