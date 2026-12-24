export type ArticleStatus = "Draft" | "Published" | "Scheduled";

export interface ArticleMedia {
  id: string;
  url: string;
  fileName: string;
}

export interface Article {
  id: string;
  title: string;
  description: string;
  content: string; // Markdown source, rendered via ArticleRichTextEditor's renderMarkdown()
  author: string;
  status: ArticleStatus;
  scheduledAt: string | null;
  media: ArticleMedia[];
  updatedAt: string;
  createdAt: string;
}

/** Where a tapped Home banner takes the member - the backend's fixed list. */
export type BannerDestination = "coachList" | "coachProfile" | "results" | "talks" | "g21d" | "g12c" | "store" | "none";

/**
 * What the admin picks. "talkVideo" is the "talks" destination with a video
 * (targetId) - the server has one Talks destination; the video is optional.
 */
export type BannerDestinationChoice = BannerDestination | "talkVideo";

export const BANNER_DESTINATIONS: { value: BannerDestinationChoice; label: string }[] = [
  { value: "coachList", label: "Coach List" },
  { value: "coachProfile", label: "Coach Profile" },
  { value: "results", label: "Results Screen" },
  { value: "talks", label: "GOGETFIT Talks – Screen" },
  { value: "talkVideo", label: "GOGETFIT Talks – Specific Video" },
  { value: "g21d", label: "G21D Screen" },
  { value: "g12c", label: "G12C Screen" },
  { value: "store", label: "Store Screen" },
  { value: "none", label: "None" },
];

/** Destinations that open one record, and what the admin picks for it (stored as targetId). */
export const BANNER_DESTINATION_TARGET: Partial<Record<BannerDestinationChoice, "Coach" | "Talk">> = { coachProfile: "Coach", talkVideo: "Talk" };

/** A Home carousel banner as /api/admin/banners returns it. Dates are calendar days (yyyy-mm-dd), both inclusive. */
export type BannerMediaType = "image" | "gif" | "video";

export const BANNER_MEDIA_TYPES: { value: BannerMediaType; label: string }[] = [
  { value: "image", label: "Image" },
  { value: "gif", label: "GIF" },
  { value: "video", label: "Video" },
];

export interface Banner {
  id: string;
  /** Admin-only reference; the app shows just the image. */
  name: string;
  /** The banner's media - image, GIF or video (see mediaType). */
  imageUrl: string | null;
  /** "image" for every banner saved before GIF and video. */
  mediaType: BannerMediaType;
  /** A video's length; null otherwise. */
  mediaDurationSeconds: number | null;
  isActive: boolean;
  /** Shown whenever it is active - no dates. False = a date range (also every banner saved before this existed). */
  isAlwaysVisible: boolean;
  /** Showing in the app right now: enabled, has an image, and always visible or today is inside its days. */
  isLive: boolean;
  /** Null for an always-visible banner. */
  startDate: string | null;
  endDate: string | null;
  displayOrder: number;
  destination: BannerDestination;
  /** The coach (Coach Profile) or the video (GOGETFIT Talks - Specific Video); null otherwise. */
  targetId: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export type BannerInput = Pick<Banner, "name" | "isActive" | "isAlwaysVisible" | "startDate" | "endDate" | "displayOrder" | "destination" | "targetId">;

export type MediaCategory = "Images" | "Videos" | "Documents";

export type MediaModule =
  | "Articles"
  | "Banners"
  | "Coaches"
  | "Workouts"
  | "Food"
  | "Challenges"
  | "Transformations"
  | "Products";

export interface MediaAsset {
  id: string;
  fileName: string;
  category: MediaCategory;
  module: MediaModule;
  url: string | null;
  sizeLabel: string;
  dimensions: string | null;
  durationLabel: string | null;
  usageCount: number;
  uploadedBy: string;
  uploadedAt: string;
}
