import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Archive, ExternalLink, Eye, EyeOff, Pencil, Plus, RotateCcw, Star, Trash2, Clapperboard } from "lucide-react";
import { PageHeader } from "../../components/layout/PageHeader";
import { FilterBar } from "../../components/data-display/FilterBar";
import { SearchInput } from "../../components/data-display/SearchInput";
import { DataTable, type Column } from "../../components/data-display/DataTable";
import { Pagination } from "../../components/data-display/Pagination";
import { MetricCard } from "../../components/charts/MetricCard";
import { Select } from "../../components/forms/Select";
import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Tabs } from "../../components/ui/Tabs";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { useToast } from "../../components/feedback/ToastProvider";
import {
  archiveTalk,
  deleteTalk,
  getTalksStats,
  listTalks,
  publishTalk,
  restoreTalk,
  unpublishTalk,
} from "../../api/talks";
import { resolveMediaUrl } from "../../api/media";
import { ApiError } from "../../api/client";
import { usePagedQuery } from "../../hooks/usePagedQuery";
import { PAGE_SIZE } from "../../constants/pagination";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { formatCompactNumber, formatDate } from "../../utils/format";
import type { Talk, TalkFilter, TalksStats } from "../../types/talk";
import { metadataBadge, statusBadge } from "./talkFormat";

/**
 * TALKS MANAGEMENT - GOGETFIT's curated YouTube videos (/api/admin/talks):
 * every talk with its YouTube thumbnail, channel and status,
 * filtered and searched, with the lifecycle actions on each row. Members
 * open the video on YouTube; nothing is hosted here.
 */

export const TALKS_BASE = "/content/talks";

const SORT_OPTIONS = [
  { label: "Newest first", value: "createdAt:desc" },
  { label: "Display order", value: "displayOrder:asc" },
  { label: "Recently updated", value: "updatedAt:desc" },
  { label: "Recently published", value: "listedAt:desc" },
  { label: "Title (A-Z)", value: "title:asc" },
];

const FILTERS: { key: TalkFilter; label: string; stat: keyof TalksStats }[] = [
  { key: "all", label: "All", stat: "total" },
  { key: "published", label: "Published", stat: "published" },
  { key: "draft", label: "Draft", stat: "draft" },
  { key: "unpublished", label: "Unpublished", stat: "unpublished" },
  { key: "archived", label: "Archived", stat: "archived" },
  { key: "attention", label: "Needs review", stat: "attention" },
];

type Pending = { kind: "archive" | "delete" | "unpublish"; talk: Talk } | null;

export function TalksListPage() {
  const navigate = useNavigate();
  const { show } = useToast();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<TalkFilter>("all");
  const [sort, setSort] = useState("displayOrder:asc");
  const [page, setPage] = useState(1);
  const [stats, setStats] = useState<TalksStats | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);

  const search = useDebouncedValue(query);
  const params = useMemo(() => {
    const [sortKey, sortDir] = sort.split(":") as [string, "asc" | "desc"];
    return { search: search || undefined, status, sortKey, sortDir, page };
  }, [search, status, sort, page]);
  const { rows, total, loading, error, retry } = usePagedQuery(listTalks, params);

  const loadStats = useCallback(() => {
    getTalksStats()
      .then(setStats)
      .catch(() => setStats(null));
  }, []);
  useEffect(loadStats, [loadStats]);

  const refresh = () => {
    retry();
    loadStats();
  };

  async function act(label: string, work: () => Promise<unknown>) {
    setBusy(true);
    try {
      await work();
      show(label);
      setPending(null);
      refresh();
    } catch (e) {
      show(e instanceof ApiError ? e.message : "Something went wrong. Please try again.", "error");
    } finally {
      setBusy(false);
    }
  }

  const name = (t: Talk) => t.title || t.youtubeVideoId;

  const columns: Column<Talk>[] = [
    {
      key: "thumbnail",
      header: "Thumbnail",
      render: (t) => {
        const thumb = resolveMediaUrl(t.thumbnailUrl);
        return (
          <div
            style={{
              width: 120, height: 68, borderRadius: 10, overflow: "hidden", position: "relative",
              background: "var(--glass-fill-bright)", border: "1px solid var(--glass-border)",
              display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
            }}
          >
            {thumb ? (
              <img src={thumb} alt={`${name(t)} thumbnail`} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : (
              <Clapperboard size={18} color="var(--text-muted)" aria-label="No thumbnail" />
            )}
          </div>
        );
      },
    },
    {
      key: "title",
      header: "Talk",
      render: (t) => (
        <div style={{ maxWidth: 340 }}>
          <div style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
            {t.isFeatured && <Star size={13} fill="var(--accent-orange, #ff7a00)" color="var(--accent-orange, #ff7a00)" aria-label="Featured" />}
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
              {t.title || <em>Title needed</em>}
            </span>
          </div>
          {t.metadataStatus !== "complete" && (
            <div style={{ marginTop: 4 }}>
              <StatusBadge {...metadataBadge(t.metadataStatus)} />
            </div>
          )}
        </div>
      ),
    },
    { key: "channel", header: "Channel", render: (t) => t.channelName ?? "—" },
    { key: "featured", header: "Featured", render: (t) => (t.isFeatured ? "Yes" : "No") },
    { key: "status", header: "Status", render: (t) => <StatusBadge {...statusBadge(t)} /> },
    { key: "displayOrder", header: "Order", render: (t) => String(t.displayOrder) },
    { key: "hifi", header: "Hi-Fi", render: (t) => formatCompactNumber(t.counts.hifi) },
    { key: "createdAt", header: "Created", render: (t) => formatDate(t.createdAt) },
  ];

  const filtered = Boolean(search);

  return (
    <>
      <PageHeader
        title="Talks Management"
        breadcrumb={[{ label: "Content" }, { label: "Talks" }]}
        description="GOGETFIT's YouTube videos in the app's TALKS tab. Members open the video on YouTube; only published talks are shown."
        actions={
          <Button variant="primary" icon={<Plus size={15} />} onClick={() => navigate(`${TALKS_BASE}/new`)}>
            Add Talk
          </Button>
        }
      />

      <div
        data-testid="talks-stats"
        style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, marginBottom: 20 }}
      >
        <MetricCard label="Total talks" value={String(stats?.total ?? "—")} />
        <MetricCard label="Published" value={String(stats?.published ?? "—")} />
        <MetricCard label="Needs review" value={String(stats?.attention ?? "—")} />
        <MetricCard label="Opened on YouTube" value={stats ? formatCompactNumber(stats.opens) : "—"} />
        <MetricCard label="Hi-Fi" value={stats ? formatCompactNumber(stats.hifi) : "—"} />
        <MetricCard label="Saves" value={stats ? formatCompactNumber(stats.saves) : "—"} />
        <MetricCard label="Shares" value={stats ? formatCompactNumber(stats.shares) : "—"} />
      </div>

      <Tabs
        tabs={FILTERS.map((f) => ({ key: f.key, label: f.label, count: stats ? stats[f.stat] : undefined }))}
        active={status}
        onChange={(key) => {
          setStatus(key as TalkFilter);
          setPage(1);
        }}
      />

      <FilterBar>
        <SearchInput value={query} onChange={(v) => { setQuery(v); setPage(1); }} placeholder="Search title, channel or video ID..." />
        <Select value={sort} aria-label="Sort" onChange={(e) => { setSort(e.target.value); setPage(1); }} options={SORT_OPTIONS} />
      </FilterBar>

      <DataTable
        rowOffset={(page - 1) * PAGE_SIZE}
        columns={columns}
        rows={rows}
        getRowId={(t) => t.id}
        loading={loading}
        error={error}
        onRetry={retry}
        onRowClick={(t) => navigate(`${TALKS_BASE}/${t.id}/edit`)}
        emptyTitle={filtered ? "No talks match" : status === "all" ? "No talks yet" : "Nothing here"}
        emptyDescription={filtered ? "Try a different search." : status === "all" ? "Paste a YouTube link to add the first talk." : "Talks in this state appear here."}
        emptyAction={
          !filtered && status === "all" ? (
            <Button variant="primary" icon={<Plus size={15} />} onClick={() => navigate(`${TALKS_BASE}/new`)}>
              Add Talk
            </Button>
          ) : undefined
        }
        rowActions={(t) => (
          <div style={{ display: "flex", gap: 4 }}>
            <IconButton icon={<Pencil size={15} />} label="Edit" size="sm" onClick={() => navigate(`${TALKS_BASE}/${t.id}/edit`)} />
            <IconButton
              icon={<ExternalLink size={15} />}
              label="Preview on YouTube"
              size="sm"
              onClick={() => window.open(t.youtubeUrl, "_blank", "noopener,noreferrer")}
            />
            {t.status === "published" ? (
              <IconButton icon={<EyeOff size={15} />} label="Unpublish" size="sm" onClick={() => setPending({ kind: "unpublish", talk: t })} />
            ) : t.status !== "archived" ? (
              <IconButton icon={<Eye size={15} />} label="Publish" size="sm" onClick={() => act(`"${name(t)}" published`, () => publishTalk(t.id))} />
            ) : null}
            {t.status === "archived" ? (
              <IconButton icon={<RotateCcw size={15} />} label="Restore" size="sm" onClick={() => act(`"${name(t)}" restored`, () => restoreTalk(t.id))} />
            ) : (
              <IconButton icon={<Archive size={15} />} label="Archive" size="sm" onClick={() => setPending({ kind: "archive", talk: t })} />
            )}
            {t.status !== "published" && (
              <IconButton icon={<Trash2 size={15} />} label="Delete" size="sm" variant="danger" onClick={() => setPending({ kind: "delete", talk: t })} />
            )}
          </div>
        )}
      />

      {!loading && !error && rows.length > 0 && <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />}

      <ConfirmDialog
        open={pending?.kind === "unpublish"}
        title="Unpublish talk?"
        description={`"${pending ? name(pending.talk) : ""}" leaves the app's TALKS tab. Nothing is deleted - Hi-Fi and saves are kept, and you can publish it again.`}
        confirmLabel="Unpublish"
        tone="primary"
        loading={busy}
        onCancel={() => setPending(null)}
        onConfirm={() => pending && act(`"${name(pending.talk)}" unpublished`, () => unpublishTalk(pending.talk.id))}
      />
      <ConfirmDialog
        open={pending?.kind === "archive"}
        title="Archive talk?"
        description={`"${pending ? name(pending.talk) : ""}" is taken off the app and moved to Archived. You can restore it later.`}
        confirmLabel="Archive"
        loading={busy}
        onCancel={() => setPending(null)}
        onConfirm={() => pending && act(`"${name(pending.talk)}" archived`, () => archiveTalk(pending.talk.id))}
      />
      <ConfirmDialog
        open={pending?.kind === "delete"}
        title="Delete talk permanently?"
        description={`"${pending ? name(pending.talk) : ""}", its Hi-Fi, saves and statistics are deleted for good. The YouTube video itself is not affected. This cannot be undone.`}
        confirmLabel="Delete permanently"
        loading={busy}
        onCancel={() => setPending(null)}
        onConfirm={() => pending && act(`"${name(pending.talk)}" deleted`, () => deleteTalk(pending.talk.id))}
      />
    </>
  );
}
