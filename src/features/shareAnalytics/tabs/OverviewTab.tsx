import { useMemo } from "react";
import { CalendarDays, CircleCheck, CircleX, Copy, MessageCircle, MousePointerClick, Percent, Share2, TrendingUp, Trophy, Users } from "lucide-react";
import { Avatar } from "../../../components/ui/Avatar";
import { userPicture } from "../dataset";
import {
  DESTINATIONS,
  PLATFORMS,
  buckets,
  changePct,
  changePoints,
  contentRows,
  countBy,
  fmtDelta,
  fmtNumber,
  fmtPct,
  KPI_INFO,
  funnel,
  rankByShares,
  destinationEvents,
  splitByBucket,
  typeRows,
  uniqueSharers,
  userRows,
} from "../analytics";
import { DonutWithLegend, EmptyPanel, InsightStrip, KpiCard, KpiRow, Panel, RankBars, TrendChart, ViewAll } from "../components";
import { ContentTypeIcon, DestinationIcon } from "../meta";
import { APP_SELECTED_COLOR, DESTINATION_COLOR, FUNNEL_COLOR, PLATFORM_COLOR } from "../palette";
import { cn } from "../../../utils/cn";
import type { ShareCtx } from "../context";
import styles from "../ShareAnalytics.module.css";

export function OverviewTab({ ctx }: { ctx: ShareCtx }) {
  const m = useMemo(() => {
    const cur = funnel(ctx.events);
    const prev = funnel(ctx.prevEvents);
    const sharers = uniqueSharers(ctx.events);
    const prevSharers = uniqueSharers(ctx.prevEvents);
    const list = buckets(ctx.range, ctx.granularity);
    const trend = splitByBucket(ctx.events, list).map((b, i) => ({ label: list[i].label, ...funnel(b) }));
    const platform = countBy(ctx.events, (e) => e.platform);
    const shared = destinationEvents(ctx.events);
    const destinations = countBy(shared, (e) => e.destination);
    const types = typeRows(ctx.events);
    const content = contentRows(ctx.events).filter((c) => c.shared > 0);
    const contentRank = rankByShares(content);
    const topContent = [...content].sort((a, b) => contentRank.get(a.id)! - contentRank.get(b.id)!).slice(0, 10);
    const users = userRows(ctx.events).filter((u) => u.shared > 0);
    const userRank = rankByShares(users);
    const topUsers = [...users].sort((a, b) => userRank.get(a.id)! - userRank.get(b.id)!).slice(0, 10);
    return { cur, prev, sharers, prevSharers, trend, platform, shared, destinations, types, topContent, topUsers };
  }, [ctx]);

  const { cur, prev } = m;
  const hadPrev = prev.opened > 0;
  const topType = [...m.types].sort((a, b) => b.shared - a.shared)[0];
  const topDestination = DESTINATIONS.map((d) => ({ ...d, n: m.destinations.get(d.key) ?? 0 })).sort((a, b) => b.n - a.n)[0];
  const sharesDelta = changePct(cur.shared, prev.shared);

  return (
    <>
      <KpiRow>
        <KpiCard icon={<MousePointerClick size={20} />} label="Share Clicks" value={fmtNumber(cur.clicks)} info={KPI_INFO.clicks} delta={changePct(cur.clicks, prev.clicks)} foot={ctx.comparison} />
        <KpiCard icon={<Share2 size={20} />} label="Share Sheet Opened" value={fmtNumber(cur.opened)} info={KPI_INFO.opened} delta={changePct(cur.opened, prev.opened)} foot={ctx.comparison} />
        <KpiCard icon={<CircleX size={20} />} label="Share Cancelled" value={fmtNumber(cur.cancelled)} info={KPI_INFO.cancelled} delta={changePct(cur.cancelled, prev.cancelled)} inverse foot={ctx.comparison} />
        <KpiCard icon={<CircleCheck size={20} />} label="App Selected" primary value={fmtNumber(cur.shared)} info={KPI_INFO.shared} delta={sharesDelta} foot={ctx.comparison} />
        <KpiCard icon={<Copy size={20} />} label="Copied" value={fmtNumber(cur.copied)} info={KPI_INFO.copied} delta={changePct(cur.copied, prev.copied)} foot={ctx.comparison} />
        <KpiCard icon={<Users size={20} />} label="Unique Sharers" value={fmtNumber(m.sharers)} info={KPI_INFO.sharers} delta={changePct(m.sharers, m.prevSharers)} foot={ctx.comparison} />
        <KpiCard icon={<Percent size={20} />} label="Selection Rate" primary value={fmtPct(cur.completionRate)} info={KPI_INFO.completion} delta={changePoints(cur.completionRate, prev.completionRate, hadPrev)} foot={ctx.comparison} />
      </KpiRow>

      <div className={styles.fullRow}>
        <Panel title="Share Activity Trend" subtitle="Share clicks, sheets opened, cancellations and app selections over time">
          <TrendChart
            height={300}
            data={m.trend}
            series={[
              { key: "clicks", label: "Share Clicks", color: FUNNEL_COLOR.clicks, area: true },
              { key: "opened", label: "Sheet Opened", color: FUNNEL_COLOR.opened },
              { key: "cancelled", label: "Cancelled", color: FUNNEL_COLOR.cancelled },
              { key: "shared", label: "App Selected", color: FUNNEL_COLOR.shared },
            ]}
          />
        </Panel>
      </div>

      <div className={`${styles.row} ${styles.cols2}`}>
        <Panel title="Share by Platform" subtitle="Share clicks, Android vs iOS">
          <DonutWithLegend
            centerValue={fmtNumber(cur.clicks)}
            centerLabel="Total Share Clicks"
            items={PLATFORMS.map((p) => ({ key: p.key, label: p.label, value: m.platform.get(p.key) ?? 0, color: PLATFORM_COLOR[p.key] }))}
          />
        </Panel>
        <Panel title="Destination Breakdown" subtitle="Apps and actions picked in the share sheet, Copy included">
          <DonutWithLegend
            centerValue={fmtNumber(m.shared.length)}
            centerLabel="Destination Selections"
            items={DESTINATIONS.map((d) => ({ key: d.key, label: d.label, value: m.destinations.get(d.key) ?? 0, color: DESTINATION_COLOR[d.key], icon: <DestinationIcon destination={d.key} size={20} /> }))}
          />
        </Panel>
      </div>

      <div className={styles.fullRow}>
        <Panel title="Top 10 Content Shared" subtitle="Content with the most app selections" footer={m.topContent.length > 0 && <ViewAll onClick={() => ctx.goTo("content", "top")} />}>
          <RankBars
            items={m.topContent.map((c) => ({ id: c.id, label: c.title, value: c.shared, icon: <span className={styles.thumb}><ContentTypeIcon type={c.type} /></span> }))}
            color={APP_SELECTED_COLOR}
            onSelect={ctx.openContent}
          />
        </Panel>
      </div>

      <div className={styles.fullRow}>
        <Panel title="Top 10 Users Sharing Most" subtitle="Members with the most app selections" footer={m.topUsers.length > 0 && <ViewAll onClick={() => ctx.goTo("users", "top")} />}>
          <RankBars items={m.topUsers.map((u) => ({ id: u.id, label: u.name, value: u.shared, icon: <Avatar name={u.name} src={userPicture(u.id)} size="xs" /> }))} color={APP_SELECTED_COLOR} onSelect={ctx.openUser} />
        </Panel>
      </div>

      <div className={styles.fullRow}>
        <Panel title="Content Type Performance" subtitle="Sharing summary by content type">
          {m.types.length === 0 ? (
            <EmptyPanel />
          ) : (
            <div className={styles.scrollX}>
              <table className={styles.mini}>
                <thead>
                  <tr>
                    <th>Content Type</th>
                    <th className={styles.num}>Share Clicks</th>
                    <th className={styles.num}>Sheet Opened</th>
                    <th className={styles.num}>Cancelled</th>
                    <th className={styles.num}>App Selected</th>
                    <th className={styles.num}>Selection Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {m.types.map((t) => (
                    <tr key={t.type}>
                      <td>
                        <span className={styles.cellMain}>
                          <ContentTypeIcon type={t.type} />
                          {t.label}
                        </span>
                      </td>
                      <td className={styles.num}>{fmtNumber(t.clicks)}</td>
                      <td className={styles.num}>{fmtNumber(t.opened)}</td>
                      <td className={styles.num}>{fmtNumber(t.cancelled)}</td>
                      <td className={cn(styles.num, styles.appSelected)}>{fmtNumber(t.shared)}</td>
                      <td className={cn(styles.num, styles.appSelected)}>{fmtPct(t.completionRate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Key Insights">
        {cur.clicks === 0 ? (
          <EmptyPanel text="No insights for these filters." />
        ) : (
          <InsightStrip
            items={[
              topType && topType.shared > 0 && { icon: <Trophy size={26} />, text: <>{topType.label} had the most app selections ({fmtNumber(topType.shared)}).</> },
              { icon: <Users size={26} />, text: <>{fmtNumber(m.sharers)} unique members shared content ({fmtDelta(changePct(m.sharers, m.prevSharers))}).</> },
              { icon: <TrendingUp size={26} />, text: <>App selection rate is {fmtPct(cur.completionRate)} ({fmtDelta(changePoints(cur.completionRate, prev.completionRate, hadPrev))}).</> },
              topDestination && topDestination.n > 0 && { icon: <MessageCircle size={26} />, text: <>{topDestination.label} is the top destination ({fmtPct((topDestination.n / Math.max(1, m.shared.length)) * 100)}).</> },
              sharesDelta.value !== null && { icon: <CalendarDays size={26} />, text: <>App selections {sharesDelta.value >= 0 ? "grew" : "fell"} by {Math.abs(sharesDelta.value).toFixed(1)}% {ctx.comparison.replace(/^vs /, "compared with ")}.</> },
            ].filter((x): x is { icon: React.JSX.Element; text: React.JSX.Element } => Boolean(x))}
          />
        )}
      </Panel>
    </>
  );
}
