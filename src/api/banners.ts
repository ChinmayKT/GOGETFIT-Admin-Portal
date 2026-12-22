import { apiRequest } from "./client";
import type { Pagination } from "../types/admin";
import type { Banner, BannerInput } from "../types/content";

/**
 * Home carousel banners - /api/admin/banners, admin role only on the server.
 * The image is its own upload (the cropped file as the raw body), sent after
 * the banner is saved; the app only shows banners that have one.
 */

/** The app's banner card ratio (hero_carousel.dart `_bannerAspect`) - keep the two equal. */
export const BANNER_ASPECT = 849 / 450;
/** 2x the original 849 x 450 artwork. */
export const BANNER_OUTPUT_WIDTH = 1698;

export interface BannerListParams extends Record<string, unknown> {
  search?: string;
  status?: "active" | "inactive" | "";
  page?: number;
  pageSize?: number;
}

const toQuery = (params: Record<string, unknown>): string => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
};

type One = { banner: Banner };

/** In the { rows, total } shape usePagedQuery expects, in carousel order. */
export async function listBanners(params: BannerListParams = {}) {
  const data = await apiRequest<{ banners: Banner[]; pagination: Pagination }>(`/admin/banners${toQuery(params)}`);
  return { rows: data.banners, total: data.pagination.total };
}

export async function getBanner(id: string): Promise<Banner> {
  return (await apiRequest<One>(`/admin/banners/${id}`)).banner;
}

export async function createBanner(input: BannerInput): Promise<Banner> {
  return (await apiRequest<One>("/admin/banners", { method: "POST", body: input })).banner;
}

export async function updateBanner(id: string, patch: Partial<BannerInput>): Promise<Banner> {
  return (await apiRequest<One>(`/admin/banners/${id}`, { method: "PATCH", body: patch })).banner;
}

/** Removes the banner and its image file. */
export async function deleteBanner(id: string): Promise<void> {
  await apiRequest(`/admin/banners/${id}`, { method: "DELETE" });
}

/** A video banner is 3 to 5 seconds long (the server checks it too). */
export const BANNER_VIDEO_SECONDS = { min: 3, max: 5 };

/** A GIF or an MP4, uploaded as is (no crop) - its bytes must match [type]. */
export async function uploadBannerMedia(id: string, type: "gif" | "video", file: Blob): Promise<Banner> {
  return (await apiRequest<One>(`/admin/banners/${id}/media?type=${type}`, { method: "PUT", file })).banner;
}

export async function uploadBannerImage(id: string, file: Blob): Promise<Banner> {
  return (await apiRequest<One>(`/admin/banners/${id}/image`, { method: "PUT", file })).banner;
}

/** Moves a banner to a 1-based slot in the carousel; the server renumbers every banner 1..n. */
export async function moveBanner(id: string, position: number): Promise<Banner> {
  return (await apiRequest<One>(`/admin/banners/${id}/move`, { method: "POST", body: { position } })).banner;
}
