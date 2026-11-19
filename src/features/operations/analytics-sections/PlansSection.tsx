import { GlassCard } from "../../../components/ui/GlassCard";
import { MetricCard } from "../../../components/charts/MetricCard";
import { DonutChart } from "../../../components/charts/DonutChart";
import { plansKpis, planTypeDistribution } from "../../../mock/analytics/data";
import styles from "../AnalyticsPage.module.css";

export function PlansSection() {
  const kpis = plansKpis();
  const distribution = planTypeDistribution();

  return (
    <>
      <div className={styles.kpiGrid3}>
        <MetricCard
          label="Active Plans"
          value={String(kpis.activePlans)}
          comparison="Clients currently on an active plan"
        />
        <MetricCard
          label="Completion Rate"
          value={`${kpis.completionRate.toFixed(1)}%`}
          comparison="Clients who didn't cancel"
        />
        <MetricCard
          label="Avg Duration"
          value={`${kpis.avgDurationWeeks.toFixed(1)} wks`}
          comparison="Across all packages"
        />
      </div>

      <GlassCard>
        <p className="text-title" style={{ marginBottom: 16 }}>Plan-Type Distribution</p>
        <DonutChart data={distribution} height={260} />
      </GlassCard>
    </>
  );
}
