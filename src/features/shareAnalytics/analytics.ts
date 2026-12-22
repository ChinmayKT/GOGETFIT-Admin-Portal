/**
 * Share Analytics aggregation: pure functions over share events.
 *
 * The screens never hold their own numbers: every KPI, chart, table and
 * insight is computed here from the same filtered events, so the figures on
 * one tab always agree with the others. The events are the loaded dataset
 * (./dataset.ts).
 */
import { SHARE_CONTENT_BY_ID, SHARE_EVENTS, SHARE_LAST_DAY, SHARE_USER_BY_ID, dateToDay, dayToDate } from "./dataset";
import type {
  DayRange,
  ShareContentType,
  ShareDatePreset,
  ShareDestination,
  ShareEvent,
  ShareFilters,
  ShareFunnel,
  SharePlatform,
  ShareUserType,
} from "../../types/shareAnalytics";

// ---------------------------------------------------------------------------
// Labels
// ---------------------------------------------------------------------------

export const CONTENT_TYPES: { key: ShareContentType; label: string; short: string }[] = [
  { key: "feed", label: "GOGETFEED Posts", short: "GOGETFEED" },
  { key: "talks", label: "Talks Videos", short: "Talks" },
  { key: "bodyReport", label: "Body Reports", short: "Body Reports" },
  { key: "visualStats", label: "Visual Stats / Transformations", short: "Visual Stats" },
  { key: "ambassador", label: "Brand Ambassador Invites", short: "Ambassador" },
  { key: "coachCard", label: "Coach Promo Cards", short: "Coach Cards" },
  { key: "calculator", label: "Calculators", short: "Calculators" },
];
export const CONTENT_TYPE_LABEL = Object.fromEntries(CONTENT_TYPES.map((t) => [t.key, t.label])) as Record<ShareContentType, string>;
export const CONTENT_TYPE_SHORT = Object.fromEntries(CONTENT_TYPES.map((t) => [t.key, t.short])) as Record<ShareContentType, string>;

export const DESTINATIONS: { key: ShareDestination; label: string }[] = [
  { key: "whatsapp", label: "WhatsApp" },
  { key: "instagram", label: "Instagram" },
  { key: "facebook", label: "Facebook" },
  { key: "copy", label: "Copy" },
  { key: "other", label: "Other Apps" },
];
export const DESTINATION_LABEL = Object.fromEntries(DESTINATIONS.map((d) => [d.key, d.label])) as Record<ShareDestination, string>;

export const PLATFORMS: { key: SharePlatform; label: string }[] = [
  { key: "android", label: "Android" },
  { key: "ios", label: "iOS" },
];
export const PLATFORM_LABEL: Record<SharePlatform, string> = { android: "Android", ios: "iOS" };

export const USER_TYPES: { key: ShareUserType; label: string }[] = [
  { key: "client", label: "Clients (Plan Purchased)" },
  { key: "user", label: "Users (Logged In)" },
];
export const USER_TYPE_LABEL: Record<ShareUserType, string> = { user: "Users (Logged In)", client: "Clients (Plan Purchased)" };
export const USER_TYPE_SHORT: Record<ShareUserType, string> = { user: "User", client: "Client" };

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

/** Last 30 days; the custom range starts on the same span. Call after the dataset loads. */
export const defaultFilters = (): ShareFilters => ({
  preset: "last30",
  customFrom: dayToDate(SHARE_LAST_DAY - 29),
  customTo: dayToDate(SHARE_LAST_DAY),
  contentType: "all",
  platform: "all",
});

// ---------------------------------------------------------------------------
// Date ranges
// ---------------------------------------------------------------------------

export function resolveRange(filters: ShareFilters, today = SHARE_LAST_DAY): DayRange {
  const todayDate = dayToDate(today);
  const monthStart = dateToDay(`${todayDate.slice(0, 7)}-01`);
  switch (filters.preset) {
    case "today":
      return { from: today, to: today };
    case "yesterday":
      return { from: today - 1, to: today - 1 };
    case "last7":
      return { from: today - 6, to: today };
    case "last90":
      return { from: today - 89, to: today };
    case "thisMonth":
      return { from: monthStart, to: today };
    case "lastMonth": {
      const prevStart = dateToDay(`${dayToDate(monthStart - 1).slice(0, 7)}-01`);
      return { from: prevStart, to: monthStart - 1 };
    }
    case "custom": {
      const a = dateToDay(filters.customFrom || todayDate);
      const b = dateToDay(filters.customTo || todayDate);
      return a <= b ? { from: a, to: b } : { from: b, to: a };
    }
    default:
      return { from: today - 29, to: today };
  }
}

export const rangeLength = (r: DayRange) => r.to - r.from + 1;

/** The same number of days immediately before [range]. */
export function previousRange(range: DayRange): DayRange {
  const n = rangeLength(range);
  return { from: range.from - n, to: range.from - 1 };
}

export function comparisonLabel(preset: ShareDatePreset, range: DayRange): string {
  if (preset === "today") return "vs yesterday";
  if (preset === "yesterday") return "vs the day before";
  const n = rangeLength(range);
  return `vs previous ${n} ${n === 1 ? "day" : "days"}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-12-22" -> "Dec 22". */
export const shortDate = (date: string) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8, 10))}`;
/** "2026-12" -> "Dec 26". */
export const monthLabel = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(2, 4)}`;

export function rangeLabel(range: DayRange): string {
  const a = dayToDate(range.from);
  const b = dayToDate(range.to);
  return a === b ? `${shortDate(a)} ${a.slice(0, 4)}` : `${shortDate(a)} – ${shortDate(b)} ${b.slice(0, 4)}`;
}

// ---------------------------------------------------------------------------
// Filtering
// ---------------------------------------------------------------------------

/** First event index on or after [day] (events are sorted by day). */
function lowerBound(events: ShareEvent[], day: number): number {
  let lo = 0;
  let hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid].day < day) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function eventsInRange(range: DayRange, filters: Pick<ShareFilters, "contentType" | "platform">, events = SHARE_EVENTS): ShareEvent[] {
  const slice = events.slice(lowerBound(events, range.from), lowerBound(events, range.to + 1));
  if (filters.contentType === "all" && filters.platform === "all") return slice;
  return slice.filter(
    (e) => (filters.contentType === "all" || e.contentType === filters.contentType) && (filters.platform === "all" || e.platform === filters.platform),
  );
}

// ---------------------------------------------------------------------------
// Funnel and deltas
// ---------------------------------------------------------------------------

export const pct = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);

/** An app was chosen in the share sheet. Copy (iOS) is a "shared" outcome but not an app choice. */
export const isAppSelected = (e: ShareEvent) => e.outcome === "shared" && e.destination !== "copy";

/**
 * clicks = every tap; opened = clicks - notOpened = cancelled + shared + copied.
 * App selection rate = shared / opened; cancellation rate = cancelled / opened.
 * Copies stay in opened (the sheet did open) but are neither selected nor cancelled.
 */
export function funnel(events: ShareEvent[]): ShareFunnel {
  let opened = 0;
  let cancelled = 0;
  let shared = 0;
  let copied = 0;
  for (const e of events) {
    if (e.outcome === "notOpened") continue;
    opened++;
    if (e.outcome === "cancelled") cancelled++;
    else if (isAppSelected(e)) shared++;
    else copied++;
  }
  return { clicks: events.length, opened, cancelled, shared, copied, completionRate: pct(shared, opened), cancellationRate: pct(cancelled, opened) };
}

export interface Delta {
  /** Percent change, or percentage points when [points]. null = no previous figure. */
  value: number | null;
  points?: boolean;
}

export const changePct = (current: number, previous: number): Delta => ({ value: previous > 0 ? ((current - previous) / previous) * 100 : null });
export const changePoints = (current: number, previous: number, hadPrevious: boolean): Delta => ({ value: hadPrevious ? current - previous : null, points: true });

export function uniqueSharers(events: ShareEvent[]): number {
  const ids = new Set<string>();
  for (const e of events) if (isAppSelected(e)) ids.add(e.userId);
  return ids.size;
}

export function countBy<K extends string>(events: ShareEvent[], key: (e: ShareEvent) => K | null): Map<K, number> {
  const out = new Map<K, number>();
  for (const e of events) {
    const k = key(e);
    if (k !== null) out.set(k, (out.get(k) ?? 0) + 1);
  }
  return out;
}

export function groupBy<K extends string>(events: ShareEvent[], key: (e: ShareEvent) => K): Map<K, ShareEvent[]> {
  const out = new Map<K, ShareEvent[]>();
  for (const e of events) {
    const k = key(e);
    const list = out.get(k);
    if (list) list.push(e);
    else out.set(k, [e]);
  }
  return out;
}

/** App selections only (Copy excluded): what every share KPI, ranking and trend counts. */
export const sharedOnly = (events: ShareEvent[]) => events.filter(isAppSelected);
/** Every "shared" outcome, Copy included: the Destination views, where Copy is its own category. */
export const destinationEvents = (events: ShareEvent[]) => events.filter((e) => e.outcome === "shared");

// ---------------------------------------------------------------------------
// Time buckets
// ---------------------------------------------------------------------------

export type Granularity = "day" | "week" | "month";

export interface Bucket {
  key: string;
  label: string;
  from: number;
  to: number;
}

export function autoGranularity(range: DayRange): Granularity {
  const n = rangeLength(range);
  if (n <= 45) return "day";
  if (n <= 200) return "week";
  return "month";
}

export function buckets(range: DayRange, granularity: Granularity): Bucket[] {
  const out: Bucket[] = [];
  if (granularity === "day") {
    for (let d = range.from; d <= range.to; d++) {
      const date = dayToDate(d);
      out.push({ key: date, label: shortDate(date), from: d, to: d });
    }
    return out;
  }
  if (granularity === "week") {
    for (let d = range.from; d <= range.to; d += 7) {
      const date = dayToDate(d);
      out.push({ key: date, label: shortDate(date), from: d, to: Math.min(d + 6, range.to) });
    }
    return out;
  }
  let d = range.from;
  while (d <= range.to) {
    const month = dayToDate(d).slice(0, 7);
    const [y, m] = month.split("-").map(Number);
    const next = dateToDay(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01`);
    out.push({ key: month, label: monthLabel(month), from: d, to: Math.min(next - 1, range.to) });
    d = next;
  }
  return out;
}

/** Events per bucket, in bucket order. */
export function splitByBucket<T extends { day: number }>(events: T[], list: Bucket[]): T[][] {
  const out = list.map(() => [] as T[]);
  let b = 0;
  for (const e of events) {
    while (b < list.length && e.day > list[b].to) b++;
    if (b >= list.length) break;
    if (e.day >= list[b].from) out[b].push(e);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Rows for tables and rankings
// ---------------------------------------------------------------------------

export interface ContentRow extends ShareFunnel {
  id: string;
  title: string;
  type: ShareContentType;
  typeLabel: string;
  uniqueSharers: number;
}

export function contentRows(events: ShareEvent[]): ContentRow[] {
  return [...groupBy(events, (e) => e.contentId)].map(([id, list]) => {
    const content = SHARE_CONTENT_BY_ID.get(id);
    const type = content?.type ?? list[0].contentType;
    return {
      id,
      title: content?.title || id,
      type,
      typeLabel: CONTENT_TYPE_LABEL[type],
      uniqueSharers: uniqueSharers(list),
      ...funnel(list),
    };
  });
}

export interface UserRow extends ShareFunnel {
  id: string;
  name: string;
  type: ShareUserType;
  typeLabel: string;
  topContentType: ShareContentType | null;
  lastSharedAt: string | null;
}

export function userRows(events: ShareEvent[]): UserRow[] {
  return [...groupBy(events, (e) => e.userId)].map(([id, list]) => {
    const user = SHARE_USER_BY_ID.get(id);
    const shared = sharedOnly(list);
    const byType = countBy(shared, (e) => e.contentType);
    const top = [...byType].sort((a, b) => b[1] - a[1])[0];
    const type = user?.type ?? list[0].userType;
    return {
      id,
      name: user?.name ?? id,
      type,
      typeLabel: USER_TYPE_SHORT[type],
      topContentType: top ? top[0] : null,
      lastSharedAt: shared.length ? shared[shared.length - 1].at : null,
      ...funnel(list),
    };
  });
}

export interface TypeRow extends ShareFunnel {
  type: ShareContentType;
  label: string;
  contentCount: number;
  uniqueSharers: number;
}

/** One row per content type with share taps, in the standard type order. */
export function typeRows(events: ShareEvent[]): TypeRow[] {
  const groups = groupBy(events, (e) => e.contentType);
  return CONTENT_TYPES.filter((t) => groups.has(t.key)).map((t) => {
    const list = groups.get(t.key)!;
    return {
      type: t.key,
      label: t.label,
      contentCount: new Set(sharedOnly(list).map((e) => e.contentId)).size,
      uniqueSharers: uniqueSharers(list),
      ...funnel(list),
    };
  });
}

// ---------------------------------------------------------------------------
// First-time vs repeat sharers
// ---------------------------------------------------------------------------

let firstShareDayCache: { events: ShareEvent[]; days: Map<string, number> } | null = null;

/** The day each member first shared anything, across the whole history. */
export function firstShareDay(): Map<string, number> {
  if (firstShareDayCache?.events === SHARE_EVENTS) return firstShareDayCache.days;
  const days = new Map<string, number>();
  for (const e of SHARE_EVENTS) if (isAppSelected(e) && !days.has(e.userId)) days.set(e.userId, e.day);
  firstShareDayCache = { events: SHARE_EVENTS, days };
  return days;
}

/** Sharers in [events] split by whether their first-ever share falls inside [range]. */
export function sharerSegments(events: ShareEvent[], range: DayRange): { repeat: number; firstTime: number } {
  const first = firstShareDay();
  const ids = new Set(sharedOnly(events).map((e) => e.userId));
  let firstTime = 0;
  for (const id of ids) if ((first.get(id) ?? range.from) >= range.from) firstTime++;
  return { repeat: ids.size - firstTime, firstTime };
}

export const ACTIVITY_BUCKETS = [
  { key: "high", label: "Highly active (≥ 10 app selections)", min: 10, max: Infinity },
  { key: "moderate", label: "Moderately active (3–9 app selections)", min: 3, max: 9 },
  { key: "low", label: "Low activity (1–2 app selections)", min: 1, max: 2 },
] as const;
export type ActivityKey = (typeof ACTIVITY_BUCKETS)[number]["key"];

export function activityOf(shares: number): ActivityKey | null {
  return ACTIVITY_BUCKETS.find((b) => shares >= b.min && shares <= b.max)?.key ?? null;
}

/** Definitions shown in the KPI tooltips. */
export const KPI_INFO = {
  clicks: "Every tap on a Share button, whether or not the share sheet opened.",
  opened: "Taps where the native share sheet appeared.",
  cancelled: "Share sheets that were dismissed without sharing.",
  shared: "Share sheets that reported an app. On Android this means an app was picked, not that anything was sent; on iOS the app's share step finished. Copy is not counted (iOS reports it separately; Android reports it as cancelled).",
  sharers: "Members with at least one app selected in the period.",
  completion: "App selected ÷ share sheet opened. Opened includes iOS copies, which count as neither selected nor cancelled.",
  destinations: "Every app or action picked in the share sheet, Copy included. Copy is shown here only; it is not counted as App Selected.",
  cancellation: "Share cancelled ÷ share sheet opened.",
  copied: "Content copied to the clipboard from the share sheet (reported on iOS only). Not counted as App Selected or Cancelled.",
};

/** Rank of each row by app selections (ties broken by clicks), independent of the table's sort. */
export function rankByShares<T extends { id: string; shared: number; clicks: number }>(rows: T[]): Map<string, number> {
  return new Map([...rows].sort((a, b) => b.shared - a.shared || b.clicks - a.clicks).map((r, i) => [r.id, i + 1]));
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

export const fmtNumber = (n: number) => new Intl.NumberFormat("en-IN").format(Math.round(n));
export const fmtPct = (n: number, digits = 1) => `${n.toFixed(digits)}%`;
export const fmtDecimal = (n: number, digits = 2) => n.toFixed(digits);

export function fmtDelta(delta: Delta): string {
  if (delta.value === null) return "—";
  const v = Math.abs(delta.value).toFixed(1);
  return `${delta.value >= 0 ? "+" : "−"}${v}${delta.points ? " pp" : "%"}`;
}
