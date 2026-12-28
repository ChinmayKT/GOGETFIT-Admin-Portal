import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Pencil, Trash2, GripVertical, Image as ImageIcon } from "lucide-react";
import { PageHeader } from "../../components/layout/PageHeader";
import { FilterBar } from "../../components/data-display/FilterBar";
import { SearchInput } from "../../components/data-display/SearchInput";
import { Select } from "../../components/forms/Select";
import { Toggle } from "../../components/forms/Toggle";
import { DataTable, type Column } from "../../components/data-display/DataTable";
import { Pagination } from "../../components/data-display/Pagination";
import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { ImageLightbox } from "../../components/ui/ImageLightbox";
import { useToast } from "../../components/feedback/ToastProvider";
import { usePagedQuery } from "../../hooks/usePagedQuery";
import { PAGE_SIZE } from "../../constants/pagination";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { ApiError } from "../../api/client";
import { resolveMediaUrl } from "../../api/media";
import { deleteBanner, listBanners, moveBanner, updateBanner } from "../../api/banners";
import { formatCalendarDay } from "../../utils/format";
import { BANNER_DESTINATIONS, type Banner } from "../../types/content";

const DESTINATION_LABEL = Object.fromEntries(BANNER_DESTINATIONS.map((d) => [d.value, d.label]));
/** A Talks banner with a video reads as the Specific Video choice. */
const destinationLabel = (b: Banner) => DESTINATION_LABEL[b.destination === "talks" && b.targetId ? "talkVideo" : b.destination] ?? b.destination;

/** The switch shows on/off; a badge only says why an active banner is not in the app today. */
function BannerStatus({ banner }: { banner: Banner }) {
  if (!banner.isActive || banner.isLive) return null;
  return <StatusBadge label={banner.imageUrl ? "Not in dates" : "No image"} tone="warning" />;
}

const HANDLE = {
  display: "inline-flex", alignItems: "center", justifyContent: "center", width: 24, height: 32, padding: 0,
  border: 0, borderRadius: 6, background: "transparent", color: "var(--text-secondary)", cursor: "grab", touchAction: "none",
} as const;

export function BannerListPage() {
  const navigate = useNavigate();
  const { show } = useToast();
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query, 300);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<Banner | null>(null);
  const [deleting, setDeleting] = useState(false);
  // Drag-and-drop: a row only becomes draggable while its grip is held, so
  // clicks on the row, Edit or Delete never start a drag.
  const [armed, setArmed] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const [saving, setSaving] = useState(false);
  // Switches flip at once; the flip lasts until the refresh it triggers lands
  // (base !== rows) or its save fails. Nothing is disabled meanwhile.
  const [flip, setFlip] = useState<{ base: Banner[]; to: Record<string, boolean> } | null>(null);
  const [viewing, setViewing] = useState<Banner | null>(null);
  const closeViewer = useCallback(() => setViewing(null), []);
  // The order shown right after a drop, until the reload it triggers lands
  // (base !== rows) or the save fails (cleared: the previous order is back).
  const [override, setOverride] = useState<{ base: Banner[]; rows: Banner[] } | null>(null);
  const pageSize = PAGE_SIZE;

  const params = useMemo(() => ({ search, status: status as "active" | "inactive" | "", page, pageSize }), [search, status, page, pageSize]);
  const { rows, total, loading, error, retry, refresh } = usePagedQuery(listBanners, params);
  // Moving only makes sense across the whole carousel, not inside a filtered view.
  const canMove = !search && !status;
  const shown = override?.base === rows ? override.rows : rows;
  const flips = flip?.base === rows ? flip.to : {};

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteBanner(deleteTarget.id);
      show("Banner deleted", "info");
      setDeleteTarget(null);
      if (rows.length === 1 && page > 1) setPage(page - 1);
      else retry();
    } catch (cause) {
      show(cause instanceof ApiError && cause.status === 404 ? "That banner was already deleted." : "Could not delete the banner. Please try again.", "error");
      setDeleteTarget(null);
      retry();
    } finally {
      setDeleting(false);
    }
  }

  const offset = (page - 1) * pageSize;

  async function setActive(banner: Banner, isActive: boolean) {
    const base = rows;
    setFlip((f) => ({ base, to: { ...(f?.base === base ? f.to : {}), [banner.id]: isActive } }));
    try {
      await updateBanner(banner.id, { isActive });
      show(`${banner.name} is now ${isActive ? "active" : "inactive"}`, "info");
      refresh();
    } catch {
      setFlip((f) => {
        if (f?.base !== base) return f;
        const to = { ...f.to };
        delete to[banner.id];
        return { base, to };
      });
      show("Could not change the status. Please try again.", "error");
    }
  }

  /** Moves the row at [from] to index [to] on this page (-1 / length: the neighbouring page). */
  async function reorder(from: number, to: number) {
    const banner = shown[from];
    if (!banner || to === from || saving || offset + to < 0 || offset + to >= total) return;
    if (to >= 0 && to < shown.length) {
      const next = shown.filter((b) => b !== banner);
      next.splice(to, 0, banner);
      setOverride({ base: rows, rows: next.map((b, i) => ({ ...b, displayOrder: offset + i + 1 })) });
    }
    setSaving(true);
    try {
      await moveBanner(banner.id, offset + to + 1);
      refresh();
    } catch {
      setOverride(null);
      show("Could not save the new order. The previous order is back.", "error");
    } finally {
      setSaving(false);
    }
  }
  const columns: Column<Banner>[] = [
    {
      key: "displayOrder",
      header: "Order",
      width: "88px",
      render: (b) => {
        const index = shown.indexOf(b);
        return (
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {canMove && (
              <button
                type="button"
                style={HANDLE}
                aria-label={`Reorder ${b.name}: drag, or use the arrow up and down keys`}
                disabled={saving}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={() => setArmed(index)}
                onPointerUp={() => setArmed(null)}
                onKeyDown={(e) => {
                  if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                  e.preventDefault();
                  void reorder(index, index + (e.key === "ArrowUp" ? -1 : 1));
                }}
              >
                <GripVertical size={16} aria-hidden />
              </button>
            )}
            <span>{b.displayOrder}</span>
          </div>
        );
      },
    },
    {
      key: "imageUrl",
      header: "Image",
      width: "96px",
      render: (b) => {
        const box = { width: 76, aspectRatio: "849 / 450", borderRadius: 6, overflow: "hidden", background: "var(--glass-fill-bright)", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, border: 0 } as const;
        if (!b.imageUrl) return <div style={box}><ImageIcon size={16} color="var(--text-muted)" aria-label="No image" /></div>;
        // A video plays muted in its cell; a click on the row opens the editor.
        if (b.mediaType === "video") {
          return (
            <div style={box}>
              <video src={resolveMediaUrl(b.imageUrl) ?? undefined} aria-label={`${b.name} video`} muted loop autoPlay playsInline style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </div>
          );
        }
        // The image opens full screen; the rest of the row opens the editor.
        return (
          <button type="button" style={{ ...box, cursor: "zoom-in" }} aria-label={`View ${b.name} full screen`}
            onClick={(e) => { e.stopPropagation(); setViewing(b); }}>
            <img src={resolveMediaUrl(b.imageUrl) ?? undefined} alt={b.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </button>
        );
      },
    },
    { key: "name", header: "Banner Name", render: (b) => <span style={{ fontWeight: 600 }}>{b.name}</span> },
    { key: "destination", header: "Destination", render: (b) => destinationLabel(b) },
    { key: "startDate", header: "Start Date", render: (b) => (b.isAlwaysVisible ? "Always visible" : formatCalendarDay(b.startDate)) },
    { key: "endDate", header: "End Date", render: (b) => (b.isAlwaysVisible ? "—" : formatCalendarDay(b.endDate)) },
    {
      key: "isActive",
      header: "Status",
      render: (b) => (
        // Its own cell click must not open the editor.
        <div style={{ display: "flex", alignItems: "center", gap: 8 }} onClick={(e) => e.stopPropagation()}>
          <Toggle checked={flips[b.id] ?? b.isActive} onChange={(v) => void setActive(b, v)} ariaLabel={`${b.name} active`} />
          {/* Until the refresh lands, a flipped banner's live state is unknown. */}
          {!(b.id in flips) && <BannerStatus banner={b} />}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Banner Management"
        breadcrumb={[{ label: "Content" }, { label: "Banner Management" }]}
        description="The Home page carousel in the app. Only active banners with an image, inside their dates, are shown - in this order. Drag a row by its handle to reorder."
        actions={
          <Button variant="primary" icon={<Plus size={15} />} onClick={() => navigate("/content/banners/new")}>
            Create Banner
          </Button>
        }
      />

      <FilterBar>
        <SearchInput value={query} onChange={(v) => { setQuery(v); setPage(1); }} placeholder="Search by banner name..." />
        <Select
          aria-label="Status"
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          options={[
            { label: "All statuses", value: "" },
            { label: "Active", value: "active" },
            { label: "Inactive", value: "inactive" },
          ]}
        />
      </FilterBar>

      <DataTable
        hideSerial
        columns={columns}
        rows={shown}
        getRowId={(b) => b.id}
        loading={loading}
        error={error}
        onRetry={retry}
        onRowClick={(b) => navigate(`/content/banners/${b.id}/edit`)}
        rowProps={(_b, index) => ({
          draggable: canMove && armed === index,
          onDragStart: (e) => {
            setDrag({ from: index, over: index });
            e.dataTransfer?.setData("text/plain", String(index));
          },
          onDragOver: (e) => {
            if (!drag) return;
            e.preventDefault();
            if (drag.over !== index) setDrag({ ...drag, over: index });
          },
          onDrop: (e) => {
            e.preventDefault();
            if (drag) void reorder(drag.from, index);
            setDrag(null);
            setArmed(null);
          },
          onDragEnd: () => {
            setDrag(null);
            setArmed(null);
          },
          // The dragged row fades; an orange line marks where it will land.
          style: drag?.from === index
            ? { opacity: 0.45 }
            : drag?.over === index
              ? { boxShadow: `inset 0 ${drag.from > index ? 3 : -3}px 0 var(--ggf-orange)` }
              : undefined,
        })}
        emptyTitle={search || status ? "No banners match" : "No banners yet"}
        emptyDescription={search || status ? "Try another name or status." : "Create the first banner for the app's Home carousel."}
        emptyAction={
          <Button variant="primary" icon={<Plus size={15} />} onClick={() => navigate("/content/banners/new")}>
            Create Banner
          </Button>
        }
        rowActions={(b) => (
          <div style={{ display: "flex", gap: 4 }}>
            <IconButton icon={<Pencil size={15} />} label={`Edit ${b.name}`} size="sm" onClick={() => navigate(`/content/banners/${b.id}/edit`)} />
            <IconButton icon={<Trash2 size={15} />} label={`Delete ${b.name}`} size="sm" variant="danger" onClick={() => setDeleteTarget(b)} />
          </div>
        )}
      />

      {!loading && !error && rows.length > 0 && (
        <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} />
      )}

      {/* Outside the table: a click in the portal must not bubble to the row. */}
      <ImageLightbox open={viewing !== null} src={resolveMediaUrl(viewing?.imageUrl) ?? ""} alt={viewing?.name ?? ""} onClose={closeViewer} />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete banner?"
        description={`"${deleteTarget?.name ?? ""}" and its image will be permanently removed and stop showing in the app.`}
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </>
  );
}
