import type { Announcement, AnnouncementInput, PublishState } from "../../types/announcements";
import { ApiError } from "../../api/client";
import * as api from "../../api/announcements";
import type { AnnouncementListParams } from "../../api/announcements";
import { resolveMediaUrl } from "../../api/media";

/**
 * Where App Announcements are kept: the backend's /api/admin/announcements.
 * The pages talk to this module only; it adds the image upload step and turns
 * a 404 into NotFoundError.
 */
export const IS_SAMPLE_DATA = false;

export class NotFoundError extends Error {
  constructor() {
    super("Announcement not found");
  }
}

/** Stored image paths (/uploads/...) are served by the media host. */
const shown = (a: Announcement): Announcement => ({ ...a, imageUrl: resolveMediaUrl(a.imageUrl) });

const notFoundAware = async (call: Promise<Announcement>): Promise<Announcement> => {
  try {
    return shown(await call);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) throw new NotFoundError();
    throw error;
  }
};

export async function listAnnouncements(params: AnnouncementListParams = {}) {
  const result = await api.listAnnouncements(params);
  return { ...result, rows: result.rows.map(shown) };
}

export const getAnnouncement = (id: string): Promise<Announcement> => notFoundAware(api.getAnnouncement(id));

/** A chosen image is a data: URL until uploaded; turn it back into a file. */
function toBlob(dataUrl: string): Blob {
  const [head, data = ""] = dataUrl.split(",", 2);
  const type = /^data:([^;,]+)/.exec(head)?.[1] ?? "application/octet-stream";
  const bytes = head.includes(";base64") ? Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(data));
  return new Blob([bytes], { type });
}

/**
 * The image after the record: a new picture is uploaded, a removed one is
 * deleted, an unchanged one (its saved URL) is left alone.
 */
async function syncImage(saved: Announcement, wanted: string | null): Promise<Announcement> {
  if (wanted?.startsWith("data:")) return api.uploadAnnouncementImage(saved.id, toBlob(wanted));
  if (!wanted && saved.imageUrl) return api.removeAnnouncementImage(saved.id);
  return saved;
}

export async function createAnnouncement(input: AnnouncementInput, state: PublishState): Promise<Announcement> {
  // Saved as a draft first when it has a new picture, so the app never shows
  // the published popup without the image the admin chose.
  const hasNewImage = Boolean(input.imageUrl?.startsWith("data:"));
  const created = await api.createAnnouncement(input, hasNewImage && state === "published" ? "draft" : state);
  const withImage = await syncImage(created, input.imageUrl);
  return shown(hasNewImage && state === "published" ? await api.publishAnnouncement(withImage.id) : withImage);
}

export async function updateAnnouncement(id: string, input: AnnouncementInput, state?: PublishState): Promise<Announcement> {
  const saved = await notFoundAware(api.updateAnnouncement(id, input, state));
  return shown(await syncImage(saved, input.imageUrl));
}

/** Pause, or publish (a paused announcement is resumed). */
export function setAnnouncementState(id: string, state: "paused" | "published", from?: PublishState): Promise<Announcement> {
  if (state === "paused") return notFoundAware(api.pauseAnnouncement(id));
  return notFoundAware(from === "paused" ? api.resumeAnnouncement(id) : api.publishAnnouncement(id));
}

export const duplicateAnnouncement = (id: string): Promise<Announcement> => notFoundAware(api.duplicateAnnouncement(id));

export async function deleteAnnouncement(id: string): Promise<void> {
  try {
    await api.deleteAnnouncement(id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) throw new NotFoundError();
    throw error;
  }
}

export const getAnnouncementAnalytics = api.getAnnouncementAnalytics;

/** A readable reason from the server (validation, conflict), or a fallback. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError && error.status > 0 && error.status < 500 ? error.message : fallback;
}
