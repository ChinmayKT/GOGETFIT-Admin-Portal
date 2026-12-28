import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Pencil, Archive, RotateCcw, Clapperboard, Film, Play } from "lucide-react";
import { PageHeader } from "../../components/layout/PageHeader";
import { FilterBar } from "../../components/data-display/FilterBar";
import { SearchInput } from "../../components/data-display/SearchInput";
import { Select } from "../../components/forms/Select";
import { DataTable, type Column } from "../../components/data-display/DataTable";
import { Pagination } from "../../components/data-display/Pagination";
import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { VideoPlayerModal } from "../../components/media/VideoPlayerModal";
import { useToast } from "../../components/feedback/ToastProvider";
import { archiveIntroVideo, listIntroVideos, restoreIntroVideo } from "../../api/introVideos";
import { resolveMediaUrl } from "../../api/media";
import { usePagedQuery } from "../../hooks/usePagedQuery";
import { PAGE_SIZE } from "../../constants/pagination";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { formatDate } from "../../utils/format";
import type { IntroVideo, IntroVideoStatus } from "../../types/introVideo";

/**
 * Introductory Videos - the real /api/admin/intro-videos collection, managed
 * like Workouts: one server page at a time with search, status and sort as
 * query parameters, Play for stored videos, archive and restore.
 */

const SORT_OPTIONS = [
  { label: "Lesson order", value: "position:asc" },
  { label: "Lesson order (reversed)", value: "position:desc" },
  { label: "Title (A-Z)", value: "title:asc" },
  { label: "Title (Z-A)", value: "title:desc" },
  { label: "Newest first", value: "createdAt:desc" },
  { label: "Recently updated", value: "updatedAt:desc" },
];

const BASE = "/fitness/intro-videos";

const formatDuration = (seconds: number | null) => {
  if (seconds == null) return null;
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return `${m}:${s}`;
};

/** The list rows carry the stored video itself: resolved like every other stored media URL. */
const introVideoSource = async (v: IntroVideo) => resolveMediaUrl(v.video?.url);

interface PlayerState {
  items: (IntroVideo & { subtitle: string | null })[];
  index: number;
  earlierPages: boolean;
  laterPages: boolean;
}

export function IntroVideoListPage() {
  const navigate = useNavigate();
  const { show } = useToast();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<IntroVideoStatus>("active");
  const [sort, setSort] = useState("position:asc");
  const [page, setPage] = useState(1);
  const [archiveTarget, setArchiveTarget] = useState<IntroVideo | null>(null);
  const [busy, setBusy] = useState(false);
  const [player, setPlayer] = useState<PlayerState | null>(null);
  const pageSize = PAGE_SIZE;

  const search = useDebouncedValue(query);

  const params = useMemo(() => {
    const [sortKey, sortDir] = sort.split(":") as [string, "asc" | "desc"];
    return { search: search || undefined, status, sortKey, sortDir, page, pageSize };
  }, [search, status, sort, page, pageSize]);

  const { rows, total, loading, error, retry } = usePagedQuery(listIntroVideos, params);

  const resetPage = () => setPage(1);

  function openPlayer(video: IntroVideo) {
    const items = rows.filter((v) => v.hasVideo);
    const index = items.findIndex((v) => v.id === video.id);
    if (index < 0) return;
    setPlayer({ items, index, earlierPages: page > 1, laterPages: page * pageSize < total });
  }
  const closePlayer = useCallback(() => setPlayer(null), []);

  async function handleArchive() {
    if (!archiveTarget) return;
    setBusy(true);
    try {
      await archiveIntroVideo(archiveTarget.id);
      show(`"${archiveTarget.title}" archived`, "info");
      setArchiveTarget(null);
      retry();
    } catch {
      show("Could not archive this video. Please try again.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore(video: IntroVideo) {
    try {
      await restoreIntroVideo(video.id);
      show(`"${video.title}" restored`);
      retry();
    } catch {
      show("Could not restore this video. Please try again.", "error");
    }
  }

  const columns: Column<IntroVideo>[] = [
    { key: "position", header: "#", render: (v) => <span style={{ fontWeight: 600 }}>{v.position}</span> },
    {
      key: "thumbnail",
      header: "Preview",
      render: (v) => {
        const thumbnail = resolveMediaUrl(v.thumbnail?.url);
        return (
          <div
            style={{
              width: 112, height: 63, borderRadius: 8, background: "var(--glass-fill-bright)",
              display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden",
              flexShrink: 0, border: "1px solid var(--glass-border)", position: "relative",
            }}
          >
            {thumbnail ? (
              <img
                src={thumbnail}
                alt={`${v.title} thumbnail`}
                loading="lazy"
                style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
              />
            ) : (
              <Clapperboard size={18} color="var(--text-muted)" aria-label="No thumbnail" />
            )}
            <button
              type="button"
              aria-disabled={!v.hasVideo}
              aria-label={v.hasVideo ? `Play ${v.title} video` : `No video for ${v.title}`}
              title={v.hasVideo ? "Play video" : "No video stored"}
              onClick={(e) => {
                e.stopPropagation();
                if (v.hasVideo) openPlayer(v);
              }}
              onKeyDown={(e) => e.stopPropagation()}
              style={{
                position: "absolute", inset: 0, margin: "auto", width: 30, height: 30, borderRadius: "50%",
                display: "flex", alignItems: "center", justifyContent: "center", padding: 0,
                border: "1px solid rgba(255,255,255,.55)", color: "#fff",
                background: v.hasVideo ? "rgba(0,0,0,.6)" : "rgba(0,0,0,.35)",
                opacity: v.hasVideo ? 1 : 0.45, cursor: v.hasVideo ? "pointer" : "not-allowed",
              }}
            >
              <Play size={13} fill="currentColor" style={{ marginLeft: 2 }} aria-hidden />
            </button>
          </div>
        );
      },
    },
    {
      key: "title",
      header: "Title",
      render: (v) => (
        <div>
          <div style={{ fontWeight: 600 }}>{v.title}</div>
          {v.subtitle && <div className="text-caption">{v.subtitle}</div>}
        </div>
      ),
    },
    {
      key: "hasVideo",
      header: "Video",
      render: (v) =>
        v.hasVideo ? (
          <span aria-label="Has video" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <Film size={13} /> MP4{formatDuration(v.durationSeconds) ? ` · ${formatDuration(v.durationSeconds)}` : ""}
          </span>
        ) : (
          <StatusBadge label="No video" tone="warning" />
        ),
    },
    {
      key: "updatedBy",
      header: "Last updated",
      render: (v) => (
        <div>
          <div>{v.updatedAt ? formatDate(v.updatedAt) : "—"}</div>
          <div className="text-caption">{v.updatedBy?.name ?? v.updatedBy?.email ?? "—"}</div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (v) => (
        <StatusBadge label={v.status === "active" ? "Active" : "Archived"} tone={v.status === "active" ? "success" : "neutral"} />
      ),
    },
  ];

  const filtered = Boolean(search);

  return (
    <>
      <PageHeader
        title="Introductory Videos"
        breadcrumb={[{ label: "Fitness" }, { label: "Introductory Videos" }]}
        description="Onboarding lessons shown in the app's Introductory Videos, in lesson order. Only active videos with an uploaded MP4 appear in the app."
        actions={
          <Button variant="primary" icon={<Plus size={15} />} onClick={() => navigate(`${BASE}/new`)}>
            Add Video
          </Button>
        }
      />

      <FilterBar>
        <SearchInput
          value={query}
          onChange={(v) => { setQuery(v); resetPage(); }}
          placeholder="Search by title or subtitle..."
        />
        <Select
          value={status}
          aria-label="Status"
          onChange={(e) => { setStatus(e.target.value as IntroVideoStatus); resetPage(); }}
          options={[
            { label: "Active videos", value: "active" },
            { label: "Archived videos", value: "archived" },
          ]}
        />
        <Select
          value={sort}
          aria-label="Sort"
          onChange={(e) => { setSort(e.target.value); resetPage(); }}
          options={SORT_OPTIONS}
        />
      </FilterBar>

      <DataTable
        rowOffset={(page - 1) * pageSize}
        columns={columns}
        rows={rows}
        getRowId={(v) => v.id}
        loading={loading}
        error={error}
        onRetry={retry}
        onRowClick={(v) => navigate(`${BASE}/${v.id}/edit`)}
        emptyTitle={filtered ? "No videos match this search" : status === "archived" ? "No archived videos" : "No introductory videos yet"}
        emptyDescription={
          filtered
            ? "Try a different search term."
            : status === "archived"
              ? "Archived videos appear here and can be restored."
              : "Add the first lesson to show it in the app."
        }
        emptyAction={
          filtered || status === "archived" ? undefined : (
            <Button variant="primary" icon={<Plus size={15} />} onClick={() => navigate(`${BASE}/new`)}>
              Add Video
            </Button>
          )
        }
        rowActions={(v) => (
          <div style={{ display: "flex", gap: 4 }}>
            <IconButton icon={<Pencil size={15} />} label="Edit" size="sm" onClick={() => navigate(`${BASE}/${v.id}/edit`)} />
            {v.status === "active" ? (
              <IconButton icon={<Archive size={15} />} label="Archive" size="sm" variant="danger" onClick={() => setArchiveTarget(v)} />
            ) : (
              <IconButton icon={<RotateCcw size={15} />} label="Restore" size="sm" onClick={() => handleRestore(v)} />
            )}
          </div>
        )}
      />

      {!loading && !error && rows.length > 0 && (
        <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} />
      )}

      <VideoPlayerModal
        items={player?.items ?? []}
        index={player?.index ?? null}
        onIndexChange={(index) => setPlayer((p) => (p ? { ...p, index } : p))}
        onClose={closePlayer}
        resolveSource={introVideoSource}
        note={({ atStart, atEnd }) => {
          if (!player) return null;
          if (atEnd && player.laterPages) return "Last video on this page. Go to the next page of the list for more.";
          if (atStart && player.earlierPages) return "First video on this page. Earlier pages have more.";
          return null;
        }}
      />

      <ConfirmDialog
        open={!!archiveTarget}
        title="Archive video?"
        description={`"${archiveTarget?.title ?? ""}" will be removed from the app. Nothing is deleted - you can restore it from Archived videos.`}
        confirmLabel="Archive"
        onConfirm={handleArchive}
        onCancel={() => setArchiveTarget(null)}
        loading={busy}
      />
    </>
  );
}
