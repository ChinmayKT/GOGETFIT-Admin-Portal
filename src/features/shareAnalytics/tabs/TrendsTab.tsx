import { useMemo, useState } from "react";
import { CircleX, Layers, Lightbulb, TrendingUp, Users } from "lucide-react";
import { SHARE_FIRST_DAY, dayToDate, dateToDay } from "../dataset";
import {
  CONTENT_TYPE_LABEL,
  PLATFORMS,
  buckets,
  changePct,
  changePoints,
  countBy,
  eventsInRange,
  fmtDelta,
  fmtNumber,
  fmtPct,
  funnel,
  monthLabel,
  rangeLength,
  sharedOnly,
  splitByBucket,
  uniqueSharers,
  type Granularity,
  KPI_INFO,
} from "../analytics";
import { ColumnChart, InsightList, KpiCard, KpiRow, Panel, Segmented, TrendChart } from "../components";
import { APP_SELECTED_COLOR, PLATFORM_COLOR } from "../palette";
import { rankedTypes, sharesByTypeSeries } from "./shared";
import type { ShareCtx } from "../context";
import styles from "../ShareAnalytics.module.css";

const GRANULARITIES: { key: Granularity; label: string }[] = [
  { key: "day", label: "Daily" },
  { key: "week", label: "Weekly" },
  { key: "month", label: "Monthly" },
];

const MONTHS_SHOWN = 6;

/** The [count] calendar months ending with the month of [lastDay], never before the first loaded day. */
function monthRanges(lastDay: number, count: number) {
  const out: { month: string; from: number; to: number }[] = [];
  let end = lastDay;
  for (let i = 0; i < count; i++) {
    const month = dayToDate(end).slice(0, 7);
    const from = Math.max(SHARE_FIRST_DAY, dateToDay(`${month}-01`));
    out.unshift({ month, from, to: end });
    if (from === SHARE_FIRST_DAY) break;
    end = from - 1;
  }
  return out;
}

export function TrendsTab({ ctx }: { ctx: ShareCtx }) {
  const [granularity, setGranularity] = useState<Granularity>(ctx.granularity);

  const m = useMemo(() => {
    const cur = funnel(ctx.events);
    const prev = funnel(ctx.prevEvents);
    const sharers = uniqueSharers(ctx.events);
    const prevSharers = uniqueSharers(ctx.prevEvents);

    const list = buckets(ctx.range, granularity);
    const prevList = buckets(ctx.prevRange, granularity);
    const curSplit = splitByBucket(sharedOnly(ctx.events), list);
    const prevSplit = splitByBucket(sharedOnly(ctx.prevEvents), prevList);
    const overall = list.map((b, i) => ({ label: b.label, current: curSplit[i].length, previous: prevSplit[i]?.length ?? 0 }));

    const ranking = rankedTypes(ctx.events);
    const byType = sharesByTypeSeries(ctx.events, list, ranking);

    const platform = splitByBucket(sharedOnly(ctx.events), list).map((b, i) => {
      const c = countBy(b, (e) => e.platform);
      return { label: list[i].label, android: c.get("android") ?? 0, ios: c.get("ios") ?? 0 };
    });

    // Months ending with the period's last month, on the content type and platform filters.
    const months = monthRanges(ctx.range.to, MONTHS_SHOWN + 1).map((r) => {
      const shared = funnel(eventsInRange({ from: r.from, to: r.to }, ctx.filters)).shared;
      return { ...r, label: monthLabel(r.month), shared, perDay: shared / (r.to - r.from + 1) };
    });
    const monthly = months.slice(-MONTHS_SHOWN).map((mo) => ({ label: mo.label, value: mo.shared }));
    const growth = months.slice(1).map((mo, i) => ({ label: mo.label, growth: months[i].perDay > 0 ? Number((((mo.perDay - months[i].perDay) / months[i].perDay) * 100).toFixed(1)) : 0 }));

    // The content type whose shares rose most between the two halves of the period.
    const mid = ctx.range.from + Math.floor(rangeLength(ctx.range) / 2);
    const halves = sharedOnly(ctx.events).reduce<Record<string, [number, number]>>((acc, e) => {
      acc[e.contentType] ??= [0, 0];
      acc[e.contentType][e.day < mid ? 0 : 1]++;
      return acc;
    }, {});
    const rising = Object.entries(halves)
      .filter(([, [a]]) => a >= 10)
      .map(([t, [a, b]]) => ({ type: t as keyof typeof CONTENT_TYPE_LABEL, rise: (b - a) / a }))
      .sort((a, b) => b.rise - a.rise)[0];

    const platformTotals = countBy(sharedOnly(ctx.events), (e) => e.platform);
    return { cur, prev, sharers, prevSharers, overall, byType, platform, monthly, growth, rising, platformTotals, prevTotal: prevSplit.reduce((s, b) => s + b.length, 0) };
  }, [ctx, granularity]);

  const { cur, prev } = m;
  const hadPrev = prev.opened > 0;
  const bestGrowth = [...m.growth].sort((a, b) => b.growth - a.growth)[0];
  const android = m.platformTotals.get("android") ?? 0;

  const insights = [
    cur.shared > 0 && `App selections changed ${fmtDelta(changePct(cur.shared, prev.shared))} ${ctx.comparison}.`,
    bestGrowth && `Highest month-over-month growth was ${bestGrowth.growth > 0 ? "+" : ""}${bestGrowth.growth}% in ${bestGrowth.label} (daily average).`,
    m.rising && m.rising.rise > 0 && `${CONTENT_TYPE_LABEL[m.rising.type]} show the strongest upward trend within the period.`,
    cur.opened > 0 && `App selection rate is ${fmtPct(cur.completionRate)} (${fmtDelta(changePoints(cur.completionRate, prev.completionRate, hadPrev))}).`,
    cur.shared > 0 && `Android accounts for ${fmtPct((android / cur.shared) * 100)} of app selections.`,
  ].filter((x): x is string => Boolean(x));

  return (
    <>
      <div className={styles.toolbar}>
        <div>
          <h2 className={styles.sectionTitle}>Trends</h2>
          <p className={styles.sectionSub}>Sharing trends, growth and patterns over time</p>
        </div>
        <div className={styles.filters}>
          <span className={styles.rangeNote}>Charts by</span>
          <Segmented label="Chart interval" options={GRANULARITIES} value={granularity} onChange={setGranularity} />
        </div>
      </div>

      <KpiRow>
        <KpiCard icon={<TrendingUp size={20} />} label="App Selected" primary value={fmtNumber(cur.shared)} info={KPI_INFO.shared} delta={changePct(cur.shared, prev.shared)} foot={ctx.comparison} />
        <KpiCard icon={<Users size={20} />} label="Unique Sharers" value={fmtNumber(m.sharers)} info={KPI_INFO.sharers} delta={changePct(m.sharers, m.prevSharers)} foot={ctx.comparison} />
        <KpiCard icon={<Layers size={20} />} label="App Selection Rate" primary value={fmtPct(cur.completionRate)} info={KPI_INFO.completion} delta={changePoints(cur.completionRate, prev.completionRate, hadPrev)} foot={ctx.comparison} />
        <KpiCard icon={<CircleX size={20} />} label="Cancellation Rate" value={fmtPct(cur.cancellationRate)} info={KPI_INFO.cancellation} delta={changePoints(cur.cancellationRate, prev.cancellationRate, hadPrev)} inverse foot={ctx.comparison} />
      </KpiRow>

      <div className={styles.fullRow}>
        <Panel title="Share Trend (Overall)" subtitle="App selections, compared with the previous period">
          <TrendChart height={300}
            data={m.overall}
            series={[
              { key: "current", label: `Current period (${fmtNumber(cur.shared)})`, color: APP_SELECTED_COLOR, area: true },
              { key: "previous", label: `Previous period (${fmtNumber(m.prevTotal)})`, color: "#b8b0a4", dashed: true },
            ]}
          />
        </Panel>
      </div>

      <div className={styles.fullRow}>
        <Panel title="Trend by Content Type" subtitle="App selections by content type">
          <TrendChart height={300} data={m.byType.data} series={m.byType.series} />
        </Panel>
      </div>

      <div className={styles.fullRow}>
        <Panel title="Platform Trend" subtitle="App selections by platform">
          <TrendChart height={300} data={m.platform} series={PLATFORMS.map((p, i) => ({ key: p.key, label: p.label, color: PLATFORM_COLOR[p.key], area: i === 0 }))} />
        </Panel>
      </div>

      <div className={styles.fullRow}>
        <Panel title="Monthly Share Trend" subtitle="App selections by month (the latest month may be partial)">
          <ColumnChart data={m.monthly} color={APP_SELECTED_COLOR} height={300} />
        </Panel>
      </div>

      <div className={styles.fullRow}>
        <Panel title="Share Growth" subtitle="Month-over-month change in app selections per day">
          <TrendChart height={300} data={m.growth} series={[{ key: "growth", label: "Growth", color: "#ff6a00", area: true }]} percentAxis pointLabels formatValue={(v) => `${v > 0 ? "+" : ""}${v}%`} />
        </Panel>
      </div>

      <div className={styles.fullRow}>
        <Panel title="Key Trend Insights" action={<Lightbulb size={18} color="var(--ggf-orange)" aria-hidden="true" />}>
          <InsightList items={insights} />
        </Panel>
      </div>
    </>
  );
}
