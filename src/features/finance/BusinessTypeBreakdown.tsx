import { DonutChart } from "../../components/charts/DonutChart";
import { CHART_SERIES } from "../../components/charts/chartTheme";
import { EmptyState } from "../../components/feedback/EmptyState";
import { ErrorState } from "../../components/feedback/ErrorState";
import { SkeletonChart } from "../../components/feedback/Skeleton";
import { formatCurrencyINR } from "../../utils/format";
import type { RevenueByBusinessTypeSummary } from "../../types/finance";
import styles from "./RevenueAnalyticsPage.module.css";

interface Props {
  data: RevenueByBusinessTypeSummary | null;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  /** "side" puts the list beside the donut (full-width cards); "stacked" puts it below (half-width cards). */
  layout?: "side" | "stacked";
  height?: number;
}

/**
 * Revenue by business type as the server classified it: donut, then each
 * category's amount, payment count and share - the same figures everywhere.
 */
export function BusinessTypeBreakdown({ data, loading, error, onRetry, layout = "side", height = 300 }: Props) {
  if (loading && !data) return <SkeletonChart />;
  if (error && !data) return <ErrorState description="We couldn't load revenue by business type." onRetry={onRetry} />;
  if (!data || data.totalRevenue === 0) {
    return <EmptyState title="No revenue yet" description="Revenue by business type will show up here once payments are recorded." />;
  }
  return (
    <div className={layout === "side" ? styles.chartGrid : styles.chartStack}>
      <DonutChart data={data.categories.map((c) => ({ label: c.label, value: c.revenue }))} height={height} />
      <div className={styles.breakdownList}>
        {data.categories.map((c, i) => (
          <div key={c.key} className={styles.breakdownRow}>
            <span className={styles.breakdownDot} style={{ background: CHART_SERIES[i % CHART_SERIES.length] }} />
            <span className={styles.breakdownLabel}>
              {c.label}
              <span className={styles.breakdownSub}> · {c.payments} payment{c.payments === 1 ? "" : "s"}</span>
            </span>
            <span className={styles.breakdownValue}>{formatCurrencyINR(c.revenue)}</span>
            <span className={styles.breakdownPct}>{c.pct.toFixed(1)}%</span>
          </div>
        ))}
        <div className={styles.breakdownTotal}>
          <span>Total · {data.successfulPayments} successful payments</span>
          <span className="text-numeric">{formatCurrencyINR(data.totalRevenue)}</span>
        </div>
      </div>
    </div>
  );
}
