import { GlassCard } from "../../../components/ui/GlassCard";
import { EmptyState } from "../../../components/feedback/EmptyState";
import { ErrorState } from "../../../components/feedback/ErrorState";
import { SkeletonChart } from "../../../components/feedback/Skeleton";
import { formatCurrencyINR } from "../../../utils/format";
import { useRevenueByBusinessType } from "../useRevenueByBusinessType";
import type { PurchaseSide } from "../../../types/finance";
import styles from "../RevenueAnalyticsPage.module.css";

export function NewVsRenewalSection() {
  const { data, loading, error, retry } = useRevenueByBusinessType();
  const split = data?.newVsRenewal;
  const total = split ? split.newEnrollments.revenue + split.renewals.revenue : 0;
  const newPct = total > 0 && split ? (split.newEnrollments.revenue / total) * 100 : 0;
  const renewalPct = total > 0 ? 100 - newPct : 0;

  return (
    <GlassCard>
      <p className="text-title" style={{ marginBottom: 8 }}>New Enrollments vs. Renewals</p>
      <p className={styles.note} style={{ marginTop: 0, marginBottom: 0 }}>
        A client&apos;s first successful plan purchase is a new enrollment; every later plan they buy is a renewal. An active,
        extended or expired plan without a new paid purchase is not a renewal.
      </p>

      {loading && !data ? (
        <SkeletonChart />
      ) : error && !data ? (
        <ErrorState description="We couldn't load new vs renewal revenue." onRetry={retry} />
      ) : !split || total === 0 ? (
        <EmptyState title="No enrollment or renewal revenue yet" />
      ) : (
        <>
          <div className={styles.splitBar}>
            <div className={styles.splitSegmentNew} style={{ width: `${newPct}%` }} />
            <div className={styles.splitSegmentRenewal} style={{ width: `${renewalPct}%` }} />
          </div>
          <div className={styles.splitLegend}>
            <Side title="New Enrollments" dot="var(--ggf-orange)" side={split.newEnrollments} pct={newPct} unit="first purchase" />
            <Side title="Renewals" dot="var(--chart-neutral-1)" side={split.renewals} pct={renewalPct} unit="renewal" />
          </div>
          <p className={styles.note}>
            Total {formatCurrencyINR(total)} from {split.newEnrollments.payments + split.renewals.payments} successful payments - the same
            figure as By Business Type. {split.renewals.clients} of {split.newEnrollments.clients} paying clients have renewed at least once.
          </p>
        </>
      )}
    </GlassCard>
  );
}

function Side({ title, dot, side, pct, unit }: { title: string; dot: string; side: PurchaseSide; pct: number; unit: string }) {
  const avg = side.payments > 0 ? side.revenue / side.payments : 0;
  return (
    <div className={styles.splitStat}>
      <div className={styles.splitStatHeader}>
        <span className={styles.splitDot} style={{ background: dot }} />
        <span className={styles.splitStatLabel}>{title}</span>
      </div>
      <span className={`text-numeric ${styles.splitStatValue}`}>{formatCurrencyINR(side.revenue)}</span>
      <span className={styles.splitStatSub}>
        {pct.toFixed(1)}% of revenue · {side.payments} {unit}
        {side.payments === 1 ? "" : "s"} · {side.clients} client{side.clients === 1 ? "" : "s"}
      </span>
      <span className={styles.splitStatSub}>Average {formatCurrencyINR(avg)} per purchase</span>
      {side.viaAmbassador.payments > 0 && (
        <span className={styles.splitStatSub}>
          Includes {side.viaAmbassador.payments} Brand Ambassador order{side.viaAmbassador.payments === 1 ? "" : "s"} ({formatCurrencyINR(side.viaAmbassador.revenue)})
        </span>
      )}
    </div>
  );
}
