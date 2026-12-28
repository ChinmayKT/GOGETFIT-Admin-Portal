import { useEffect, useState } from "react";
import { GlassDrawer } from "../../components/ui/GlassDrawer";
import { Avatar } from "../../components/ui/Avatar";
import { resolveMediaUrl } from "../../api/media";
import { Button } from "../../components/ui/Button";
import { SkeletonBlock } from "../../components/feedback/Skeleton";
import { listReferralOrders } from "../../api/ambassadors";
import { formatDate, formatDateTime } from "../../utils/format";
import type { ReferralOrder } from "../../types/ambassador";
import type { AmbassadorAnalyticsRow } from "../../types/ambassadorAnalytics";
import { fmtNumber, fmtPct, pct } from "../shareAnalytics/analytics";
import { TypeTag } from "../shareAnalytics/components";
import shareStyles from "../shareAnalytics/ShareAnalytics.module.css";
import { ENROLLMENT_STATUS_LABEL, NOT_TRACKED, ambassadorLabel, fmtINR, fmtRate, rangeLabel, toQuery } from "./analytics";
import type { AmbCtx } from "./context";
import styles from "./AmbassadorAnalytics.module.css";
import { PAGE_SIZE } from "../../constants/pagination";


export function AmbassadorDrawer({ ctx, ambassadorId, onClose }: { ctx: AmbCtx; ambassadorId: string | null; onClose: () => void }) {
  const row = ambassadorId ? ctx.data.ambassadors.find((a) => a.id === ambassadorId) : undefined;
  return (
    <GlassDrawer open={Boolean(row)} onClose={onClose} width={680} title={row ? ambassadorLabel(row) : "Ambassador"} description={row ? `Brand Ambassador · ${rangeLabel(ctx.range)}` : undefined}>
      {row && <DrawerBody key={`${row.id}:${JSON.stringify(ctx.filters)}`} ctx={ctx} row={row} />}
    </GlassDrawer>
  );
}

function Cells({ items }: { items: { label: string; value: string; muted?: boolean }[] }) {
  return (
    <div className={shareStyles.drawerKpis}>
      {items.map((k) => (
        <div key={k.label} className={shareStyles.drawerKpi}>
          <div className={shareStyles.drawerKpiLabel}>{k.label}</div>
          <div className={`${shareStyles.drawerKpiValue} ${k.muted ? styles.notTracked : ""}`}>{k.value}</div>
        </div>
      ))}
    </div>
  );
}

function DrawerBody({ ctx, row }: { ctx: AmbCtx; row: AmbassadorAnalyticsRow }) {
  const [history, setHistory] = useState<ReferralOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let live = true;
    const q = toQuery(ctx.filters, ctx.range);
    listReferralOrders(row.id, { from: q.from, to: q.to, planId: q.planId, paymentStatus: q.paymentStatus, enrollmentStatus: q.enrollmentStatus, page, pageSize: PAGE_SIZE })
      .then((res) => {
        if (!live) return;
        setHistory((h) => (page === 1 ? res.rows : [...h, ...res.rows]));
        setTotal(res.total);
        setState("ready");
      })
      .catch(() => live && setState("error"));
    return () => {
      live = false;
    };
  }, [row.id, ctx.filters, ctx.range, page]);

  const share = ctx.data.share.tracked ? ctx.data.share.byAmbassador?.[row.id] : undefined;
  const nt = (v: number | undefined, format: (n: number) => string = fmtNumber) => (v === undefined ? { value: NOT_TRACKED, muted: true } : { value: format(v) });

  return (
    <>
      <div className={styles.profile}>
        <Avatar name={ambassadorLabel(row)} src={resolveMediaUrl(row.profilePicture) ?? undefined} size="lg" />
        <div>
          <div className={styles.profileName}>{ambassadorLabel(row)}</div>
          <div className={styles.profileMeta}>
            <span className={styles.code}>{row.couponCode}</span>·<span>Registered {row.registeredAt ? formatDate(row.registeredAt) : "—"}</span>·
            <TypeTag label={row.status} color={row.status === "Active" ? "var(--color-success)" : "var(--text-muted)"} />
          </div>
          <div className={styles.profileMeta}>Ambassador ID {row.id}</div>
        </div>
      </div>

      <section className={shareStyles.drawerSection}>
        <h4 className={shareStyles.drawerSectionTitle}>Share performance</h4>
        <Cells
          items={[
            { label: "Share Clicks", ...nt(share?.clicks) },
            { label: "Share Sheet Opened", value: NOT_TRACKED, muted: true },
            { label: "Share Cancelled", value: NOT_TRACKED, muted: true },
            { label: "Successfully Shared", ...nt(share?.shared) },
          ]}
        />
      </section>

      <section className={shareStyles.drawerSection}>
        <h4 className={shareStyles.drawerSectionTitle}>Coupon performance</h4>
        <Cells
          items={[
            { label: "Total Coupon Uses", value: fmtNumber(row.couponUses) },
            { label: "Unique Coupon Users", value: fmtNumber(row.uniqueCouponUsers) },
            { label: "Attributed Enrollments", value: fmtNumber(row.enrollments) },
            { label: "Paid Enrollments", value: fmtNumber(row.paidEnrollments) },
            { label: "Revenue", value: fmtINR(row.revenue) },
            { label: "Discount Granted", value: fmtINR(row.discountGranted) },
            { label: "Paid Enrollment Rate", value: fmtRate(row.paidEnrollmentRate) },
            { label: "Share-to-Coupon Usage Rate", ...(share?.shared ? { value: fmtPct(pct(row.uniqueCouponUsers, share.shared)) } : { value: NOT_TRACKED, muted: true }) },
          ]}
        />
      </section>

      <section className={shareStyles.drawerSection}>
        <h4 className={shareStyles.drawerSectionTitle}>Coupon usage history {state === "ready" ? `(${fmtNumber(total)})` : ""}</h4>
        {state === "error" ? (
          <p className={shareStyles.muted} role="alert">
            Could not load the usage history.
          </p>
        ) : state === "loading" && history.length === 0 ? (
          <SkeletonBlock style={{ height: 160, borderRadius: 12 }} />
        ) : history.length === 0 ? (
          <p className={shareStyles.muted}>No coupon use in this period.</p>
        ) : (
          <div className={shareStyles.scrollX}>
            <table className={shareStyles.mini} aria-label="Coupon usage history">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Customer</th>
                  <th>Coupon Code</th>
                  <th>Plan</th>
                  <th>Enrollment Status</th>
                  <th>Payment Status</th>
                  <th className={shareStyles.num}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td>{formatDateTime(h.purchasedAt)}</td>
                    <td>{h.customerName ?? "—"}</td>
                    <td className={styles.code}>{h.couponCode}</td>
                    <td>{h.planName ?? "—"}</td>
                    <td>{h.enrollmentStatus ? ENROLLMENT_STATUS_LABEL[h.enrollmentStatus] : "—"}</td>
                    <td>{h.paymentStatus ?? "—"}</td>
                    <td className={shareStyles.num}>{fmtINR(h.paidAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {state === "ready" && history.length < total && (
          <div className={shareStyles.panelFoot}>
            <Button size="sm" variant="ghost" onClick={() => setPage((p) => p + 1)}>
              Show more
            </Button>
          </div>
        )}
      </section>
    </>
  );
}
