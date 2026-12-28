import type { Announcement, AnnouncementStatus, Audience, ButtonAction, LocalWindow, PrimaryActionType, ScheduleMode, SecondaryActionType } from "../../types/announcements";
import { ACTIONS_BY_TYPE, APP_DESTINATIONS, AUDIENCE_LABEL, LIMITS, OFFER_SCREENS, primaryActionLabel, SECONDARY_ACTION_LABEL } from "./options";
import { BANNER_DESTINATION_TARGET } from "../../types/content";

// ---------------------------------------------------------------------------
// Time zones: the form edits wall-clock time in the chosen zone; storage is UTC.
// ---------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * One formatter per zone, reused: building an Intl.DateTimeFormat is far more
 * expensive than using one, and the list formats every row's dates on every
 * render (this was what made the listing slow, and its tests time out on a
 * busy machine).
 */
const OFFSET_FORMATTERS = new Map<string, Intl.DateTimeFormat>();
const offsetFormatter = (timeZone: string) => {
  let f = OFFSET_FORMATTERS.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    OFFSET_FORMATTERS.set(timeZone, f);
  }
  return f;
};

/** Milliseconds [timeZone] is ahead of UTC at [instant]. */
function zoneOffset(instant: number, timeZone: string): number {
  const parts = Object.fromEntries(
    offsetFormatter(timeZone)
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

/** "yyyy-mm-dd" -> "DD/MM/YYYY", the portal's date format. */
export const formatDay = (day: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "—";
};

/** "17:00" -> "05:00 PM". */
export const formatTime = (hhmm: string): string => {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return "—";
  const h = Number(m[1]);
  return `${pad(h % 12 || 12)}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
};

/** "01/01/2027, 12:00 AM" (DD/MM/YYYY) in [timeZone]. */
export function formatInZone(iso: string | null, timeZone: string): string {
  const local = utcToZoned(iso, timeZone);
  if (!local) return "—";
  const [date, time] = local.split("T");
  return `${formatDay(date)}, ${formatTime(time)}`;
}

/** "01/01/2027 – 07/01/2027": dates only, in [timeZone]. */
export function formatRange(startsAt: string | null, endsAt: string | null, timeZone: string): string {
  if (!startsAt || !endsAt) return "Not scheduled";
  const day = (iso: string) => formatInZone(iso, timeZone).split(",")[0];
  return `${day(startsAt)} – ${day(endsAt)}`;
}

const ABBR_FORMATTERS = new Map<string, Intl.DateTimeFormat>();

/** Short zone name, e.g. "IST", for labels. */
export function zoneAbbr(timeZone: string, at = new Date()): string {
  if (timeZone === "Asia/Kolkata") return "IST";
  let f = ABBR_FORMATTERS.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" });
    ABBR_FORMATTERS.set(timeZone, f);
  }
  const part = f.formatToParts(at).find((p) => p.type === "timeZoneName");
  return part?.value ?? timeZone;
}

// ---------------------------------------------------------------------------
// Local-time schedules: one wall-clock window, read on each member's clock.
// ---------------------------------------------------------------------------

export const isLocalTime = (a: { scheduleMode?: ScheduleMode }) => a.scheduleMode === "localTime";

/** No inhabited zone is ahead of UTC+14 or behind UTC-12. */
const MAX_AHEAD_MS = 14 * 3_600_000;
const MAX_BEHIND_MS = 12 * 3_600_000;
const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const DAY_RX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RX = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Every field present and well-formed (the order of days and times is checked separately). */
export const isCompleteWindow = (w: LocalWindow | null | undefined): w is LocalWindow =>
  Boolean(w && DAY_RX.test(w.startDay) && DAY_RX.test(w.endDay) && TIME_RX.test(w.startTime) && TIME_RX.test(w.endTime));

/**
 * The worldwide UTC envelope of a local window, exactly as the server derives
 * it: opens at startTime on startDay at UTC+14, closes at endTime on endDay at
 * UTC-12. The portal's status (scheduled / active / expired) reads it, so
 * "active" means "showing somewhere in the world".
 */
export function localWindowEnvelope(w: LocalWindow): { startsAt: string; endsAt: string } {
  const wall = (day: string, hhmm: string) => Date.parse(`${day}T${hhmm}:00.000Z`);
  return {
    startsAt: new Date(wall(w.startDay, w.startTime) - MAX_AHEAD_MS).toISOString(),
    endsAt: new Date(wall(w.endDay, w.endTime) + MAX_BEHIND_MS).toISOString(),
  };
}

/** "05:00 PM – 06:00 PM daily, 15/12/2026 – 17/12/2026" (each member's local time). */
export function formatLocalWindow(w: LocalWindow | null | undefined): string {
  if (!isCompleteWindow(w)) return "Not scheduled";
  const days = w.startDay === w.endDay ? formatDay(w.startDay) : `${formatDay(w.startDay)} – ${formatDay(w.endDay)}`;
  return `${formatTime(w.startTime)} – ${formatTime(w.endTime)} ${w.startDay === w.endDay ? "on" : "daily,"} ${days}`;
}

export const LOCAL_TIME_LABEL = "each member's local time";

/** Tells the admin how status reads for a local-time announcement. */
export const LOCAL_STATUS_NOTE = "Status follows the worldwide window: Active while it is showing somewhere in the world.";

/**
 * The schedule as one line, for summaries: the start - end in the
 * announcement's zone, or the local window on each member's clock.
 */
export function scheduleText(a: Pick<Announcement, "startsAt" | "endsAt" | "timezone" | "scheduleMode" | "localWindow">): string {
  if (isLocalTime(a)) return isCompleteWindow(a.localWindow) ? `${formatLocalWindow(a.localWindow)} (${LOCAL_TIME_LABEL})` : "Not scheduled";
  return `${formatInZone(a.startsAt, a.timezone)} – ${formatInZone(a.endsAt, a.timezone)} ${zoneAbbr(a.timezone)}`;
}

/** The list's two schedule lines: the days, then the zone (or the daily local window). */
export function scheduleCell(a: Pick<Announcement, "startsAt" | "endsAt" | "timezone" | "scheduleMode" | "localWindow">): { days: string; detail: string | null } {
  if (isLocalTime(a)) {
    const w = a.localWindow;
    if (!isCompleteWindow(w)) return { days: "Not scheduled", detail: null };
    return {
      days: w.startDay === w.endDay ? formatDay(w.startDay) : `${formatDay(w.startDay)} – ${formatDay(w.endDay)}`,
      detail: `${formatTime(w.startTime)} – ${formatTime(w.endTime)} member's local time`,
    };
  }
  return { days: formatRange(a.startsAt, a.endsAt, a.timezone), detail: a.startsAt ? zoneAbbr(a.timezone) : null };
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
  | "secondaryText" | "secondaryAction" | "secondaryTarget" | "secondaryTargetId" | "audience" | "startsAt" | "endsAt" | "priority"
  | "windowDays" | "windowTimes";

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
    if (isLocalTime(a)) {
      const w = a.localWindow;
      if (!w?.startDay || !w?.endDay) errors.windowDays = "Choose the first and last day";
      if (!w?.startTime || !w?.endTime) errors.windowTimes = "Choose the start and end time";
      if (isCompleteWindow(w) && Date.parse(localWindowEnvelope(w).endsAt) <= now.getTime()) {
        errors.windowDays = "This window has already ended everywhere - an expired announcement cannot be published";
      }
    } else {
      if (!a.startsAt) errors.startsAt = "Start date and time is required";
      if (!a.endsAt) errors.endsAt = "End date and time is required";
      else if (Date.parse(a.endsAt) <= now.getTime()) errors.endsAt = "This end time has already passed - an expired announcement cannot be published";
    }
    if (a.type === "offer" && a.priority === "critical") errors.priority = "Offers cannot use Critical priority";
  }
  // Never saved: an action the announcement's type does not offer.
  const allowed = ACTIONS_BY_TYPE[a.type];
  if (!allowed.primary.includes(a.primaryAction.type)) errors.primaryAction = `${primaryActionLabel(a.type, a.primaryAction.type) ?? a.primaryAction.type} is not available for this announcement type`;
  if (a.buttonLayout === "two" && !allowed.secondary.includes(a.secondaryAction.type)) {
    errors.secondaryAction = `${SECONDARY_ACTION_LABEL[a.secondaryAction.type] ?? a.secondaryAction.type} is not available for this announcement type`;
  }
  if (isLocalTime(a)) {
    // Drafts too: the server keeps a window whole or not at all.
    const w = a.localWindow;
    const filled = w ? [w.startDay, w.endDay, w.startTime, w.endTime].filter(Boolean).length : 0;
    if (filled > 0 && filled < 4) {
      if (!errors.windowDays && (!w?.startDay || !w?.endDay)) errors.windowDays = "Choose the first and last day, or clear the window";
      if (!errors.windowTimes && (!w?.startTime || !w?.endTime)) errors.windowTimes = "Choose the start and end time, or clear the window";
    }
    if (w?.startDay && w?.endDay && w.endDay < w.startDay) errors.windowDays = "The last day cannot be before the first day";
    if (w && TIME_RX.test(w.startTime) && TIME_RX.test(w.endTime) && minutesOf(w.endTime) <= minutesOf(w.startTime)) {
      errors.windowTimes = "The end time must be after the start time (windows cannot cross midnight)";
    }
  } else if (a.startsAt && a.endsAt && Date.parse(a.endsAt) <= Date.parse(a.startsAt)) errors.endsAt = "End must be after the start";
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
