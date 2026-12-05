import { GlassCard } from "../../../components/ui/GlassCard";
import { BusinessTypeBreakdown } from "../BusinessTypeBreakdown";
import { useRevenueByBusinessType } from "../useRevenueByBusinessType";
import styles from "../RevenueAnalyticsPage.module.css";

export function ByBusinessTypeSection() {
  const { data, loading, error, retry } = useRevenueByBusinessType();

  return (
    <GlassCard>
      <p className="text-title" style={{ marginBottom: 8 }}>Revenue by Business Type</p>
      <p className={styles.note} style={{ marginTop: 0, marginBottom: 16 }}>
        Successful payments only. Brand Ambassadors: plans bought with an ambassador&apos;s coupon. Coaching Plans: a client&apos;s
        first plan. Renewals: every later plan the same client bought.
      </p>
      <BusinessTypeBreakdown data={data} loading={loading} error={error} onRetry={retry} />
    </GlassCard>
  );
}
