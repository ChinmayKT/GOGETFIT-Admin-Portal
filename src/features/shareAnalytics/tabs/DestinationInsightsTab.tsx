import { useMemo } from "react";
import { Info, Lightbulb, Share2 } from "lucide-react";
import {
  CONTENT_TYPES,
  DESTINATIONS,
  buckets,
  changePct,
  countBy,
  fmtNumber,
  fmtPct,
  groupBy,
  destinationEvents,
  splitByBucket,
  total as sum,
  KPI_INFO,
} from "../analytics";
import { ColumnChart, DonutWithLegend, EmptyPanel, InsightList, KpiCard, KpiRow, Panel, TrendChart } from "../components";
import { ContentTypeIcon, DestinationIcon } from "../meta";
import { DESTINATION_COLOR } from "../palette";
import type { ShareCtx } from "../context";
import type { ShareDestination } from "../../../types/shareAnalytics";
import styles from "../ShareAnalytics.module.css";

export function DestinationInsightsTab({ ctx }: { ctx: ShareCtx }) {
  const m = useMemo(() => {
    const shared = destinationEvents(ctx.events);
    const prevShared = destinationEvents(ctx.prevEvents);
    const by = countBy(shared, (e) => e.destination);
    const prevBy = countBy(prevShared, (e) => e.destination);
    const list = buckets(ctx.range, ctx.granularity);
    const trend = splitByBucket(shared, list).map((b, i) => {
      const c = countBy(b, (e) => e.destination);
      return { label: list[i].label, ...Object.fromEntries(DESTINATIONS.map((d) => [d.key, c.get(d.key) ?? 0])) };
    });
    const byType = groupBy(shared, (e) => e.contentType);
    const matrix = CONTENT_TYPES.filter((t) => byType.has(t.key)).map((t) => {
      const list = byType.get(t.key)!;
      const c = countBy(list, (e) => e.destination);
      return { type: t.key, label: t.label, total: sum(list), counts: Object.fromEntries(DESTINATIONS.map((d) => [d.key, c.get(d.key) ?? 0])) as Record<ShareDestination, number> };
    });
    return { shared: sum(shared), prevShared: sum(prevShared), by, prevBy, trend, matrix };
  }, [ctx]);

  const total = m.shared;
  const share = (d: ShareDestination) => (total ? ((m.by.get(d) ?? 0) / total) * 100 : 0);
  const ranked = DESTINATIONS.map((d) => ({ ...d, n: m.by.get(d.key) ?? 0 })).sort((a, b) => b.n - a.n);
  const topFor = (d: ShareDestination) => [...m.matrix].sort((a, b) => b.counts[d] - a.counts[d])[0];
  const highestRate = (d: ShareDestination) => [...m.matrix].filter((r) => r.total >= 20).sort((a, b) => b.counts[d] / b.total - a.counts[d] / a.total)[0];

  const insights = total
    ? [
        // Zero-count lines are left out: "the most WhatsApp app selections (0)" says nothing.
        ranked[0].n > 0 && `${ranked[0].label} is the top destination with ${fmtNumber(ranked[0].n)} selections (${fmtPct(share(ranked[0].key))}).`,
        (m.by.get("instagram") || m.by.get("facebook")) && `Instagram accounts for ${fmtPct(share("instagram"))} of selections; Facebook for ${fmtPct(share("facebook"))}.`,
        topFor("whatsapp")?.counts.whatsapp > 0 && `${topFor("whatsapp").label} get the most WhatsApp selections (${fmtNumber(topFor("whatsapp").counts.whatsapp)}).`,
        highestRate("instagram")?.counts.instagram > 0 && `${highestRate("instagram").label} have the highest Instagram selection rate (${fmtPct((highestRate("instagram").counts.instagram / highestRate("instagram").total) * 100)}).`,
        (m.by.get("other") ?? 0) > 0 && `Other apps (SMS, email, Telegram and the rest) account for ${fmtPct(share("other"))} (${fmtNumber(m.by.get("other") ?? 0)} selections).`,
        (m.by.get("copy") ?? 0) > 0 && `Copy was used ${fmtNumber(m.by.get("copy") ?? 0)} times (iOS only); it is not counted as App Selected.`,
      ].filter((x): x is string => Boolean(x))
    : [];

  return (
    <>
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>Destination Insights</h2>
        <p className={styles.sectionSub}>Where members share GoGetFit content</p>
      </div>

      <div className={styles.notice} role="note">
        <Info size={16} aria-hidden="true" />
        <span>
          Android reports the app a member picked, even if they then backed out without sending; Copy on Android is not reported and counts as cancelled.
          iOS reports the app only when its share step finished, and reports Copy.
        </span>
      </div>

      <KpiRow>
        <KpiCard icon={<Share2 size={20} />} label="Destination Selections" value={fmtNumber(total)} info={KPI_INFO.destinations} delta={changePct(total, m.prevShared)} foot={ctx.comparison} />
        {DESTINATIONS.map((d) => (
          <KpiCard
            key={d.key}
            icon={<DestinationIcon destination={d.key} size={26} />}
            label={d.key === "copy" ? "Copied" : d.label === "Other Apps" ? "Other Apps" : `${d.label} App Selections`}
            value={fmtNumber(m.by.get(d.key) ?? 0)}
            info={d.key === "other" ? "Any other app selected (SMS, email, Telegram…)." : d.key === "copy" ? "Copied to the clipboard (reported on iOS only)." : `Times ${d.label} was the selected app.`}
            delta={changePct(m.by.get(d.key) ?? 0, m.prevBy.get(d.key) ?? 0)}
            foot={`${fmtPct(share(d.key))} of total`}
          />
        ))}
      </KpiRow>

      <div className={styles.fullRow}>
        <Panel title="Destination Share Trend" subtitle="Apps selected, by destination">
          <TrendChart height={300} data={m.trend} series={DESTINATIONS.map((d, i) => ({ key: d.key, label: d.label, color: DESTINATION_COLOR[d.key], area: i === 0 }))} />
        </Panel>
      </div>

      <div className={`${styles.row} ${styles.cols2}`}>
        <Panel title="Share Distribution by Destination">
          <DonutWithLegend
            centerValue={fmtNumber(total)}
            centerLabel="Destination Selections"
            items={DESTINATIONS.map((d) => ({ key: d.key, label: d.label, value: m.by.get(d.key) ?? 0, color: DESTINATION_COLOR[d.key], icon: <DestinationIcon destination={d.key} size={22} /> }))}
          />
        </Panel>
        <Panel title="Destination Comparison" subtitle="Apps and actions picked, Copy included">
          <ColumnChart data={DESTINATIONS.map((d) => ({ label: d.label, value: m.by.get(d.key) ?? 0 }))} color="#ff6a00" name="Destination selections" />
        </Panel>
      </div>

      <div className={`${styles.row} ${styles.wideLeft}`}>
        <Panel title="Destination by Content Type">
          {m.matrix.length === 0 ? (
            <EmptyPanel />
          ) : (
            <div className={styles.scrollX}>
              <table className={styles.mini}>
                <thead>
                  <tr>
                    <th>Content Type</th>
                    {DESTINATIONS.map((d) => (
                      <th key={d.key} className={styles.num}>
                        <span className={styles.cellMain} style={{ justifyContent: "flex-end", gap: 6 }}>
                          <DestinationIcon destination={d.key} size={16} />
                          {d.key === "other" ? "Other" : d.label}
                        </span>
                      </th>
                    ))}
                    <th className={styles.num}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {m.matrix.map((r) => (
                    <tr key={r.type}>
                      <td>
                        <span className={styles.cellMain}>
                          <ContentTypeIcon type={r.type} />
                          {r.label}
                        </span>
                      </td>
                      {DESTINATIONS.map((d) => (
                        <td key={d.key} className={styles.num}>
                          {fmtNumber(r.counts[d.key])}
                        </td>
                      ))}
                      <td className={styles.num}>{fmtNumber(r.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <Panel title="Key Destination Insights" action={<Lightbulb size={18} color="var(--ggf-orange)" aria-hidden="true" />}>
          <InsightList items={insights} />
        </Panel>
      </div>
    </>
  );
}
