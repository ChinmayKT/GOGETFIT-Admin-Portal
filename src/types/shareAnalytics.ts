/**
 * Share Analytics shapes: the GET /admin/share-analytics responses, the
 * aggregation helpers and the screens. The mock generator and fake server
 * (src/mock/shareAnalytics) only feed the tests.
 */

export type ShareContentType =
  | "feed"
  | "talks"
  | "bodyReport"
  | "visualStats"
  | "ambassador"
  | "coachCard"
  | "calculator";

export type SharePlatform = "android" | "ios";

export type ShareDestination = "whatsapp" | "instagram" | "facebook" | "copy" | "other";

/** "user" = logged in, no plan purchased. "client" = has purchased a GoGetFit plan. */
export type ShareUserType = "user" | "client";

/**
 * How one tap on a share button ended:
 * - notOpened: the tap happened but the share sheet never opened (e.g. the card failed to render)
 * - cancelled: the sheet opened and was dismissed
 * - shared ("App selected" on screen): the sheet reported an app. On Android
 *   that means an app was picked, not that anything was sent; on iOS the
 *   app's own share step finished. Android "Copy" reports as cancelled.
 */
export type ShareOutcome = "notOpened" | "cancelled" | "shared";

export interface ShareUser {
  id: string;
  name: string;
  /** The user's own avatar URL (User.profile.profilePicture), or null. */
  profilePicture?: string | null;
  type: ShareUserType;
  platform: SharePlatform;
  /** ISO date the account was created. */
  joinedAt: string;
  /** yyyy-mm-dd of the user's first-ever app selection (may predate the loaded window), or null. */
  firstSharedDate?: string | null;
}

export interface ShareContent {
  id: string;
  title: string;
  type: ShareContentType;
}

/** One recorded share-button tap. Only the test fake server (src/mock/shareAnalytics) holds taps; the portal never does. */
export interface ShareTap {
  id: string;
  /** Day index (see dateToDay in features/shareAnalytics/dataset.ts). */
  day: number;
  /** ISO timestamp of the tap. */
  at: string;
  userId: string;
  contentId: string;
  contentType: ShareContentType;
  platform: SharePlatform;
  userType: ShareUserType;
  outcome: ShareOutcome;
  /** Only for outcome "shared". */
  destination: ShareDestination | null;
}

/**
 * One cube cell: [n] taps on one day that share these attributes. The server
 * aggregates the taps; every KPI and chart sums cells, so a period's figures
 * never need the taps themselves.
 */
export interface ShareEvent {
  /** Day index (see dateToDay in features/shareAnalytics/dataset.ts). */
  day: number;
  contentType: ShareContentType;
  platform: SharePlatform;
  userType: ShareUserType;
  outcome: ShareOutcome;
  /** Only for outcome "shared". */
  destination: ShareDestination | null;
  n: number;
}

/** A cube cell as the server sends it (yyyy-mm-dd business day). */
export type ShareCubeCell = Omit<ShareEvent, "day"> & { date: string };

/** A ranked member (GET /admin/share-analytics/users). [rank] = by app selections, whatever the sort. */
export interface ShareUserRow extends ShareFunnel {
  id: string;
  name: string;
  profilePicture: string | null;
  type: ShareUserType;
  typeLabel: string;
  topContentType: ShareContentType | null;
  lastSharedAt: string | null;
  rank: number;
}

/** A ranked content item (GET /admin/share-analytics/contents); id is "type:contentId". */
export interface ShareContentRow extends ShareFunnel {
  id: string;
  title: string;
  type: ShareContentType;
  typeLabel: string;
  uniqueSharers: number;
  rank: number;
}

export type ShareActivityKey = "high" | "moderate" | "low";

/** Distinct-member figures the server counts over the period's app selections. */
export interface ShareCurrentFigures {
  sharers: number;
  uniqueContent: number;
  contentByType: Partial<Record<ShareContentType, number>>;
  sharersByUserType: Partial<Record<ShareUserType, number>>;
  /** Unique sharers per chart bucket: day yyyy-mm-dd, week = its first day, month yyyy-mm. */
  sharersByBucket: { key: string; n: number }[];
  segments: { repeat: number; firstTime: number };
  activity: Record<ShareActivityKey, { users: number; shared: number }>;
  typeStats: { type: ShareContentType; sharers: number; shares: number; top: { id: string; name: string; profilePicture: string | null; shares: number } | null }[];
  /** The first 10 of the rankings (members / content with an app selection). */
  topUsers: ShareUserRow[];
  topContent: ShareContentRow[];
}

/** The period, filters and paging the server-side lists and details take. */
export interface ShareQuery {
  from: string;
  to: string;
  contentType?: ShareContentType;
  platform?: SharePlatform;
}

/** GET /admin/share-analytics: the headline figures for a period. Dates are IST business days. */
export interface ShareAnalyticsDataset {
  updatedAt: string;
  /** yyyy-mm-dd, IST: "today" for the date filters. */
  today: string;
  /** The oldest tap ever recorded, or null when there is none. */
  firstDay: string | null;
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
  /** The cube covers cubeFrom..to: the period, the one before it and the Trends months. */
  cubeFrom: string;
  granularity: "day" | "week" | "month";
  cube: ShareCubeCell[];
  current: ShareCurrentFigures;
  previous: { sharers: number; uniqueContent: number };
}

export interface ShareHistoryItem {
  id: string;
  at: string;
  contentId: string;
  title: string;
  contentType: ShareContentType;
  platform: SharePlatform;
  outcome: ShareOutcome;
  destination: ShareDestination | null;
}

/** GET /admin/share-analytics/contents/:id */
export interface ShareContentDetail {
  content: { id: string; type: ShareContentType; title: string | null };
  uniqueSharers: number;
  cube: ShareCubeCell[];
  topSharers: ShareUserRow[];
}

/** GET /admin/share-analytics/users/:id (history 25 per page, newest first). */
export interface ShareUserDetail {
  user: { id: string; name: string; profilePicture: string | null; type: ShareUserType; platform: SharePlatform | null; joinedAt: string };
  topContentType: ShareContentType | null;
  cube: ShareCubeCell[];
  history: ShareHistoryItem[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number; hasMore: boolean };
}

export type ShareDatePreset =
  | "today"
  | "yesterday"
  | "last7"
  | "last30"
  | "last90"
  | "thisMonth"
  | "lastMonth"
  | "custom";

export interface ShareFilters {
  preset: ShareDatePreset;
  /** yyyy-mm-dd, used when preset is "custom". */
  customFrom: string;
  customTo: string;
  contentType: ShareContentType | "all";
  platform: SharePlatform | "all";
}

/** An inclusive range of day indexes. */
export interface DayRange {
  from: number;
  to: number;
}

export interface ShareFunnel {
  clicks: number;
  opened: number;
  cancelled: number;
  /** App selected: outcome "shared" to any destination except Copy. */
  shared: number;
  /** Outcome "shared" to Copy (iOS only). Kept apart: copying is not choosing an app. */
  copied: number;
  /** App selection rate: shared / opened, 0-100. opened includes copies. */
  completionRate: number;
  /** cancelled / opened, 0-100. */
  cancellationRate: number;
}
