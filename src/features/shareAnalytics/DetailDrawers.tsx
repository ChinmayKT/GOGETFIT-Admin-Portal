import { useMemo, useState } from "react";
import { GlassDrawer } from "../../components/ui/GlassDrawer";
import { Avatar } from "../../components/ui/Avatar";
import { cn } from "../../utils/cn";
import { userPicture } from "./dataset";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/feedback/EmptyState";
import { formatDate, formatDateTime } from "../../utils/format";
import { SHARE_CONTENT_BY_ID, SHARE_USER_BY_ID } from "./dataset";
import type { ShareEvent } from "../../types/shareAnalytics";
import {
  CONTENT_TYPE_LABEL,
  CONTENT_TYPE_SHORT,
  DESTINATIONS,
  DESTINATION_LABEL,
  PLATFORMS,
  PLATFORM_LABEL,
  USER_TYPE_LABEL,
  buckets,
  countBy,
  fmtNumber,
  fmtPct,
  funnel,
  rangeLabel,
  destinationEvents,
  splitByBucket,
  uniqueSharers,
  userRows,
} from "./analytics";
import { ShareBar, TrendChart, TypeTag } from "./components";
import { DestinationIcon } from "./meta";
import { CONTENT_TYPE_COLOR, DESTINATION_COLOR, FUNNEL_COLOR, PLATFORM_COLOR, USER_TYPE_COLOR } from "./palette";
import type { ShareCtx } from "./context";
import styles from "./ShareAnalytics.module.css";

const OUTCOME_LABEL = { shared: "App selected", cancelled: "Cancelled", notOpened: "Sheet not opened" } as const;

function FunnelGrid({ events, extra }: { events: ShareEvent[]; extra: { label: string; value: string; primary?: boolean } }) {
  const f = funnel(events);
  const cells = [
    { label: "Share Clicks", value: fmtNumber(f.clicks) },
    { label: "Share Sheet Opened", value: fmtNumber(f.opened) },
    { label: "Share Cancelled", value: fmtNumber(f.cancelled) },
    { label: "App Selected", value: fmtNumber(f.shared), primary: true },
    { label: "Selection Rate", value: fmtPct(f.completionRate), primary: true },
    extra,
  ];
  return (
    <div className={styles.drawerKpis}>
      {cells.map((c) => (
        <div key={c.label} className={styles.drawerKpi}>
          <div className={styles.drawerKpiLabel}>{c.label}</div>
          <div className={cn(styles.drawerKpiValue, c.primary && styles.appSelected)}>{c.value}</div>
        </div>
      ))}
    </div>
  );
}

function DestinationBars({ events }: { events: ShareEvent[] }) {
  const shared = destinationEvents(events);
  const by = countBy(shared, (e) => e.destination);
  if (shared.length === 0) return <p className={styles.muted}>No apps selected in this period.</p>;
  return (
    <div>
      {DESTINATIONS.map((d) => (
        <ShareBar key={d.key} label={d.label} value={by.get(d.key) ?? 0} total={shared.length} color={DESTINATION_COLOR[d.key]} icon={<DestinationIcon destination={d.key} size={18} />} />
      ))}
    </div>
  );
}

function ActivityChart({ ctx, events }: { ctx: ShareCtx; events: ShareEvent[] }) {
  const data = useMemo(() => {
    const list = buckets(ctx.range, ctx.granularity);
    return splitByBucket(events, list).map((bucket, i) => {
      const f = funnel(bucket);
      return { label: list[i].label, clicks: f.clicks, shared: f.shared };
    });
  }, [ctx.range, ctx.granularity, events]);
  return (
    <TrendChart
      height={200}
      data={data}
      series={[
        { key: "clicks", label: "Share Clicks", color: FUNNEL_COLOR.clicks, area: true },
        { key: "shared", label: "App Selected", color: FUNNEL_COLOR.shared },
      ]}
    />
  );
}

export function ContentDetailDrawer({ ctx, contentId, onClose }: { ctx: ShareCtx; contentId: string | null; onClose: () => void }) {
  const content = contentId ? SHARE_CONTENT_BY_ID.get(contentId) : undefined;
  const events = useMemo(() => (contentId ? ctx.events.filter((e) => e.contentId === contentId) : []), [ctx.events, contentId]);
  const byPlatform = countBy(events, (e) => e.platform);
  const topSharers = useMemo(() => userRows(events).filter((u) => u.shared > 0).sort((a, b) => b.shared - a.shared).slice(0, 5), [events]);

  return (
    <GlassDrawer
      open={Boolean(contentId)}
      onClose={onClose}
      width={560}
      title={content?.title || "Content"}
      description={content ? `${CONTENT_TYPE_LABEL[content.type]} · ${rangeLabel(ctx.range)}` : undefined}
    >
      {content && (
        <>
          <div className={`${styles.drawerSection} ${styles.drawerMeta}`}>
            <TypeTag label={CONTENT_TYPE_SHORT[content.type]} color={CONTENT_TYPE_COLOR[content.type]} />
            <span className={styles.muted}>ID {content.id}</span>
          </div>
          {events.length === 0 ? (
            <EmptyState title="No share activity in this period" description="Try a longer date range or clear the platform filter." />
          ) : (
            <>
              <section className={styles.drawerSection}>
                <FunnelGrid events={events} extra={{ label: "Unique Sharers", value: fmtNumber(uniqueSharers(events)) }} />
              </section>
              <section className={styles.drawerSection}>
                <h4 className={styles.drawerSectionTitle}>Android / iOS (share clicks)</h4>
                {PLATFORMS.map((p) => (
                  <ShareBar key={p.key} label={p.label} value={byPlatform.get(p.key) ?? 0} total={events.length} color={PLATFORM_COLOR[p.key]} />
                ))}
              </section>
              <section className={styles.drawerSection}>
                <h4 className={styles.drawerSectionTitle}>Destinations (apps selected, Copy included)</h4>
                <DestinationBars events={events} />
              </section>
              <section className={styles.drawerSection}>
                <h4 className={styles.drawerSectionTitle}>Share trend</h4>
                <ActivityChart ctx={ctx} events={events} />
              </section>
              {topSharers.length > 0 && (
                <section className={styles.drawerSection}>
                  <h4 className={styles.drawerSectionTitle}>Top sharers</h4>
                  <table className={styles.mini}>
                    <tbody>
                      {topSharers.map((u) => (
                        <tr key={u.id} className={styles.clickRow} onClick={() => ctx.openUser(u.id)}>
                          <td>
                            <span className={styles.cellMain}>
                              <Avatar name={u.name} src={userPicture(u.id)} size="xs" />
                              {u.name}
                            </span>
                          </td>
                          <td className={styles.muted}>{u.typeLabel}</td>
                          <td className={cn(styles.num, styles.appSelected)}>{fmtNumber(u.shared)} app selections</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}
            </>
          )}
        </>
      )}
    </GlassDrawer>
  );
}

const HISTORY_STEP = 15;

export function UserDetailDrawer({ ctx, userId, onClose }: { ctx: ShareCtx; userId: string | null; onClose: () => void }) {
  const user = userId ? SHARE_USER_BY_ID.get(userId) : undefined;
  const events = useMemo(() => (userId ? ctx.events.filter((e) => e.userId === userId) : []), [ctx.events, userId]);
  const row = useMemo(() => userRows(events)[0], [events]);
  const [shown, setShown] = useState(HISTORY_STEP);
  const [forUser, setForUser] = useState(userId);
  // A different member starts their history from the top.
  if (forUser !== userId) {
    setForUser(userId);
    setShown(HISTORY_STEP);
  }
  const history = useMemo(() => [...events].reverse(), [events]);

  return (
    <GlassDrawer
      open={Boolean(userId)}
      onClose={onClose}
      width={560}
      title={user?.name ?? "Member"}
      description={user ? `${USER_TYPE_LABEL[user.type]} · ${rangeLabel(ctx.range)}` : undefined}
    >
      {user && (
        <>
          <div className={`${styles.drawerSection} ${styles.drawerMeta}`}>
            <Avatar name={user.name} src={userPicture(user.id)} size="md" />
            <TypeTag label={user.type === "client" ? "Client" : "User"} color={USER_TYPE_COLOR[user.type]} />
            <TypeTag label={PLATFORM_LABEL[user.platform]} color={PLATFORM_COLOR[user.platform]} />
            <span className={styles.muted}>Joined {formatDate(user.joinedAt)}</span>
          </div>
          {events.length === 0 ? (
            <EmptyState title="No share activity in this period" description="This member has no share activity for the current filters." />
          ) : (
            <>
              <section className={styles.drawerSection}>
                <FunnelGrid events={events} extra={{ label: "Top Content Type", value: row?.topContentType ? CONTENT_TYPE_SHORT[row.topContentType] : "—" }} />
              </section>
              <section className={styles.drawerSection}>
                <h4 className={styles.drawerSectionTitle}>Destinations (apps selected, Copy included)</h4>
                <DestinationBars events={events} />
              </section>
              <section className={styles.drawerSection}>
                <h4 className={styles.drawerSectionTitle}>Sharing activity over time</h4>
                <ActivityChart ctx={ctx} events={events} />
              </section>
              <section className={styles.drawerSection}>
                <h4 className={styles.drawerSectionTitle}>Content share history ({fmtNumber(history.length)})</h4>
                <div className={styles.history}>
                  {history.slice(0, shown).map((e) => {
                    const c = SHARE_CONTENT_BY_ID.get(e.contentId);
                    return (
                      <div key={e.id} className={styles.historyRow}>
                        <div>
                          <button type="button" className={styles.linkButton} style={{ padding: 0, color: "var(--text-primary)" }} onClick={() => ctx.openContent(e.contentId)}>
                            {c?.title || e.contentId}
                          </button>
                          <div className={styles.historySub}>
                            {CONTENT_TYPE_SHORT[e.contentType]} · {PLATFORM_LABEL[e.platform]} · {formatDateTime(e.at)}
                          </div>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <span className={e.outcome === "shared" ? styles.success : e.outcome === "cancelled" ? styles.danger : styles.muted}>{OUTCOME_LABEL[e.outcome]}</span>
                          {e.destination && <div className={styles.historySub}>{DESTINATION_LABEL[e.destination]}</div>}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {shown < history.length && (
                  <div className={styles.panelFoot}>
                    <Button size="sm" variant="ghost" onClick={() => setShown((n) => n + HISTORY_STEP)}>
                      Show more
                    </Button>
                  </div>
                )}
              </section>
            </>
          )}
        </>
      )}
    </GlassDrawer>
  );
}
