import type { Announcement, AnnouncementInput, AnnouncementType, PrimaryActionType, SecondaryActionType } from "../../types/announcements";
import { APP_DESTINATIONS, OFFER_SCREENS, primaryActionLabel, SECONDARY_ACTION_LABEL } from "./options";

export const SAMPLE_NOTE = "Sample data - App Announcements is not connected to the app yet. Changes stay in this browser tab and no user sees them.";

/** "all Android and iOS users", "Android users", "iOS users" - for the publish summary. */
export function audiencePhrase(a: AnnouncementInput["audience"]): string {
  return a === "all" ? "all Android and iOS users" : a === "android" ? "Android users" : "iOS users";
}

const screenLabel = (key: string, targetId?: string) => {
  // A saved Talks video is the "talks" destination with the video's id.
  const choice = key === "talks" && targetId ? "talkVideo" : key;
  return APP_DESTINATIONS.find((s) => s.value === choice)?.label ?? OFFER_SCREENS.find((s) => s.value === key)?.label ?? key;
};

export function actionSummary(type: AnnouncementType, action: Announcement["primaryAction"] | Announcement["secondaryAction"], secondary = false): string {
  const label = secondary ? SECONDARY_ACTION_LABEL[action.type as SecondaryActionType] : primaryActionLabel(type, action.type as PrimaryActionType);
  if (action.type === "offerScreen" || action.type === "appScreen") return action.target ? `${label}: ${screenLabel(action.target, action.targetId)}` : label;
  if (action.type === "website") return action.target ? `${label}: ${action.target}` : label;
  return label;
}

