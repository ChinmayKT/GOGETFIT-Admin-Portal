import type { DayRange, ShareEvent, ShareFilters } from "../../types/shareAnalytics";
import type { Granularity } from "./analytics";

export const SHARE_TABS = [
  { key: "overview", label: "Overview" },
  { key: "content", label: "Content Performance" },
  { key: "users", label: "User Insights" },
  { key: "destinations", label: "Destination Insights" },
  { key: "trends", label: "Trends" },
  { key: "userTypes", label: "User Type Insights" },
] as const;

export type ShareTabKey = (typeof SHARE_TABS)[number]["key"];

/** What every tab receives: the filtered events for the period and the one before, and navigation. */
export interface ShareCtx {
  filters: ShareFilters;
  range: DayRange;
  prevRange: DayRange;
  /** Share taps in the selected period, after the content type and platform filters. */
  events: ShareEvent[];
  /** The same filters over the previous period of equal length. */
  prevEvents: ShareEvent[];
  /** "vs previous 30 days". */
  comparison: string;
  /** Chart bucket size that suits the period. */
  granularity: Granularity;
  /** A sub-view asked for by a "View All" link (e.g. "top"). */
  sub: string | null;
  openContent: (id: string) => void;
  openUser: (id: string) => void;
  goTo: (tab: ShareTabKey, sub?: string) => void;
}
