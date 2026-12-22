/**
 * Share Analytics shapes: the GET /admin/share-analytics dataset, the
 * aggregation helpers and the screens. The mock generator
 * (src/mock/shareAnalytics/data.ts) now only feeds the tests.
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
}

export interface ShareContent {
  id: string;
  title: string;
  type: ShareContentType;
}

/** One share-button tap and what came of it. */
export interface ShareEvent {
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

/** GET /admin/share-analytics. Event dates are IST business days. */
export interface ShareAnalyticsDataset {
  updatedAt: string;
  /** yyyy-mm-dd, IST: "today" for the date filters. */
  today: string;
  events: (Omit<ShareEvent, "day"> & { date: string })[];
  users: ShareUser[];
  contents: ShareContent[];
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
