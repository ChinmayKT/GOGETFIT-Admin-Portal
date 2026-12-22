import { useMemo, useState } from "react";
import { BarChart3, CircleCheck, Layers, Percent, Share2, Trophy } from "lucide-react";
import {
  CONTENT_TYPE_SHORT,
  buckets,
  changePct,
  changePoints,
  contentRows,
  fmtDecimal,
  fmtNumber,
  fmtPct,
  funnel,
  sharedOnly,
  typeRows,
  KPI_INFO,
} from "../analytics";
import { DonutWithLegend, EmptyPanel, GroupedBars, InsightList, KpiCard, KpiRow, Panel, SubTabs, TrendChart } from "../components";
import { ContentTypeIcon } from "../meta";
import { CONTENT_TYPE_COLOR, FUNNEL_COLOR, OTHERS_COLOR } from "../palette";
import { cn } from "../../../utils/cn";
import { ContentTable } from "../tables";
import { rankedTypes, sharesByTypeSeries } from "./shared";
import type { ShareCtx } from "../context";
import styles from "../ShareAnalytics.module.css";

type Sub = "top" | "least" | "compare";
const SUBS: { key: Sub; label: string }[] = [
  { key: "top", label: "Most App Selections" },
  { key: "least", label: "Fewest App Selections" },
  { key: "compare", label: "Content Type Comparison" },
];

export function ContentPerformanceTab({ ctx }: { ctx: ShareCtx }) {
  const [sub, setSub] = useState<Sub>(ctx.sub === "least" || ctx.sub === "compare" ? ctx.sub : "top");

  const m = useMemo(() => {
    const cur = funnel(ctx.events);
    const prev = funnel(ctx.prevEvents);
    const rows = contentRows(ctx.events);
    const uniqueContent = new Set(sharedOnly(ctx.events).map((e) => e.contentId)).size;
    const prevUniqueContent = new Set(sharedOnly(ctx.prevEvents).map((e) => e.contentId)).size;
    const types = typeRows(ctx.events);
    const ranking = rankedTypes(ctx.events);
    const trend = sharesByTypeSeries(ctx.events, buckets(ctx.range, ctx.granularity), ranking);
    return { cur, prev, rows, uniqueContent, prevUniqueContent, types, ranking, trend };
  }, [ctx]);

  const { cur, prev } = m;
  const avg = m.uniqueContent ? cur.shared / m.uniqueContent : 0;
  const prevAvg = m.prevUniqueContent ? prev.shared / m.prevUniqueContent : 0;
  const byShares = [...m.types].sort((a, b) => b.shared - a.shared);
  const topType = byShares[0];
  const best = [...m.types].filter((t) => t.opened > 0).sort((a, b) => b.completionRate - a.completionRate);

  const donut = [
    ...m.ranking.lead.map((t) => ({ key: t, label: CONTENT_TYPE_SHORT[t], value: m.types.find((r) => r.type === t)?.shared ?? 0, color: CONTENT_TYPE_COLOR[t] })),
    ...(m.ranking.rest.length
      ? [{ key: "others", label: "Others", value: m.types.filter((r) => m.ranking.rest.includes(r.type)).reduce((s, r) => s + r.shared, 0), color: OTHERS_COLOR }]
      : []),
  ];

  const insights = [
    topType && topType.shared > 0 && `${topType.label} drive the most app selections (${fmtPct((topType.shared / Math.max(1, cur.shared)) * 100)}).`,
    m.uniqueContent > 0 && `Average ${fmtDecimal(avg, 1)} app selections per content item across ${fmtNumber(m.uniqueContent)} items.`,
    best.length > 0 && `Highest selection rate: ${best[0].label} (${fmtPct(best[0].completionRate)}).`,
    best.length > 1 && `Lowest selection rate: ${best[best.length - 1].label} (${fmtPct(best[best.length - 1].completionRate)}).`,
  ].filter((x): x is string => Boolean(x));

  return (
    <>
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>Content Performance</h2>
        <p className={styles.sectionSub}>Sharing performance by content type and individual content</p>
      </div>

      <KpiRow>
        <KpiCard icon={<Layers size={20} />} label="Content App Selections" primary value={fmtNumber(cur.shared)} info={KPI_INFO.shared} delta={changePct(cur.shared, prev.shared)} foot={ctx.comparison} />
        <KpiCard icon={<Share2 size={20} />} label="Unique Content Shared" value={fmtNumber(m.uniqueContent)} info="Distinct content items with at least one app selected." delta={changePct(m.uniqueContent, m.prevUniqueContent)} foot={ctx.comparison} />
        <KpiCard icon={<BarChart3 size={20} />} label="Avg. App Selections per Content" primary value={fmtDecimal(avg, 1)} info="App selections ÷ unique content shared." delta={changePct(avg, prevAvg)} foot={ctx.comparison} />
        <KpiCard
          icon={<CircleCheck size={20} />}
          label="Top Performing Type"
          value={topType ? topType.label : "—"}
          textValue
          info="The content type with the most app selections."
          foot={topType ? `${fmtNumber(topType.shared)} app selections (${fmtPct((topType.shared / Math.max(1, cur.shared)) * 100)})` : undefined}
        />
        <KpiCard icon={<Percent size={20} />} label="Avg. Selection Rate" primary value={fmtPct(cur.completionRate)} info={KPI_INFO.completion} delta={changePoints(cur.completionRate, prev.completionRate, prev.opened > 0)} foot={ctx.comparison} />
      </KpiRow>

      <div className={styles.fullRow}>
        <Panel title="Share Trend by Content Type" subtitle="App selections over time">
          <TrendChart height={300} data={m.trend.data} series={m.trend.series} />
        </Panel>
      </div>

      <div className={`${styles.row} ${styles.cols2}`}>
        <Panel title="Share Distribution by Content Type" subtitle="App selections">
          <DonutWithLegend items={donut} centerValue={fmtNumber(cur.shared)} centerLabel="App Selected" primary />
        </Panel>
        <Panel title="Content Type Performance" >
          {m.types.length === 0 ? (
            <EmptyPanel />
          ) : (
            <div className={styles.scrollX}>
              <table className={styles.mini}>
                <thead>
                  <tr>
                    <th>Content Type</th>
                    <th className={styles.num}>Total Content</th>
                    <th className={styles.num}>App Selections</th>
                    <th className={styles.num}>Unique Sharers</th>
                    <th className={styles.num}>Selection</th>
                  </tr>
                </thead>
                <tbody>
                  {m.types.map((t) => (
                    <tr key={t.type}>
                      <td>
                        <span className={styles.cellMain}>
                          <ContentTypeIcon type={t.type} />
                          {CONTENT_TYPE_SHORT[t.type]}
                        </span>
                      </td>
                      <td className={styles.num}>{fmtNumber(t.contentCount)}</td>
                      <td className={cn(styles.num, styles.appSelected)}>{fmtNumber(t.shared)}</td>
                      <td className={styles.num}>{fmtNumber(t.uniqueSharers)}</td>
                      <td className={cn(styles.num, styles.appSelected)}>{fmtPct(t.completionRate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <SubTabs label="Content views" tabs={SUBS} active={sub} onChange={setSub} />

      <div className={styles.fullRow}>
        {sub === "compare" ? (
          <Panel title="Content Type Comparison" subtitle="The share funnel for each content type">
            <GroupedBars
              height={300}
              data={m.types.map((t) => ({ label: CONTENT_TYPE_SHORT[t.type], clicks: t.clicks, opened: t.opened, cancelled: t.cancelled, shared: t.shared }))}
              series={[
                { key: "clicks", label: "Share Clicks", color: FUNNEL_COLOR.clicks },
                { key: "opened", label: "Sheet Opened", color: "#e8e2d8" },
                { key: "cancelled", label: "Cancelled", color: FUNNEL_COLOR.cancelled },
                { key: "shared", label: "App Selected", color: FUNNEL_COLOR.shared },
              ]}
            />
          </Panel>
        ) : (
          <Panel
            key={sub}
            title={sub === "top" ? "Most App Selections" : "Fewest App Selections"}
            subtitle={sub === "top" ? "Content ranked by app selections" : "Content with share activity, fewest app selections first"}
          >
            <ContentTable rows={m.rows} onOpen={ctx.openContent} sortDir={sub === "top" ? "desc" : "asc"} label="Content" />
          </Panel>
        )}

      </div>

      <div className={styles.fullRow}>
        <Panel title="Content Insights" action={<Trophy size={18} color="var(--ggf-orange)" aria-hidden="true" />}>
          <InsightList items={insights} />
        </Panel>
      </div>
    </>
  );
}
