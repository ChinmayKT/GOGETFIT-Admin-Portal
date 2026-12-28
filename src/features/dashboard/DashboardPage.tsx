import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { ADMIN_TIMEZONE_LABEL, formatDateTime } from "../../utils/format";
import { Users, Award, Dumbbell, Utensils, Trophy, Image as ImageIcon, Ticket, BarChart3 } from "lucide-react";
import { PageHeader } from "../../components/layout/PageHeader";
import { GlassCard } from "../../components/ui/GlassCard";
import { MetricCard } from "../../components/charts/MetricCard";
import { LineChart } from "../../components/charts/LineChart";
import { BarChart } from "../../components/charts/BarChart";
import { DonutChart } from "../../components/charts/DonutChart";
import { SkeletonCard, SkeletonChart } from "../../components/feedback/Skeleton";
import { ErrorState } from "../../components/feedback/ErrorState";
import { EmptyState } from "../../components/feedback/EmptyState";
import { getDashboardAnalytics } from "../../api/dashboard";
import type { DashboardAnalytics } from "../../types/dashboard";
import styles from "./DashboardPage.module.css";

const CHART_MONTHS = 12;

const QUICK_ACTIONS = [
  { label: "Add user", icon: Users, path: "/users/new" },
  { label: "Add coach", icon: Award, path: "/coaches/new" },
  { label: "Create diet plan", icon: Utensils, path: "/nutrition/freediets/new" },
  { label: "Create workout", icon: Dumbbell, path: "/fitness/workouts/new" },
  { label: "Add challenge", icon: Trophy, path: "/challenges/new" },
  { label: "Add banner", icon: ImageIcon, path: "/content/banners" },
  { label: "Create coupon", icon: Ticket, path: "/commerce/coupons" },
];

const number = (n: number) => new Intl.NumberFormat("en-IN").format(n);
/** "2026-03" -> "Mar 26" */
const monthLabel = (month: string) => format(new Date(`${month}-01T00:00:00`), "MMM yy");

export function DashboardPage() {
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    // Same shape as usePagedQuery: a retry starts a new request, and an answer
    // that arrives after the page moved on is dropped.
    let stale = false;
    getDashboardAnalytics(CHART_MONTHS)
      .then((res) => {
        if (!stale) setData(res);
      })
      .catch(() => {
        if (!stale) setError(true);
      })
      .finally(() => {
        if (!stale) setLoading(false);
      });
    return () => {
      stale = true;
    };
  }, [reloadToken]);

  // Loading starts true; a retry resets it from the click, not inside the effect.
  const load = () => {
    setLoading(true);
    setError(false);
    setReloadToken((t) => t + 1);
  };

  const description = data
    ? `All-time totals · charts cover the last ${CHART_MONTHS} months (${ADMIN_TIMEZONE_LABEL}) · updated ${formatDateTime(data.generatedAt, { zone: true })}`
    : "All-time totals and monthly trends";

  return (
    <>
      <PageHeader title="Dashboard" description={description} />

      {loading && !data ? (
        <DashboardSkeleton quickActions={<QuickActions />} />
      ) : error && !data ? (
        <>
          <GlassCard className={styles.errorCard}>
            <ErrorState description="We couldn't load the dashboard analytics." onRetry={load} />
          </GlassCard>
          <QuickActions />
        </>
      ) : data ? (
        <DashboardContent data={data} quickActions={<QuickActions />} />
      ) : null}
    </>
  );
}

function QuickActions() {
  const navigate = useNavigate();
  return (
    <GlassCard>
      <p className="text-title" style={{ marginBottom: 12 }}>Quick actions</p>
      <div className={styles.quickGrid}>
        {QUICK_ACTIONS.map((qa) => (
          <button key={qa.label} className={styles.quickAction} onClick={() => navigate(qa.path)}>
            <qa.icon size={16} />
            <span>{qa.label}</span>
          </button>
        ))}
      </div>
    </GlassCard>
  );
}

function DashboardContent({ data, quickActions }: { data: DashboardAnalytics; quickActions: React.ReactNode }) {
  const { kpis } = data;
  const userGrowth = data.userGrowth.map((m) => ({ month: monthLabel(m.month), Users: m.totalUsers, Clients: m.totalClients }));
  const enrollments = data.enrollmentTrends.map((m) => ({ month: monthLabel(m.month), Enrollments: m.enrollments }));
  const status = [
    { label: "Active", value: data.planStatus.active },
    { label: "Pending", value: data.planStatus.pending },
    { label: "Completed", value: data.planStatus.completed },
    { label: "Stopped", value: data.planStatus.stopped },
  ];
  const statusTotal = status.reduce((n, s) => n + s.value, 0);
  const hasUsers = data.userGrowth.some((m) => m.totalUsers > 0);
  const hasEnrollments = data.enrollmentTrends.some((m) => m.enrollments > 0);

  return (
    <>
      <div className={styles.kpiGrid}>
        <MetricCard label="Total app users" value={number(kpis.totalAppUsers)} comparison="Every account, incl. migrated" />
        <MetricCard label="Total clients" value={number(kpis.totalClients)} comparison="Unique members with a plan" />
        <MetricCard label="Total enrollments" value={number(kpis.totalEnrollments)} comparison="Every plan purchased" />
        <MetricCard label="Active plans" value={number(kpis.activePlans)} comparison="Started by the coach" />
      </div>

      <div className={styles.midGrid}>
        <ChartCard title="User growth" subtitle="Total users and clients at the end of each month">
          {hasUsers ? (
            <LineChart data={userGrowth} xKey="month" series={[{ key: "Clients", label: "Clients" }, { key: "Users", label: "Users" }]} height={300} />
          ) : (
            <EmptyChart title="No users yet" description="Users appear here once they sign up with their number." />
          )}
        </ChartCard>

        <ChartCard title="Plan status" subtitle={`${number(statusTotal)} enrollments by status today`}>
          {statusTotal > 0 ? <DonutChart data={status} height={300} /> : <EmptyChart title="No enrollments yet" />}
        </ChartCard>
      </div>

      <div className={styles.trendGrid}>
        <ChartCard title="Enrollment trends" subtitle="Plans purchased per month">
          {hasEnrollments ? (
            <BarChart data={enrollments} xKey="month" series={[{ key: "Enrollments", label: "Enrollments" }]} height={280} formatValue={number} />
          ) : (
            <EmptyChart title="No enrollments in this period" />
          )}
        </ChartCard>

        {quickActions}
      </div>
    </>
  );
}

function ChartCard({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <GlassCard>
      <div className={styles.chartHeader}>
        <p className="text-title">{title}</p>
        <p className={styles.chartSubtitle}>{subtitle}</p>
      </div>
      {children}
    </GlassCard>
  );
}

function EmptyChart({ title, description }: { title: string; description?: string }) {
  return (
    <div className={styles.emptyChart}>
      <EmptyState icon={<BarChart3 size={20} />} title={title} description={description} />
    </div>
  );
}

function DashboardSkeleton({ quickActions }: { quickActions: React.ReactNode }) {
  return (
    <div aria-busy="true" aria-label="Loading dashboard">
      <div className={styles.kpiGrid}>
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
      <div className={styles.midGrid}>
        <SkeletonChart />
        <SkeletonChart />
      </div>
      <div className={styles.trendGrid}>
        <SkeletonChart />
        {quickActions}
      </div>
    </div>
  );
}
