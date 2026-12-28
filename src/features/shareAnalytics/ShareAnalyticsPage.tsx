import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { BarChart3, Download, Handshake, FileText, RefreshCw, Share2, TrendingUp, Users, UsersRound } from "lucide-react";
import { formatDateTime } from "../../utils/format";
import { Select } from "../../components/forms/Select";
import { Input } from "../../components/forms/Input";
import { Button } from "../../components/ui/Button";
import { useToast } from "../../components/feedback/ToastProvider";
import { SkeletonBlock } from "../../components/feedback/Skeleton";
import { EmptyState } from "../../components/feedback/EmptyState";
import { getShareAnalytics } from "../../api/shareAnalytics";
import { downloadCsv } from "../../utils/csv";
import { cn } from "../../utils/cn";
import { SHARE_FIRST_DAY, SHARE_LAST_DAY, SHARE_MAX_RANGE_DAYS, SHARE_UPDATED_AT, dayToDate, setShareDataset } from "./dataset";
import type { ShareAnalyticsDataset, ShareFilters, ShareQuery } from "../../types/shareAnalytics";
import {
  CONTENT_TYPES,
  DATE_PRESETS,
  defaultFilters,
  PLATFORMS,
  autoGranularity,
  comparisonLabel,
  eventsInRange,
  previousRange,
  rangeLabel,
  rangeLength,
  resolveRange,
} from "./analytics";
import { SHARE_TABS, type ShareCtx, type ShareTabKey } from "./context";
import { ContentDetailDrawer, UserDetailDrawer } from "./DetailDrawers";
import { buildShareExport } from "./exportCsv";
import { OverviewTab } from "./tabs/OverviewTab";
import { ContentPerformanceTab } from "./tabs/ContentPerformanceTab";
import { UserInsightsTab } from "./tabs/UserInsightsTab";
import { DestinationInsightsTab } from "./tabs/DestinationInsightsTab";
import { TrendsTab } from "./tabs/TrendsTab";
import { UserTypeInsightsTab } from "./tabs/UserTypeInsightsTab";
import styles from "./ShareAnalytics.module.css";

const TAB_ICON: Record<ShareTabKey, typeof Share2> = {
  overview: BarChart3,
  content: FileText,
  users: Users,
  destinations: Share2,
  trends: TrendingUp,
  userTypes: UsersRound,
};

const isTab = (v: string | null): v is ShareTabKey => SHARE_TABS.some((t) => t.key === v);

/** Until the first answer lands: nothing counted yet. */
const NO_FIGURES: ShareAnalyticsDataset["current"] = {
  sharers: 0,
  uniqueContent: 0,
  contentByType: {},
  sharersByUserType: {},
  sharersByBucket: [],
  segments: { repeat: 0, firstTime: 0 },
  activity: { high: { users: 0, shared: 0 }, moderate: { users: 0, shared: 0 }, low: { users: 0, shared: 0 } },
  typeStats: [],
  topUsers: [],
  topContent: [],
};

/**
 * Share Analytics: how members share GoGetFit content, by content, member,
 * destination, time and member type. The server aggregates every figure for
 * the period and filters (GET /admin/share-analytics) and serves the
 * rankings 25 per page; nothing here holds individual taps.
 */
export function ShareAnalyticsPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const tab: ShareTabKey = isTab(params.get("tab")) ? (params.get("tab") as ShareTabKey) : "overview";
  const sub = params.get("view");
  const [filters, setFilters] = useState<ShareFilters>(defaultFilters);
  const [drawer, setDrawer] = useState<{ kind: "content" | "user"; id: string } | null>(null);
  const { show } = useToast();
  const topRef = useRef<HTMLDivElement>(null);

  // Each period / content type / platform asks the server for its figures;
  // only the latest request may land (a slower answer for an older one is dropped).
  const [status, setStatus] = useState<"loading" | "ready" | { error: string }>("loading");
  const [data, setData] = useState<ShareAnalyticsDataset | null>(null);
  const [reload, setReload] = useState(0);
  const anchored = useRef(false);
  const range = resolveRange(filters);
  const tooLong = rangeLength(range) > SHARE_MAX_RANGE_DAYS;
  const query: ShareQuery = {
    from: dayToDate(range.from),
    to: dayToDate(range.to),
    ...(filters.contentType !== "all" && { contentType: filters.contentType }),
    ...(filters.platform !== "all" && { platform: filters.platform }),
  };
  const queryKey = JSON.stringify(query);
  const loading = status !== "ready" || tooLong;
  useEffect(() => {
    if (tooLong) return;
    let live = true;
    setStatus("loading");
    getShareAnalytics(JSON.parse(queryKey) as ShareQuery)
      .then((next) => {
        if (!live) return;
        // Moves "today" to the server's day; a preset then resolves (and loads) against it.
        setShareDataset(next);
        setData(next);
        if (!anchored.current) {
          // Re-anchor the custom range on the server's "today" once, keeping the other choices.
          anchored.current = true;
          setFilters((f) => ({ ...f, customFrom: defaultFilters().customFrom, customTo: defaultFilters().customTo }));
        }
        setStatus("ready");
      })
      .catch((e: unknown) => live && setStatus({ error: e instanceof Error ? e.message : "Request failed" }));
    return () => {
      live = false;
    };
  }, [reload, queryKey, tooLong]);

  const goTo = useCallback(
    (next: ShareTabKey, view?: string) => {
      const p = new URLSearchParams();
      if (next !== "overview") p.set("tab", next);
      if (view) p.set("view", view);
      setParams(p);
      // Back to the top of the page so the new view starts at its header.
      topRef.current?.scrollIntoView?.({ block: "start" });
    },
    [setParams],
  );
  const openContent = useCallback((id: string) => setDrawer({ kind: "content", id }), []);
  const openUser = useCallback((id: string) => setDrawer({ kind: "user", id }), []);

  const ctx: ShareCtx = useMemo(() => {
    const range = resolveRange(filters);
    const prevRange = previousRange(range);
    const q = JSON.parse(queryKey) as ShareQuery;
    return {
      filters,
      range,
      prevRange,
      // Nothing to count until the period's figures have loaded.
      events: loading ? [] : eventsInRange(range, filters),
      prevEvents: loading ? [] : eventsInRange(prevRange, filters),
      stats: !loading && data ? data.current : NO_FIGURES,
      prevStats: !loading && data ? data.previous : { sharers: 0, uniqueContent: 0 },
      query: q,
      comparison: comparisonLabel(filters.preset, range),
      granularity: autoGranularity(range),
      sub,
      openContent,
      openUser,
      goTo,
    };
  }, [filters, sub, openContent, openUser, goTo, loading, data, queryKey]);

  const update = (patch: Partial<ShareFilters>) => setFilters((f) => ({ ...f, ...patch }));

  const [exporting, setExporting] = useState(false);
  const exportCsv = async () => {
    setExporting(true);
    try {
      const { fileName, header, rows } = await buildShareExport(tab, ctx);
      downloadCsv(fileName, header, rows);
      show(`Exported ${fileName}`, "success");
    } catch (e) {
      show(e instanceof Error ? e.message : "Could not export", "error");
    } finally {
      setExporting(false);
    }
  };

  const TabBody = { overview: OverviewTab, content: ContentPerformanceTab, users: UserInsightsTab, destinations: DestinationInsightsTab, trends: TrendsTab, userTypes: UserTypeInsightsTab }[tab];

  return (
    <>
      <div className={styles.header} ref={topRef}>
        <div>
          <h1 className={styles.title}>
            Share Analytics
          </h1>
          <p className={styles.subtitle}>
            Complete sharing insights across GoGetFit · Updated {formatDateTime(SHARE_UPDATED_AT, { zone: true })} · {rangeLabel(resolveRange(filters))}
          </p>
        </div>
        <div className={styles.filters}>
          <div className={styles.filterSelect}>
            <Select aria-label="Date range" value={filters.preset} onChange={(e) => update({ preset: e.target.value as ShareFilters["preset"] })} options={DATE_PRESETS.map((p) => ({ value: p.key, label: p.label }))} />
          </div>
          <div className={styles.filterSelect}>
            <Select
              aria-label="Content type"
              value={filters.contentType}
              onChange={(e) => update({ contentType: e.target.value as ShareFilters["contentType"] })}
              options={[{ value: "all", label: "All Content Types" }, ...CONTENT_TYPES.map((t) => ({ value: t.key, label: t.label }))]}
            />
          </div>
          <div className={styles.filterSelect}>
            <Select
              aria-label="Platform"
              value={filters.platform}
              onChange={(e) => update({ platform: e.target.value as ShareFilters["platform"] })}
              options={[{ value: "all", label: "All Platforms" }, ...PLATFORMS.map((p) => ({ value: p.key, label: p.label }))]}
            />
          </div>
          <Button icon={<Download size={15} />} onClick={exportCsv} disabled={loading || exporting}>
            Export
          </Button>
        </div>
      </div>

      {filters.preset === "custom" && (
        <div className={styles.customRange}>
          <span>From</span>
          <Input type="date" aria-label="From date" value={filters.customFrom} min={dayToDate(SHARE_FIRST_DAY)} max={dayToDate(SHARE_LAST_DAY)} onChange={(e) => update({ customFrom: e.target.value })} />
          <span>to</span>
          <Input type="date" aria-label="To date" value={filters.customTo} min={dayToDate(SHARE_FIRST_DAY)} max={dayToDate(SHARE_LAST_DAY)} onChange={(e) => update({ customTo: e.target.value })} />
          <span>Data covers {rangeLabel({ from: SHARE_FIRST_DAY, to: SHARE_LAST_DAY })}.</span>
          {tooLong && <span role="status">Choose a period of at most {SHARE_MAX_RANGE_DAYS} days.</span>}
        </div>
      )}

      <nav className={styles.tabs} role="tablist" aria-label="Share analytics views">
        {SHARE_TABS.map((t) => {
          const Icon = TAB_ICON[t.key];
          return (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={cn(styles.tab, tab === t.key && styles.tabActive)} onClick={() => goTo(t.key)}>
              <Icon size={16} aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
        <button type="button" className={styles.tab} onClick={() => navigate("/ambassador-analytics")}>
          <Handshake size={16} aria-hidden="true" />
          Brand Ambassador
        </button>
      </nav>

      {tooLong ? (
        <EmptyState title="This period is too long" description={`Share Analytics covers at most ${SHARE_MAX_RANGE_DAYS} days at a time. Choose a shorter custom range.`} />
      ) : typeof status === "object" ? (
        <EmptyState
          title="Could not load Share Analytics"
          description={status.error}
          action={
            <Button icon={<RefreshCw size={15} />} onClick={() => {
                setStatus("loading");
                setReload((n) => n + 1);
              }}
            >
              Retry
            </Button>
          }
        />
      ) : loading ? (
        <LoadingState />
      ) : (
        <TabBody key={`${tab}:${sub ?? ""}`} ctx={ctx} />
      )}

      <ContentDetailDrawer ctx={ctx} contentId={drawer?.kind === "content" ? drawer.id : null} onClose={() => setDrawer(null)} />
      <UserDetailDrawer ctx={ctx} userId={drawer?.kind === "user" ? drawer.id : null} onClose={() => setDrawer(null)} />
    </>
  );
}

function LoadingState() {
  return (
    <div className={styles.skeletonGrid} aria-busy="true" aria-label="Loading share analytics">
      <div className={styles.kpis}>
        {Array.from({ length: 6 }).map((_, i) => (
          <SkeletonBlock key={i} style={{ height: 96, borderRadius: 16 }} />
        ))}
      </div>
      <SkeletonBlock style={{ height: 380, borderRadius: 16 }} />
      <div className={`${styles.row} ${styles.cols2}`}>
        <SkeletonBlock style={{ height: 280, borderRadius: 16 }} />
        <SkeletonBlock style={{ height: 280, borderRadius: 16 }} />
      </div>
      <SkeletonBlock style={{ height: 320, borderRadius: 16 }} />
    </div>
  );
}
