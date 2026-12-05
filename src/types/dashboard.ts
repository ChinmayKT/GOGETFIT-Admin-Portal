/** GET /api/admin/dashboard/analytics - every figure computed on the server from the database. */
export interface DashboardKpis {
  /** Every user account (signed up with their number, migrated or admin-created), as the users list counts. */
  totalAppUsers: number;
  /** Unique members with at least one (not deleted) plan enrollment. */
  totalClients: number;
  /** Every (not deleted) plan enrollment, one per purchase. */
  totalEnrollments: number;
  /** Enrollments inside their official days today (IST, end day inclusive). */
  activePlans: number;
  /** All-time INR from successful payments. */
  overallRevenue: number;
  revenueByCurrency: Record<string, number>;
  successfulPayments: number;
}

export interface DashboardAnalytics {
  generatedAt: string;
  /** YYYY-MM, oldest first - the chart window. */
  timezoneMonths: string[];
  kpis: DashboardKpis;
  /** Running totals at each month end: accounts (by creation) and clients (by first purchase). */
  userGrowth: { month: string; newUsers: number; totalUsers: number; newClients: number; totalClients: number }[];
  enrollmentTrends: { month: string; enrollments: number }[];
  revenueTrends: { month: string; revenue: number; payments: number }[];
  planStatus: { active: number; pending: number; completed: number; stopped: number };
}
