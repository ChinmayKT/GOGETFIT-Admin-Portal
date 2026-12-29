import { ADMIN_TIMEZONE } from "../../utils/format";

/** Three-letter months, fixed: some engines spell September "Sept" in en-GB. */
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "29 Dec 2026, 03:40 PM" in IST, as the design shows. */
export function istStamp(iso: string | null): string {
  if (!iso) return "—";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: ADMIN_TIMEZONE, day: "2-digit", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value]),
  );
  return `${parts.day} ${MONTHS[Number(parts.month) - 1]} ${parts.year}, ${parts.hour}:${parts.minute} ${String(parts.dayPeriod).toUpperCase()}`;
}
