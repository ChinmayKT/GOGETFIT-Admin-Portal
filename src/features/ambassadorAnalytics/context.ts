import type { AmbassadorAnalytics, AmbassadorFilters } from "../../types/ambassadorAnalytics";
import type { DayRange, Granularity } from "./analytics";

export const AMBASSADOR_TABS = [
  { key: "overview", label: "Overview" },
  { key: "ambassadors", label: "Top Brand Ambassadors" },
  { key: "plans", label: "Plans & Status" },
] as const;

export type AmbassadorTabKey = (typeof AMBASSADOR_TABS)[number]["key"];

/** What every section receives: the period's analytics and the previous period's. */
export interface AmbCtx {
  filters: AmbassadorFilters;
  range: DayRange;
  prevRange: DayRange;
  data: AmbassadorAnalytics;
  /** Null while the comparison period is still loading or failed. */
  prev: AmbassadorAnalytics | null;
  comparison: string;
  granularity: Granularity;
  openAmbassador: (id: string) => void;
  goTo: (tab: AmbassadorTabKey) => void;
}
