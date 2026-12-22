import { CircleDollarSign, Percent, Receipt, Tag } from "lucide-react";
import { fmtNumber } from "../shareAnalytics/analytics";
import { ColumnChart, DonutWithLegend, EmptyPanel, KpiCard, KpiRow, Panel } from "../shareAnalytics/components";
import shareStyles from "../shareAnalytics/ShareAnalytics.module.css";
import { ENROLLMENT_STATUSES, ENROLLMENT_STATUS_LABEL, PLAN_COLORS, changePct, fmtINR, fmtRate } from "./analytics";
import type { AmbCtx } from "./context";

export function PlansTab({ ctx }: { ctx: AmbCtx }) {
  const { data, prev } = ctx;
  const t = data.totals;
  const avg = t.paidEnrollments ? t.revenue / t.paidEnrollments : 0;
  const prevAvg = prev?.totals.paidEnrollments ? prev.totals.revenue / prev.totals.paidEnrollments : undefined;
  const payments = [...new Set(data.statusBreakdown.map((s) => s.paymentStatus))].sort();

  return (
    <>
      <KpiRow>
        <KpiCard icon={<CircleDollarSign size={20} />} label="Average Paid Value" value={fmtINR(avg)} info="Coupon-attributed revenue ÷ paid enrollments." delta={changePct(avg, prevAvg)} foot={ctx.comparison} />
        <KpiCard icon={<Tag size={20} />} label="Discount Granted" value={fmtINR(t.discountGranted)} info="Coupon discount on paid enrollments (original plan amount − paid amount)." delta={changePct(t.discountGranted, prev?.totals.discountGranted)} foot={ctx.comparison} />
        <KpiCard icon={<Percent size={20} />} label="Coupon Enrollment Rate" value={fmtRate(t.couponEnrollmentRate)} info="Coupon-attributed enrollments ÷ unique coupon users × 100. Above 100% when customers bought more than once." />
        <KpiCard icon={<Receipt size={20} />} label="Paid Enrollment Rate" value={fmtRate(t.paidEnrollmentRate)} info="Paid coupon-attributed enrollments ÷ coupon-attributed enrollments × 100." />
      </KpiRow>

      <div className={shareStyles.fullRow}>
        <Panel title="Plans Bought with Ambassador Coupons" subtitle="Per plan, in the period">
          {data.plans.length === 0 ? (
            <EmptyPanel text="No coupon-attributed purchases in this period." />
          ) : (
            <div className={shareStyles.scrollX}>
              <table className={shareStyles.mini}>
                <thead>
                  <tr>
                    <th>Plan</th>
                    <th className={shareStyles.num}>Coupon Uses</th>
                    <th className={shareStyles.num}>Unique Users</th>
                    <th className={shareStyles.num}>Enrollments</th>
                    <th className={shareStyles.num}>Paid</th>
                    <th className={shareStyles.num}>Pending</th>
                    <th className={shareStyles.num}>Cancelled</th>
                    <th className={shareStyles.num}>Revenue</th>
                    <th className={shareStyles.num}>Discount</th>
                  </tr>
                </thead>
                <tbody>
                  {data.plans.map((p, i) => (
                    <tr key={p.id}>
                      <td>
                        <span className={shareStyles.cellMain}>
                          <span className={shareStyles.dot} style={{ background: PLAN_COLORS[i % PLAN_COLORS.length] }} />
                          {p.name ?? "Plan"}
                        </span>
                      </td>
                      <td className={shareStyles.num}>{fmtNumber(p.couponUses)}</td>
                      <td className={shareStyles.num}>{fmtNumber(p.uniqueCouponUsers)}</td>
                      <td className={shareStyles.num}>{fmtNumber(p.enrollments)}</td>
                      <td className={shareStyles.num}>{fmtNumber(p.paidEnrollments)}</td>
                      <td className={shareStyles.num}>{fmtNumber(p.pendingEnrollments)}</td>
                      <td className={shareStyles.num}>{fmtNumber(p.cancelledEnrollments)}</td>
                      <td className={shareStyles.num}>{fmtINR(p.revenue)}</td>
                      <td className={shareStyles.num}>{fmtINR(p.discountGranted)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <div className={`${shareStyles.row} ${shareStyles.cols2}`}>
        <Panel title="Enrollments by Plan">
          <DonutWithLegend
            centerValue={fmtNumber(t.enrollments)}
            centerLabel="Enrollments"
            items={data.plans.map((p, i) => ({ key: p.id, label: p.name ?? "Plan", value: p.enrollments, color: PLAN_COLORS[i % PLAN_COLORS.length] }))}
          />
        </Panel>
        <Panel title="Enrollment Status" subtitle="Coupon uses by the order's enrollment state">
          <ColumnChart
            name="Coupon uses"
            color="#ff6a00"
            data={t.couponUses ? ENROLLMENT_STATUSES.map((s) => ({ label: s.label, value: data.statusBreakdown.filter((b) => b.enrollmentStatus === s.key).reduce((n, b) => n + b.count, 0) })) : []}
          />
        </Panel>
      </div>

      <div className={shareStyles.fullRow}>
        <Panel title="Enrollment × Payment Status" subtitle="Every coupon use, by enrollment state and payment status. Failed payments create no referral, so they never appear.">
          {data.statusBreakdown.length === 0 ? (
            <EmptyPanel text="No coupon-attributed purchases in this period." />
          ) : (
            <table className={shareStyles.mini}>
              <thead>
                <tr>
                  <th>Enrollment status</th>
                  {payments.map((p) => (
                    <th key={p} className={shareStyles.num}>
                      {p}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ENROLLMENT_STATUSES.map((s) => (
                  <tr key={s.key}>
                    <td>{ENROLLMENT_STATUS_LABEL[s.key]}</td>
                    {payments.map((p) => (
                      <td key={p} className={shareStyles.num}>
                        {fmtNumber(data.statusBreakdown.find((b) => b.enrollmentStatus === s.key && b.paymentStatus === p)?.count ?? 0)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </>
  );
}
