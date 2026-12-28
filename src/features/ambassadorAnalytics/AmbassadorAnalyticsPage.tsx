import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, BarChart3, Download, Layers, RefreshCw, Trophy } from "lucide-react";
import { Select } from "../../components/forms/Select";
import { Input } from "../../components/forms/Input";
import { Button } from "../../components/ui/Button";
import { useToast } from "../../components/feedback/ToastProvider";
import { SkeletonBlock } from "../../components/feedback/Skeleton";
import { EmptyState } from "../../components/feedback/EmptyState";
import { getAmbassadorAnalytics } from "../../api/ambassadorAnalytics";
import { downloadCsv } from "../../utils/csv";
import { cn } from "../../utils/cn";
import { ADMIN_TIMEZONE_LABEL } from "../../utils/format";
import type { AmbassadorAnalytics, AmbassadorFilters } from "../../types/ambassadorAnalytics";
import shareStyles from "../shareAnalytics/ShareAnalytics.module.css";
import {
  DATE_PRESETS,
  DEFAULT_AMBASSADOR_FILTERS,
  ENROLLMENT_STATUSES,
  PAYMENT_STATUSES,
  ambassadorLabel,
  autoGranularity,
  businessToday,
  comparisonLabel,
  previousRange,
  rangeLabel,
  resolveRange,
  toQuery,
} from "./analytics";
import { AMBASSADOR_TABS, type AmbCtx, type AmbassadorTabKey } from "./context";
import { AmbassadorDrawer } from "./AmbassadorDrawer";
import { buildAmbassadorExport } from "./exportCsv";
import { OverviewTab } from "./OverviewTab";
import { PlansTab } from "./PlansTab";
import { RankingTab } from "./RankingTab";

const TAB_ICON: Record<AmbassadorTabKey, typeof BarChart3> = { overview: BarChart3, ambassadors: Trophy, plans: Layers };
const TAB_BODY = { overview: OverviewTab, ambassadors: RankingTab, plans: PlansTab };

const TOP_ID = "ambassador-analytics-top";

const isTab = (v: string | null): v is AmbassadorTabKey => AMBASSADOR_TABS.some((t) => t.key === v);

type Loaded = { key: string; data: AmbassadorAnalytics; prev: AmbassadorAnalytics | null } | { key: string; error: string };

/**
 * Brand Ambassador Analytics: coupon usage, enrollments and revenue per
 * ambassador, from the existing coupon attribution (GET
 * /admin/ambassador-analytics). Share activity shows "Not tracked yet" until
 * the app sends share events. The Brand Ambassadors management screen
 * (/ambassadors) is separate and unchanged.
 */
export function AmbassadorAnalyticsPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const tab: AmbassadorTabKey = isTab(params.get("tab")) ? (params.get("tab") as AmbassadorTabKey) : "overview";
  const [filters, setFilters] = useState<AmbassadorFilters>(DEFAULT_AMBASSADOR_FILTERS);
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const { show } = useToast();

  const today = businessToday();
  const range = useMemo(() => resolveRange(filters, today), [filters, today]);
  const prevRange = useMemo(() => previousRange(range), [range]);
  const requestKey = JSON.stringify([filters, range, reload]);

  // The response for the current request key; anything else means loading.
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    let live = true;
    const current = getAmbassadorAnalytics(toQuery(filters, range));
    // The comparison period is optional: a failure there only hides the deltas.
    const previous = getAmbassadorAnalytics(toQuery(filters, prevRange)).catch(() => null);
    Promise.all([current, previous])
      .then(([data, prev]) => live && setLoaded({ key: requestKey, data, prev }))
      .catch((e: unknown) => live && setLoaded({ key: requestKey, error: e instanceof Error ? e.message : "Request failed" }));
    return () => {
      live = false;
    };
  }, [requestKey, filters, range, prevRange]);
  const ready = loaded?.key === requestKey ? loaded : null;

  // Options outlive a filtered response: the roster and plans of the last unfiltered load.
  const [options, setOptions] = useState<{ ambassadors: { id: string; label: string; code: string }[]; plans: { id: string; name: string | null }[] }>({ ambassadors: [], plans: [] });
  const data = ready && "data" in ready ? ready.data : null;
  if (data && filters.ambassadorId === "all" && filters.couponCode === "all" && options.ambassadors.length !== data.ambassadors.length) {
    setOptions({
      ambassadors: data.ambassadors.map((a) => ({ id: a.id, label: ambassadorLabel(a), code: a.couponCode })).sort((a, b) => a.label.localeCompare(b.label)),
      plans: data.planOptions,
    });
  }

  const goTo = useCallback(
    (next: AmbassadorTabKey) => {
      setParams(next === "overview" ? new URLSearchParams() : new URLSearchParams({ tab: next }));
      document.getElementById(TOP_ID)?.scrollIntoView?.({ block: "start" });
    },
    [setParams],
  );
  const openAmbassador = useCallback((id: string) => setDrawerId(id), []);

  const ctx: AmbCtx | null = useMemo(
    () =>
      ready && "data" in ready
        ? { filters, range, prevRange, data: ready.data, prev: ready.prev, comparison: comparisonLabel(range), granularity: autoGranularity(range), openAmbassador, goTo }
        : null,
    [ready, filters, range, prevRange, openAmbassador, goTo],
  );

  const update = (patch: Partial<AmbassadorFilters>) => setFilters((f) => ({ ...f, ...patch }));

  const exportCsv = () => {
    if (!ctx) return;
    const { fileName, header, rows } = buildAmbassadorExport(ctx);
    downloadCsv(fileName, header, rows);
    show(`Exported ${fileName}`, "success");
  };

  const TabBody = TAB_BODY[tab];

  return (
    <>
      <div className={shareStyles.header} id={TOP_ID}>
        <div>
          <h1 className={shareStyles.title}>Brand Ambassador Analytics</h1>
          <p className={shareStyles.subtitle}>Coupon usage, enrollments and revenue by ambassador · {rangeLabel(range)} ({ADMIN_TIMEZONE_LABEL})</p>
        </div>
        <div className={shareStyles.filters}>
          <div className={shareStyles.filterSelect}>
            <Select aria-label="Date range" value={filters.preset} onChange={(e) => update({ preset: e.target.value as AmbassadorFilters["preset"] })} options={DATE_PRESETS.map((p) => ({ value: p.key, label: p.label }))} />
          </div>
          <div className={shareStyles.filterSelect}>
            <Select
              aria-label="Ambassador"
              value={filters.ambassadorId}
              onChange={(e) => update({ ambassadorId: e.target.value })}
              options={[{ value: "all", label: "All Ambassadors" }, ...options.ambassadors.map((a) => ({ value: a.id, label: a.label }))]}
            />
          </div>
          <div className={shareStyles.filterSelect}>
            <Select
              aria-label="Coupon code"
              value={filters.couponCode}
              onChange={(e) => update({ couponCode: e.target.value })}
              options={[{ value: "all", label: "All Coupon Codes" }, ...options.ambassadors.map((a) => ({ value: a.code, label: a.code })).sort((a, b) => a.label.localeCompare(b.label))]}
            />
          </div>
          <div className={shareStyles.filterSelect}>
            <Select aria-label="Plan" value={filters.planId} onChange={(e) => update({ planId: e.target.value })} options={[{ value: "all", label: "All Plans" }, ...options.plans.map((p) => ({ value: p.id, label: p.name ?? p.id }))]} />
          </div>
          <div className={shareStyles.filterSelect}>
            <Select
              aria-label="Enrollment status"
              value={filters.enrollmentStatus}
              onChange={(e) => update({ enrollmentStatus: e.target.value as AmbassadorFilters["enrollmentStatus"] })}
              options={[{ value: "all", label: "All Enrollment Statuses" }, ...ENROLLMENT_STATUSES.map((s) => ({ value: s.key, label: s.label }))]}
            />
          </div>
          <div className={shareStyles.filterSelect}>
            <Select
              aria-label="Payment status"
              value={filters.paymentStatus}
              onChange={(e) => update({ paymentStatus: e.target.value as AmbassadorFilters["paymentStatus"] })}
              options={[{ value: "all", label: "All Payment Statuses" }, ...PAYMENT_STATUSES.map((s) => ({ value: s.key, label: s.label }))]}
            />
          </div>
          <Button icon={<Download size={15} />} onClick={exportCsv} disabled={!ctx}>
            Export
          </Button>
        </div>
      </div>

      {filters.preset === "custom" && (
        <div className={shareStyles.customRange}>
          <span>From</span>
          <Input type="date" aria-label="From date" value={filters.customFrom} max={today} onChange={(e) => update({ customFrom: e.target.value })} />
          <span>to</span>
          <Input type="date" aria-label="To date" value={filters.customTo} max={today} onChange={(e) => update({ customTo: e.target.value })} />
        </div>
      )}

      <nav className={shareStyles.tabs} role="tablist" aria-label="Brand ambassador analytics views">
        <button type="button" className={shareStyles.tab} onClick={() => navigate("/content/share-analytics")}>
          <ArrowLeft size={16} aria-hidden="true" />
          Share Analytics
        </button>
        {AMBASSADOR_TABS.map((t) => {
          const Icon = TAB_ICON[t.key];
          return (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={cn(shareStyles.tab, tab === t.key && shareStyles.tabActive)} onClick={() => goTo(t.key)}>
              <Icon size={16} aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </nav>

      {ready && "error" in ready ? (
        <EmptyState
          title="Could not load Brand Ambassador Analytics"
          description={ready.error}
          action={
            <Button icon={<RefreshCw size={15} />} onClick={() => setReload((n) => n + 1)}>
              Retry
            </Button>
          }
        />
      ) : ctx ? (
        <TabBody key={tab} ctx={ctx} />
      ) : (
        <LoadingState />
      )}

      {ctx && <AmbassadorDrawer ctx={ctx} ambassadorId={drawerId} onClose={() => setDrawerId(null)} />}
    </>
  );
}

function LoadingState() {
  return (
    <div className={shareStyles.skeletonGrid} aria-busy="true" aria-label="Loading brand ambassador analytics">
      <div className={shareStyles.kpis}>
        {Array.from({ length: 9 }).map((_, i) => (
          <SkeletonBlock key={i} style={{ height: 96, borderRadius: 16 }} />
        ))}
      </div>
      <SkeletonBlock style={{ height: 380, borderRadius: 16 }} />
      <SkeletonBlock style={{ height: 380, borderRadius: 16 }} />
    </div>
  );
}
