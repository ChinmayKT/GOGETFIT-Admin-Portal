import { apiRequest } from "./client";
import { PAGE_SIZE } from "../constants/pagination";
import type {
  ShareActivityKey,
  ShareAnalyticsDataset,
  ShareContentDetail,
  ShareContentRow,
  ShareQuery,
  ShareUserDetail,
  ShareUserRow,
} from "../types/shareAnalytics";

/**
 * Share Analytics, admin only (requireRole("admin") on the server). Every
 * figure is aggregated on the server for the period (inclusive yyyy-mm-dd
 * business days) and the content type / platform filters; the rankings come
 * 25 per page with search and sort applied over the whole set.
 */
const qs = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== "") search.set(key, String(value));
  const s = search.toString();
  return s ? `?${s}` : "";
};

export function getShareAnalytics(query: ShareQuery): Promise<ShareAnalyticsDataset> {
  return apiRequest<ShareAnalyticsDataset>(`/admin/share-analytics${qs({ ...query })}`);
}

export interface ShareRankingParams extends ShareQuery {
  page: number;
  search?: string;
  sort?: string;
  dir?: "asc" | "desc";
  /** Members only: app selections 10+ / 3-9 / 1-2. */
  activity?: ShareActivityKey;
}

export async function listShareUsers(params: ShareRankingParams): Promise<{ rows: ShareUserRow[]; total: number }> {
  const data = await apiRequest<{ users: ShareUserRow[]; pagination: { total: number } }>(`/admin/share-analytics/users${qs({ ...params, pageSize: PAGE_SIZE })}`);
  return { rows: data.users, total: data.pagination.total };
}

export async function listShareContents(params: ShareRankingParams): Promise<{ rows: ShareContentRow[]; total: number }> {
  const data = await apiRequest<{ contents: ShareContentRow[]; pagination: { total: number } }>(`/admin/share-analytics/contents${qs({ ...params, pageSize: PAGE_SIZE })}`);
  return { rows: data.contents, total: data.pagination.total };
}

export function getShareContent(id: string, query: ShareQuery): Promise<ShareContentDetail> {
  return apiRequest<ShareContentDetail>(`/admin/share-analytics/contents/${encodeURIComponent(id)}${qs({ ...query })}`);
}

export function getShareUser(id: string, query: ShareQuery, page = 1): Promise<ShareUserDetail> {
  return apiRequest<ShareUserDetail>(`/admin/share-analytics/users/${encodeURIComponent(id)}${qs({ ...query, page, pageSize: PAGE_SIZE })}`);
}
