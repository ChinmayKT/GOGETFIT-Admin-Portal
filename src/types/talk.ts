/** TALKS - GOGETFIT's curated YouTube videos, as /api/admin/talks returns them. */

export type TalkStatus = "draft" | "published" | "unpublished" | "archived";
export type TalkFilter = "all" | TalkStatus | "attention";

/** complete: fetched from YouTube oEmbed; pending: not fetched / failed; unavailable: private or removed. */
export type TalkMetadataStatus = "complete" | "pending" | "unavailable";

export interface TalkAdminRef {
  id: string;
  name: string | null;
  email: string | null;
}

export interface Talk {
  id: string;
  youtubeVideoId: string;
  youtubeUrl: string;
  title: string;
  titleEdited: boolean;
  description: string;
  /** The card's thumbnail: the admin's own when set, else YouTube's. */
  thumbnailUrl: string | null;
  youtubeThumbnailUrl: string | null;
  customThumbnail: { url: string } | null;
  channelName: string | null;
  channelUrl: string | null;
  durationSeconds: number | null;
  publishedAt: string | null;
  viewCount: number | null;
  isFeatured: boolean;
  displayOrder: number;
  status: TalkStatus;
  listedAt: string | null;
  archivedAt: string | null;
  metadataStatus: TalkMetadataStatus;
  metadataError: string | null;
  metadataFetchedAt: string | null;
  metadataStale: boolean;
  counts: { hifi: number; saves: number; opens: number; shares: number };
  createdBy: TalkAdminRef | null;
  updatedBy: TalkAdminRef | null;
  createdAt: string;
  updatedAt: string;
}

export interface TalkPreview {
  youtubeVideoId: string;
  youtubeUrl: string;
  metadataStatus: TalkMetadataStatus;
  metadata: {
    title: string;
    channelName: string | null;
    channelUrl: string | null;
    thumbnailUrl: string | null;
    thumbnailWidth: number | null;
    thumbnailHeight: number | null;
  } | null;
  error: string | null;
  existing: { id: string; title: string; status: TalkStatus } | null;
}

/** What the form sends; the server fetches the rest from YouTube. */
export interface TalkInput {
  youtubeUrl?: string;
  title?: string;
  description?: string;
  channelName?: string;
  isFeatured?: boolean;
  displayOrder?: number;
  durationSeconds?: number | null;
  publishedAt?: string | null;
  status?: "draft" | "published";
}

export interface TalksStats {
  total: number;
  published: number;
  draft: number;
  unpublished: number;
  archived: number;
  attention: number;
  hifi: number;
  saves: number;
  opens: number;
  shares: number;
}

export const TALK_LIMITS = { title: 200, description: 5000, channelName: 120, maxDisplayOrder: 9999 };

/** The YouTube link forms the server accepts (it validates; this is only for instant feedback). */
export const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
export function youtubeVideoIdOf(input: string): string | null {
  let url: URL;
  try {
    const raw = input.trim();
    url = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | null = null;
  if (host === "youtu.be" || host === "www.youtu.be") id = parts[0] ?? null;
  else if (["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"].includes(host)) {
    if (parts[0] === "watch") id = url.searchParams.get("v");
    else if (["shorts", "embed", "live", "v"].includes(parts[0] ?? "")) id = parts[1] ?? null;
  }
  return id && YOUTUBE_ID_PATTERN.test(id) ? id : null;
}
