import { apiRequest } from "./client";
import type { AmbassadorAnalytics, AmbassadorAnalyticsQuery } from "../types/ambassadorAnalytics";

/** Brand Ambassador Analytics - admin only (requireAuth + requireRole("admin") on the server). */
export async function getAmbassadorAnalytics(query: AmbassadorAnalyticsQuery): Promise<AmbassadorAnalytics> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value) search.set(key, String(value));
  return apiRequest<AmbassadorAnalytics>(`/admin/ambassador-analytics?${search.toString()}`);
}
