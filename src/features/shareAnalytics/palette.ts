import {
  Layers, SquarePlay, ChartColumn, ImagePlay, Users, Megaphone, Calculator,
  MessageCircle, Camera, ThumbsUp, Copy, Ellipsis, type LucideIcon,
} from "lucide-react";
import type { ShareContentType, ShareDestination, SharePlatform, ShareUserType } from "../../types/shareAnalytics";

/**
 * Series colours. Orange leads (the portal's one accent); the categorical
 * steps come from the chart palette in styles/tokens.css, for charts that
 * must tell several series apart.
 */
export const CONTENT_TYPE_COLOR: Record<ShareContentType, string> = {
  feed: "#ff6a00",
  talks: "#9085e9",
  bodyReport: "#3987e5",
  visualStats: "#4cc38a",
  ambassador: "#e5a83b",
  coachCard: "#d55181",
  calculator: "#199e70",
};
export const OTHERS_COLOR = "#8f897e";

export const CONTENT_TYPE_ICON: Record<ShareContentType, LucideIcon> = {
  feed: Layers,
  talks: SquarePlay,
  bodyReport: ChartColumn,
  visualStats: ImagePlay,
  ambassador: Users,
  coachCard: Megaphone,
  calculator: Calculator,
};

export const DESTINATION_COLOR: Record<ShareDestination, string> = {
  whatsapp: "#4cc38a",
  instagram: "#d55181",
  facebook: "#3987e5",
  copy: "#c98500",
  other: "#8f897e",
};

/** Generic glyphs: the portal does not carry third-party logos. */
export const DESTINATION_ICON: Record<ShareDestination, LucideIcon> = {
  whatsapp: MessageCircle,
  instagram: Camera,
  facebook: ThumbsUp,
  copy: Copy,
  other: Ellipsis,
};

export const PLATFORM_COLOR: Record<SharePlatform, string> = { android: "#ff6a00", ios: "#b8b0a4" };
export const USER_TYPE_COLOR: Record<ShareUserType, string> = { client: "#ff6a00", user: "#b8b0a4" };

/** Funnel series, in the order the Overview trend draws them. */
export const FUNNEL_COLOR = { clicks: "#ff6a00", opened: "#ffffff", cancelled: "#6f6a62", shared: "#b8b0a4" };
