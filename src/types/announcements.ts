/**
 * App Announcements - the popups the GoGetFit app shows on open. One uniform
 * popup design; an announcement supplies only its content (badge, title,
 * message, image, buttons) and its delivery rules (audience, frequency,
 * schedule, priority).
 *
 * Shapes are what a future /admin/announcements API returns. Until it exists
 * the portal keeps SAMPLE data in memory (features/announcements/dataSource.ts).
 */

export type AnnouncementType = "offer" | "update" | "maintenance" | "feature";

export type BadgeColor = "orange" | "blue" | "green" | "purple" | "red" | "grey";

export type ButtonLayout = "one" | "two";

export type PrimaryActionType = "offerScreen" | "appScreen" | "website" | "storeByPlatform" | "dismiss";
export type SecondaryActionType = "dismiss" | "appScreen" | "website" | "none";

export interface ButtonAction<T extends string = PrimaryActionType> {
  type: T;
  /**
   * What the action opens; "" when it needs nothing.
   * - appScreen: a Banners destination (BannerDestination - "coachList", "talks", ...), the same values the app's banner navigation reads
   * - offerScreen: the plan / offer screen key
   * - website: the https URL
   * - storeByPlatform: the App Store URL (iOS)
   */
  target: string;
  /** storeByPlatform only: the Play Store URL (Android). */
  altTarget?: string;
  /** appScreen only, as on banners: the coach (coachProfile) or talk (talks) it opens. */
  targetId?: string;
}

/**
 * Who is eligible, by platform. The backend schema and the app's eligibility
 * check use exactly these three values.
 */
export type Audience = "all" | "android" | "ios";

export type Frequency = "oncePerUser" | "oncePerDay" | "everyOpen" | "untilAcknowledged" | "oncePerSession";

export type Priority = "normal" | "important" | "critical";

/** What the admin last did; the shown status also depends on the clock (see effectiveStatus). */
export type PublishState = "draft" | "published" | "paused";

export type AnnouncementStatus = "draft" | "scheduled" | "active" | "paused" | "expired";

/**
 * absolute: startsAt-endsAt is one moment for everyone ("Same moment everywhere").
 * localTime: localWindow is read on each member's own clock ("Each member's
 * local time"); startsAt / endsAt are then the server-derived worldwide
 * envelope - the window first opens at UTC+14 and last closes at UTC-12 - so
 * status "active" means "showing somewhere in the world".
 */
export type ScheduleMode = "absolute" | "localTime";

/** A daily wall-clock window over a day range (same-day: endTime after startTime). */
export interface LocalWindow {
  /** yyyy-mm-dd, inclusive. */
  startDay: string;
  endDay: string;
  /** HH:mm; startTime inclusive, endTime exclusive. */
  startTime: string;
  endTime: string;
}

export interface Announcement {
  id: string;
  name: string;
  type: AnnouncementType;
  badgeLabel: string;
  badgeColor: BadgeColor;
  title: string;
  message: string;
  /** Data or https URL; null = the type's default illustration. */
  imageUrl: string | null;
  buttonLayout: ButtonLayout;
  primaryText: string;
  primaryAction: ButtonAction<PrimaryActionType>;
  secondaryText: string;
  secondaryAction: ButtonAction<SecondaryActionType>;
  audience: Audience;
  frequency: Frequency;
  /** ISO instants, UTC. */
  startsAt: string | null;
  endsAt: string | null;
  /** IANA zone the admin scheduled in - for display only; instants are UTC. */
  timezone: string;
  /** Missing on records saved before local-time schedules: "absolute". */
  scheduleMode?: ScheduleMode;
  /** localTime only; null otherwise. */
  localWindow?: LocalWindow | null;
  priority: Priority;
  state: PublishState;
  /** From the server: derived from state and the schedule at read time. */
  status?: AnnouncementStatus;
  revision?: number;
  publishedAt?: string | null;
  /** Distinct users who saw it / total times shown / button taps. */
  seen: number;
  impressions: number;
  clicks: number;
  createdAt: string;
  updatedAt: string;
}

export type AnnouncementInput = Omit<Announcement, "id" | "state" | "status" | "revision" | "publishedAt" | "seen" | "impressions" | "clicks" | "createdAt" | "updatedAt">;
