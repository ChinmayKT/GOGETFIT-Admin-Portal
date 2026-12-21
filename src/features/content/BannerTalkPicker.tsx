import { useEffect, useState } from "react";
import { PlayCircle } from "lucide-react";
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

  useEffect(() => {
    let cancelled = false;
    setLoadError(false);
    listTalks({ status: "published", search, pageSize: 50 })
      .then((r) => { if (!cancelled) setTalks(r.rows); })
      .catch(() => { if (!cancelled) setLoadError(true); });
    return () => { cancelled = true; };
  }, [search]);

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
      {error && <p role="alert" className="text-caption" style={{ color: "var(--status-error, #e5484d)", marginTop: 4 }}>{error}</p>}
    </div>
  );
}
