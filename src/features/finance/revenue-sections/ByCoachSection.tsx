import { useState } from "react";
import { Link } from "react-router-dom";
import { GlassCard } from "../../../components/ui/GlassCard";
import { EmptyState } from "../../../components/feedback/EmptyState";
import { ErrorState } from "../../../components/feedback/ErrorState";
import { SkeletonRows } from "../../../components/feedback/Skeleton";
import { formatCurrencyINR } from "../../../utils/format";
import { useRevenueByCoach } from "../useRevenueByBusinessType";
import styles from "../RevenueAnalyticsPage.module.css";

type RankBy = "revenue" | "enrollments";

export function ByCoachSection() {
  const { data, loading, error, retry } = useRevenueByCoach();
  const [rankBy, setRankBy] = useState<RankBy>("revenue");
  const rows = data ? (rankBy === "revenue" ? data.byRevenue : data.byEnrollments) : [];
  const max = Math.max(1, ...rows.map((c) => (rankBy === "revenue" ? c.revenue : c.enrollments)));

  return (
    <GlassCard>
      <div className={styles.chartHeader}>
        <p className="text-title">Revenue by Coach</p>
        <div className={styles.rangeGroup} role="group" aria-label="Rank coaches by">
          {(["revenue", "enrollments"] as RankBy[]).map((key) => (
            <button
              key={key}
              className={`${styles.rangeBtn} ${rankBy === key ? styles.rangeBtnActive : ""}`}
              onClick={() => setRankBy(key)}
              aria-pressed={rankBy === key}
            >
              {key === "revenue" ? "Highest revenue" : "Most enrollments"}
            </button>
          ))}
        </div>
      </div>
      <p className={styles.note} style={{ marginTop: 0, marginBottom: 16 }}>
        Each paid enrollment counts for the coach it was bought with - a later change of coach never moves past revenue.{" "}
        <Link to="/finance/coaches" className="text-caption">Coach performance →</Link>
      </p>

      {loading && !data ? (
        <SkeletonRows rows={5} columns={3} />
      ) : error && !data ? (
        <ErrorState description="We couldn't load revenue by coach." onRetry={retry} />
      ) : rows.length === 0 && !data?.unassigned ? (
        <EmptyState title="No coach revenue yet" description="Coaches appear here once their clients' plans are paid for." />
      ) : (
        <div className={styles.rankList} style={{ maxHeight: "none" }}>
          {rows.map((c) => (
            <div key={c.coachId} className={styles.rankRow}>
              <span className={styles.rankIndex}>{c.rank}</span>
              <div className={styles.rankInfo}>
                <div className={styles.rankTop}>
                  <span className={styles.rankName}>
                    {c.coachName}{" "}
                    <span className={styles.rankSub}>
                      · {c.enrollments} enrollment{c.enrollments === 1 ? "" : "s"} · {c.clients} client{c.clients === 1 ? "" : "s"}
                      {c.coachStatus && c.coachStatus !== "active" ? ` · ${c.coachStatus}` : ""}
                    </span>
                  </span>
                  <span className="text-numeric" style={{ fontSize: 14 }}>
                    {rankBy === "revenue" ? formatCurrencyINR(c.revenue) : `${c.enrollments} enrollments`}
                  </span>
                </div>
                <div className={styles.rankBarTrack}>
                  <div className={styles.rankBarFill} style={{ width: `${((rankBy === "revenue" ? c.revenue : c.enrollments) / max) * 100}%` }} />
                </div>
                <p className={styles.rankSub} style={{ marginTop: 4 }}>
                  {rankBy === "revenue" ? `${c.pct.toFixed(1)}% of revenue` : `${formatCurrencyINR(c.revenue)} · ${c.pct.toFixed(1)}% of revenue`}
                </p>
              </div>
            </div>
          ))}
          {data?.unassigned && (
            <p className={styles.note}>
              {data.unassigned.enrollments} paid enrollment{data.unassigned.enrollments === 1 ? "" : "s"} ({formatCurrencyINR(data.unassigned.revenue)}) have
              no coach on record and are not attributed to anyone.
            </p>
          )}
        </div>
      )}
    </GlassCard>
  );
}
