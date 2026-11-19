import { GlassCard } from "../../../components/ui/GlassCard";
import { MetricCard } from "../../../components/charts/MetricCard";
import { BarChart } from "../../../components/charts/BarChart";
import { coachesKpis, activeClientsByCoachLevel } from "../../../mock/analytics/data";
import styles from "../AnalyticsPage.module.css";

export function CoachesSection() {
  const kpis = coachesKpis();
  const byLevel = activeClientsByCoachLevel();

  return (
    <>
      <div className={styles.kpiGrid}>
        <MetricCard
          label="Total Coaches"
          value={String(kpis.totalCoaches)}
          comparison="All onboarded coaches"
        />
        <MetricCard
          label="Avg Clients / Coach"
          value={kpis.avgClientsPerCoach.toFixed(1)}
          comparison="Active clients per coach"
        />
        <MetricCard
          label="Avg Rating"
          value={kpis.avgRatingPlaceholder.toFixed(1)}
          comparison="Placeholder — no review data yet"
        />
        <MetricCard
          label="Utilization"
          value={`${kpis.utilizationRate.toFixed(1)}%`}
          comparison="Active clients vs total capacity"
        />
      </div>

      <GlassCard>
        <p className="text-title" style={{ marginBottom: 16 }}>Active Clients by Coach Level</p>
        <BarChart data={byLevel} xKey="label" series={[{ key: "value", label: "Active Clients" }]} height={280} />
      </GlassCard>
    </>
  );
}
