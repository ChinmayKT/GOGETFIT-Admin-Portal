import type { Announcement, AnnouncementStatus, Audience, ButtonAction, PrimaryActionType, SecondaryActionType } from "../../types/announcements";
import { ACTIONS_BY_TYPE, APP_DESTINATIONS, AUDIENCE_LABEL, LIMITS, OFFER_SCREENS, primaryActionLabel, SECONDARY_ACTION_LABEL } from "./options";
import { BANNER_DESTINATION_TARGET } from "../../types/content";

// ---------------------------------------------------------------------------
// Time zones: the form edits wall-clock time in the chosen zone; storage is UTC.
// ---------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, "0");

/** Milliseconds [timeZone] is ahead of UTC at [instant]. */
function zoneOffset(instant: number, timeZone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(new Date(instant))
      .filter((p) => p.type !== "literal")
      .map((p) => [p.type, Number(p.value)]),
  );
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/** "2027-01-01T00:00" in [timeZone] -> UTC ISO instant; null when blank or malformed. */
export function zonedToUtc(local: string, timeZone: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let instant = wall - zoneOffset(wall, timeZone);
  // Near a DST change the offset at the guess can differ from the offset at the answer.
  instant = wall - zoneOffset(instant, timeZone);
  return new Date(instant).toISOString();
}

/** UTC ISO instant -> "2027-01-01T00:00" wall-clock time in [timeZone]. */
export function utcToZoned(iso: string | null, timeZone: string): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const d = new Date(t + zoneOffset(t, timeZone));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "01 Jan 2027, 12:00 AM" in [timeZone]. */
export function formatInZone(iso: string | null, timeZone: string): string {
  const local = utcToZoned(iso, timeZone);
  if (!local) return "—";
  const [date, time] = local.split("T");
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  return `${pad(d)} ${MONTHS[mo - 1]} ${y}, ${pad(h % 12 || 12)}:${pad(mi)} ${h < 12 ? "AM" : "PM"}`;
}

/** "01 Jan – 07 Jan 2027" style range, dates only, in [timeZone]. */
export function formatRange(startsAt: string | null, endsAt: string | null, timeZone: string): string {
  if (!startsAt || !endsAt) return "Not scheduled";
  const day = (iso: string) => formatInZone(iso, timeZone).split(",")[0];
  const [a, b] = [day(startsAt), day(endsAt)];
  return a.slice(-4) === b.slice(-4) ? `${a.slice(0, -5)} – ${b}` : `${a} – ${b}`;
}

/** Short zone name, e.g. "IST", for labels. */
export function zoneAbbr(timeZone: string, at = new Date()): string {
  if (timeZone === "Asia/Kolkata") return "IST";
  const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" }).formatToParts(at).find((p) => p.type === "timeZoneName");
  return part?.value ?? timeZone;
}

// ---------------------------------------------------------------------------
// Status: what the admin did, read against the clock.
// ---------------------------------------------------------------------------

export function effectiveStatus(a: Pick<Announcement, "state" | "startsAt" | "endsAt">, now = new Date()): AnnouncementStatus {
  if (a.state === "draft") return "draft";
  const t = now.getTime();
  if (a.endsAt && Date.parse(a.endsAt) <= t) return "expired";
  if (a.state === "paused") return "paused";
  if (a.startsAt && Date.parse(a.startsAt) > t) return "scheduled";
  return "active";
}

/** Whether its end time has passed. */
export const hasEnded = (a: Pick<Announcement, "endsAt">, now = new Date()) => Boolean(a.endsAt && Date.parse(a.endsAt) <= now.getTime());

export const STATUS_LABEL: Record<AnnouncementStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  active: "Active",
  paused: "Paused",
  expired: "Expired",
};
export const STATUS_TONE = { draft: "neutral", scheduled: "info", active: "success", paused: "warning", expired: "error" } as const;

/** The list's row actions for a status - only what makes sense for it. */
export type RowAction = "view" | "analytics" | "edit" | "preview" | "duplicate" | "pause" | "publish" | "delete";
export const ACTIONS_FOR: Record<AnnouncementStatus, RowAction[]> = {
  draft: ["view", "edit", "preview", "duplicate", "publish", "delete"],
  // A scheduled announcement is published: pause it before deleting (the server refuses).
  scheduled: ["view", "analytics", "edit", "preview", "duplicate", "pause"],
  active: ["view", "analytics", "edit", "preview", "duplicate", "pause"],
  paused: ["view", "analytics", "edit", "preview", "duplicate", "publish", "delete"],
  expired: ["view", "analytics", "preview", "duplicate", "delete"],
};

// ---------------------------------------------------------------------------
// Audience
// ---------------------------------------------------------------------------

/** Which platforms an audience reaches: the list's Platform filter. */
export function audiencePlatforms(a: Audience): ("android" | "ios")[] {
  return a === "all" ? ["android", "ios"] : [a];
}

export const audienceSummary = (a: Audience): string => AUDIENCE_LABEL[a] ?? a;

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export const isHttpsUrl = (value: string) => {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && url.hostname.includes(".");
  } catch {
    return false;
  }
};
const hostIs = (value: string, host: string) => {
  try {
    const h = new URL(value.trim()).hostname;
    return h === host || h.endsWith(`.${host}`);
  } catch {
    return false;
  }
};

/** The input an action needs, or null when it needs none. */
export function targetKind(type: PrimaryActionType | SecondaryActionType): "offerScreen" | "appScreen" | "url" | "store" | null {
  if (type === "offerScreen") return "offerScreen";
  if (type === "appScreen") return "appScreen";
  if (type === "website") return "url";
  if (type === "storeByPlatform") return "store";
  return null;
}

type ActionErrors = { target?: string; altTarget?: string; targetId?: string };

/**
 * appScreen targets are Banners destinations. A Talks video is saved as the
 * "talks" destination with its targetId (as banners save it); until a video
 * is picked it stays "talkVideo", which is not a destination the app knows.
 */
function actionError(action: ButtonAction<PrimaryActionType | SecondaryActionType>, audience: Audience = "all"): ActionErrors {
  const t = action.target.trim();
  switch (action.type) {
    case "offerScreen":
      if (!OFFER_SCREENS.some((o) => o.value === t)) return { target: "Choose the plan or offer screen" };
      return t === "coach" && !action.targetId?.trim() ? { targetId: "Choose the coach" } : {};
    case "appScreen": {
      if (t === "talkVideo") return { targetId: "Choose the Talks video" };
      if (!APP_DESTINATIONS.some((o) => o.value === t)) return { target: "Choose the app screen" };
      const needs = BANNER_DESTINATION_TARGET[t as keyof typeof BANNER_DESTINATION_TARGET];
      return needs === "Coach" && !action.targetId?.trim() ? { targetId: "Choose the coach" } : {};
    }
    case "website":
      return isHttpsUrl(t) ? {} : { target: "Enter a full https:// website address" };
    case "storeByPlatform": {
      // Only the stores of the audience's platforms are needed.
      const errors: ActionErrors = {};
      if (audience !== "android" && !(isHttpsUrl(t) && hostIs(t, "apps.apple.com"))) errors.target = "Enter an App Store link (https://apps.apple.com/...)";
      const alt = (action.altTarget ?? "").trim();
      if (audience !== "ios" && !(isHttpsUrl(alt) && hostIs(alt, "play.google.com"))) errors.altTarget = "Enter a Play Store link (https://play.google.com/...)";
      return errors;
    }
    default:
      return {};
  }
}

export type FieldKey =
  | "name" | "badgeLabel" | "title" | "message" | "primaryText" | "primaryAction" | "primaryTarget" | "primaryAltTarget" | "primaryTargetId"
  | "secondaryText" | "secondaryAction" | "secondaryTarget" | "secondaryTargetId" | "audience" | "startsAt" | "endsAt" | "priority";

export type Errors = Partial<Record<FieldKey, string>>;

/**
 * Publishing needs everything; a draft only needs its name and whatever it
 * has to be well-formed (a half-typed URL is fine, a backwards schedule is not).
 */
export function validateAnnouncement(a: Omit<Announcement, "id" | "state" | "seen" | "impressions" | "clicks" | "createdAt" | "updatedAt">, mode: "draft" | "publish", now = new Date()): Errors {
  const errors: Errors = {};
  const publish = mode === "publish";
  const need = (key: FieldKey, value: string, label: string, max: number) => {
    if (!value.trim()) {
      if (publish || key === "name") errors[key] = `${label} is required`;
    } else if (value.trim().length > max) errors[key] = `At most ${max} characters`;
  };
  need("name", a.name, "Announcement name", LIMITS.name);
  need("badgeLabel", a.badgeLabel, "Badge label", LIMITS.badge);
  need("title", a.title, "Title", LIMITS.title);
  need("message", a.message, "Message", LIMITS.message);
  need("primaryText", a.primaryText, "Primary button text", LIMITS.button);

  if (publish) {
    const p = actionError(a.primaryAction, a.audience);
    if (p.target) errors.primaryTarget = p.target;
    if (p.altTarget) errors.primaryAltTarget = p.altTarget;
    if (p.targetId) errors.primaryTargetId = p.targetId;
    if (a.buttonLayout === "two") {
      need("secondaryText", a.secondaryText, "Secondary button text", LIMITS.button);
      const sec = actionError(a.secondaryAction, a.audience);
      if (sec.target) errors.secondaryTarget = sec.target;
      if (sec.targetId) errors.secondaryTargetId = sec.targetId;
    }
    if (!(a.audience in AUDIENCE_LABEL)) errors.audience = "Choose All Users, Android Users or iOS Users";
    if (!a.startsAt) errors.startsAt = "Start date and time is required";
    if (!a.endsAt) errors.endsAt = "End date and time is required";
    else if (Date.parse(a.endsAt) <= now.getTime()) errors.endsAt = "This end time has already passed - an expired announcement cannot be published";
    if (a.type === "offer" && a.priority === "critical") errors.priority = "Offers cannot use Critical priority";
  }
  // Never saved: an action the announcement's type does not offer.
  const allowed = ACTIONS_BY_TYPE[a.type];
  if (!allowed.primary.includes(a.primaryAction.type)) errors.primaryAction = `${primaryActionLabel(a.type, a.primaryAction.type) ?? a.primaryAction.type} is not available for this announcement type`;
  if (a.buttonLayout === "two" && !allowed.secondary.includes(a.secondaryAction.type)) {
    errors.secondaryAction = `${SECONDARY_ACTION_LABEL[a.secondaryAction.type] ?? a.secondaryAction.type} is not available for this announcement type`;
  }
  if (a.startsAt && a.endsAt && Date.parse(a.endsAt) <= Date.parse(a.startsAt)) errors.endsAt = "End must be after the start";
  return errors;
}

/** Non-blocking notes shown next to the fields. */
export function warningsFor(a: Pick<Announcement, "buttonLayout" | "primaryAction" | "secondaryAction" | "frequency" | "priority" | "type">): string[] {
  const out: string[] = [];
  const p = a.primaryAction;
  const s = a.secondaryAction;
  const same = p.target.trim() === s.target.trim() && (p.targetId ?? "") === (s.targetId ?? "");
  if (a.buttonLayout === "two" && p.type === s.type && (same || targetKind(p.type) === null)) {
    out.push("Both buttons do the same thing. Consider giving the second button a different action, such as Dismiss Popup.");
  }
  if (a.frequency === "everyOpen") out.push("Show Every App Open repeats this popup each time the app opens - it may interrupt users.");
  if (a.type === "offer" && a.priority === "important") out.push("Important keeps an offer on screen until acknowledged. Offers usually work best as Normal.");
  return out;
}
