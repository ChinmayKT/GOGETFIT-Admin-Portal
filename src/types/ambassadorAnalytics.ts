/**
 * Brand Ambassador Analytics (GET /api/admin/ambassador-analytics). Built on
 * the existing coupon attribution: brand_ambassador_referrals, one per order
 * bought with an ambassador's coupon.
 */
import type { ShareDatePreset } from "./shareAnalytics";

export type EnrollmentStatus = "active" | "notStarted" | "stopped" | "cancelled";

export interface CouponMetrics {
  /** Attributed orders (one referral each), any status. */
  couponUses: number;
  uniqueCouponUsers: number;
  /** Coupon uses whose enrollment is not cancelled. */
  enrollments: number;
  /** Enrollments whose payment is Success - the Finance revenue rule. */
  paidEnrollments: number;
  pendingEnrollments: number;
  cancelledEnrollments: number;
  /** INR, paid enrollments only. */
  revenue: number;
  discountGranted: number;
  /** enrollments ÷ unique coupon users × 100; null without users. */
  couponEnrollmentRate: number | null;
  /** paid ÷ enrollments × 100; null without enrollments. */
  paidEnrollmentRate: number | null;
}

export interface AmbassadorAnalyticsRow extends CouponMetrics {
  id: string;
  name: string | null;
  /** The ambassador's own avatar URL (User.profile.profilePicture), or null. */
  profilePicture?: string | null;
  couponCode: string;
  status: "Active" | "Inactive";
  registeredAt: string | null;
}

export interface AmbassadorAnalytics {
  range: { from: string; to: string; timezone: string };
  /** Share events for ambassador cards are not sent by the app yet. */
  share: {
    tracked: boolean;
    reason?: string;
    /** Present once share tracking exists: share button taps and completed shares in the period. */
    clicks?: number;
    shared?: number;
    /** Per ambassador id, when tracked. */
    byAmbassador?: Record<string, { clicks: number; shared: number }>;
    /** Per business day, when tracked. */
    daily?: { day: string; clicks: number; shared: number }[];
  };
  totals: CouponMetrics & { totalAmbassadors: number; activeAmbassadors: number; ambassadorsWithCouponUse: number };
  ambassadors: AmbassadorAnalyticsRow[];
  /** Business days with at least one coupon use, ascending. */
  daily: (CouponMetrics & { day: string })[];
  plans: (CouponMetrics & { id: string; name: string | null })[];
  statusBreakdown: { enrollmentStatus: EnrollmentStatus; paymentStatus: string; count: number }[];
  planOptions: { id: string; name: string | null }[];
}

export interface AmbassadorAnalyticsQuery {
  from: string;
  to: string;
  ambassadorId?: string;
  couponCode?: string;
  planId?: string;
  enrollmentStatus?: EnrollmentStatus;
  paymentStatus?: string;
}

export interface AmbassadorFilters {
  preset: ShareDatePreset;
  customFrom: string;
  customTo: string;
  ambassadorId: string | "all";
  couponCode: string | "all";
  planId: string | "all";
  enrollmentStatus: EnrollmentStatus | "all";
  paymentStatus: "Success" | "Pending" | "all";
}
