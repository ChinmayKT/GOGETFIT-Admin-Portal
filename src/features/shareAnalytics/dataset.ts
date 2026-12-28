/**
 * Day indexes and the loaded period's server-side figures. The page calls
 * setShareDataset once GET /admin/share-analytics succeeds; the date filters
 * read these live bindings.
 */
import type { ShareAnalyticsDataset, ShareCubeCell, ShareEvent } from "../../types/shareAnalytics";
import { resolveMediaUrl } from "../../api/media";
import { businessToday } from "../../utils/format";

const DAY_MS = 86_400_000;
// Day indexes count from here; only their order and spacing matter.
const START_MS = Date.UTC(2026, 0, 1);

export function dayToDate(day: number): string {
  return new Date(START_MS + day * DAY_MS).toISOString().slice(0, 10);
}

export function dateToDay(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - START_MS) / DAY_MS);
}

/** Server cube cells with day indexes, oldest first. */
export const toCells = (cube: ShareCubeCell[]): ShareEvent[] => cube.map(({ date, ...c }) => ({ ...c, day: dateToDay(date) })).sort((a, b) => a.day - b.day);

/** The loaded cube: the period, the one before it and the Trends months. */
export let SHARE_EVENTS: ShareEvent[] = [];
/** "Today" for the date filters: the server's IST business day. */
export let SHARE_LAST_DAY = dateToDay(businessToday());
/** The first day the date pickers offer: the oldest tap, or today. */
export let SHARE_FIRST_DAY = SHARE_LAST_DAY;
export let SHARE_UPDATED_AT = new Date().toISOString();

export function setShareDataset(data: ShareAnalyticsDataset) {
  SHARE_EVENTS = toCells(data.cube);
  SHARE_LAST_DAY = dateToDay(data.today);
  SHARE_FIRST_DAY = Math.min(data.firstDay ? dateToDay(data.firstDay) : SHARE_LAST_DAY, SHARE_LAST_DAY);
  SHARE_UPDATED_AT = data.updatedAt;
}

/** Longest period one request may cover (SHARE_MAX_RANGE_DAYS on the server). */
export const SHARE_MAX_RANGE_DAYS = 1100;

/** An avatar URL as the portal loads it, or undefined (Avatar shows initials). */
export function picture(src: string | null | undefined): string | undefined {
  return resolveMediaUrl(src) ?? undefined;
}
