/** Date labels and axis steps for the Active Users chart. */
import { formatCalendarDay } from "../../utils/format";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Dec 23" from yyyy-mm-dd - read as a calendar date, never shifted by the browser's timezone. */
export const shortDate = (date: string) => {
  const [, m, d] = date.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
};
/** "Wed, 23/12/2026" for the tooltip: the portal's DD/MM/YYYY, never shifted by timezone. */
export const longDate = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${formatCalendarDay(date)}`;
};

/** A y axis of four round steps (e.g. 0-8K by 2K) with some headroom above the highest point. */
export function yTicks(max: number): number[] {
  const raw = Math.max(1, (max * 1.1) / 4);
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((f) => f * magnitude).find((v) => v >= raw)!;
  return [0, 1, 2, 3, 4].map((i) => Math.round(i * step));
}
