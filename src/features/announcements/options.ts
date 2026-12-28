import type {
  AnnouncementType,
  Audience,
  BadgeColor,
  Frequency,
  PrimaryActionType,
  Priority,
  ScheduleMode,
  SecondaryActionType,
} from "../../types/announcements";

import { BANNER_DESTINATIONS } from "../../types/content";

const opts = <K extends string>(labels: Record<K, string>) => (Object.keys(labels) as K[]).map((value) => ({ value, label: labels[value] }));

export const TYPE_LABEL: Record<AnnouncementType, string> = {
  offer: "Offer / Promotion",
  update: "App Update",
  maintenance: "Maintenance",
  feature: "New Feature / General Update",
};
export const TYPE_OPTIONS = opts(TYPE_LABEL);

export const BADGE_PRESETS: Record<AnnouncementType, string[]> = {
  offer: ["SPECIAL OFFER", "LIMITED TIME", "DISCOUNT", "FESTIVE OFFER"],
  update: ["APP UPDATE", "NEW VERSION", "UPDATE AVAILABLE"],
  maintenance: ["MAINTENANCE", "SERVICE NOTICE", "IMPORTANT NOTICE"],
  feature: ["NEW FEATURE", "JUST LAUNCHED", "ANNOUNCEMENT"],
};

export const BADGE_COLORS: { value: BadgeColor; label: string; hex: string }[] = [
  { value: "orange", label: "Orange", hex: "#ff6a00" },
  { value: "blue", label: "Blue", hex: "#3987e5" },
  { value: "green", label: "Green", hex: "#4cc38a" },
  { value: "purple", label: "Purple", hex: "#9085e9" },
  { value: "red", label: "Red", hex: "#e5484d" },
  { value: "grey", label: "Neutral Grey", hex: "#8f897e" },
];
export const badgeHex = (c: BadgeColor) => BADGE_COLORS.find((b) => b.value === c)?.hex ?? "#ff6a00";

export const PRIMARY_ACTION_LABEL: Record<PrimaryActionType, string> = {
  offerScreen: "Open Offer / Plan Screen",
  appScreen: "Open Specific App Screen",
  website: "Open Website",
  storeByPlatform: "Open App Store / Play Store",
  dismiss: "Dismiss / Acknowledge",
};

export const SECONDARY_ACTION_LABEL: Record<SecondaryActionType, string> = {
  dismiss: "Dismiss Popup",
  appScreen: "Open Specific App Screen",
  website: "Open Website",
  none: "No Action",
};

/** The button actions each announcement type offers - nothing else can be saved. */
export const ACTIONS_BY_TYPE: Record<AnnouncementType, { primary: PrimaryActionType[]; secondary: SecondaryActionType[] }> = {
  offer: { primary: ["offerScreen", "website"], secondary: ["dismiss", "website"] },
  update: { primary: ["storeByPlatform"], secondary: ["dismiss"] },
  maintenance: { primary: ["dismiss"], secondary: ["none"] },
  feature: { primary: ["dismiss", "appScreen"], secondary: ["dismiss", "appScreen", "website"] },
};
/** "dismiss" closes the popup either way; a maintenance notice words it as acknowledging. */
export const primaryActionLabel = (type: AnnouncementType, action: PrimaryActionType) =>
  action === "dismiss" && type !== "maintenance" ? "Dismiss Popup" : PRIMARY_ACTION_LABEL[action];
export const primaryActionOptions = (type: AnnouncementType) => ACTIONS_BY_TYPE[type].primary.map((value) => ({ value, label: primaryActionLabel(type, value) }));
export const secondaryActionOptions = (type: AnnouncementType) => ACTIONS_BY_TYPE[type].secondary.map((value) => ({ value, label: SECONDARY_ACTION_LABEL[value] }));

/**
 * "Open Specific App Screen" destinations: the Banners module's own list
 * (types/content.ts) - one list for the whole portal, read by the app's banner
 * navigation. "None" is left out: a button must open something.
 */
export const APP_DESTINATIONS = BANNER_DESTINATIONS.filter((d) => d.value !== "none");

/**
 * Where "Open Offer / Plan Screen" leads in the app. Plans are bought from a
 * coach, so: every coach (the coach list, each coach's plans one tap away),
 * or one coach's profile (targetId = the coach's id), where their plans are.
 */
export const OFFER_SCREENS = opts({
  allCoaches: "All Coaches",
  coach: "Particular Coach",
});

export const AUDIENCE_LABEL: Record<Audience, string> = {
  all: "All Users",
  android: "Android Users",
  ios: "iOS Users",
};
export const AUDIENCE_OPTIONS = opts(AUDIENCE_LABEL);

export const FREQUENCY_LABEL: Record<Frequency, string> = {
  oncePerUser: "Show Once Per User",
  oncePerDay: "Show Once Per Day",
  everyOpen: "Show Every App Open",
  untilAcknowledged: "Show Until Acknowledged",
  oncePerSession: "Show Once Per Session",
};
export const FREQUENCY_OPTIONS = opts(FREQUENCY_LABEL);
export const FREQUENCY_HELP: Record<Frequency, string> = {
  oncePerUser: "The popup appears only once for each eligible user.",
  oncePerDay: "The popup can appear once per calendar day.",
  everyOpen: "The popup appears on every eligible app opening.",
  untilAcknowledged: "The popup keeps appearing until the user acknowledges it.",
  oncePerSession: "The popup appears once during an app session.",
};

export const PRIORITIES: { value: Priority; label: string; description: string }[] = [
  { value: "normal", label: "Normal", description: "Standard announcement. Users answer it with one of its buttons." },
  { value: "important", label: "Important", description: "The announcement appears until the user acknowledges it." },
  { value: "critical", label: "Critical", description: "Reserved for critical service notices or maintenance. Requires acknowledgement." },
];

export const TIMEZONES = [
  { value: "Asia/Kolkata", label: "Asia/Kolkata (IST)" },
  { value: "Asia/Dubai", label: "Asia/Dubai (GST)" },
  { value: "Europe/London", label: "Europe/London (GMT/BST)" },
  { value: "America/New_York", label: "America/New_York (ET)" },
  { value: "America/Los_Angeles", label: "America/Los_Angeles (PT)" },
  { value: "UTC", label: "UTC" },
];

/** The portal's admin zone: new announcements are scheduled in India time. */
export const ADMIN_ANNOUNCEMENT_TIMEZONE = "Asia/Kolkata";

/**
 * The zone a new announcement starts in, and what "Use Admin Timezone" picks:
 * always IST, whatever the browser's zone - the business runs on India time,
 * and an admin travelling (or a test run under TZ=America/New_York) must not
 * silently schedule in another zone. Another zone is still one click away in
 * the picker.
 */
export function adminTimezone(): string {
  return ADMIN_ANNOUNCEMENT_TIMEZONE;
}

export const SCHEDULE_MODE_OPTIONS: { value: ScheduleMode; label: string; description: string }[] = [
  { value: "absolute", label: "Same moment everywhere", description: "One start and end, the same instant for every member worldwide." },
  { value: "localTime", label: "Each member's local time", description: "A daily time window on each member's own clock - 5-6 PM shows at 5 PM in India and at 5 PM in New York." },
];

/**
 * What choosing a type suggests. Only fields the admin has not changed from the
 * previous type's suggestion are replaced - the popup layout never changes.
 */
export interface TypeSuggestion {
  badgeLabel: string;
  badgeColor: BadgeColor;
  primaryText: string;
  primaryActionType: PrimaryActionType;
  secondaryText: string;
  buttonLayout: "one" | "two";
  frequency: Frequency;
  priority: Priority;
}

export const TYPE_SUGGESTION: Record<AnnouncementType, TypeSuggestion> = {
  offer: { badgeLabel: "SPECIAL OFFER", badgeColor: "orange", primaryText: "Grab Offer", primaryActionType: "offerScreen", secondaryText: "Maybe Later", buttonLayout: "one", frequency: "oncePerUser", priority: "normal" },
  update: { badgeLabel: "APP UPDATE", badgeColor: "blue", primaryText: "Update Now", primaryActionType: "storeByPlatform", secondaryText: "Later", buttonLayout: "two", frequency: "oncePerUser", priority: "important" },
  maintenance: { badgeLabel: "MAINTENANCE", badgeColor: "red", primaryText: "Got It", primaryActionType: "dismiss", secondaryText: "", buttonLayout: "one", frequency: "untilAcknowledged", priority: "critical" },
  feature: { badgeLabel: "NEW FEATURE", badgeColor: "green", primaryText: "Explore Now", primaryActionType: "appScreen", secondaryText: "Maybe Later", buttonLayout: "two", frequency: "oncePerUser", priority: "normal" },
};

/** Recommended limits shown under the fields. */
export const LIMITS = { name: 80, badge: 24, title: 60, message: 250, button: 24 } as const;
export const IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
