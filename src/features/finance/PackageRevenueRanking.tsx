import { EmptyState } from "../../components/feedback/EmptyState";
import { ErrorState } from "../../components/feedback/ErrorState";
import { SkeletonRows } from "../../components/feedback/Skeleton";
import { formatCurrencyINR } from "../../utils/format";
import type { RevenueByPackageSummary } from "../../types/finance";
import styles from "./PackageRevenueRanking.module.css";

interface Props {
  data: RevenueByPackageSummary | null;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  /** Show only the top N (Finance Overview); omit for the full list (Revenue tab). */
  limit?: number;
}

/**
 * Plans ranked by the revenue actually collected for them (server figures):
 * name, successful purchases, revenue, share of total, and a bar relative to
 * the top plan. Identical numbers wherever it is shown.
 */
export function PackageRevenueRanking({ data, loading, error, onRetry, limit }: Props) {
  if (loading && !data) return <SkeletonRows rows={limit ?? 6} columns={3} />;
  if (error && !data) return <ErrorState description="We couldn't load revenue by plan." onRetry={onRetry} />;
  if (!data || data.packages.length === 0) {
    return <EmptyState title="No plan revenue yet" description="Plans appear here once one is bought and paid for." />;
  }
  const rows = limit ? data.packages.slice(0, limit) : data.packages;
  const max = Math.max(1, data.packages[0].revenue);
  const hidden = data.packages.length - rows.length;

  return (
    <div className={styles.list}>
      {rows.map((p) => (
        <div key={p.planId} className={styles.row}>
          <span className={`${styles.rank} ${p.rank === 1 ? styles.rankTop : ""}`}>{p.rank}</span>
          <div className={styles.info}>
            <div className={styles.top}>
              <span className={styles.name} title={p.packageName}>{p.packageName}</span>
              <span className={styles.figures}>
                <span className={`text-numeric ${styles.revenue}`}>{formatCurrencyINR(p.revenue)}</span>
                <span className={styles.pct}>{p.pct.toFixed(1)}%</span>
              </span>
            </div>
            <div className={styles.barTrack}>
              <div className={styles.barFill} style={{ width: `${(p.revenue / max) * 100}%` }} />
            </div>
            <p className={styles.meta}>
              {p.purchases} purchase{p.purchases === 1 ? "" : "s"}
              {p.archived ? " · archived plan" : ""}
            </p>
          </div>
        </div>
      ))}
      <div className={styles.footer}>
        <span>
          {data.successfulPayments} successful payments{hidden > 0 ? ` · ${hidden} more plan${hidden === 1 ? "" : "s"} on the Revenue tab` : ""}
        </span>
        <span className="text-numeric">{formatCurrencyINR(data.totalRevenue)}</span>
      </div>
    </div>
  );
}
