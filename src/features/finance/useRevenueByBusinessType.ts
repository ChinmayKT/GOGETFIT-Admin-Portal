import { getFinanceOverviewKpis, getRevenueByBusinessType, getRevenueByCoach, getRevenueByPackage } from "../../api/finance";
import { useFinanceResource } from "./useFinanceResource";

/** The server's Brand Ambassadors / Coaching Plans / Renewals split - one source for every finance view. */
export const useRevenueByBusinessType = () => useFinanceResource(getRevenueByBusinessType);

/** The server's revenue per purchased plan - one source for Finance Overview and the Revenue tab. */
export const useRevenueByPackage = () => useFinanceResource(getRevenueByPackage);

/** The server's enrollments and revenue per coach of the purchase. */
export const useRevenueByCoach = () => useFinanceResource(getRevenueByCoach);

/** The Finance Overview KPI cards from real payments. */
export const useFinanceKpis = () => useFinanceResource(getFinanceOverviewKpis);
