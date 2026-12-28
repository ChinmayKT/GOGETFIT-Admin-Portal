import { apiRequest } from "./client";
import { PAGE_SIZE } from "../constants/pagination";
import type { Pagination } from "../types/admin";
import type { Talk, TalkFilter, TalkInput, TalkPreview, TalksStats } from "../types/talk";

/**
 * TALKS admin API - /api/admin/talks, gated by requireAuth + requireRole("admin")
 * on the server. A talk is a YouTube link: the server validates it and fetches
 * the title, channel and thumbnail from YouTube (oEmbed, no API key).
 */

export interface TalkListParams extends Record<string, unknown> {
  search?: string;
  status?: TalkFilter;
  page?: number;
  sortKey?: string;
  sortDir?: "asc" | "desc";
}

const toQuery = (params: Record<string, unknown>): string => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
};

type One = { talk: Talk };

/** One page of PAGE_SIZE talks, in the { rows, total } shape usePagedQuery expects. */
export async function listTalks(params: TalkListParams = {}) {
  const data = await apiRequest<{ talks: Talk[]; pagination: Pagination }>(`/admin/talks${toQuery({ ...params, pageSize: PAGE_SIZE })}`);
  return { rows: data.talks, total: data.pagination.total, pagination: data.pagination };
}

export async function getTalksStats(): Promise<TalksStats> {
  return (await apiRequest<{ stats: TalksStats }>("/admin/talks/stats")).stats;
}

/** What a pasted link resolves to (id, canonical URL, YouTube metadata, an existing talk) - nothing is saved. */
export async function previewTalk(youtubeUrl: string): Promise<TalkPreview> {
  return (await apiRequest<{ preview: TalkPreview }>("/admin/talks/preview", { method: "POST", body: { youtubeUrl } })).preview;
}

export async function getTalk(id: string): Promise<Talk> {
  return (await apiRequest<One>(`/admin/talks/${id}`)).talk;
}

export async function createTalk(input: TalkInput): Promise<Talk> {
  return (await apiRequest<One>("/admin/talks", { method: "POST", body: input })).talk;
}

export async function updateTalk(id: string, input: TalkInput): Promise<Talk> {
  return (await apiRequest<One>(`/admin/talks/${id}`, { method: "PUT", body: input })).talk;
}

/** Permanently deletes a talk that is not published (the server refuses a published one). */
export async function deleteTalk(id: string): Promise<void> {
  await apiRequest(`/admin/talks/${id}`, { method: "DELETE" });
}

export async function publishTalk(id: string): Promise<Talk> {
  return (await apiRequest<One>(`/admin/talks/${id}/publish`, { method: "PATCH" })).talk;
}

export async function unpublishTalk(id: string): Promise<Talk> {
  return (await apiRequest<One>(`/admin/talks/${id}/unpublish`, { method: "PATCH" })).talk;
}

export async function archiveTalk(id: string): Promise<Talk> {
  return (await apiRequest<One>(`/admin/talks/${id}/archive`, { method: "PATCH" })).talk;
}

export async function restoreTalk(id: string): Promise<Talk> {
  return (await apiRequest<One>(`/admin/talks/${id}/restore`, { method: "PATCH" })).talk;
}

/** Fetches YouTube's oEmbed metadata again (an edited title is kept). */
export async function refreshTalkMetadata(id: string): Promise<Talk> {
  return (await apiRequest<One>(`/admin/talks/${id}/refresh-metadata`, { method: "POST" })).talk;
}

/** The admin's own thumbnail (already cropped), as the raw request body. */
export async function uploadTalkThumbnail(id: string, file: Blob): Promise<Talk> {
  return (await apiRequest<One>(`/admin/talks/${id}/thumbnail`, { method: "PUT", file })).talk;
}

/** Back to YouTube's thumbnail. */
export async function removeTalkThumbnail(id: string): Promise<Talk> {
  return (await apiRequest<One>(`/admin/talks/${id}/thumbnail`, { method: "DELETE" })).talk;
}
