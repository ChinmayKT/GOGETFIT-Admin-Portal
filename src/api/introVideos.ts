import { apiRequest } from "./client";
import type { Pagination } from "../types/admin";
import type { IntroVideo, IntroVideoInput, IntroVideoStatus } from "../types/introVideo";

/**
 * Introductory Videos admin API - gated by requireAuth + requireRole("admin")
 * on the server; paged, searched and sorted in MongoDB (the Workouts API's
 * shape, on its own endpoints).
 */

export interface IntroVideoListParams extends Record<string, unknown> {
  search?: string;
  status?: IntroVideoStatus;
  page?: number;
  pageSize?: number;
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

/** In the { rows, total } shape usePagedQuery expects. */
export async function listIntroVideos(params: IntroVideoListParams = {}) {
  const data = await apiRequest<{ introVideos: IntroVideo[]; pagination: Pagination }>(
    `/admin/intro-videos${toQuery(params)}`,
  );
  return { rows: data.introVideos, total: data.pagination.total, pagination: data.pagination };
}

type One = { introVideo: IntroVideo };

export async function getIntroVideo(id: string): Promise<IntroVideo> {
  return (await apiRequest<One>(`/admin/intro-videos/${id}`)).introVideo;
}

export async function createIntroVideo(input: IntroVideoInput): Promise<IntroVideo> {
  return (await apiRequest<One>("/admin/intro-videos", { method: "POST", body: input })).introVideo;
}

/** Only the supplied fields change. Media is untouched by a text edit. */
export async function updateIntroVideo(
  id: string,
  input: Partial<IntroVideoInput> & { status?: IntroVideoStatus },
): Promise<IntroVideo> {
  return (await apiRequest<One>(`/admin/intro-videos/${id}`, { method: "PUT", body: input })).introVideo;
}

/** Archives (soft delete): it leaves the app, and can be restored. */
export async function archiveIntroVideo(id: string): Promise<IntroVideo> {
  return (await apiRequest<One>(`/admin/intro-videos/${id}`, { method: "DELETE" })).introVideo;
}

export async function restoreIntroVideo(id: string): Promise<IntroVideo> {
  return (await apiRequest<One>(`/admin/intro-videos/${id}/restore`, { method: "POST" })).introVideo;
}

/** Uploads the .mp4 as the raw request body. */
export async function uploadIntroVideoFile(id: string, file: File): Promise<IntroVideo> {
  return (await apiRequest<One>(`/admin/intro-videos/${id}/video`, { method: "PUT", file })).introVideo;
}

export async function removeIntroVideoFile(id: string): Promise<IntroVideo> {
  return (await apiRequest<One>(`/admin/intro-videos/${id}/video`, { method: "DELETE" })).introVideo;
}

export async function uploadIntroVideoThumbnail(id: string, file: File): Promise<IntroVideo> {
  return (await apiRequest<One>(`/admin/intro-videos/${id}/thumbnail`, { method: "PUT", file })).introVideo;
}

export async function removeIntroVideoThumbnail(id: string): Promise<IntroVideo> {
  return (await apiRequest<One>(`/admin/intro-videos/${id}/thumbnail`, { method: "DELETE" })).introVideo;
}
