import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Download, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { PageHeader } from "../../components/layout/PageHeader";
import { GlassCard } from "../../components/ui/GlassCard";
import { MetricCard } from "../../components/charts/MetricCard";
import { LineChart } from "../../components/charts/LineChart";
import { Button } from "../../components/ui/Button";
import { StatusBadge, type StatusTone } from "../../components/ui/StatusBadge";
import { SkeletonCard, SkeletonChart } from "../../components/feedback/Skeleton";
import { ErrorState } from "../../components/feedback/ErrorState";
import { useToast } from "../../components/feedback/ToastProvider";
import { financeOverview, revenueTrend } from "../../mock/finance/repository";
import { formatCurrencyINR } from "../../utils/format";
import type { FinanceOverviewKpis, RevenuePoint, BusinessHealth, FinanceInsight, FinanceKpis } from "../../types/finance";
import { BusinessTypeBreakdown } from "./BusinessTypeBreakdown";
import { PackageRevenueRanking } from "./PackageRevenueRanking";
import { useFinanceKpis, useRevenueByBusinessType, useRevenueByPackage } from "./useRevenueByBusinessType";
import styles from "./FinanceOverviewPage.module.css";

interface FinanceOverviewData {
  kpis: FinanceOverviewKpis;
  trend: RevenuePoint[];
  health: BusinessHealth;
  insights: FinanceInsight[];
}

const RANGE_OPTIONS: { key: string; label: string; months: number }[] = [
  { key: "7d", label: "7 Days", months: 1 },
  { key: "30d", label: "30 Days", months: 1 },
  { key: "3m", label: "3 Months", months: 3 },
  { key: "6m", label: "6 Months", months: 6 },
  { key: "12m", label: "12 Months", months: 12 },
];

const HEALTH_TONE: Record<BusinessHealth["overall"], StatusTone> = {
  Strong: "success",
  Stable: "info",
  "Needs Attention": "warning",
};

const INSIGHT_ICON: Record<FinanceInsight["tone"], React.ReactNode> = {
  warning: <AlertTriangle size={16} />,
  success: <CheckCircle2 size={16} />,
  info: <Info size={16} />,
};

const DESCRIPTION = "KPI cards, business type and top plans from real payments · revenue trend, business health and alerts: sample data";

function trendOf(pct: number): { value: string; direction: "up" | "down" | "flat" } {
  const direction = pct > 0 ? "up" : pct < 0 ? "down" : "flat";
  return { value: `${Math.abs(pct).toFixed(1)}%`, direction };
}

export function FinanceOverviewPage() {
  const navigate = useNavigate();
  const { show } = useToast();
  const [data, setData] = useState<FinanceOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [activeRange, setActiveRange] = useState("6m");
  const [trend, setTrend] = useState<RevenuePoint[] | null>(null);

  const load = () => {
    setLoading(true);
    setError(false);
    financeOverview()
      .then((res) => {
        setData(res);
        setTrend(res.trend);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRangeChange = (key: string) => {
    const option = RANGE_OPTIONS.find((r) => r.key === key);
    if (!option) return;
    setActiveRange(key);
    setTrend(revenueTrend(option.months));
  };

  // Revenue by business type comes from the server (real payments), not the sample data.
  const businessTypes = useRevenueByBusinessType();
  const packages = useRevenueByPackage();

  if (loading) {
    return (
      <>
        <PageHeader title="Finance Overview" description={DESCRIPTION} />
        <div className={styles.kpiGrid}>
          {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
        <GlassCard style={{ marginBottom: 24 }}><SkeletonChart /></GlassCard>
        <div className={styles.midGrid}>
          <GlassCard><SkeletonChart /></GlassCard>
          <GlassCard><SkeletonChart /></GlassCard>
        </div>
      </>
    );
  }

  if (error || !data) {
    return (
      <>
        <PageHeader title="Finance Overview" description={DESCRIPTION} />
        <GlassCard>
          <ErrorState description="We couldn't load the finance overview." onRetry={load} />
        </GlassCard>
      </>
    );
  }

  const { health, insights } = data;

  return (
    <>
      <PageHeader
        title="Finance Overview"
        description={DESCRIPTION}
        actions={
          <>
            <StatusBadge label="Super admin only" tone="neutral" dot={false} />
            <Button variant="primary" icon={<Download size={15} />} onClick={() => show("Export started — check your downloads shortly", "success")}>
              Export
            </Button>
          </>
        }
      />

      <FinanceKpiCards />

      <GlassCard style={{ marginBottom: 24 }}>
        <div className={styles.trendHeader}>
          <p className="text-title">Revenue Trend</p>
          <div className={styles.rangeGroup}>
            {RANGE_OPTIONS.map((r) => (
              <button
                key={r.key}
                className={`${styles.rangeBtn} ${activeRange === r.key ? styles.rangeBtnActive : ""}`}
                onClick={() => handleRangeChange(r.key)}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <LineChart data={(trend ?? []) as unknown as Record<string, string | number>[]} xKey="label" series={[{ key: "revenue", label: "Revenue" }]} height={300} />
      </GlassCard>

      <div className={styles.midGrid}>
        <GlassCard>
          <p className="text-title" style={{ marginBottom: 16 }}>Revenue by Business Type</p>
          <BusinessTypeBreakdown
            data={businessTypes.data}
            loading={businessTypes.loading}
            error={businessTypes.error}
            onRetry={businessTypes.retry}
            layout="stacked"
            height={220}
          />
        </GlassCard>

        <GlassCard>
          <p className="text-title" style={{ marginBottom: 16 }}>Top Plans by Revenue</p>
          <PackageRevenueRanking data={packages.data} loading={packages.loading} error={packages.error} onRetry={packages.retry} limit={6} />
        </GlassCard>
      </div>

      <GlassCard style={{ marginBottom: 24 }}>
        <div className={styles.healthHeader}>
          <p className="text-title">Business Health Snapshot</p>
          <StatusBadge label={`Business Health: ${health.overall}`} tone={HEALTH_TONE[health.overall]} />
        </div>
        <div className={styles.healthGrid}>
          <HealthStat label="Client Growth" value={`${health.clientGrowthPct.toFixed(1)}%`} />
          <HealthStat label="Revenue Growth" value={`${health.revenueGrowthPct.toFixed(1)}%`} />
          <HealthStat label="Renewal Rate" value={`${health.renewalRatePct.toFixed(1)}%`} />
          <HealthStat label="Payment Success" value={`${health.paymentSuccessPct.toFixed(1)}%`} />
          <HealthStat label="Refund Rate" value={`${health.refundRatePct.toFixed(1)}%`} />
          <HealthStat label="Coach Utilization" value={`${health.coachUtilizationPct.toFixed(1)}%`} />
        </div>
      </GlassCard>

      <GlassCard>
        <p className="text-title" style={{ marginBottom: 14 }}>Attention Required</p>
        <div className={styles.insightList}>
          {insights.length === 0 && <p className="text-caption">No open items — everything looks healthy.</p>}
          {insights.map((insight) => {
            const clickable = Boolean(insight.actionPath);
            return (
              <div
                key={insight.id}
                className={`${styles.insightRow} ${styles[insight.tone]} ${clickable ? styles.insightClickable : ""}`}
                onClick={clickable ? () => navigate(insight.actionPath!) : undefined}
                role={clickable ? "button" : undefined}
                tabIndex={clickable ? 0 : undefined}
              >
                <span className={styles.insightIcon}>{INSIGHT_ICON[insight.tone]}</span>
                <span className={styles.insightMessage}>{insight.message}</span>
                {insight.actionLabel && <span className={styles.insightAction}>{insight.actionLabel} →</span>}
              </div>
            );
          })}
        </div>
      </GlassCard>
    </>
  );
}

function HealthStat({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.healthStat}>
      <span className={styles.healthStatLabel}>{label}</span>
      <span className={`text-numeric ${styles.healthStatValue}`}>{value}</span>
    </div>
  );
}

const ddMMM = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const trendOrNone = (pct: number | null) => (pct === null ? undefined : trendOf(pct));

/** The six KPI cards, from /api/admin/finance/overview/kpis (real payments). */
function FinanceKpiCards() {
  const { data, loading, error, retry } = useFinanceKpis();
  if (loading && !data) {
    return (
      <div className={styles.kpiGrid}>
        {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
      </div>
    );
  }
  if (error || !data) {
    return (
      <GlassCard style={{ marginBottom: 24 }}>
        <ErrorState description="We couldn't load the finance KPIs." onRetry={retry} />
      </GlassCard>
    );
  }
  const k: FinanceKpis = data;
  const vs = `vs ${ddMMM(k.period.comparisonStart)}–${ddMMM(k.period.comparisonEnd)}`;
  return (
    <div className={styles.kpiGrid}>
      <MetricCard label="Total Revenue" value={formatCurrencyINR(k.totalRevenue)} comparison="All time · successful payments" />
      <MetricCard
        label="This Month"
        value={formatCurrencyINR(k.thisMonthRevenue)}
        trend={trendOrNone(k.thisMonthGrowthPct)}
        comparison={k.thisMonthGrowthPct === null ? `${ddMMM(k.period.monthStart)}–${ddMMM(k.period.today)} · nothing to compare` : vs}
      />
      <MetricCard
        label="Successful Payments"
        value={new Intl.NumberFormat("en-IN").format(k.successfulPayments)}
        comparison={k.successRatePct === null ? "No payments yet" : `${k.successRatePct.toFixed(1)}% success rate`}
      />
      <MetricCard
        label="New Enrollments"
        value={String(k.newEnrollmentsThisMonth)}
        trend={trendOrNone(k.newEnrollmentsGrowthPct)}
        comparison={k.newEnrollmentsGrowthPct === null ? "First purchases this month" : `First purchases this month ${vs}`}
      />
      <MetricCard
        label="Refunds"
        value={formatCurrencyINR(k.refundsTotal)}
        comparison={k.refundsRecorded === 0 ? "No refunds recorded" : `${k.refundsRecorded} refunds`}
      />
      <MetricCard
        label="Average Order Value"
        value={formatCurrencyINR(k.averageOrderValue)}
        trend={trendOrNone(k.aovGrowthPct)}
        comparison={k.aovGrowthPct === null ? "All time" : `All time · this month ${formatCurrencyINR(k.averageOrderValueThisMonth)} ${vs}`}
      />
    </div>
  );
}
