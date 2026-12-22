import { apiRequest } from "./client";
import type { AppAnalytics } from "../types/appAnalytics";

/** App Analytics - active-user counts and series, admin only (requireRole("admin") on the server). */
export function getAppAnalytics(): Promise<AppAnalytics> {
  return apiRequest<AppAnalytics>("/admin/app-analytics");
}
