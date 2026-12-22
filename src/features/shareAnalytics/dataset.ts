/**
 * The share events every Share Analytics screen reads, as loaded from
 * GET /admin/share-analytics. The page calls setShareDataset once the request
 * succeeds; the aggregation helpers read these live bindings.
 */
import type { ShareAnalyticsDataset, ShareContent, ShareEvent, ShareUser } from "../../types/shareAnalytics";
import { resolveMediaUrl } from "../../api/media";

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

/** Every share tap, oldest first. */
export let SHARE_EVENTS: ShareEvent[] = [];
export let SHARE_CONTENT_BY_ID = new Map<string, ShareContent>();
export let SHARE_USER_BY_ID = new Map<string, ShareUser>();
/** "Today" for the date filters: the server's IST business day. */
export let SHARE_LAST_DAY = dateToDay(new Date().toISOString().slice(0, 10));
/** The first day the date pickers offer: the oldest event, or today. */
export let SHARE_FIRST_DAY = SHARE_LAST_DAY;
export let SHARE_UPDATED_AT = new Date().toISOString();

export function setShareDataset(data: ShareAnalyticsDataset) {
  SHARE_EVENTS = data.events.map(({ date, ...e }) => ({ ...e, day: dateToDay(date) })).sort((a, b) => a.day - b.day || a.at.localeCompare(b.at));
  SHARE_CONTENT_BY_ID = new Map(data.contents.map((c) => [c.id, c]));
  SHARE_USER_BY_ID = new Map(data.users.map((u) => [u.id, u]));
  SHARE_LAST_DAY = dateToDay(data.today);
  SHARE_FIRST_DAY = Math.min(SHARE_EVENTS[0]?.day ?? SHARE_LAST_DAY, SHARE_LAST_DAY);
  SHARE_UPDATED_AT = data.updatedAt;
}

/** A user's avatar URL as the portal loads it, or undefined (Avatar shows initials). */
export function userPicture(userId: string): string | undefined {
  return resolveMediaUrl(SHARE_USER_BY_ID.get(userId)?.profilePicture) ?? undefined;
}
