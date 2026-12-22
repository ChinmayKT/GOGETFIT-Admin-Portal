/**
 * GET /api/admin/app-analytics - app engagement, computed by the backend from
 * one activity record per user per IST day (written as the app's own signed-in
 * requests arrive; the Admin Portal is never counted). Counts only: no user
 * is listed.
 */

export type ActiveMetric = "dau" | "wau" | "mau";

/** One day's distinct active users for the metric's window ending that day. */
export interface ActiveUsersPoint {
  /** yyyy-mm-dd, IST business day. */
  date: string;
  activeUsers: number;
}

export interface AppAnalytics {
  timezone: string;
  /** yyyy-mm-dd, IST. */
  today: string;
  /** Distinct users active today (IST). */
  dau: number;
  /** Distinct users active in the 7 days ending today. */
  wau: number;
  /** Distinct users active in the 30 days ending today. */
  mau: number;
  /** Every registered account - not derived from activity. */
  registeredUsers: number;
  /**
   * Distinct users active on each platform in the 30 days ending today. A
   * user active on both counts in each; one whose app never named its
   * platform (older versions) counts in neither.
   */
  platform: { android: number; ios: number };
  /** Oldest first, each ending at its point's date: DAU 1 point (today), WAU 7, MAU 30. */
  series: Record<ActiveMetric, ActiveUsersPoint[]>;
}
