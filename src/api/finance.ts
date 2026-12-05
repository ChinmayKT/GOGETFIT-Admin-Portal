import { apiRequest } from "./client";
import type { FinanceKpis, RevenueByBusinessTypeSummary, RevenueByCoachSummary, RevenueByPackageSummary } from "../types/finance";

/** Finance admin API - requireAuth + requireRole("admin") on the server. */
export async function getRevenueByBusinessType(): Promise<RevenueByBusinessTypeSummary> {
  return apiRequest<RevenueByBusinessTypeSummary>("/admin/finance/revenue/business-types");
}

/** Every purchased plan ranked by the revenue actually collected for it. */
export async function getRevenueByPackage(): Promise<RevenueByPackageSummary> {
  return apiRequest<RevenueByPackageSummary>("/admin/finance/revenue/packages");
}

/** Enrollments and revenue per coach of the purchase, ranked two ways. */
export async function getRevenueByCoach(): Promise<RevenueByCoachSummary> {
  return apiRequest<RevenueByCoachSummary>("/admin/finance/revenue/coaches");
}

/** The Finance Overview KPI cards. */
export async function getFinanceOverviewKpis(): Promise<FinanceKpis> {
  return apiRequest<FinanceKpis>("/admin/finance/overview/kpis");
}
