import { ApiError } from "../../api/client";
import type { AnnouncementAnalytics, AnnouncementListParams, AnnouncementSummary } from "../../api/announcements";
import type { Announcement, AnnouncementInput, AnnouncementStatus, PublishState } from "../../types/announcements";
import { audiencePlatforms, effectiveStatus, utcToZoned } from "../../features/announcements/logic";
import { SAMPLE_ANNOUNCEMENTS } from "./data";

/**
 * TEST DOUBLE of src/api/announcements.ts: the same functions over an
 * in-memory list seeded with the sample announcements. Used only by the
 * announcement page tests (vi.mock) - the app itself always calls the server.
 */

let store: Announcement[] = structuredClone(SAMPLE_ANNOUNCEMENTS);
const copy = <T,>(value: T): T => structuredClone(value);
const stamp = () => new Date().toISOString();
const withStatus = (a: Announcement): Announcement => ({ ...copy(a), status: effectiveStatus(a) });

export function resetMemoryAnnouncements() {
  store = structuredClone(SAMPLE_ANNOUNCEMENTS);
}

/** Every stored announcement, newest change first - for assertions. */
export function allMemoryAnnouncements(): Announcement[] {
  return [...store].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(withStatus);
}

const find = (id: string) => {
  const found = store.find((a) => a.id === id);
  if (!found) throw new ApiError(404, "ANNOUNCEMENT_NOT_FOUND", "Announcement not found");
  return found;
};

export async function listAnnouncements(params: AnnouncementListParams = {}) {
  const all = allMemoryAnnouncements();
  const count = (s: AnnouncementStatus) => all.filter((a) => a.status === s).length;
  const summary: AnnouncementSummary = { total: all.length, draft: count("draft"), scheduled: count("scheduled"), active: count("active"), paused: count("paused"), expired: count("expired") };
  const q = (params.search ?? "").toLowerCase();
  const rows = all.filter((a) => {
    if (params.status && a.status !== params.status) return false;
    if (params.type && a.type !== params.type) return false;
    if (params.audience && a.audience !== params.audience) return false;
    if (params.platform && !audiencePlatforms(a.audience).includes(params.platform)) return false;
    if (params.date) {
      // As the server: a local-time announcement covers exactly its own day range.
      const local = a.scheduleMode === "localTime";
      const [start, end] = local
        ? [a.localWindow?.startDay ?? "", a.localWindow?.endDay ?? ""]
        : [utcToZoned(a.startsAt, a.timezone).slice(0, 10), utcToZoned(a.endsAt, a.timezone).slice(0, 10)];
      if (!start || !end || params.date < start || params.date > end) return false;
    }
    return !q || [a.name, a.title, a.badgeLabel].some((s) => s.toLowerCase().includes(q));
  });
  const page = params.page ?? 1;
  const size = params.pageSize ?? 20;
  return { rows: rows.slice((page - 1) * size, page * size), total: rows.length, summary };
}

export async function getAnnouncement(id: string): Promise<Announcement> {
  return withStatus(find(id));
}

export async function createAnnouncement(input: AnnouncementInput, state: PublishState): Promise<Announcement> {
  const now = stamp();
  // As the server: every record has a schedule mode; absolute keeps no window.
  const mode = input.scheduleMode ?? "absolute";
  const created: Announcement = { ...copy(input), scheduleMode: mode, localWindow: mode === "localTime" ? (copy(input.localWindow) ?? null) : null, imageUrl: null, id: `ann_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, state, seen: 0, impressions: 0, clicks: 0, createdAt: now, updatedAt: now };
  store.push(created);
  return withStatus(created);
}

export async function updateAnnouncement(id: string, input: AnnouncementInput, state?: PublishState): Promise<Announcement> {
  const current = find(id);
  const { imageUrl: _image, ...fields } = copy(input);
  Object.assign(current, fields, state ? { state } : {}, { updatedAt: stamp() });
  return withStatus(current);
}

const setState = (id: string, state: PublishState) => {
  const current = find(id);
  current.state = state;
  current.updatedAt = stamp();
  return withStatus(current);
};
export const publishAnnouncement = async (id: string) => setState(id, "published");
export const pauseAnnouncement = async (id: string) => setState(id, "paused");
export const resumeAnnouncement = async (id: string) => setState(id, "published");

export async function duplicateAnnouncement(id: string): Promise<Announcement> {
  const source = find(id);
  const { id: _id, state: _state, status: _status, seen: _seen, impressions: _impressions, clicks: _clicks, createdAt: _c, updatedAt: _u, imageUrl, ...input } = copy(source);
  const created = await createAnnouncement({ ...input, imageUrl: null, name: `${source.name} (Copy)` }, "draft");
  const stored = find(created.id);
  stored.imageUrl = imageUrl;
  return withStatus(stored);
}

export async function deleteAnnouncement(id: string): Promise<void> {
  const status = effectiveStatus(find(id));
  if (status === "scheduled" || status === "active") throw new ApiError(409, "ANNOUNCEMENT_LIVE", "Pause the announcement before deleting it");
  store = store.filter((a) => a.id !== id);
}

export async function uploadAnnouncementImage(id: string, _file: Blob): Promise<Announcement> {
  const current = find(id);
  current.imageUrl = `/uploads/announcements/${id}/image.png`;
  return withStatus(current);
}

export async function removeAnnouncementImage(id: string): Promise<Announcement> {
  const current = find(id);
  current.imageUrl = null;
  return withStatus(current);
}

export async function getAnnouncementAnalytics(id: string): Promise<AnnouncementAnalytics> {
  const a = find(id);
  const primary = Math.round(a.clicks * 0.8);
  return {
    totals: { impressions: a.impressions, uniqueUsers: a.seen, dismissals: 0, acknowledgements: a.clicks, primaryClicks: primary, secondaryClicks: a.clicks - primary, navigationFailures: 0, ctr: a.impressions ? a.clicks / a.impressions : 0, ackRate: a.seen ? a.clicks / a.seen : 0 },
    platforms: { android: { impressions: a.impressions, uniqueUsers: a.seen, clicks: a.clicks }, ios: { impressions: 0, uniqueUsers: 0, clicks: 0 } },
    daily: [],
  };
}
