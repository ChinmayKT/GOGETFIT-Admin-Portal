import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { BarChart3, Download, Handshake, FileText, RefreshCw, Share2, TrendingUp, Users, UsersRound } from "lucide-react";
import { format } from "date-fns";
import { Select } from "../../components/forms/Select";
import { Input } from "../../components/forms/Input";
import { Button } from "../../components/ui/Button";
import { useToast } from "../../components/feedback/ToastProvider";
import { SkeletonBlock } from "../../components/feedback/Skeleton";
import { EmptyState } from "../../components/feedback/EmptyState";
import { getShareAnalytics } from "../../api/shareAnalytics";
import { downloadCsv } from "../../utils/csv";
import { cn } from "../../utils/cn";
import { SHARE_FIRST_DAY, SHARE_LAST_DAY, SHARE_UPDATED_AT, dayToDate, setShareDataset } from "./dataset";
import type { ShareFilters } from "../../types/shareAnalytics";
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

/**
 * Share Analytics: how members share GoGetFit content, by content, member,
 * destination, time and member type. Loads every recorded share tap once
 * (GET /admin/share-analytics) and filters it here.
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

  // ponytail: one request returns every event and the filters run in the
  // browser; move filtering server-side once the event count gets large.
  const [status, setStatus] = useState<"loading" | "ready" | { error: string }>("loading");
  const [reload, setReload] = useState(0);
  const loading = status !== "ready";
  useEffect(() => {
    let live = true;
    getShareAnalytics()
      .then((data) => {
        if (!live) return;
        setShareDataset(data);
        // Re-anchor the custom range on the server's "today", keeping the other choices.
        setFilters((f) => ({ ...f, customFrom: defaultFilters().customFrom, customTo: defaultFilters().customTo }));
        setStatus("ready");
      })
      .catch((e: unknown) => live && setStatus({ error: e instanceof Error ? e.message : "Request failed" }));
    return () => {
      live = false;
    };
  }, [reload]);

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
    return {
      filters,
      range,
      prevRange,
      // Nothing to count until the dataset has loaded.
      events: loading ? [] : eventsInRange(range, filters),
      prevEvents: loading ? [] : eventsInRange(prevRange, filters),
      comparison: comparisonLabel(filters.preset, range),
      granularity: autoGranularity(range),
      sub,
      openContent,
      openUser,
      goTo,
    };
  }, [filters, sub, openContent, openUser, goTo, loading]);

  const update = (patch: Partial<ShareFilters>) => setFilters((f) => ({ ...f, ...patch }));

  const exportCsv = () => {
    const { fileName, header, rows } = buildShareExport(tab, ctx);
    downloadCsv(fileName, header, rows);
    show(`Exported ${fileName}`, "success");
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
            Complete sharing insights across GoGetFit · Updated {format(new Date(SHARE_UPDATED_AT), "d MMM yyyy, h:mm a")} · {rangeLabel(resolveRange(filters))}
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
          <Button icon={<Download size={15} />} onClick={exportCsv} disabled={loading}>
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

      {typeof status === "object" ? (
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
