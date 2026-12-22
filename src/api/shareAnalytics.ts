import { apiRequest } from "./client";
import type { ShareAnalyticsDataset } from "../types/shareAnalytics";

/** Share Analytics - every recorded share tap, admin only (requireRole("admin") on the server). */
export function getShareAnalytics(): Promise<ShareAnalyticsDataset> {
  return apiRequest<ShareAnalyticsDataset>("/admin/share-analytics");
}
