import { useEffect, useRef, useState } from "react";
import { PlayCircle } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { SearchInput } from "../../components/data-display/SearchInput";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { resolveMediaUrl } from "../../api/media";
import { getTalk, listTalks } from "../../api/talks";
import type { Talk } from "../../types/talk";

interface Props {
  /** The chosen talk's id, or "" when none is chosen yet. */
  value: string;
  onChange: (talkId: string) => void;
  error?: string;
}

/**
 * Picks one existing GOGETFIT Talks video for a banner: published talks with
 * their thumbnail and title, searchable on the server. A saved choice that is
 * no longer in the list (unpublished since, or past the first page) stays
 * shown at the top, so editing a banner never silently drops its video.
 */
export function BannerTalkPicker({ value, onChange, error }: Props) {
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query, 300);
  const [talks, setTalks] = useState<Talk[] | null>(null);
  const [current, setCurrent] = useState<Talk | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [missing, setMissing] = useState<string | null>(null);
  // Pages of 25 from the server: page 1 on every search, then "Load more".
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const generation = useRef(0); // bumped per search: an older "Load more" answer is dropped

  useEffect(() => {
    let cancelled = false;
    generation.current += 1;
    setLoadError(false);
    setMoreFailed(false);
    setPage(1);
    listTalks({ status: "published", search, page: 1 })
      .then((r) => { if (!cancelled) { setTalks(r.rows); setTotal(r.total); } })
      .catch(() => { if (!cancelled) setLoadError(true); });
    return () => { cancelled = true; };
  }, [search]);

  const loadMore = () => {
    const gen = generation.current;
    setLoadingMore(true);
    setMoreFailed(false);
    listTalks({ status: "published", search, page: page + 1 })
      .then((r) => {
        if (gen !== generation.current) return;
        setTalks((prev) => {
          const seen = new Set((prev ?? []).map((t) => t.id));
          return [...(prev ?? []), ...r.rows.filter((t) => !seen.has(t.id))];
        });
        setTotal(r.total);
        setPage(page + 1);
      })
      .catch(() => { if (gen === generation.current) setMoreFailed(true); })
      .finally(() => setLoadingMore(false));
  };

  // The saved video, fetched once if the list does not include it.
  const listed = talks?.some((t) => t.id === value) ?? true;
  useEffect(() => {
    if (!value || listed || current?.id === value || missing === value) return;
    let cancelled = false;
    getTalk(value)
      .then((t) => { if (!cancelled) setCurrent(t); })
      .catch(() => { if (!cancelled) setMissing(value); });
    return () => { cancelled = true; };
  }, [value, listed, current]);

  const pinned = !value || listed ? [] : current?.id === value ? [current] : missing === value ? [null] : [];
  const rows = [...pinned, ...(talks ?? [])];

  return (
    <div>
      <SearchInput value={query} onChange={setQuery} placeholder="Search talks by title..." />
      <div
        role="radiogroup"
        aria-label="Talks video"
        style={{
          marginTop: 10,
          maxHeight: 320,
          overflowY: "auto",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
          gap: 10,
          border: `1px solid ${error ? "var(--status-error, #e5484d)" : "var(--glass-border)"}`,
          borderRadius: "var(--radius-lg)",
          padding: 10,
        }}
      >
        {loadError && <p className="text-caption">Could not load the talks. Try again later.</p>}
        {!loadError && talks === null && <p className="text-caption">Loading talks...</p>}
        {!loadError && talks !== null && rows.length === 0 && (
          <p className="text-caption">{search ? "No published talk matches." : "No published talks yet."}</p>
        )}
        {rows.map((t, i) => {
          if (!t) {
            return (
              <p key="missing" role="radio" aria-checked className="text-caption">
                The saved video is no longer available. Choose another.
              </p>
            );
          }
          const selected = t.id === value;
          const thumb = resolveMediaUrl(t.thumbnailUrl);
          const unavailable = t.status !== "published";
          return (
            <button
              key={`${t.id}-${i}`}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={t.title || t.youtubeVideoId}
              onClick={() => onChange(t.id)}
              style={{
                textAlign: "left",
                padding: 6,
                borderRadius: 10,
                cursor: "pointer",
                background: selected ? "rgba(255,106,0,0.14)" : "transparent",
                border: `1px solid ${selected ? "var(--brand-orange, #ff6a00)" : "var(--glass-border)"}`,
                color: "inherit",
              }}
            >
              <div style={{ aspectRatio: "16 / 9", borderRadius: 6, overflow: "hidden", background: "#141414", display: "flex", alignItems: "center", justifyContent: "center" }}>
                {thumb
                  ? <img src={thumb} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  : <PlayCircle size={22} color="var(--text-muted)" />}
              </div>
              <p style={{ marginTop: 6, fontSize: 13, fontWeight: 600, lineHeight: 1.3 }}>{t.title || t.youtubeVideoId}</p>
              {unavailable && <p className="text-caption">Not published - the app cannot open it.</p>}
            </button>
          );
        })}
      </div>
      {talks !== null && !loadError && talks.length < total && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6 }}>
          <p className="text-caption">{moreFailed ? "Could not load more talks." : `Showing ${talks.length} of ${total}`}</p>
          <Button type="button" size="sm" loading={loadingMore} onClick={loadMore}>{moreFailed ? "Retry" : "Load more"}</Button>
        </div>
      )}
      {error && <p role="alert" className="text-caption" style={{ color: "var(--status-error, #e5484d)", marginTop: 4 }}>{error}</p>}
    </div>
  );
}
