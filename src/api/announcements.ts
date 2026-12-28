import { apiRequest } from "./client";
import type { Pagination } from "../types/admin";
import type { Announcement, AnnouncementInput, AnnouncementStatus, PublishState } from "../types/announcements";

/**
 * App Announcements - /api/admin/announcements, admin role only on the server.
 * The image is its own upload (the file as the raw body), sent after the
 * announcement is saved, like banners.
 */

export interface AnnouncementListParams extends Record<string, unknown> {
  search?: string;
  status?: AnnouncementStatus | "";
  type?: string;
  audience?: string;
  platform?: "android" | "ios" | "";
  date?: string;
  page?: number;
  pageSize?: number;
}

/** Counts over every announcement, whatever the filters. */
export interface AnnouncementSummary {
  total: number;
  draft: number;
  scheduled: number;
  active: number;
  paused: number;
  expired: number;
}

export interface AnnouncementAnalytics {
  totals: {
    impressions: number;
    uniqueUsers: number;
    dismissals: number;
    acknowledgements: number;
    primaryClicks: number;
    secondaryClicks: number;
    navigationFailures: number;
    ctr: number;
    ackRate: number;
  };
  platforms: Record<"android" | "ios", { impressions: number; uniqueUsers: number; clicks: number }>;
  daily: { day: string; impressions: number; clicks: number }[];
}

const toQuery = (params: Record<string, unknown>): string => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
};

type One = { announcement: Announcement };
const BASE = "/admin/announcements";

/** Exactly the fields the server accepts; the image travels separately. */
const EDITABLE = [
  "name", "type", "badgeLabel", "badgeColor", "title", "message", "buttonLayout", "primaryText", "primaryAction",
  "secondaryText", "secondaryAction", "audience", "frequency", "startsAt", "endsAt", "timezone", "priority",
  "scheduleMode", "localWindow",
] as const satisfies readonly (keyof AnnouncementInput)[];

/** A Talks video not yet picked is not a destination the server knows: an unfinished draft target. */
const wire = <A extends { type: string; target: string; targetId?: string }>(a: A): A =>
  a.type === "appScreen" && a.target === "talkVideo" ? { ...a, target: "", targetId: undefined } : a;

const body = (input: AnnouncementInput) => ({
  ...Object.fromEntries(EDITABLE.map((key) => [key, input[key]])),
  primaryAction: wire(input.primaryAction),
  secondaryAction: wire(input.secondaryAction),
});

export async function listAnnouncements(params: AnnouncementListParams = {}) {
  const data = await apiRequest<{ announcements: Announcement[]; pagination: Pagination; summary: AnnouncementSummary }>(`${BASE}${toQuery(params)}`);
  return { rows: data.announcements, total: data.pagination.total, summary: data.summary };
}

export async function getAnnouncement(id: string): Promise<Announcement> {
  return (await apiRequest<One>(`${BASE}/${id}`)).announcement;
}

export async function createAnnouncement(input: AnnouncementInput, state: PublishState): Promise<Announcement> {
  return (await apiRequest<One>(BASE, { method: "POST", body: { ...body(input), state } })).announcement;
}

export async function updateAnnouncement(id: string, input: AnnouncementInput, state?: PublishState): Promise<Announcement> {
  return (await apiRequest<One>(`${BASE}/${id}`, { method: "PATCH", body: { ...body(input), ...(state ? { state } : {}) } })).announcement;
}

export async function publishAnnouncement(id: string): Promise<Announcement> {
  return (await apiRequest<One>(`${BASE}/${id}/publish`, { method: "POST" })).announcement;
}

export async function pauseAnnouncement(id: string): Promise<Announcement> {
  return (await apiRequest<One>(`${BASE}/${id}/pause`, { method: "POST" })).announcement;
}

export async function resumeAnnouncement(id: string): Promise<Announcement> {
  return (await apiRequest<One>(`${BASE}/${id}/resume`, { method: "POST" })).announcement;
}

export async function duplicateAnnouncement(id: string): Promise<Announcement> {
  return (await apiRequest<One>(`${BASE}/${id}/duplicate`, { method: "POST" })).announcement;
}

/** Refused (409) while the announcement is scheduled or live. */
export async function deleteAnnouncement(id: string): Promise<void> {
  await apiRequest(`${BASE}/${id}`, { method: "DELETE" });
}

export async function uploadAnnouncementImage(id: string, file: Blob): Promise<Announcement> {
  return (await apiRequest<One>(`${BASE}/${id}/image`, { method: "PUT", file })).announcement;
}

export async function removeAnnouncementImage(id: string): Promise<Announcement> {
  return (await apiRequest<One>(`${BASE}/${id}/image`, { method: "DELETE" })).announcement;
}

export async function getAnnouncementAnalytics(id: string, range: { from?: string; to?: string } = {}): Promise<AnnouncementAnalytics> {
  return apiRequest<AnnouncementAnalytics>(`${BASE}/${id}/analytics${toQuery(range)}`);
}
