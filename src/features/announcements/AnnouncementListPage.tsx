import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BarChart3, CalendarClock, CircleCheck, Copy, Eye, Megaphone, MonitorSmartphone, MoreHorizontal, Pause, Pencil, Plus, Send, Timer, Trash2 } from "lucide-react";
import { PageHeader } from "../../components/layout/PageHeader";
import { FilterBar } from "../../components/data-display/FilterBar";
import { SearchInput } from "../../components/data-display/SearchInput";
import { DataTable, type Column } from "../../components/data-display/DataTable";
import { Pagination } from "../../components/data-display/Pagination";
import { PAGE_SIZE } from "../../constants/pagination";
import { Select } from "../../components/forms/Select";
import { Input } from "../../components/forms/Input";
import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import { Dropdown } from "../../components/ui/Dropdown";
import { Tabs } from "../../components/ui/Tabs";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { useToast } from "../../components/feedback/ToastProvider";
import { KpiCard, KpiRow } from "../shareAnalytics/components";
import type { Announcement, AnnouncementStatus } from "../../types/announcements";
import type { AnnouncementSummary } from "../../api/announcements";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import {
  IS_SAMPLE_DATA,
  deleteAnnouncement,
  duplicateAnnouncement,
  errorMessage,
  listAnnouncements,
  setAnnouncementState,
} from "./dataSource";
import { ACTIONS_FOR, hasEnded, audienceSummary, effectiveStatus, scheduleCell, STATUS_LABEL, type RowAction } from "./logic";
import { AUDIENCE_OPTIONS, TYPE_LABEL, TYPE_OPTIONS } from "./options";
import { AnnouncementStatusBadge, PreviewModal, PublishConfirm, SampleBadge, ViewDrawer } from "./shared";
import { SAMPLE_NOTE } from "./text";
import styles from "./Announcements.module.css";

const LIST = "/content/announcements";
const TABS: (AnnouncementStatus | "all")[] = ["all", "active", "scheduled", "draft", "paused", "expired"];

const ACTION_META: Record<RowAction, { label: string; icon: typeof Eye; danger?: boolean }> = {
  view: { label: "View", icon: Eye },
  analytics: { label: "Analytics", icon: BarChart3 },
  edit: { label: "Edit", icon: Pencil },
  preview: { label: "Preview", icon: MonitorSmartphone },
  duplicate: { label: "Duplicate", icon: Copy },
  pause: { label: "Pause", icon: Pause },
  publish: { label: "Publish", icon: Send },
  delete: { label: "Delete", icon: Trash2, danger: true },
};

type Row = Announcement & { status: AnnouncementStatus };
const n = (v: number) => v.toLocaleString("en-IN");

/**
 * App Announcements: every popup the app can show, with its status (from its
 * schedule) and its reach. Filtering and paging happen on the server.
 */
export function AnnouncementListPage() {
  const navigate = useNavigate();
  const { show } = useToast();
  const [data, setData] = useState<{ rows: Announcement[]; total: number; summary: AnnouncementSummary } | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const refresh = useCallback(() => setReload((r) => r + 1), []);

  const [tab, setTab] = useState<AnnouncementStatus | "all">("all");
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [audience, setAudience] = useState("");
  const [status, setStatus] = useState("");
  const [platform, setPlatform] = useState("");
  const [date, setDate] = useState("");
  const [page, setPage] = useState(1);

  const [viewing, setViewing] = useState<Announcement | null>(null);
  const [previewing, setPreviewing] = useState<Announcement | null>(null);
  const [publishing, setPublishing] = useState<Announcement | null>(null);
  const [deleting, setDeleting] = useState<Announcement | null>(null);
  const [busy, setBusy] = useState(false);
  const search = useDebouncedValue(query.trim(), 300);

  // The tab and the Status filter both narrow by status; the tab wins when both are set.
  const statusParam = tab !== "all" ? tab : (status as AnnouncementStatus | "");
  useEffect(() => {
    let live = true;
    listAnnouncements({ search, status: statusParam, type, audience, platform: platform as "android" | "ios" | "", date, page, pageSize: PAGE_SIZE })
      .then((result) => live && (setData(result), setFailed(false)))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [search, statusParam, type, audience, platform, date, page, reload]);

  const items = data?.rows ?? null;
  const rows: Row[] = (items ?? []).map((a) => ({ ...a, status: a.status ?? effectiveStatus(a) }));
  const summary = data?.summary;
  const count = (s: AnnouncementStatus) => summary?.[s] ?? 0;
  const pageRows = rows;
  const filtering = Boolean(query || type || audience || status || platform || date || tab !== "all");
  const resetPage = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  async function run(label: string, fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await fn();
      show(done, "info");
      refresh();
    } catch (error) {
      show(errorMessage(error, `Could not ${label}. Please try again.`), "error");
    } finally {
      setBusy(false);
    }
  }

  function act(action: RowAction, a: Row) {
    switch (action) {
      case "view":
        return setViewing(a);
      case "analytics":
        return navigate(`${LIST}/${a.id}/analytics`);
      case "edit":
        return navigate(`${LIST}/${a.id}/edit`);
      case "preview":
        return setPreviewing(a);
      case "duplicate":
        return void run("duplicate the announcement", () => duplicateAnnouncement(a.id), `"${a.name}" duplicated as a draft`);
      case "pause":
        return void run("pause the announcement", () => setAnnouncementState(a.id, "paused"), `"${a.name}" paused - it will not show until published again`);
      case "publish":
        if (hasEnded(a)) return show("Its end time has passed. Edit the schedule before publishing.", "error");
        return setPublishing(a);
      case "delete":
        return setDeleting(a);
    }
  }

  const columns: Column<Row>[] = [
    {
      key: "announcement",
      header: "Announcement",
      render: (a) => (
        <div className={styles.cellMain}>
          <span className={styles.thumb}>{a.imageUrl ? <img src={a.imageUrl} alt="" /> : <Megaphone size={16} aria-hidden="true" />}</span>
          <span className={styles.cellText}>
            <strong>{a.name}</strong>
            <span>{a.title}</span>
          </span>
        </div>
      ),
    },
    { key: "type", header: "Type", render: (a) => TYPE_LABEL[a.type] },
    { key: "audience", header: "Audience", render: (a) => <span className={styles.clamp}>{audienceSummary(a.audience)}</span> },
    {
      key: "schedule",
      header: "Schedule",
      render: (a) => {
        const { days, detail } = scheduleCell(a);
        return (
          <span className={styles.cellText}>
            <span className={styles.nowrap}>{days}</span>
            {detail && <span>{detail}</span>}
          </span>
        );
      },
    },
    {
      key: "seen",
      header: "Seen / Impressions",
      align: "right",
      render: (a) => (
        <span className={styles.nowrap}>
          {n(a.seen)} <span className={styles.muted}>/ {n(a.impressions)}</span>
        </span>
      ),
    },
    { key: "clicks", header: "Button Clicks", align: "right", render: (a) => n(a.clicks) },
    { key: "status", header: "Status", render: (a) => <AnnouncementStatusBadge status={a.status} /> },
  ];

  return (
    <>
      <PageHeader
        title="App Announcements"
        breadcrumb={[{ label: "Content" }, { label: "App Announcements" }]}
        description="Create and manage dynamic in-app messages, offers, updates, and maintenance notices."
        actions={
          <div className={styles.headerActions}>
            {IS_SAMPLE_DATA && <SampleBadge />}
            <Button variant="primary" icon={<Plus size={15} />} onClick={() => navigate(`${LIST}/new`)}>
              Create Announcement
            </Button>
          </div>
        }
      />

      <KpiRow className={styles.kpis}>
        <KpiCard icon={<Megaphone size={20} />} label="Total Announcements" value={summary ? n(summary.total) : "—"} info={IS_SAMPLE_DATA ? SAMPLE_NOTE : "Every announcement, any status."} foot="All statuses" />
        <KpiCard icon={<CircleCheck size={20} />} label="Active" value={summary ? n(count("active")) : "—"} info="Published and inside its schedule - eligible users see it now." foot="Showing in the app now" primary />
        <KpiCard icon={<CalendarClock size={20} />} label="Scheduled" value={summary ? n(count("scheduled")) : "—"} info="Published, starting at a later date." foot="Starts at a later date" />
        <KpiCard icon={<Timer size={20} />} label="Expired" value={summary ? n(count("expired")) : "—"} info="Past its end date. No longer shown." foot="Past their end date" />
      </KpiRow>

      <Tabs
        className={styles.tabs}
        tabs={TABS.map((t) => ({ key: t, label: t === "all" ? "All" : STATUS_LABEL[t], count: summary ? (t === "all" ? summary.total : count(t)) : undefined }))}
        active={tab}
        onChange={(k) => resetPage(setTab)(k as AnnouncementStatus | "all")}
      />

      <FilterBar>
        <SearchInput value={query} onChange={resetPage(setQuery)} placeholder="Search announcements..." />
        <Select aria-label="Announcement type" value={type} onChange={(e) => resetPage(setType)(e.target.value)} options={[{ label: "All types", value: "" }, ...TYPE_OPTIONS]} />
        <Select
          aria-label="Audience"
          value={audience}
          onChange={(e) => resetPage(setAudience)(e.target.value)}
          options={[{ label: "All audiences", value: "" }, ...AUDIENCE_OPTIONS]}
        />
        <Select
          aria-label="Status"
          value={status}
          onChange={(e) => resetPage(setStatus)(e.target.value)}
          options={[{ label: "All statuses", value: "" }, ...(Object.keys(STATUS_LABEL) as AnnouncementStatus[]).map((s) => ({ value: s, label: STATUS_LABEL[s] }))]}
        />
        <Select
          aria-label="Platform"
          value={platform}
          onChange={(e) => resetPage(setPlatform)(e.target.value)}
          options={[
            { label: "All platforms", value: "" },
            { label: "Android", value: "android" },
            { label: "iOS", value: "ios" },
          ]}
        />
        <Input type="date" aria-label="Showing on date" title="Showing on date" value={date} onChange={(e) => resetPage(setDate)(e.target.value)} className={styles.dateFilter} />
      </FilterBar>

      <DataTable
        hideSerial
        columns={columns}
        rows={pageRows}
        getRowId={(a) => a.id}
        loading={!items && !failed}
        error={failed}
        onRetry={refresh}
        onRowClick={(a) => setViewing(a)}
        emptyTitle={filtering ? "No announcements match" : "No announcements yet"}
        emptyDescription={filtering ? "Try another search, tab or filter." : "Create the first popup for the GoGetFit app."}
        emptyAction={
          filtering ? undefined : (
            <Button variant="primary" icon={<Plus size={15} />} onClick={() => navigate(`${LIST}/new`)}>
              Create Announcement
            </Button>
          )
        }
        rowActions={(a) => (
          <div onClick={(e) => e.stopPropagation()}>
            <Dropdown
              trigger={<IconButton icon={<MoreHorizontal size={16} />} label={`Actions for ${a.name}`} size="sm" disabled={busy} />}
              items={ACTIONS_FOR[a.status].map((action) => {
                const meta = ACTION_META[action];
                const Icon = meta.icon;
                return { label: meta.label, danger: meta.danger, icon: <Icon size={14} />, onClick: () => act(action, a) };
              })}
            />
          </div>
        )}
      />

      {data && data.total > PAGE_SIZE && <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />}

      <ViewDrawer
        a={viewing}
        onClose={() => setViewing(null)}
        onEdit={viewing ? () => navigate(`${LIST}/${viewing.id}/edit`) : undefined}
      />
      <PreviewModal open={!!previewing} content={previewing} onClose={() => setPreviewing(null)} title={previewing ? `Preview - ${previewing.name}` : undefined} />
      <PublishConfirm
        a={publishing}
        open={!!publishing}
        loading={busy}
        onCancel={() => setPublishing(null)}
        onConfirm={() => {
          const a = publishing!;
          setPublishing(null);
          void run("publish the announcement", () => setAnnouncementState(a.id, "published", a.state), `"${a.name}" published`);
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        title="Delete announcement?"
        description={`"${deleting?.name ?? ""}" will be permanently removed${deleting && deleting.seen > 0 ? ", along with its reach figures" : ""}.`}
        confirmLabel="Delete"
        loading={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          const a = deleting!;
          setDeleting(null);
          void run("delete the announcement", () => deleteAnnouncement(a.id), `"${a.name}" deleted`);
        }}
      />
    </>
  );
}
