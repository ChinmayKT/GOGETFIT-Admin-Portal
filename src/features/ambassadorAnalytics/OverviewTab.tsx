import { useMemo, useState } from "react";
import { CircleCheck, IndianRupee, Info, Lightbulb, MousePointerClick, Percent, ShoppingBag, Ticket, UserCheck, Users, UsersRound } from "lucide-react";
import { Avatar } from "../../components/ui/Avatar";
import { resolveMediaUrl } from "../../api/media";
import { fmtNumber, fmtPct, pct } from "../shareAnalytics/analytics";
import { DonutWithLegend, EmptyPanel, InsightList, KpiCard, KpiRow, Panel, RankBars, Segmented, TrendChart, ViewAll } from "../shareAnalytics/components";
import shareStyles from "../shareAnalytics/ShareAnalytics.module.css";
import {
  AMB_KPI_INFO,
  NOT_TRACKED,
  PLAN_COLORS,
  SHARE_KEYS,
  STATUS_COLORS,
  TREND_KEYS,
  ambassadorLabel,
  bucketSeries,
  changePct,
  fmtINR,
  fmtINRCompact,
  rankRows,
  type Granularity,
} from "./analytics";
import { AmbassadorFunnel } from "./parts";
import type { AmbCtx } from "./context";
import styles from "./AmbassadorAnalytics.module.css";

const INTERVALS: { key: Granularity; label: string }[] = [
  { key: "day", label: "Daily" },
  { key: "week", label: "Weekly" },
  { key: "month", label: "Monthly" },
];

export function OverviewTab({ ctx }: { ctx: AmbCtx }) {
  const [interval, setInterval] = useState<Granularity>(ctx.granularity);
  const { data, prev } = ctx;
  const t = data.totals;
  const p = prev?.totals;
  const share = data.share;

  const trend = useMemo(() => {
    const now = bucketSeries(data.daily, TREND_KEYS, ctx.range, interval);
    const before = prev ? bucketSeries(prev.daily, TREND_KEYS, ctx.prevRange, interval) : [];
    // The previous period, bucket by bucket, as a dashed comparison line.
    return now.map((b, i) => ({ ...b, prevCouponUses: before[i]?.couponUses ?? 0 }));
  }, [data.daily, prev, ctx.range, ctx.prevRange, interval]);
  const shareTrend = useMemo(() => (share.tracked && share.daily ? bucketSeries(share.daily, SHARE_KEYS, ctx.range, interval) : null), [share, ctx.range, interval]);

  const shareRate = share.tracked && share.shared ? pct(t.uniqueCouponUsers, share.shared) : null;
  const ranked = rankRows(data.ambassadors, "enrollments");
  const top10 = ranked.filter((r) => r.enrollments > 0).slice(0, 10);
  const top3 = ranked.slice(0, 3).reduce((s, r) => s + r.enrollments, 0);
  const unused = data.ambassadors.filter((r) => r.couponUses === 0 && r.status === "Active").length;
  const other = Math.max(0, t.enrollments - t.paidEnrollments - t.pendingEnrollments);

  const insights = [
    top10[0] && `${ambassadorLabel(top10[0])} (${top10[0].couponCode}) has the most coupon-attributed enrollments: ${fmtNumber(top10[0].enrollments)}.`,
    t.enrollments > 0 && `Top 3 ambassadors account for ${fmtPct(pct(top3, t.enrollments))} of attributed enrollments.`,
    t.couponUses > 0 && `${fmtNumber(t.uniqueCouponUsers)} customers used an ambassador coupon ${fmtNumber(t.couponUses)} times; ${fmtNumber(t.paidEnrollments)} paid (${fmtPct(t.paidEnrollmentRate ?? 0)} of enrollments).`,
    t.discountGranted > 0 && `Ambassador coupons granted ${fmtINR(t.discountGranted)} in discounts on ${fmtINR(t.revenue)} of paid revenue.`,
    unused > 0 && `${fmtNumber(unused)} active ambassador${unused === 1 ? "" : "s"} had no coupon use in this period.`,
    p && p.enrollments > 0 && `Enrollments ${t.enrollments >= p.enrollments ? "grew" : "fell"} ${fmtPct(Math.abs(pct(t.enrollments - p.enrollments, p.enrollments)))} ${ctx.comparison}.`,
  ].filter((x): x is string => Boolean(x));

  const notTracked = { value: NOT_TRACKED, textValue: true, foot: "App does not send share events yet" };

  return (
    <>
      {!share.tracked && (
        <div className={shareStyles.notice} role="note">
          <Info size={16} aria-hidden="true" />
          <span>
            Coupon usage, enrollments and revenue are live. Share activity for the Brand Ambassador card is not tracked by the app yet, so share figures and the
            share-to-coupon rate show “{NOT_TRACKED}” and are never estimated. A coupon user is never linked to a particular share.
          </span>
        </div>
      )}

      <KpiRow className={styles.kpis9}>
        <KpiCard icon={<Users size={20} />} label="Total Brand Ambassadors" value={fmtNumber(t.totalAmbassadors)} info={AMB_KPI_INFO.ambassadors} />
        <KpiCard icon={<UserCheck size={20} />} label="Active Brand Ambassadors" value={fmtNumber(t.activeAmbassadors)} info={AMB_KPI_INFO.active} foot={`${fmtNumber(t.ambassadorsWithCouponUse)} with coupon use in period`} />
        {share.tracked ? (
          <KpiCard icon={<MousePointerClick size={20} />} label="Total Share Clicks" value={fmtNumber(share.clicks ?? 0)} info={AMB_KPI_INFO.shares} delta={changePct(share.clicks ?? 0, prev?.share.clicks)} foot={ctx.comparison} />
        ) : (
          <KpiCard icon={<MousePointerClick size={20} />} label="Total Share Clicks" info={AMB_KPI_INFO.shares} {...notTracked} />
        )}
        {share.tracked ? (
          <KpiCard icon={<CircleCheck size={20} />} label="Successfully Shared" value={fmtNumber(share.shared ?? 0)} info={AMB_KPI_INFO.shares} delta={changePct(share.shared ?? 0, prev?.share.shared)} foot={ctx.comparison} />
        ) : (
          <KpiCard icon={<CircleCheck size={20} />} label="Successfully Shared" info={AMB_KPI_INFO.shares} {...notTracked} />
        )}
        <KpiCard icon={<Ticket size={20} />} label="Total Coupon Uses" value={fmtNumber(t.couponUses)} info={AMB_KPI_INFO.couponUses} delta={changePct(t.couponUses, p?.couponUses)} foot={ctx.comparison} />
        <KpiCard icon={<UsersRound size={20} />} label="Unique Coupon Users" value={fmtNumber(t.uniqueCouponUsers)} info={AMB_KPI_INFO.uniqueUsers} delta={changePct(t.uniqueCouponUsers, p?.uniqueCouponUsers)} foot={ctx.comparison} />
        <KpiCard icon={<ShoppingBag size={20} />} label="Coupon-Attributed Enrollments" value={fmtNumber(t.enrollments)} info={AMB_KPI_INFO.enrollments} delta={changePct(t.enrollments, p?.enrollments)} foot={ctx.comparison} />
        <KpiCard icon={<IndianRupee size={20} />} label="Coupon-Attributed Revenue" value={fmtINRCompact(t.revenue)} info={AMB_KPI_INFO.revenue} delta={changePct(t.revenue, p?.revenue)} foot={ctx.comparison} />
        {shareRate !== null ? (
          <KpiCard icon={<Percent size={20} />} label="Share-to-Coupon Usage Rate" value={fmtPct(shareRate)} info={AMB_KPI_INFO.shareRate} foot="Usage indicator, not recipient conversion" />
        ) : (
          <KpiCard icon={<Percent size={20} />} label="Share-to-Coupon Usage Rate" info={AMB_KPI_INFO.shareRate} {...notTracked} foot="Needs share tracking" />
        )}
      </KpiRow>

      <div className={shareStyles.fullRow}>
        <Panel title="Coupon Usage Trend" subtitle="Orders bought with an ambassador coupon, with the previous period for comparison" action={<Segmented options={INTERVALS} value={interval} onChange={setInterval} label="Chart interval" />}>
          <TrendChart
            height={300}
            data={trend}
            series={[
              { key: "couponUses", label: "Coupon uses", color: "#ff6a00", area: true },
              { key: "prevCouponUses", label: "Previous period", color: "#b8b0a4", dashed: true },
            ]}
          />
        </Panel>
      </div>

      <div className={shareStyles.fullRow}>
        <Panel title="Enrollment Trend" subtitle="Coupon-attributed enrollments by payment and enrollment status">
          <TrendChart
            height={300}
            data={trend}
            series={[
              { key: "enrollments", label: "Enrollments", color: "#ff6a00", area: true },
              { key: "paidEnrollments", label: "Paid", color: STATUS_COLORS.paid },
              { key: "pendingEnrollments", label: "Pending", color: STATUS_COLORS.pending },
              { key: "cancelledEnrollments", label: "Cancelled", color: STATUS_COLORS.cancelled },
            ]}
          />
        </Panel>
      </div>

      <div className={shareStyles.fullRow}>
        <Panel title="Revenue Trend" subtitle="Paid amount of coupon-attributed enrollments, and the discount granted on them">
          <TrendChart
            height={300}
            formatValue={fmtINR}
            data={trend}
            series={[
              { key: "revenue", label: "Revenue", color: "#ff6a00", area: true },
              { key: "discountGranted", label: "Discount granted", color: "#9085e9" },
            ]}
          />
        </Panel>
      </div>

      <div className={shareStyles.fullRow}>
        <Panel title="Share Activity Trend" subtitle="Share button clicks and completed shares of the Brand Ambassador card">
          {shareTrend ? (
            <TrendChart
              height={300}
              data={shareTrend}
              series={[
                { key: "clicks", label: "Share clicks", color: "#ff6a00", area: true },
                { key: "shared", label: "Successfully shared", color: "#b8b0a4" },
              ]}
            />
          ) : (
            <EmptyPanel text={`${NOT_TRACKED}: the app does not send share events for the Brand Ambassador card. This chart fills in once it does.`} />
          )}
        </Panel>
      </div>

      <div className={shareStyles.fullRow}>
        <Panel title="Share-to-Enrollment Funnel" subtitle="Share stages are activity counts; coupon stages are orders. A coupon user is never linked to a particular share.">
          <AmbassadorFunnel data={data} />
        </Panel>
      </div>

      <div className={`${shareStyles.row} ${shareStyles.cols2}`}>
        <Panel title="Coupon Enrollment Status" subtitle="Every coupon use in the period">
          <DonutWithLegend
            centerValue={fmtNumber(t.couponUses)}
            centerLabel="Coupon uses"
            items={[
              { key: "paid", label: "Paid", value: t.paidEnrollments, color: STATUS_COLORS.paid },
              { key: "pending", label: "Pending payment", value: t.pendingEnrollments, color: STATUS_COLORS.pending },
              { key: "cancelled", label: "Cancelled", value: t.cancelledEnrollments, color: STATUS_COLORS.cancelled },
              ...(other > 0 ? [{ key: "other", label: "Other payment status", value: other, color: STATUS_COLORS.other }] : []),
            ]}
          />
        </Panel>
        <Panel title="Revenue by Plan" subtitle="Paid enrollments only" action={<ViewAll onClick={() => ctx.goTo("plans")} />}>
          <DonutWithLegend
            format={fmtINR}
            centerValue={fmtINRCompact(t.revenue)}
            centerLabel="Revenue"
            items={data.plans.map((pl, i) => ({ key: pl.id, label: pl.name ?? "Plan", value: pl.revenue, color: PLAN_COLORS[i % PLAN_COLORS.length] }))}
          />
        </Panel>
      </div>

      <div className={shareStyles.fullRow}>
        <Panel title="Top 10 Brand Ambassadors" subtitle="By coupon-attributed enrollments" action={<ViewAll onClick={() => ctx.goTo("ambassadors")} />}>
          {top10.length === 0 ? (
            <EmptyPanel text="No coupon-attributed enrollments in this period." />
          ) : (
            <RankBars
              unit="enrollments"
              items={top10.map((r) => ({ id: r.id, label: `${ambassadorLabel(r)} · ${r.couponCode}`, value: r.enrollments, icon: <Avatar name={ambassadorLabel(r)} src={resolveMediaUrl(r.profilePicture) ?? undefined} size="xs" /> }))}
              onSelect={ctx.openAmbassador}
            />
          )}
        </Panel>
      </div>

      <div className={shareStyles.fullRow}>
        <Panel title="Key Ambassador Insights" action={<Lightbulb size={18} color="var(--ggf-orange)" aria-hidden="true" />}>
          {insights.length ? <InsightList items={insights} /> : <EmptyPanel text="No coupon activity in this period." />}
        </Panel>
      </div>
    </>
  );
}
