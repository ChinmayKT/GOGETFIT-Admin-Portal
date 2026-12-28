import { useMemo, useState } from "react";
import { Activity, BarChart3, Lightbulb, RefreshCw, Share2, UserPlus, Users } from "lucide-react";
import { Avatar } from "../../../components/ui/Avatar";
import { picture } from "../dataset";
import { ACTIVITY_BUCKETS, CONTENT_TYPES, buckets, changePct, fmtDecimal, fmtDelta, fmtNumber, fmtPct, funnel, type ActivityKey, KPI_INFO } from "../analytics";
import { DonutWithLegend, EmptyPanel, InsightList, KpiCard, KpiRow, Panel, RankBars, SubTabs, TrendChart } from "../components";
import { ContentTypeIcon } from "../meta";
import { UserTable } from "../tables";
import type { ShareCtx } from "../context";
import { cn } from "../../../utils/cn";
import { APP_SELECTED_COLOR } from "../palette";
import styles from "../ShareAnalytics.module.css";

type Sub = "top" | "activity" | "byType";
const SUBS: { key: Sub; label: string }[] = [
  { key: "top", label: "Top Users" },
  { key: "activity", label: "User Activity" },
  { key: "byType", label: "Users by Content Type" },
];

const ACTIVITY_ICON: Record<ActivityKey, typeof Users> = { high: Activity, moderate: BarChart3, low: Users };

export function UserInsightsTab({ ctx }: { ctx: ShareCtx }) {
  const [sub, setSub] = useState<Sub>(ctx.sub === "activity" || ctx.sub === "byType" ? ctx.sub : "top");
  const [activity, setActivity] = useState<ActivityKey>("high");

  const m = useMemo(() => {
    const cur = funnel(ctx.events);
    const prev = funnel(ctx.prevEvents);
    // Distinct members are counted on the server; the buckets match autoGranularity.
    const sharers = ctx.stats.sharers;
    const prevSharers = ctx.prevStats.sharers;
    const segments = ctx.stats.segments;
    const perBucket = new Map(ctx.stats.sharersByBucket.map((b) => [b.key, b.n]));
    const trend = buckets(ctx.range, ctx.granularity).map((b) => ({ label: b.label, sharers: perBucket.get(b.key) ?? 0 }));
    const byActivity = ctx.stats.activity;
    const typeStats = ctx.stats.typeStats.map((t) => ({ ...t, label: CONTENT_TYPES.find((c) => c.key === t.type)!.label }));
    return { cur, prev, sharers, prevSharers, segments, trend, byActivity, typeStats };
  }, [ctx]);

  const avg = m.sharers ? m.cur.shared / m.sharers : 0;
  const prevAvg = m.prevSharers ? m.prev.shared / m.prevSharers : 0;
  const high = m.byActivity.high;
  const highShares = high.shared;
  const top10 = ctx.stats.topUsers;
  const top = top10[0];

  const insights = [
    m.sharers > 0 && `${fmtNumber(m.sharers)} unique members shared content (${fmtDelta(changePct(m.sharers, m.prevSharers))}).`,
    m.sharers > 0 && `${fmtNumber(m.segments.repeat)} sharers had shared before this period (${fmtPct((m.segments.repeat / m.sharers) * 100)}).`,
    m.sharers > 0 && `Average ${fmtDecimal(avg)} app selections per sharer (${fmtDelta(changePct(avg, prevAvg))}).`,
    top && `Top sharer ${top.name} made ${fmtNumber(top.shared)} app selections.`,
    high.users > 0 && `${fmtNumber(high.users)} highly active members account for ${fmtPct((highShares / Math.max(1, m.cur.shared)) * 100)} of all app selections.`,
  ].filter((x): x is string => Boolean(x));

  return (
    <>
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>User Insights</h2>
        <p className={styles.sectionSub}>Sharing behaviour and top sharers across GoGetFit</p>
      </div>

      <KpiRow>
        <KpiCard icon={<Users size={20} />} label="Unique Sharers" value={fmtNumber(m.sharers)} info={KPI_INFO.sharers} delta={changePct(m.sharers, m.prevSharers)} foot={ctx.comparison} />
        <KpiCard icon={<Share2 size={20} />} label="App Selected" primary value={fmtNumber(m.cur.shared)} info={KPI_INFO.shared} delta={changePct(m.cur.shared, m.prev.shared)} foot={ctx.comparison} />
        <KpiCard icon={<BarChart3 size={20} />} label="Avg. App Selections per User" primary value={fmtDecimal(avg)} info="App selections ÷ unique sharers." delta={changePct(avg, prevAvg)} foot={ctx.comparison} />
        <KpiCard
          icon={<RefreshCw size={20} />}
          label="Repeat Sharers"
          value={fmtNumber(m.segments.repeat)}
          info="Sharers in this period who had also shared before it."
          foot={m.sharers ? `${fmtPct((m.segments.repeat / m.sharers) * 100)} of sharers` : undefined}
        />
        <KpiCard
          icon={<UserPlus size={20} />}
          label="First-time Sharers"
          value={fmtNumber(m.segments.firstTime)}
          info="Sharers whose first-ever app selection falls in this period."
          foot={m.sharers ? `${fmtPct((m.segments.firstTime / m.sharers) * 100)} of sharers` : undefined}
        />
      </KpiRow>

      <div className={styles.fullRow}>
        <Panel title="User Sharing Trend" subtitle="Unique members who shared, per period">
          <TrendChart height={300} data={m.trend} series={[{ key: "sharers", label: "Unique sharers", color: "#ff6a00", area: true }]} />
        </Panel>
      </div>

      <div className={`${styles.row} ${styles.cols2}`}>
        <Panel title="User Segmentation" subtitle="Repeat vs first-time sharers">
          <DonutWithLegend
            centerValue={fmtNumber(m.sharers)}
            centerLabel="Unique Sharers"
            items={[
              { key: "repeat", label: "Repeat Sharers", value: m.segments.repeat, color: "#ff6a00" },
              { key: "first", label: "First-time Sharers", value: m.segments.firstTime, color: "#b8b0a4" },
            ]}
          />
        </Panel>
        <Panel title="App Selections by User Activity">
          {m.sharers === 0 ? (
            <EmptyPanel />
          ) : (
            ACTIVITY_BUCKETS.map((b) => {
              const n = m.byActivity[b.key].users;
              const Icon = ACTIVITY_ICON[b.key];
              return (
                <div key={b.key} className={styles.barRow}>
                  <span className={styles.cellMain}>
                    <Icon size={16} color="var(--ggf-orange)" aria-hidden="true" />
                    {b.label}
                  </span>
                  <span className={styles.legendValue}>{fmtNumber(n)}</span>
                  <span className={styles.legendPct}>{fmtPct((n / m.sharers) * 100)}</span>
                </div>
              );
            })
          )}
        </Panel>
      </div>

      <SubTabs label="User views" tabs={SUBS} active={sub} onChange={setSub} />

      <div className={styles.fullRow}>
        {sub === "top" && (
          <Panel title="Users Sharing Most" subtitle="Members ranked by app selections">
            <UserTable query={ctx.query} onOpen={ctx.openUser} label="Users" />
          </Panel>
        )}
        {sub === "activity" && (
          <Panel title="User Activity" subtitle="Choose an activity level to see its members">
            <div style={{ marginBottom: 16 }}>
              {ACTIVITY_BUCKETS.map((b) => {
                const n = m.byActivity[b.key].users;
                return (
                  <button
                    key={b.key}
                    type="button"
                    aria-pressed={activity === b.key}
                    className={cn(styles.barRow, styles.selectableRow, activity === b.key && styles.selectedRow)}
                    onClick={() => setActivity(b.key)}
                  >
                    <span className={styles.cellMain}>{b.label}</span>
                    <span className={styles.legendValue}>{fmtNumber(n)}</span>
                    <span className={styles.legendPct}>{fmtPct((n / Math.max(1, m.sharers)) * 100)}</span>
                  </button>
                );
              })}
            </div>
            <UserTable key={activity} query={ctx.query} activity={activity} onOpen={ctx.openUser} label="Members" />
          </Panel>
        )}
        {sub === "byType" && (
          <Panel title="Users by Content Type" subtitle="Who shares each kind of content">
            {m.typeStats.length === 0 ? (
              <EmptyPanel />
            ) : (
              <div className={styles.scrollX}>
                <table className={styles.mini}>
                  <thead>
                    <tr>
                      <th>Content Type</th>
                      <th className={styles.num}>Unique Sharers</th>
                      <th className={styles.num}>App Selections</th>
                      <th className={styles.num}>Avg. per Sharer</th>
                      <th>Top Sharer</th>
                    </tr>
                  </thead>
                  <tbody>
                    {m.typeStats.map((t) => (
                      <tr key={t.type}>
                        <td>
                          <span className={styles.cellMain}>
                            <ContentTypeIcon type={t.type} />
                            {t.label}
                          </span>
                        </td>
                        <td className={styles.num}>{fmtNumber(t.sharers)}</td>
                        <td className={cn(styles.num, styles.appSelected)}>{fmtNumber(t.shares)}</td>
                        <td className={cn(styles.num, styles.appSelected)}>{fmtDecimal(t.shares / Math.max(1, t.sharers))}</td>
                        <td>
                          {t.top && (
                            <button type="button" className={styles.linkButton} style={{ padding: 0 }} onClick={() => ctx.openUser(t.top!.id)}>
                              <Avatar name={t.top.name} src={picture(t.top.profilePicture)} size="xs" /> {t.top.name} ({fmtNumber(t.top.shares)})
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        )}

      </div>

      <div className={styles.fullRow}>
        <Panel title="Top 10 Users Sharing Most" subtitle="Members with the most app selections">
          <RankBars items={top10.map((u) => ({ id: u.id, label: u.name, value: u.shared, icon: <Avatar name={u.name} src={picture(u.profilePicture)} size="xs" /> }))} color={APP_SELECTED_COLOR} onSelect={ctx.openUser} />
        </Panel>
      </div>

      <div className={styles.fullRow}>
        <Panel title="Key User Insights" action={<Lightbulb size={18} color="var(--ggf-orange)" aria-hidden="true" />}>
          <InsightList items={insights} />
        </Panel>
      </div>
    </>
  );
}
