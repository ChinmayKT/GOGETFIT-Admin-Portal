export type PaymentStatus = "Success" | "Pending" | "Failed" | "Refunded" | "Partially Refunded";
export type PaymentMethod = "UPI" | "Credit Card" | "Debit Card" | "Net Banking" | "Wallet";
export type PaymentKind = "Enrollment" | "Renewal" | "Challenge" | "Store";
export type BusinessType = "Coaching Plans" | "Renewals" | "Challenges" | "Other";

export interface Payment {
  id: string;
  paymentNumber: string;
  transactionRef: string;
  clientId: string;
  clientName: string;
  coachId: string;
  coachName: string;
  packageId: string;
  packageName: string;
  kind: PaymentKind;
  businessType: BusinessType;
  originalAmount: number;
  discount: number;
  finalAmount: number;
  /** Portion of finalAmount actually refunded — 0 unless status is Refunded/Partially Refunded. */
  refundedAmount: number;
  /** finalAmount net of any refund — what actually counts toward recognized revenue. */
  netAmount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  gateway: string;
  createdAt: string;
}

export type TransactionType = "Payment" | "Refund" | "Adjustment" | "Renewal";

export interface FinanceTransaction {
  id: string;
  transactionNumber: string;
  paymentId: string | null;
  clientId: string;
  clientName: string;
  type: TransactionType;
  amount: number;
  status: "Success" | "Pending" | "Failed";
  gateway: string;
  createdAt: string;
}

export type RefundStatus = "Requested" | "Processing" | "Completed" | "Rejected";

export interface Refund {
  id: string;
  refundNumber: string;
  paymentId: string;
  clientId: string;
  clientName: string;
  originalAmount: number;
  refundAmount: number;
  reason: string;
  requestedBy: string;
  status: RefundStatus;
  createdAt: string;
}

export type SubscriptionStatus = "Active" | "Expiring Soon" | "Expired" | "Renewed" | "Cancelled";

export interface Subscription {
  id: string;
  clientId: string;
  clientName: string;
  coachId: string;
  coachName: string;
  packageName: string;
  startDate: string;
  endDate: string;
  status: SubscriptionStatus;
  revenue: number;
}

export interface CoachPerformanceBreakdown {
  revenue: number;
  acquisition: number;
  retention: number;
  engagement: number;
}

export type CoachTier = "Excellent" | "Strong" | "Good" | "Needs Attention";

export interface CoachFinancialPerformance {
  coachId: string;
  coachName: string;
  level: number;
  activeClients: number;
  newClients: number;
  renewals: number;
  revenue: number;
  revenuePerClient: number;
  retentionPct: number;
  performanceScore: number;
  performanceBreakdown: CoachPerformanceBreakdown;
  tier: CoachTier;
  capacity: number;
  utilizationPct: number;
  pendingAssignments: number;
  rank: number;
}

export interface CoachAcquisition {
  coachId: string;
  coachName: string;
  newClientsAcquired: number;
  acquisitionRevenue: number;
  percentOfNewClients: number;
}

export interface CoachFunnelStage {
  stage: "Leads" | "Enrolled" | "Started" | "Active" | "Renewed" | "Completed";
  count: number;
}

export interface RevenuePoint {
  label: string;
  revenue: number;
  payments: number;
  enrollments: number;
  refunds: number;
}

export interface FinanceOverviewKpis {
  totalRevenue: number;
  revenueGrowthPct: number;
  thisMonthRevenue: number;
  thisMonthGrowthPct: number;
  successfulPayments: number;
  successRatePct: number;
  newEnrollments: number;
  newEnrollmentsGrowthPct: number;
  refundsTotal: number;
  refundsPctOfRevenue: number;
  averageOrderValue: number;
  aovGrowthPct: number;
}

export interface RevenueByCategory {
  label: BusinessType;
  value: number;
  pct: number;
}

/** One purchased plan in GET /api/admin/finance/revenue/packages, ranked by revenue collected. */
export interface RevenueByPackage {
  rank: number;
  planId: string;
  packageName: string;
  planType: string | null;
  durationWeeks: number | null;
  /** The plan is archived; its past revenue still counts. */
  archived: boolean;
  /** Successful, non-deleted enrollments of this plan. */
  purchases: number;
  /** Sum of the amounts actually paid (INR). */
  revenue: number;
  /** Share of totalRevenue. */
  pct: number;
}

export interface RevenueByPackageSummary {
  generatedAt: string;
  totalRevenue: number;
  successfulPayments: number;
  packages: RevenueByPackage[];
}

export interface BusinessHealth {
  clientGrowthPct: number;
  revenueGrowthPct: number;
  renewalRatePct: number;
  paymentSuccessPct: number;
  refundRatePct: number;
  coachUtilizationPct: number;
  overall: "Strong" | "Stable" | "Needs Attention";
}

export interface FinanceInsight {
  id: string;
  tone: "warning" | "success" | "info";
  message: string;
  actionLabel?: string;
  actionPath?: string;
}

export interface SubscriptionsSummary {
  activeCount: number;
  expiringSoonCount: number;
  expiredCount: number;
  renewedCount: number;
  cancelledCount: number;
  upcomingRenewals: number;
  expectedRenewalRevenue: number;
  renewalRatePct: number;
  churnRatePct: number;
}

/**
 * GET /api/admin/finance/revenue/business-types - the server's classification of
 * every successful, non-deleted enrollment payment: an ambassador-coupon order is
 * Brand Ambassadors; otherwise a client's first purchase is Coaching Plans and
 * every later purchase is Renewals. The three always add up to totalRevenue.
 */
export type RevenueBusinessTypeKey = "brandAmbassadors" | "coachingPlans" | "renewals";

export interface RevenueBusinessTypeCategory {
  key: RevenueBusinessTypeKey;
  label: string;
  revenue: number;
  payments: number;
  pct: number;
}

/** One side of New vs Renewal: purchases by their position in the client's history. */
export interface PurchaseSide {
  payments: number;
  revenue: number;
  clients: number;
  /** Brand Ambassador orders inside this side - already counted above, never extra. */
  viaAmbassador: { payments: number; revenue: number };
}

export interface RevenueByBusinessTypeSummary {
  generatedAt: string;
  totalRevenue: number;
  successfulPayments: number;
  categories: RevenueBusinessTypeCategory[];
  /** 1st purchase = new enrollment, 2nd+ = renewal; the two add up to totalRevenue. */
  newVsRenewal: { newEnrollments: PurchaseSide; renewals: PurchaseSide };
  renewingClients: number;
  payingClients: number;
  otherCurrencies: Record<string, number>;
}

/** One coach in GET /api/admin/finance/revenue/coaches - attributed by the enrollment's own coach. */
export interface CoachRevenueRow {
  rank: number;
  coachId: string;
  coachName: string;
  coachStatus: string | null;
  enrollments: number;
  clients: number;
  revenue: number;
  pct: number;
}

export interface RevenueByCoachSummary {
  generatedAt: string;
  totalRevenue: number;
  successfulPayments: number;
  byRevenue: CoachRevenueRow[];
  byEnrollments: CoachRevenueRow[];
  /** Paid enrollments with no resolved coach - shown apart, never given to a coach. */
  unassigned: { enrollments: number; clients: number; revenue: number; pct: number } | null;
}

/** GET /api/admin/finance/overview/kpis - the Finance Overview cards, from real payments. */
export interface FinanceKpis {
  generatedAt: string;
  period: { today: string; monthStart: string; comparisonStart: string; comparisonEnd: string };
  totalRevenue: number;
  thisMonthRevenue: number;
  lastMonthSamePeriodRevenue: number;
  /** Null when the comparison period had nothing to compare against. */
  thisMonthGrowthPct: number | null;
  successfulPayments: number;
  paymentsRecorded: number;
  successRatePct: number | null;
  newEnrollmentsThisMonth: number;
  newEnrollmentsLastMonthSamePeriod: number;
  newEnrollmentsGrowthPct: number | null;
  /** No refund records exist in the system yet. */
  refundsTotal: number;
  refundsRecorded: number;
  averageOrderValue: number;
  averageOrderValueThisMonth: number;
  averageOrderValueLastMonthSamePeriod: number;
  aovGrowthPct: number | null;
}
