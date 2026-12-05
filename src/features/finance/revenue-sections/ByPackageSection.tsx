import { GlassCard } from "../../../components/ui/GlassCard";
import { PackageRevenueRanking } from "../PackageRevenueRanking";
import { useRevenueByPackage } from "../useRevenueByBusinessType";
import styles from "../RevenueAnalyticsPage.module.css";

export function ByPackageSection() {
  const { data, loading, error, retry } = useRevenueByPackage();

  return (
    <GlassCard>
      <p className="text-title" style={{ marginBottom: 8 }}>Revenue by Plan</p>
      <p className={styles.note} style={{ marginTop: 0, marginBottom: 16 }}>
        Every plan bought, ranked by the money actually collected (successful payments only) - the full list.
      </p>
      <PackageRevenueRanking data={data} loading={loading} error={error} onRetry={retry} />
    </GlassCard>
  );
}
