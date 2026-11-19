import { GlassCard } from "../../../components/ui/GlassCard";
import { MetricCard } from "../../../components/charts/MetricCard";
import { BarChart } from "../../../components/charts/BarChart";
import { challengesKpis, participantsByChallenge } from "../../../mock/analytics/data";
import { formatCompactNumber } from "../../../utils/format";
import styles from "../AnalyticsPage.module.css";

export function ChallengesSection() {
  const kpis = challengesKpis();
  const perChallenge = participantsByChallenge();

  return (
    <>
      <div className={styles.kpiGrid3}>
        <MetricCard
          label="Active Challenges"
          value={String(kpis.activeChallenges)}
          comparison="Currently in progress"
        />
        <MetricCard
          label="Total Participants"
          value={formatCompactNumber(kpis.totalParticipants)}
          comparison="Across all challenges"
        />
        <MetricCard
          label="Completion Rate"
          value={`${kpis.completionRate.toFixed(1)}%`}
          comparison="Submissions approved by a coach"
        />
      </div>

      <GlassCard>
        <p className="text-title" style={{ marginBottom: 16 }}>Participants per Challenge (Top 6)</p>
        <BarChart data={perChallenge} xKey="label" series={[{ key: "value", label: "Participants" }]} height={280} />
      </GlassCard>
    </>
  );
}
