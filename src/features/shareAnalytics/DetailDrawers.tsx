import { useEffect, useMemo, useState } from "react";
import { GlassDrawer } from "../../components/ui/GlassDrawer";
import { Avatar } from "../../components/ui/Avatar";
import { cn } from "../../utils/cn";
import { picture, toCells } from "./dataset";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/feedback/EmptyState";
import { SkeletonBlock } from "../../components/feedback/Skeleton";
import { formatDate, formatDateTime } from "../../utils/format";
import { getShareContent, getShareUser } from "../../api/shareAnalytics";
import type { ShareContentDetail, ShareEvent, ShareHistoryItem, ShareUserDetail } from "../../types/shareAnalytics";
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
  total,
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
  const n = total(shared);
  if (n === 0) return <p className={styles.muted}>No apps selected in this period.</p>;
  return (
    <div>
      {DESTINATIONS.map((d) => (
        <ShareBar key={d.key} label={d.label} value={by.get(d.key) ?? 0} total={n} color={DESTINATION_COLOR[d.key]} icon={<DestinationIcon destination={d.key} size={18} />} />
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

/**
 * One drawer's server detail for the open id and the current period: loads on
 * open and on every period/filter change; a slower answer for an older id or
 * period is dropped. [error] offers a retry.
 */
function useDetail<T>(id: string | null, load: (id: string) => Promise<T>, scope: string) {
  const [state, setState] = useState<{ key: string; data: T | null; error: string | null }>({ key: "", data: null, error: null });
  const [reload, setReload] = useState(0);
  const key = id ? `${id}|${scope}|${reload}` : "";
  useEffect(() => {
    if (!id) return;
    let live = true;
    load(id)
      .then((data) => live && setState({ key, data, error: null }))
      .catch((e: unknown) => live && setState({ key, data: null, error: e instanceof Error ? e.message : "Request failed" }));
    return () => {
      live = false;
    };
    // load is rebuilt each render; the key carries what it depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const current = state.key === key;
  return { data: current ? state.data : null, error: current ? state.error : null, loading: Boolean(id) && !current, retry: () => setReload((n) => n + 1) };
}

function DrawerStatus({ loading, error, onRetry }: { loading: boolean; error: string | null; onRetry: () => void }) {
  if (loading)
    return (
      <div aria-busy="true" aria-label="Loading details">
        <SkeletonBlock style={{ height: 240, borderRadius: 16 }} />
      </div>
    );
  if (error)
    return (
      <EmptyState
        title="Could not load these details"
        description={error}
        action={
          <Button size="sm" onClick={onRetry}>
            Retry
          </Button>
        }
      />
    );
  return null;
}

export function ContentDetailDrawer({ ctx, contentId, onClose }: { ctx: ShareCtx; contentId: string | null; onClose: () => void }) {
  const detail = useDetail<ShareContentDetail>(contentId, (id) => getShareContent(id, ctx.query), JSON.stringify(ctx.query));
  const content = detail.data?.content;
  const events = useMemo(() => (detail.data ? toCells(detail.data.cube) : []), [detail.data]);
  const byPlatform = countBy(events, (e) => e.platform);
  const clicks = total(events);
  const topSharers = detail.data?.topSharers ?? [];

  return (
    <GlassDrawer
      open={Boolean(contentId)}
      onClose={onClose}
      width={560}
      title={content?.title || "Content"}
      description={content ? `${CONTENT_TYPE_LABEL[content.type]} · ${rangeLabel(ctx.range)}` : undefined}
    >
      <DrawerStatus loading={detail.loading} error={detail.error} onRetry={detail.retry} />
      {content && (
        <>
          <div className={`${styles.drawerSection} ${styles.drawerMeta}`}>
            <TypeTag label={CONTENT_TYPE_SHORT[content.type]} color={CONTENT_TYPE_COLOR[content.type]} />
            <span className={styles.muted}>ID {content.id}</span>
          </div>
          {clicks === 0 ? (
            <EmptyState title="No share activity in this period" description="Try a longer date range or clear the platform filter." />
          ) : (
            <>
              <section className={styles.drawerSection}>
                <FunnelGrid events={events} extra={{ label: "Unique Sharers", value: fmtNumber(detail.data!.uniqueSharers) }} />
              </section>
              <section className={styles.drawerSection}>
                <h4 className={styles.drawerSectionTitle}>Android / iOS (share clicks)</h4>
                {PLATFORMS.map((p) => (
                  <ShareBar key={p.key} label={p.label} value={byPlatform.get(p.key) ?? 0} total={clicks} color={PLATFORM_COLOR[p.key]} />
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
                              <Avatar name={u.name} src={picture(u.profilePicture)} size="xs" />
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

export function UserDetailDrawer({ ctx, userId, onClose }: { ctx: ShareCtx; userId: string | null; onClose: () => void }) {
  const detail = useDetail<ShareUserDetail>(userId, (id) => getShareUser(id, ctx.query), JSON.stringify(ctx.query));
  const user = detail.data?.user;
  const events = useMemo(() => (detail.data ? toCells(detail.data.cube) : []), [detail.data]);
  // History loads 25 at a time, newest first; "Show more" appends the next page once.
  const [more, setMore] = useState<{ for: ShareUserDetail | null; items: ShareHistoryItem[]; page: number; total: number; loading: boolean; error: boolean }>({
    for: null,
    items: [],
    page: 1,
    total: 0,
    loading: false,
    error: false,
  });
  if (detail.data && more.for !== detail.data) {
    setMore({ for: detail.data, items: detail.data.history, page: 1, total: detail.data.pagination.total, loading: false, error: false });
  }
  const showMore = () => {
    if (!userId || more.loading || !detail.data) return;
    const owner = detail.data;
    setMore((m) => ({ ...m, loading: true, error: false }));
    getShareUser(userId, ctx.query, more.page + 1)
      .then((next) =>
        setMore((m) => {
          if (m.for !== owner) return m;
          const seen = new Set(m.items.map((h) => h.id));
          return { ...m, items: [...m.items, ...next.history.filter((h) => !seen.has(h.id))], page: m.page + 1, total: next.pagination.total, loading: false };
        }),
      )
      .catch(() => setMore((m) => (m.for === owner ? { ...m, loading: false, error: true } : m)));
  };

  return (
    <GlassDrawer
      open={Boolean(userId)}
      onClose={onClose}
      width={560}
      title={user?.name ?? "Member"}
      description={user ? `${USER_TYPE_LABEL[user.type]} · ${rangeLabel(ctx.range)}` : undefined}
    >
      <DrawerStatus loading={detail.loading} error={detail.error} onRetry={detail.retry} />
      {user && (
        <>
          <div className={`${styles.drawerSection} ${styles.drawerMeta}`}>
            <Avatar name={user.name} src={picture(user.profilePicture)} size="md" />
            <TypeTag label={user.type === "client" ? "Client" : "User"} color={USER_TYPE_COLOR[user.type]} />
            {user.platform && <TypeTag label={PLATFORM_LABEL[user.platform]} color={PLATFORM_COLOR[user.platform]} />}
            <span className={styles.muted}>Joined {formatDate(user.joinedAt)}</span>
          </div>
          {events.length === 0 ? (
            <EmptyState title="No share activity in this period" description="This member has no share activity for the current filters." />
          ) : (
            <>
              <section className={styles.drawerSection}>
                <FunnelGrid events={events} extra={{ label: "Top Content Type", value: detail.data!.topContentType ? CONTENT_TYPE_SHORT[detail.data!.topContentType] : "—" }} />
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
                <h4 className={styles.drawerSectionTitle}>Content share history ({fmtNumber(more.total)})</h4>
                <div className={styles.history}>
                  {more.items.map((e) => (
                    <div key={e.id} className={styles.historyRow}>
                      <div>
                        <button type="button" className={styles.linkButton} style={{ padding: 0, color: "var(--text-primary)" }} onClick={() => ctx.openContent(e.contentId)}>
                          {e.title}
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
                  ))}
                </div>
                {more.items.length < more.total && (
                  <div className={styles.panelFoot}>
                    {more.error && <span role="alert" className={styles.danger}>Could not load more. </span>}
                    <Button size="sm" variant="ghost" onClick={showMore} disabled={more.loading}>
                      {more.loading ? "Loading…" : more.error ? "Retry" : "Show more"}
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
