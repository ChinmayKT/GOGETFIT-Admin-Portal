import { apiRequest } from "./client";
import type { DashboardAnalytics } from "../types/dashboard";

/** Dashboard analytics - requireAuth + requireRole("admin") on the server. */
export async function getDashboardAnalytics(months = 12): Promise<DashboardAnalytics> {
  return apiRequest<DashboardAnalytics>(`/admin/dashboard/analytics?months=${months}`);
}
