import { CircleCheck, CreditCard, MousePointerClick, ShoppingBag, Ticket } from "lucide-react";
import type { AmbassadorAnalytics } from "../../types/ambassadorAnalytics";
import { fmtNumber, fmtPct, pct } from "../shareAnalytics/analytics";
import { NOT_TRACKED } from "./analytics";
import styles from "./AmbassadorAnalytics.module.css";

const COLORS = ["#ff6a00", "#f07a1f", "#d9661a", "#b85415", "#8f4110"];

/**
 * Share → coupon → enrollment → paid. The share stages show "Not tracked yet"
 * until the API reports share.tracked; then they fill in from share.clicks and
 * share.shared with no other change. Between share and coupon use there is no
 * person-level link: the step is a usage ratio, not a recipient conversion.
 */
export function AmbassadorFunnel({ data }: { data: AmbassadorAnalytics }) {
  const t = data.totals;
  const tracked = data.share.tracked;
  const stages: { label: string; icon: typeof Ticket; value: number | null }[] = [
    { label: "Share Button Clicks", icon: MousePointerClick, value: tracked ? (data.share.clicks ?? null) : null },
    { label: "Successfully Shared", icon: CircleCheck, value: tracked ? (data.share.shared ?? null) : null },
    { label: "Coupon Uses", icon: Ticket, value: t.couponUses },
    { label: "Coupon-Attributed Enrollments", icon: ShoppingBag, value: t.enrollments },
    { label: "Paid Enrollments", icon: CreditCard, value: t.paidEnrollments },
  ];
  const max = Math.max(1, ...stages.map((s) => s.value ?? 0));

  return (
    <div className={styles.funnel} role="table" aria-label="Share-to-enrollment funnel">
      <div className={styles.funnelHead} role="row">
        <span role="columnheader">Stage</span>
        <span role="columnheader" style={{ textAlign: "center" }}>
          Count
        </span>
        <span role="columnheader" style={{ textAlign: "right" }}>
          From previous
        </span>
        <span role="columnheader" style={{ textAlign: "right" }}>
          Drop-off
        </span>
      </div>
      {stages.map((s, i) => {
        const Icon = s.icon;
        const prev = i > 0 ? stages[i - 1].value : null;
        const ratio = s.value !== null && prev !== null && prev > 0 ? pct(s.value, prev) : null;
        return (
          <div key={s.label} className={styles.stage} role="row">
            <span className={styles.stageName} role="cell">
              <Icon size={16} aria-hidden="true" />
              {s.label}
            </span>
            <span className={styles.stageTrack} role="cell">
              {s.value === null ? (
                <span className={`${styles.stageBar} ${styles.notTracked}`} style={{ width: "40%", background: "transparent", border: "1px dashed var(--glass-border)" }}>
                  {NOT_TRACKED}
                </span>
              ) : (
                <span className={styles.stageBar} style={{ width: `${Math.max(8, (s.value / max) * 100)}%`, background: COLORS[i] }}>
                  {fmtNumber(s.value)}
                </span>
              )}
            </span>
            <span className={styles.stageMetric} role="cell">
              {ratio === null ? "—" : fmtPct(ratio)}
              <small>{i === 0 ? "start" : i === 2 ? "usage ratio" : "of previous"}</small>
            </span>
            <span className={styles.stageMetric} role="cell">
              {ratio === null || ratio > 100 ? "—" : fmtPct(100 - ratio)}
              <small>{ratio !== null && ratio <= 100 ? "dropped" : ""}</small>
            </span>
          </div>
        );
      })}
    </div>
  );
}
