import { useEffect, useMemo, useState } from "react";
import { CalendarDays, CalendarRange, CircleCheck, Download, RefreshCw, Trash2, UserX } from "lucide-react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "../../components/ui/Button";
import { StatusBadge, type StatusTone } from "../../components/ui/StatusBadge";
import { Select } from "../../components/forms/Select";
import { Input } from "../../components/forms/Input";
import { DataTable, type Column } from "../../components/data-display/DataTable";
import { Pagination } from "../../components/data-display/Pagination";
import { SearchInput } from "../../components/data-display/SearchInput";
import { EmptyState } from "../../components/feedback/EmptyState";
import { SkeletonBlock } from "../../components/feedback/Skeleton";
import { useToast } from "../../components/feedback/ToastProvider";
import { CHART_AXIS_TEXT, CHART_GRID, tooltipLabelStyle, tooltipStyle } from "../../components/charts/chartTheme";
import { EmptyPanel, KpiCard, KpiRow, Panel, Segmented } from "../shareAnalytics/components";
import { fmtNumber, fmtPct } from "../shareAnalytics/analytics";
import shareStyles from "../shareAnalytics/ShareAnalytics.module.css";
import { downloadAccountDeletionsCsv, getAccountDeletionRecords, getAccountDeletionSummary } from "../../api/accountDeletions";
import type { AccountDeletionRecord, AccountDeletionRecordsPage, AccountDeletionSummary, DeletionGranularity, DeletionReasonKey, DeletionStatus } from "../../types/accountDeletions";
import { ADMIN_TIMEZONE_LABEL, businessToday } from "../../utils/format";
import styles from "./AccountDeletions.module.css";
import { MONTHS, istStamp } from "./istStamp";

/** One colour per reason, in the app's order (the design's palette). */
const REASON_COLOR: Record<DeletionReasonKey, string> = {
  no_longer_need_app: "#8b5cf6",
  not_seeing_results: "#0ea5e9",
  technical_issues: "#22c55e",
  too_expensive: "#facc15",
  switching_app: "#ec4899",
  privacy_concerns: "#f97316",
  other: "#ef4444",
};

type Preset = "7" | "30" | "90" | "365" | "custom";
const PRESETS: { value: Preset; label: string }[] = [
  { value: "7", label: "Last 7 Days" },
  { value: "30", label: "Last 30 Days" },
  { value: "90", label: "Last 90 Days" },
  { value: "365", label: "Last 12 Months" },
  { value: "custom", label: "Custom Range" },
];
const GRANULARITIES: { key: DeletionGranularity; label: string }[] = [
  { key: "day", label: "Daily" },
  { key: "week", label: "Weekly" },
  { key: "month", label: "Monthly" },
];
const STATUS_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "deleted", label: "Deleted" },
  { value: "pending", label: "Pending" },
  { value: "failed", label: "Failed" },
];
const STATUS_BADGE: Record<DeletionStatus, { label: string; tone: StatusTone }> = {
  deleted: { label: "Deleted", tone: "success" },
  pending: { label: "Pending", tone: "warning" },
  failed: { label: "Failed", tone: "error" },
};

const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const autoGranularity = (from: string, to: string): DeletionGranularity => {
  const n = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  return n <= 45 ? "day" : n <= 200 ? "week" : "month";
};

/** Chart labels: "29 Dec" for a day or week, "Dec 2026" for a month. */
const bucketLabel = (key: string, g: DeletionGranularity) => {
  const [y, m, d] = key.split("-").map(Number);
  return g === "month" ? `${MONTHS[m - 1]} ${y}` : `${d} ${MONTHS[m - 1]}`;
};

const message = (e: unknown) => (e instanceof Error ? e.message : "Request failed");
type Loaded<T> = { key: string; data: T } | { key: string; error: string };

/**
 * Account Deletions: how many accounts were deleted, when, and why - from
 * the backend's anonymous deletion events. No name, phone, email, user id or
 * link to a profile exists here, and there is no restore action. All
 * figures are aggregated on the server; dates are IST.
 */
export function AccountDeletionsPage() {
  const { show } = useToast();
  const [preset, setPreset] = useState<Preset>("30");
  const today = businessToday();
  const [customFrom, setCustomFrom] = useState(addDays(today, -29));
  const [customTo, setCustomTo] = useState(today);
  const range = useMemo(() => (preset === "custom" ? { from: customFrom, to: customTo } : { from: addDays(today, -(Number(preset) - 1)), to: today }), [preset, customFrom, customTo, today]);
  const validRange = Boolean(range.from && range.to && range.from <= range.to);
  const [granularity, setGranularity] = useState<DeletionGranularity | null>(null);
  const activeGranularity = granularity ?? autoGranularity(range.from, range.to);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<DeletionStatus | "all">("all");
  const [dir, setDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [exporting, setExporting] = useState(false);

  // Summary: period + granularity.
  const summaryKey = `${range.from}|${range.to}|${activeGranularity}|${reload}`;
  const [summary, setSummary] = useState<Loaded<AccountDeletionSummary> | null>(null);
  useEffect(() => {
    if (!validRange) return;
    const ctrl = new AbortController();
    getAccountDeletionSummary({ ...range, granularity: activeGranularity }, ctrl.signal)
      .then((data) => setSummary({ key: summaryKey, data }))
      .catch((e: unknown) => !ctrl.signal.aborted && setSummary({ key: summaryKey, error: message(e) }));
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summaryKey, validRange]);

  // Records: period + search + status + sort + page (search debounced).
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  const recordsKey = `${range.from}|${range.to}|${debounced}|${status}|${dir}|${page}|${reload}`;
  const [records, setRecords] = useState<Loaded<AccountDeletionRecordsPage> | null>(null);
  useEffect(() => {
    if (!validRange) return;
    const ctrl = new AbortController();
    getAccountDeletionRecords({ ...range, search: debounced, status, dir, page }, ctrl.signal)
      .then((data) => setRecords({ key: recordsKey, data }))
      .catch((e: unknown) => !ctrl.signal.aborted && setRecords({ key: recordsKey, error: message(e) }));
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordsKey, validRange]);

  const s = summary?.key === summaryKey && "data" in summary ? summary.data : null;
  const summaryError = summary?.key === summaryKey && "error" in summary ? summary.error : null;
  const r = records?.key === recordsKey && "data" in records ? records.data : null;
  const recordsError = records?.key === recordsKey && "error" in records ? records.error : null;
  const retry = () => setReload((n) => n + 1);
  const resetPage =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setPage(1);
    };

  const onExport = async () => {
    setExporting(true);
    try {
      await downloadAccountDeletionsCsv({
        ...range,
        search: debounced,
        status,
        dir,
      });
    } catch (e) {
      show(`Export failed: ${message(e)}`, "error");
    } finally {
      setExporting(false);
    }
  };

  const reasonTotal = s ? s.reasons.reduce((sum, x) => sum + x.count, 0) : 0;
  const trendData = s
    ? s.trend.map((p) => ({
        key: p.key,
        label: bucketLabel(p.key, s.granularity),
        value: p.count,
      }))
    : [];

  const columns: Column<AccountDeletionRecord>[] = [
    {
      key: "deletedAt",
      header: `Deleted At (${ADMIN_TIMEZONE_LABEL})`,
      sortable: true,
      render: (row) =>
        row.deletedAt ? (
          istStamp(row.deletedAt)
        ) : (
          // Not deleted (yet): show when it was asked for, clearly labelled.
          <span className={styles.notDeleted} title="Not deleted - this is when the deletion was requested">
            — <small>Requested {istStamp(row.requestedAt)}</small>
          </span>
        ),
    },
    { key: "reason", header: "Reason", render: (row) => row.reasonLabel },
    {
      key: "status",
      header: "Status",
      render: (row) => <StatusBadge label={STATUS_BADGE[row.status].label} tone={STATUS_BADGE[row.status].tone} />,
    },
  ];

  return (
    <>
      <div className={shareStyles.header}>
        <div className={styles.titleRow}>
          <span className={styles.titleIcon} aria-hidden="true">
            <Trash2 size={22} />
          </span>
          <div>
            <h1 className={shareStyles.title}>Account Deletions</h1>
            <p className={shareStyles.subtitle}>Track account deletion trends and reasons. No personal user data is shown.</p>
          </div>
        </div>
        <div className={shareStyles.filters}>
          <div className={shareStyles.filterSelect}>
            <Select
              aria-label="Date range"
              value={preset}
              onChange={(e) => {
                setPreset(e.target.value as Preset);
                setGranularity(null);
                setPage(1);
              }}
              options={PRESETS}
            />
          </div>
          <Button icon={<Download size={15} />} onClick={onExport} loading={exporting} disabled={!validRange}>
            Export
          </Button>
        </div>
      </div>

      {preset === "custom" && (
        <div className={shareStyles.customRange}>
          <span>From</span>
          <Input type="date" aria-label="From date" value={customFrom} max={today} onChange={(e) => resetPage(setCustomFrom)(e.target.value)} />
          <span>to</span>
          <Input type="date" aria-label="To date" value={customTo} max={today} onChange={(e) => resetPage(setCustomTo)(e.target.value)} />
          {!validRange && <span role="status">Choose a start date on or before the end date.</span>}
        </div>
      )}

      {!validRange ? (
        <EmptyState title="Choose a valid date range" description="The start date must be on or before the end date. Nothing is loaded until it is." />
      ) : (
        <>
          {summaryError ? (
            <EmptyState
              title="Could not load Account Deletions"
              description={summaryError}
              action={
                <Button icon={<RefreshCw size={15} />} onClick={retry}>
                  Retry
                </Button>
              }
            />
          ) : s ? (
            <KpiRow>
              <KpiCard
                icon={<UserX size={20} />}
                label="Total Deleted Accounts"
                value={fmtNumber(s.kpis.totalDeleted)}
                info="Every completed account deletion on record (anonymous events are kept 3 years)."
              />
              <KpiCard icon={<CalendarDays size={20} />} label="This Month" value={fmtNumber(s.kpis.thisMonth)} info={`Completed in the current calendar month (${ADMIN_TIMEZONE_LABEL}).`} />
              <KpiCard icon={<CalendarRange size={20} />} label="This Week" value={fmtNumber(s.kpis.thisWeek)} info={`Completed since Monday (${ADMIN_TIMEZONE_LABEL}).`} />
              <KpiCard
                icon={<CircleCheck size={20} />}
                label="Deletion Success Rate"
                value={s.kpis.successRate === null ? "—" : fmtPct(s.kpis.successRate)}
                info="Completed ÷ (completed + failed) among deletions requested in the selected period. Pending ones are not counted yet."
                foot={`${fmtNumber(s.period.failed)} failed · ${fmtNumber(s.period.pending)} pending in period`}
              />
            </KpiRow>
          ) : (
            <div className={shareStyles.kpis} aria-busy="true" aria-label="Loading deletion figures">
              {Array.from({ length: 4 }).map((_, i) => (
                <SkeletonBlock key={i} style={{ height: 104, borderRadius: 16 }} />
              ))}
            </div>
          )}

          <div className={`${shareStyles.row} ${styles.charts}`}>
            <Panel title="Deletion Reasons" subtitle={s ? `Completed deletions, ${formatRange(s.from, s.to)}` : "Completed deletions"}>
              <div className={styles.donut}>
                {!s ? (
                  summaryError ? (
                    <EmptyPanel text="Reasons unavailable." />
                  ) : (
                    <SkeletonBlock style={{ height: 220, borderRadius: 12 }} />
                  )
                ) : reasonTotal === 0 ? (
                  <EmptyPanel text="No accounts were deleted in this period." />
                ) : (
                  <>
                    <div className={shareStyles.donutChart}>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={s.reasons}
                            dataKey="count"
                            nameKey="label"
                            innerRadius="70%"
                            outerRadius="98%"
                            paddingAngle={1}
                            stroke="none"
                            startAngle={90}
                            endAngle={-270}
                            isAnimationActive={false}
                          >
                            {s.reasons.map((x) => (
                              <Cell key={x.reason} fill={REASON_COLOR[x.reason]} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              background: "#111",
                              border: "1px solid rgba(255,255,255,0.12)",
                              borderRadius: 8,
                            }}
                            itemStyle={{ color: "#fff" }}
                            formatter={(v: unknown, name: unknown) => [`${fmtNumber(Number(v))} (${fmtPct((Number(v) / reasonTotal) * 100)})`, String(name)]}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className={shareStyles.donutCenter}>
                        <span className={shareStyles.donutValue}>{fmtNumber(reasonTotal)}</span>
                        <span className={shareStyles.donutCaption}>Total Deletions</span>
                      </div>
                    </div>
                    <ul className={styles.reasonList} aria-label="Deletion reasons">
                      {s.reasons.map((x) => (
                        <li key={x.reason}>
                          <span className={styles.reasonDot} style={{ background: REASON_COLOR[x.reason] }} aria-hidden="true" />
                          <span className={styles.reasonLabel}>{x.label}</span>
                          <span className={styles.reasonCount} data-testid={`reason-${x.reason}`}>
                            {fmtNumber(x.count)} ({fmtPct(x.percent)})
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </Panel>

            <Panel
              title="Trend (Deleted Accounts)"
              subtitle={s ? formatRange(s.from, s.to) : undefined}
              action={<Segmented label="Trend granularity" options={GRANULARITIES} value={activeGranularity} onChange={(g) => setGranularity(g)} />}
            >
              {!s ? (
                summaryError ? (
                  <EmptyPanel text="Trend unavailable." />
                ) : (
                  <SkeletonBlock style={{ height: 260, borderRadius: 12 }} />
                )
              ) : trendData.every((p) => p.value === 0) ? (
                <EmptyPanel text="No accounts were deleted in this period." />
              ) : (
                <div data-testid="deletion-trend" data-points={trendData.length} style={{ width: "100%", height: 260 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trendData} margin={{ top: 12, right: 16, bottom: 0, left: 0 }}>
                      <defs>
                        <linearGradient id="deletion-trend-fill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#ef4444" stopOpacity={0.35} />
                          <stop offset="100%" stopColor="#ef4444" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke={CHART_GRID} vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: CHART_AXIS_TEXT, fontSize: 11 }} tickLine={false} axisLine={{ stroke: CHART_GRID }} interval="preserveStartEnd" minTickGap={24} />
                      <YAxis tick={{ fill: CHART_AXIS_TEXT, fontSize: 11 }} tickLine={false} axisLine={false} width={36} allowDecimals={false} />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        labelStyle={tooltipLabelStyle}
                        itemStyle={{ color: "#fff", fontWeight: 600 }}
                        separator=""
                        formatter={(v: unknown) => [`${fmtNumber(Number(v))} deleted`, ""]}
                      />
                      <Area
                        type="monotone"
                        dataKey="value"
                        name="Deleted"
                        stroke="#ef4444"
                        strokeWidth={2.25}
                        fill="url(#deletion-trend-fill)"
                        dot={{ r: 3, fill: "#ef4444" }}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Panel>
          </div>

          <Panel
            title="Deletion Records"
            action={
              <div className={styles.tableFilters}>
                <div className={styles.statusSelect}>
                  <Select aria-label="Status" value={status} onChange={(e) => resetPage(setStatus)(e.target.value as DeletionStatus | "all")} options={STATUS_OPTIONS} />
                </div>
                <SearchInput value={search} onChange={resetPage(setSearch)} placeholder="Search by reason..." />
              </div>
            }
          >
            <DataTable
              columns={columns}
              rows={r?.records ?? []}
              getRowId={(row) => row.id}
              loading={!r && !recordsError}
              error={Boolean(recordsError)}
              onRetry={retry}
              emptyTitle="No deletion records"
              emptyDescription="No account deletions match this period and filter."
              sortKey="deletedAt"
              sortDir={dir}
              onSortChange={() => {
                setDir((d) => (d === "desc" ? "asc" : "desc"));
                setPage(1);
              }}
              rowOffset={r ? (r.pagination.page - 1) * r.pagination.pageSize : 0}
            />
            {r && r.pagination.total > 0 && (
              <div className={styles.pager}>
                <span className={styles.showing}>
                  Showing {fmtNumber((r.pagination.page - 1) * r.pagination.pageSize + 1)} – {fmtNumber(Math.min(r.pagination.page * r.pagination.pageSize, r.pagination.total))} of{" "}
                  {fmtNumber(r.pagination.total)} records
                </span>
                <Pagination page={r.pagination.page} pageSize={r.pagination.pageSize} total={r.pagination.total} onPageChange={setPage} showPageNumbers />
              </div>
            )}
          </Panel>
        </>
      )}
    </>
  );
}

function formatRange(from: string, to: string) {
  const f = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  return `${f(from)} – ${f(to)}`;
}
