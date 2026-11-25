import type { StatusTone } from "../../components/ui/StatusBadge";
import type { Talk, TalkMetadataStatus } from "../../types/talk";

/** 75 -> "1:15", 3725 -> "1:02:05"; null stays null. */
export function formatDuration(seconds: number | null | undefined): string | null {
  if (seconds == null || !Number.isFinite(seconds)) return null;
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** "12:34" / "1:02:05" / "754" -> seconds; "" -> null; anything else -> undefined (invalid). */
export function parseDuration(text: string): number | null | undefined {
  const t = text.trim();
  if (t === "") return null;
  if (!/^\d+(:\d{1,2}){0,2}$/.test(t)) return undefined;
  const parts = t.split(":").map(Number);
  if (parts.slice(1).some((p) => p > 59)) return undefined;
  const seconds = parts.reduce((total, p) => total * 60 + p, 0);
  return seconds > 0 ? seconds : undefined;
}

const BADGE: Record<Talk["status"], { label: string; tone: StatusTone }> = {
  published: { label: "Published", tone: "success" },
  draft: { label: "Draft", tone: "neutral" },
  unpublished: { label: "Unpublished", tone: "warning" },
  archived: { label: "Archived", tone: "neutral" },
};

export function statusBadge(t: Pick<Talk, "status">): { label: string; tone: StatusTone } {
  return BADGE[t.status];
}

const METADATA: Record<TalkMetadataStatus, { label: string; tone: StatusTone }> = {
  complete: { label: "From YouTube", tone: "success" },
  pending: { label: "Metadata pending", tone: "warning" },
  unavailable: { label: "Unavailable on YouTube", tone: "error" },
};

export function metadataBadge(status: TalkMetadataStatus): { label: string; tone: StatusTone } {
  return METADATA[status];
}
