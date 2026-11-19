import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import {
  Users, Award, Dumbbell, Utensils, Trophy, Image as ImageIcon, Ticket, ArrowRight,
} from "lucide-react";
import { PageHeader } from "../../components/layout/PageHeader";
import { GlassCard } from "../../components/ui/GlassCard";
import { MetricCard } from "../../components/charts/MetricCard";
import { LineChart } from "../../components/charts/LineChart";
import { DonutChart } from "../../components/charts/DonutChart";
import { DataTable, type Column } from "../../components/data-display/DataTable";
import { StatusBadge, type StatusTone } from "../../components/ui/StatusBadge";
import { Avatar } from "../../components/ui/Avatar";
import { Button } from "../../components/ui/Button";
import { dashboardKpis, userGrowthSeries, planOverview, recentUsers } from "../../mock/dashboard/data";
import { recentOrders } from "../../mock/orders/repository";
import { OPERATIONAL_ALERTS } from "../../mock/system/alerts";
import { formatCurrencyINR, formatCompactNumber, formatDate } from "../../utils/format";
import type { AppUser } from "../../types/user";
import type { Order } from "../../types/order";
import styles from "./DashboardPage.module.css";

const USER_STATUS_TONE: Record<string, StatusTone> = { Active: "success", Inactive: "neutral", Pending: "warning" };
const ORDER_STATUS_TONE: Record<string, StatusTone> = { Booked: "info", Sent: "warning", Delivered: "success" };

const QUICK_ACTIONS = [
  { label: "Add user", icon: Users, path: "/users/new" },
  { label: "Add coach", icon: Award, path: "/coaches/new" },
  { label: "Create diet plan", icon: Utensils, path: "/nutrition/freediets/new" },
  { label: "Create workout", icon: Dumbbell, path: "/fitness/workouts/new" },
  { label: "Add challenge", icon: Trophy, path: "/challenges/new" },
  { label: "Add banner", icon: ImageIcon, path: "/content/banners" },
  { label: "Create coupon", icon: Ticket, path: "/commerce/coupons" },
];

export function DashboardPage() {
  const navigate = useNavigate();
  const kpis = dashboardKpis();
  const growth = userGrowthSeries();
  const plans = planOverview();
  const users = recentUsers(5);
  const orders = recentOrders(5);

  const userColumns: Column<AppUser>[] = [
    {
      key: "name",
      header: "User",
      render: (u) => (
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Avatar name={`${u.firstName} ${u.lastName}`} size="sm" />
          <span>{u.firstName} {u.lastName}</span>
        </div>
      ),
    },
    { key: "goal", header: "Goal" },
    { key: "coachName", header: "Coach", render: (u) => u.coachName ?? "—" },
    { key: "planName", header: "Plan", render: (u) => u.planName ?? "—" },
    { key: "status", header: "Status", render: (u) => <StatusBadge label={u.status} tone={USER_STATUS_TONE[u.status]} /> },
    { key: "joinedAt", header: "Joined", render: (u) => formatDate(u.joinedAt) },
  ];

  const orderColumns: Column<Order>[] = [
    { key: "orderNumber", header: "Order" },
    { key: "userName", header: "User" },
    { key: "itemName", header: "Item" },
    { key: "amount", header: "Amount", render: (o) => formatCurrencyINR(o.amount) },
    { key: "status", header: "Status", render: (o) => <StatusBadge label={o.status} tone={ORDER_STATUS_TONE[o.status]} /> },
  ];

  return (
    <>
      <PageHeader title="Dashboard" description={`${format(new Date(), "MMMM yyyy")} · sample data`} />

      <div className={styles.kpiGrid}>
        <MetricCard label="Total users" value={formatCompactNumber(kpis.totalUsers)} trend={{ value: "8.2%", direction: "up" }} comparison="vs last month" />
        <MetricCard label="Active coaches" value={String(kpis.activeCoaches)} trend={{ value: "3.1%", direction: "up" }} comparison="vs last month" />
        <MetricCard label="Active plans" value={String(kpis.activePlans)} trend={{ value: "1.4%", direction: "down" }} comparison="vs last month" />
        <MetricCard label="Revenue this month" value={formatCurrencyINR(kpis.revenueMTD)} trend={{ value: "12.6%", direction: "up" }} comparison="vs last month" />
      </div>

      <div className={styles.midGrid}>
        <GlassCard>
          <p className="text-title" style={{ marginBottom: 16 }}>User growth</p>
          <LineChart data={growth} xKey="month" series={[{ key: "Active Users", label: "Active users" }, { key: "New Users", label: "New users" }]} height={300} />
        </GlassCard>

        <GlassCard>
          <p className="text-title" style={{ marginBottom: 16 }}>Plans by status</p>
          <DonutChart data={plans} height={300} />
        </GlassCard>
      </div>

      <div className={styles.midGrid}>
        <GlassCard>
          <p className="text-title" style={{ marginBottom: 12 }}>Needs attention</p>
          <div className={styles.alertList}>
            {OPERATIONAL_ALERTS.map((a) => (
              <button key={a.id} className={styles.alertItem} onClick={() => navigate(a.path)}>
                <span>{a.label}</span>
                <span className={styles.count}>{a.count}</span>
              </button>
            ))}
          </div>
        </GlassCard>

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
      </div>

      <SectionTable
        title="Recent users"
        onViewAll={() => navigate("/users")}
        table={<DataTable columns={userColumns} rows={users} getRowId={(u) => u.id} emptyTitle="No users yet" />}
      />

      <SectionTable
        title="Recent orders"
        onViewAll={() => navigate("/commerce/orders")}
        table={<DataTable columns={orderColumns} rows={orders} getRowId={(o) => o.id} emptyTitle="No orders yet" />}
      />
    </>
  );
}

function SectionTable({ title, table, onViewAll }: { title: string; table: React.ReactNode; onViewAll: () => void }) {
  return (
    <div className={styles.section}>
      <div className={styles.sectionHeader}>
        <p className="text-title">{title}</p>
        <Button variant="ghost" size="sm" iconRight={<ArrowRight size={14} />} onClick={onViewAll}>
          View all
        </Button>
      </div>
      {table}
    </div>
  );
}
