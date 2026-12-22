import { useMemo } from "react";
import { BadgeCheck, Crown, Lightbulb, Share2, User, Users } from "lucide-react";
import type { ShareUserType } from "../../../types/shareAnalytics";
import {
  CONTENT_TYPES,
  USER_TYPES,
  USER_TYPE_LABEL,
  buckets,
  changePct,
  changePoints,
  fmtDecimal,
  fmtNumber,
  fmtPct,
  funnel,
  groupBy,
  sharedOnly,
  splitByBucket,
  uniqueSharers,
  KPI_INFO,
} from "../analytics";
import { DeltaPill, DonutWithLegend, EmptyPanel, InsightList, KpiCard, KpiRow, Panel, TrendChart } from "../components";
import { ContentTypeIcon } from "../meta";
import { USER_TYPE_COLOR } from "../palette";
import { cn } from "../../../utils/cn";
import type { ShareCtx } from "../context";
import styles from "../ShareAnalytics.module.css";

export function UserTypeInsightsTab({ ctx }: { ctx: ShareCtx }) {
  const m = useMemo(() => {
    const cur = funnel(ctx.events);
    const prev = funnel(ctx.prevEvents);
    const curBy = groupBy(ctx.events, (e) => e.userType);
    const prevBy = groupBy(ctx.prevEvents, (e) => e.userType);
    const stats = (type: ShareUserType) => {
      const list = curBy.get(type) ?? [];
      const prevList = prevBy.get(type) ?? [];
      const f = funnel(list);
      const pf = funnel(prevList);
      const sharers = uniqueSharers(list);
      return { f, pf, sharers, avg: sharers ? f.shared / sharers : 0 };
    };
    const client = stats("client");
    const user = stats("user");
    const list = buckets(ctx.range, ctx.granularity);
    const trend = splitByBucket(sharedOnly(ctx.events), list).map((b, i) => ({
      label: list[i].label,
      client: b.filter((e) => e.userType === "client").length,
      user: b.filter((e) => e.userType === "user").length,
    }));
    const byType = groupBy(ctx.events, (e) => e.contentType);
    const matrix = CONTENT_TYPES.filter((t) => byType.has(t.key)).map((t) => {
      const ev = byType.get(t.key)!;
      return { type: t.key, label: t.label, user: funnel(ev.filter((e) => e.userType === "user")), client: funnel(ev.filter((e) => e.userType === "client")), total: funnel(ev).shared };
    });
    return { cur, prev, client, user, sharers: uniqueSharers(ctx.events), prevSharers: uniqueSharers(ctx.prevEvents), trend, matrix };
  }, [ctx]);

  const { cur, prev, client, user } = m;
  const total = cur.shared;
  const sharePct = (n: number) => (total ? (n / total) * 100 : 0);
  const ratio = user.avg > 0 ? client.avg / user.avg : 0;
  const topBoth = [...m.matrix].sort((a, b) => b.total - a.total)[0];

  const insights = total
    ? [
        `Clients (plan purchased) drive ${fmtPct(sharePct(client.f.shared))} of app selections (${fmtNumber(client.f.shared)}).`,
        `Users (logged in only) contribute ${fmtPct(sharePct(user.f.shared))} (${fmtNumber(user.f.shared)}).`,
        ratio > 0 && `Clients share ${fmtDecimal(ratio, 1)}× as much per person (${fmtDecimal(client.avg)} vs ${fmtDecimal(user.avg)}).`,
        `Client selection rate (${fmtPct(client.f.completionRate)}) ${client.f.completionRate >= user.f.completionRate ? "is higher than" : "is lower than"} users (${fmtPct(user.f.completionRate)}).`,
        topBoth && topBoth.total > 0 && `Top shared content type across both groups: ${topBoth.label}.`,
      ].filter((x): x is string => Boolean(x))
    : [];

  const block = (type: ShareUserType, s: typeof client) => (
    <div className={styles.barRow} style={{ gridTemplateColumns: "auto minmax(0,1fr) auto" }}>
      <span className={styles.kpiIcon} aria-hidden="true">
        {type === "client" ? <Crown size={20} /> : <User size={20} />}
      </span>
      <span>
        <span className={styles.muted} style={{ fontSize: "var(--fs-caption)" }}>
          {USER_TYPE_LABEL[type]}
        </span>
        <span className={cn(styles.kpiValue, styles.appSelected)} style={{ display: "block" }}>
          {fmtNumber(s.f.shared)}
        </span>
        <span className={styles.muted} style={{ fontSize: "var(--fs-caption)" }}>
          App Selections
        </span>
      </span>
      <DeltaPill delta={changePct(s.f.shared, s.pf.shared)} />
    </div>
  );

  return (
    <>
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>User Type Insights</h2>
        <p className={styles.sectionSub}>Sharing by Users (logged in, no plan) and Clients (plan purchased)</p>
      </div>

      <KpiRow>
        <KpiCard icon={<Share2 size={20} />} label="App Selected" primary value={fmtNumber(total)} info={KPI_INFO.shared} delta={changePct(total, prev.shared)} foot={ctx.comparison} />
        <KpiCard
          icon={<User size={20} />}
          label="Users (Logged In)"
          primary
          value={fmtNumber(user.f.shared)}
          info="App selections by logged-in members who have not purchased a plan."
          delta={changePct(user.f.shared, user.pf.shared)}
          foot={`${fmtPct(sharePct(user.f.shared))} of total`}
        />
        <KpiCard
          icon={<Crown size={20} />}
          label="Clients (Plan Purchased)"
          primary
          value={fmtNumber(client.f.shared)}
          info="App selections by members who have purchased a GoGetFit plan."
          delta={changePct(client.f.shared, client.pf.shared)}
          foot={`${fmtPct(sharePct(client.f.shared))} of total`}
        />
        <KpiCard icon={<Users size={20} />} label="Unique Sharers" value={fmtNumber(m.sharers)} info={KPI_INFO.sharers} delta={changePct(m.sharers, m.prevSharers)} foot={ctx.comparison} />
        <KpiCard icon={<BadgeCheck size={20} />} label="App Selection Rate" primary value={fmtPct(cur.completionRate)} info={KPI_INFO.completion} delta={changePoints(cur.completionRate, prev.completionRate, prev.opened > 0)} foot={ctx.comparison} />
      </KpiRow>

      <div className={styles.fullRow}>
        <Panel title="Share Trend by User Type" subtitle="App selections over time">
          <TrendChart height={300}
            data={m.trend}
            series={[
              { key: "client", label: USER_TYPE_LABEL.client, color: USER_TYPE_COLOR.client, area: true },
              { key: "user", label: USER_TYPE_LABEL.user, color: USER_TYPE_COLOR.user },
            ]}
          />
        </Panel>
      </div>

      <div className={`${styles.row} ${styles.cols2}`}>
        <Panel title="App Selections by User Type">
          <DonutWithLegend
            centerValue={fmtNumber(total)}
            centerLabel="App Selected"
            primary
            items={USER_TYPES.map((t) => ({ key: t.key, label: t.label, value: t.key === "client" ? client.f.shared : user.f.shared, color: USER_TYPE_COLOR[t.key] }))}
          />
        </Panel>
        <Panel title="User Type Performance">
          {block("client", client)}
          {block("user", user)}
          <table className={styles.mini} style={{ marginTop: 12 }}>
            <tbody>
              <tr>
                <td>Avg. App Selections per Client</td>
                <td className={cn(styles.num, styles.appSelected)}>{fmtDecimal(client.avg)}</td>
              </tr>
              <tr>
                <td>Avg. App Selections per User</td>
                <td className={cn(styles.num, styles.appSelected)}>{fmtDecimal(user.avg)}</td>
              </tr>
              <tr>
                <td>Client Selection Rate</td>
                <td className={cn(styles.num, styles.appSelected)}>{fmtPct(client.f.completionRate)}</td>
              </tr>
              <tr>
                <td>User Selection Rate</td>
                <td className={cn(styles.num, styles.appSelected)}>{fmtPct(user.f.completionRate)}</td>
              </tr>
            </tbody>
          </table>
        </Panel>

      </div>

      <div className={`${styles.row} ${styles.wideLeft}`}>
        <Panel title="Sharing by Content Type & User Type">
          {m.matrix.length === 0 ? (
            <EmptyPanel />
          ) : (
            <div className={styles.scrollX}>
              <table className={styles.mini}>
                <thead>
                  <tr>
                    <th rowSpan={2}>Content Type</th>
                    <th colSpan={2} style={{ textAlign: "center" }}>
                      Users (Logged In)
                    </th>
                    <th colSpan={2} style={{ textAlign: "center" }}>
                      Clients (Plan Purchased)
                    </th>
                    <th rowSpan={2} className={styles.num}>
                      App Selected
                    </th>
                  </tr>
                  <tr>
                    <th className={styles.num}>App Selections</th>
                    <th className={styles.num}>Selection</th>
                    <th className={styles.num}>App Selections</th>
                    <th className={styles.num}>Selection</th>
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
                      <td className={cn(styles.num, styles.appSelected)}>{fmtNumber(r.user.shared)}</td>
                      <td className={cn(styles.num, styles.appSelected)}>{fmtPct(r.user.completionRate)}</td>
                      <td className={cn(styles.num, styles.appSelected)}>{fmtNumber(r.client.shared)}</td>
                      <td className={cn(styles.num, styles.appSelected)}>{fmtPct(r.client.completionRate)}</td>
                      <td className={cn(styles.num, styles.appSelected)}>{fmtNumber(r.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="Key Insights" action={<Lightbulb size={18} color="var(--ggf-orange)" aria-hidden="true" />}>
          <InsightList items={insights} />
        </Panel>
      </div>
    </>
  );
}
