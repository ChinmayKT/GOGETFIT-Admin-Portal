/**
 * The portal's display timezone. Every administrative date and time is shown
 * in India time, whatever timezone the admin's browser is in: plan days are
 * stored as IST-midnight instants (2023-10-08T18:30:00.000Z = 8 Oct in India)
 * and would show a day early in a browser west of India otherwise.
 * See docs/timezone.md in the backend repo.
 */
export const ADMIN_TIMEZONE = "Asia/Kolkata";
/** Short label for ADMIN_TIMEZONE, for date-times, exports and "updated" stamps. */
export const ADMIN_TIMEZONE_LABEL = "IST";

const CALENDAR_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

const toDate = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
};

const PARTS_CACHE = new Map<string, Intl.DateTimeFormat>();
const partsFormatter = (timeZone: string) => {
  let f = PARTS_CACHE.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    PARTS_CACHE.set(timeZone, f);
  }
  return f;
};

/** The calendar fields of [date] as read on a wall clock in [timeZone]. */
function zonedParts(date: Date, timeZone: string) {
  const get = (type: Intl.DateTimeFormatPartTypes) => partsFormatter(timeZone).formatToParts(date).find((p) => p.type === type)?.value ?? "";
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute") };
}

/**
 * [iso] as DD/MM/YYYY (or DD/MM/YYYY, HH:mm with [time]) on the wall clock of
 * the IANA zone [timeZone] - e.g. a member's own zone. "—" when missing.
 */
export function formatInZone(iso: string | null | undefined, timeZone: string, options: { time?: boolean } = {}): string {
  const date = toDate(iso);
  if (!date) return "—";
  const p = zonedParts(date, timeZone);
  const day = `${p.day}/${p.month}/${p.year}`;
  return options.time ? `${day}, ${p.hour}:${p.minute}` : day;
}

/**
 * THE date format of the portal: DD/MM/YYYY, everywhere a date is shown, read
 * in India time (ADMIN_TIMEZONE) whatever the browser's timezone.
 *
 * A bare yyyy-mm-dd is already a calendar day and is shown as is. Pass
 * `timeZone: "UTC"` only for values stored as a calendar day at UTC midnight
 * (coupon validity).
 */
export function formatDate(iso: string | null | undefined, options: { timeZone?: string } = {}): string {
  const day = CALENDAR_DAY.exec(iso ?? "");
  if (day) return `${day[3]}/${day[2]}/${day[1]}`;
  return formatInZone(iso, options.timeZone ?? ADMIN_TIMEZONE);
}

/**
 * DD/MM/YYYY, HH:mm (24-hour) in India time. `zone: true` appends " IST" where
 * a bare time would be ambiguous (audit trails, "updated" stamps, exports).
 */
export function formatDateTime(iso: string | null | undefined, options: { zone?: boolean } = {}): string {
  const text = formatInZone(iso, ADMIN_TIMEZONE, { time: true });
  return options.zone && text !== "—" ? `${text} ${ADMIN_TIMEZONE_LABEL}` : text;
}

/** A calendar day typed as yyyy-mm-dd (a date input's value) as DD/MM/YYYY, never shifted by timezone. */
export function formatCalendarDay(day: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "—";
}

/** The India-time calendar day of an instant as yyyy-mm-dd ("" when missing). A bare yyyy-mm-dd is returned as is. */
export function adminDay(iso: string | null | undefined): string {
  if (CALENDAR_DAY.test(iso ?? "")) return iso as string;
  const date = toDate(iso);
  if (!date) return "";
  const p = zonedParts(date, ADMIN_TIMEZONE);
  return `${p.year}-${p.month}-${p.day}`;
}

/** IST has no daylight saving: always UTC+05:30. */
const ADMIN_UTC_OFFSET = "+05:30";

/** An instant as a datetime-local input value (yyyy-mm-ddTHH:mm) on the India-time wall clock ("" when missing). */
export function toAdminDateTimeInput(iso: string | null | undefined): string {
  const date = toDate(iso);
  if (!date) return "";
  const p = zonedParts(date, ADMIN_TIMEZONE);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** A datetime-local input value read as India time, as an ISO instant (null when not a valid value). */
export function fromAdminDateTimeInput(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00${ADMIN_UTC_OFFSET}`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Today as yyyy-mm-dd in India time: the backend's business day. Defaults for date inputs. */
export const businessToday = (now: Date = new Date()) => adminDay(now.toISOString());

/**
 * A plan / enrollment day as DD/MM/YYYY. Prefers the backend's yyyy-mm-dd day
 * field (e.g. `startDay`) when it is sent, else reads the instant (stored at
 * IST midnight) in India time. Accepts either as the first argument too.
 */
export function formatPlanDay(dayOrInstant: string | null | undefined, instant?: string | null): string {
  const value = dayOrInstant || instant;
  return value ? formatDate(value) : "—";
}

export function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diffMs / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

export function formatCurrencyINR(value: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
}

export function formatCompactNumber(value: number): string {
  return new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export function age(dob: string): number {
  return new Date().getFullYear() - new Date(dob).getFullYear();
}

/**
 * A member's phone as people read it: the stored international format
 * ("+44 7400 123456"), else "+" and the login digits. Never re-derives a
 * country the record does not have.
 */
export function formatUserPhone(phone: { normalized: string | null; formatted?: string | null }): string {
  if (phone.formatted) return phone.formatted;
  return phone.normalized ? `+${phone.normalized}` : "—";
}
