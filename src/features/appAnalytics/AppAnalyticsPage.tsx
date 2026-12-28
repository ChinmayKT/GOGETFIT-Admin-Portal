import { useEffect, useState, type ReactNode } from "react";
import { Activity, CalendarDays, CalendarRange, PieChart, RefreshCw, Smartphone, Sparkles, Users } from "lucide-react";
import { GlassCard } from "../../components/ui/GlassCard";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/feedback/EmptyState";
import { SkeletonBlock } from "../../components/feedback/Skeleton";
import { DonutWithLegend, EmptyPanel, KpiCard, KpiRow, Panel, Segmented } from "../shareAnalytics/components";
import { fmtNumber, fmtPct } from "../shareAnalytics/analytics";
import { PLATFORM_COLOR } from "../shareAnalytics/palette";
import shareStyles from "../shareAnalytics/ShareAnalytics.module.css";
import type { ActiveMetric, AppAnalytics } from "../../types/appAnalytics";
import { getAppAnalytics } from "../../api/appAnalytics";
import { ADMIN_TIMEZONE_LABEL } from "../../utils/format";
import { ActiveUsersChart } from "./ActiveUsersChart";
import styles from "./AppAnalytics.module.css";

const METRICS: { key: ActiveMetric; label: string; subtitle: string }[] = [
  { key: "dau", label: "DAU", subtitle: `Distinct users active today (${ADMIN_TIMEZONE_LABEL})` },
  { key: "wau", label: "WAU", subtitle: "Rolling 7-day distinct active users, last 7 days" },
  { key: "mau", label: "MAU", subtitle: "Rolling 30-day distinct active users, last 30 days" },
];

type Loaded<T> = { key: string; data: T } | { key: string; error: string };
const message = (e: unknown) => (e instanceof Error ? e.message : "Request failed");

/**
 * App Analytics: overall app engagement - daily, weekly and monthly active
 * users (distinct users, IST days) and the Android / iOS split, from
 * GET /admin/app-analytics. One request: the KPI cards are the series' last
 * points, so switching DAU / WAU / MAU needs no further call. A failed load
 * shows an error and Retry - never stand-in figures.
 */
export function AppAnalyticsPage() {
  const [metric, setMetric] = useState<ActiveMetric>("mau");
  const [reload, setReload] = useState(0);
  const current = METRICS.find((m) => m.key === metric)!;

  const [loaded, setLoaded] = useState<Loaded<AppAnalytics> | null>(null);
  const key = String(reload);
  useEffect(() => {
    let live = true;
    getAppAnalytics()
      .then((data) => live && setLoaded({ key, data }))
      .catch((e: unknown) => live && setLoaded({ key, error: message(e) }));
    return () => {
      live = false;
    };
  }, [key]);

  // A response for an earlier key (before Retry) means the new one is still loading.
  const result = loaded?.key === key ? loaded : null;
  const s = result && "data" in result ? result.data : null;
  const points = s?.series[metric] ?? [];
  const retry = () => setReload((n) => n + 1);

  // The split among users whose platform is known (a user on both counts in each).
  const platformTotal = s ? s.platform.android + s.platform.ios : 0;
  const pct = (n: number) => (platformTotal ? (n / platformTotal) * 100 : 0);

  return (
    <>
      <div className={shareStyles.header}>
        <div>
          <h1 className={shareStyles.title}>App Analytics</h1>
          <p className={shareStyles.subtitle}>Track overall app engagement and active users across GoGetFit.</p>
        </div>
      </div>

      {result && "error" in result ? (
        <EmptyState
          title="Could not load App Analytics"
          description={result.error}
          action={
            <Button icon={<RefreshCw size={15} />} onClick={retry}>
              Retry
            </Button>
          }
        />
      ) : s ? (
        <KpiRow className={styles.kpis}>
          <KpiCard icon={<Smartphone size={20} />} label="Daily Active Users" value={fmtNumber(s.dau)} info={`Distinct users active today (${ADMIN_TIMEZONE_LABEL}).`} foot="Unique users active today" />
          <KpiCard icon={<CalendarDays size={20} />} label="Weekly Active Users" value={fmtNumber(s.wau)} info={`Distinct users active in the 7 days ending today (${ADMIN_TIMEZONE_LABEL}).`} foot="Unique users active in the last 7 days" />
          <KpiCard
            icon={<CalendarRange size={20} />}
            label="Monthly Active Users"
            value={fmtNumber(s.mau)}
            info={`Distinct users active in the 30 days ending today (${ADMIN_TIMEZONE_LABEL}).`}
            foot="Unique users active in the last 30 days"
            className={styles.kpiHero}
          />
          <KpiCard icon={<Users size={20} />} label="Total Registered Users" value={fmtNumber(s.registeredUsers)} info={"Total registered app accounts."} foot="Total registered app accounts" />
        </KpiRow>
      ) : (
        <div className={`${shareStyles.kpis} ${styles.kpis}`} aria-busy="true" aria-label="Loading active users">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonBlock key={i} style={{ height: 104, borderRadius: 16 }} />
          ))}
        </div>
      )}

      <div className={`${shareStyles.row} ${shareStyles.wideLeft}`}>
        <Panel
          title="Active Users Trend"
          subtitle={current.subtitle}
          className={styles.trendPanel}
          action={<Segmented label="Active users metric" options={METRICS} value={metric} onChange={setMetric} />}
        >
          {!result ? (
            <div aria-busy="true" aria-label="Loading active users trend">
              <SkeletonBlock style={{ height: 300, borderRadius: 12 }} />
            </div>
          ) : "error" in result ? (
            <EmptyState
              title="Could not load active users"
              description={result.error}
              action={
                <Button icon={<RefreshCw size={15} />} onClick={retry}>
                  Retry
                </Button>
              }
            />
          ) : points.every((p) => p.activeUsers === 0) ? (
            <div className={styles.chartEmpty}>
              <EmptyState icon={<Activity size={22} />} title="No activity yet" description="No app activity has been recorded for this period." />
            </div>
          ) : (
            <ActiveUsersChart metric={metric} points={points} />
          )}
        </Panel>

        <Panel title="Platform Distribution" subtitle="Monthly active users by platform">
          <div className={styles.donut}>
            {s && platformTotal === 0 ? (
              <EmptyPanel text="No platform activity recorded in the last 30 days." />
            ) : s ? (
              <DonutWithLegend
                centerValue={fmtNumber(s.mau)}
                centerLabel="MAU"
                items={[
                  { key: "android", label: "Android", value: s.platform.android, color: PLATFORM_COLOR.android },
                  { key: "ios", label: "iOS", value: s.platform.ios, color: PLATFORM_COLOR.ios },
                ]}
              />
            ) : result ? (
              <EmptyPanel text="Platform split unavailable." />
            ) : (
              <SkeletonBlock style={{ height: 220, borderRadius: 12 }} />
            )}
          </div>
        </Panel>
      </div>

      <GlassCard padding="md" className={styles.highlights} role="region" aria-labelledby="app-highlights">
        <h3 id="app-highlights" className={styles.highlightsTitle}>
          <Sparkles size={18} aria-hidden="true" />
          Key Highlights
        </h3>
        {s ? (
          <div className={styles.highlightGrid}>
            <Highlight icon={<Smartphone size={20} />} value={fmtNumber(s.dau)} label="Active today" />
            <Highlight icon={<CalendarDays size={20} />} value={fmtNumber(s.wau)} label="Active in last 7 days" />
            <Highlight icon={<CalendarRange size={20} />} value={fmtNumber(s.mau)} label="Active in last 30 days" />
            <Highlight icon={<PieChart size={20} />} value={platformTotal ? `${fmtPct(pct(s.platform.android), 0)} / ${fmtPct(pct(s.platform.ios), 0)}` : "—"} label="Android / iOS split" />
          </div>
        ) : result ? (
          <p className={styles.highlightsUnavailable}>Highlights appear once App Analytics loads.</p>
        ) : (
          <SkeletonBlock style={{ height: 60, borderRadius: 12 }} />
        )}
      </GlassCard>
    </>
  );
}

function Highlight({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return (
    <div className={styles.highlight}>
      <span className={styles.highlightIcon} aria-hidden="true">
        {icon}
      </span>
      <span className={styles.highlightText}>
        <span className={styles.highlightValue}>{value}</span>
        <span className={styles.highlightLabel}>{label}</span>
      </span>
    </div>
  );
}
