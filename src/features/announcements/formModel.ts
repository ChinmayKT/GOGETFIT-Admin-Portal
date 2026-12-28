import type { AnnouncementInput, AnnouncementType, Audience, ButtonAction, LocalWindow, PrimaryActionType, ScheduleMode, SecondaryActionType } from "../../types/announcements";
import { SAMPLE_ANNOUNCEMENTS } from "../../mock/announcements/data";
import { isCompleteWindow, localWindowEnvelope, targetKind, utcToZoned, zonedToUtc } from "./logic";
import { ACTIONS_BY_TYPE, adminTimezone, TYPE_SUGGESTION } from "./options";
import { BANNER_DESTINATION_TARGET, type BannerDestinationChoice } from "../../types/content";

/**
 * The form edits wall-clock times in [timezone]; they become UTC instants on
 * save. For "Each member's local time" it edits the window instead (blank
 * strings until chosen); the start / end inputs are then unused.
 */
export interface FormState extends Omit<AnnouncementInput, "startsAt" | "endsAt" | "scheduleMode" | "localWindow"> {
  startLocal: string;
  endLocal: string;
  scheduleMode: ScheduleMode;
  localWindow: LocalWindow;
}

const EMPTY_WINDOW: LocalWindow = { startDay: "", endDay: "", startTime: "", endTime: "" };

export function emptyForm(timezone = adminTimezone()): FormState {
  const s = TYPE_SUGGESTION.offer;
  return {
    name: "",
    type: "offer",
    badgeLabel: s.badgeLabel,
    badgeColor: s.badgeColor,
    title: "",
    message: "",
    imageUrl: null,
    buttonLayout: s.buttonLayout,
    primaryText: s.primaryText,
    primaryAction: { type: s.primaryActionType, target: "" },
    secondaryText: s.secondaryText,
    secondaryAction: { type: "dismiss", target: "" },
    audience: "all",
    frequency: s.frequency,
    timezone,
    startLocal: "",
    endLocal: "",
    scheduleMode: "absolute",
    localWindow: { ...EMPTY_WINDOW },
    priority: s.priority,
  };
}

/** The New Year offer, for a quick look at a filled-in form. */
export function sampleForm(): FormState {
  const src = SAMPLE_ANNOUNCEMENTS[0];
  return {
    ...toForm(src),
    buttonLayout: "one",
    startLocal: "2027-01-01T00:00",
    endLocal: "2027-01-07T23:59",
    timezone: "Asia/Kolkata",
  };
}

/** A saved Talks video ("talks" + targetId) shows as the Banners "Specific Video" choice. */
const choiceOf = <T extends ButtonAction<PrimaryActionType | SecondaryActionType>>(a: T): T =>
  a.type === "appScreen" && a.target === "talks" && a.targetId ? { ...a, target: "talkVideo" } : a;

export function toForm(a: AnnouncementInput): FormState {
  const { startsAt, endsAt, scheduleMode, localWindow, ...rest } = structuredClone(a);
  const local = scheduleMode === "localTime";
  return {
    ...rest,
    scheduleMode: local ? "localTime" : "absolute",
    localWindow: local && localWindow ? { ...EMPTY_WINDOW, ...localWindow } : { ...EMPTY_WINDOW },
    primaryAction: choiceOf(rest.primaryAction),
    secondaryAction: choiceOf(rest.secondaryAction),
    // A local-time record's startsAt / endsAt are only its worldwide envelope: not shown as a start / end.
    startLocal: local ? "" : utcToZoned(startsAt, a.timezone),
    endLocal: local ? "" : utcToZoned(endsAt, a.timezone),
  };
}

/**
 * The action as saved - only what its type uses. An app screen is saved as
 * banners save a destination: the Talks video choice becomes "talks" with the
 * video's id; a coach profile keeps the coach's id; other screens carry no id.
 */
export function cleanAction<T extends PrimaryActionType | SecondaryActionType>(a: ButtonAction<T>, audience: Audience = "all"): ButtonAction<T> {
  const kind = targetKind(a.type);
  if (kind === null) return { type: a.type, target: "" };
  // App Store link for iOS users, Play Store link for Android users.
  if (kind === "store") return { type: a.type, target: audience === "android" ? "" : a.target.trim(), altTarget: audience === "ios" ? "" : (a.altTarget ?? "").trim() };
  if (kind === "appScreen") {
    const id = (a.targetId ?? "").trim();
    if (a.target === "talkVideo") return id ? { type: a.type, target: "talks", targetId: id } : { type: a.type, target: "talkVideo", targetId: "" };
    return BANNER_DESTINATION_TARGET[a.target as BannerDestinationChoice] ? { type: a.type, target: a.target, targetId: id } : { type: a.type, target: a.target };
  }
  // A particular coach keeps the coach's id; All Coaches never carries one.
  if (kind === "offerScreen" && a.target === "coach") return { type: a.type, target: a.target, targetId: (a.targetId ?? "").trim() };
  return { type: a.type, target: a.target.trim() };
}

/** Only what the chosen options use is kept: no stale URL behind "Dismiss Popup". */
export function toInput(f: FormState): AnnouncementInput {
  const { startLocal, endLocal, scheduleMode, localWindow, ...rest } = f;
  const local = scheduleMode === "localTime";
  // Local time: the window is the schedule (whole, or null while empty); the
  // instants sent are its envelope, which the server derives the same way.
  const anyWindow = Object.values(localWindow).some(Boolean);
  const win = local && anyWindow ? { ...localWindow } : null;
  const envelope = local && isCompleteWindow(win) ? localWindowEnvelope(win) : null;
  return {
    ...rest,
    scheduleMode,
    localWindow: win,
    name: f.name.trim(),
    badgeLabel: f.badgeLabel.trim(),
    title: f.title.trim(),
    message: f.message.trim(),
    primaryText: f.primaryText.trim(),
    primaryAction: cleanAction(f.primaryAction, f.audience),
    secondaryText: f.buttonLayout === "two" ? f.secondaryText.trim() : "",
    secondaryAction: f.buttonLayout === "two" ? cleanAction(f.secondaryAction, f.audience) : { type: ACTIONS_BY_TYPE[f.type].secondary[0], target: "" },
    startsAt: local ? (envelope?.startsAt ?? null) : startLocal ? zonedToUtc(startLocal, f.timezone) : null,
    endsAt: local ? (envelope?.endsAt ?? null) : endLocal ? zonedToUtc(endLocal, f.timezone) : null,
  };
}

/**
 * Applies a type change. Fields still holding the old type's suggestion take
 * the new one; anything the admin changed is kept. The popup layout never changes.
 */
export function changeType(f: FormState, type: AnnouncementType): FormState {
  const from = TYPE_SUGGESTION[f.type];
  const to = TYPE_SUGGESTION[type];
  const keep = <T,>(current: T, old: T, next: T) => (current === old || current === "" ? next : current);
  let priority = keep(f.priority, from.priority, to.priority);
  if (type === "offer" && priority === "critical") priority = "normal";
  // An action the new type does not offer is reset, and its inputs go with it.
  const allowed = ACTIONS_BY_TYPE[type];
  const primaryActionType = allowed.primary.includes(f.primaryAction.type) ? keep(f.primaryAction.type, from.primaryActionType, to.primaryActionType) : to.primaryActionType;
  const secondaryAction: FormState["secondaryAction"] = allowed.secondary.includes(f.secondaryAction.type) ? f.secondaryAction : { type: allowed.secondary[0], target: "" };
  return {
    ...f,
    type,
    badgeLabel: keep(f.badgeLabel, from.badgeLabel, to.badgeLabel),
    badgeColor: keep(f.badgeColor, from.badgeColor, to.badgeColor),
    primaryText: keep(f.primaryText, from.primaryText, to.primaryText),
    primaryAction: primaryActionType === f.primaryAction.type ? f.primaryAction : { type: primaryActionType, target: "" },
    secondaryText: keep(f.secondaryText, from.secondaryText, to.secondaryText),
    secondaryAction,
    buttonLayout: keep(f.buttonLayout, from.buttonLayout, to.buttonLayout),
    frequency: keep(f.frequency, from.frequency, to.frequency),
    priority,
  };
}

