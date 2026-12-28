import type { ShareContentType, ShareEvent } from "../../../types/shareAnalytics";
import { CONTENT_TYPE_SHORT, countBy, sharedOnly, splitByBucket, type Bucket } from "../analytics";
import type { TrendSeries } from "../components";
import { CONTENT_TYPE_COLOR, OTHERS_COLOR } from "../palette";

/**
 * Content types ranked by app selections: the top [max] get their own
 * series, the rest are summed as "Others".
 */
export function rankedTypes(events: ShareEvent[], max = 4): { lead: ShareContentType[]; rest: ShareContentType[] } {
  const by = countBy(sharedOnly(events), (e) => e.contentType);
  const ordered = [...by].sort((a, b) => b[1] - a[1]).map(([t]) => t);
  if (ordered.length <= max + 1) return { lead: ordered, rest: [] };
  return { lead: ordered.slice(0, max), rest: ordered.slice(max) };
}

/** App selections per bucket, one series per leading content type plus "Others". */
export function sharesByTypeSeries(events: ShareEvent[], list: Bucket[], ranking = rankedTypes(events)) {
  const series: TrendSeries[] = ranking.lead.map((t, i) => ({ key: t, label: CONTENT_TYPE_SHORT[t], color: CONTENT_TYPE_COLOR[t], area: i === 0 }));
  if (ranking.rest.length) series.push({ key: "others", label: "Others", color: OTHERS_COLOR });
  const restSet = new Set(ranking.rest);
  const data = splitByBucket(sharedOnly(events), list).map((bucket, i) => {
    const row: Record<string, string | number> = { label: list[i].label };
    for (const t of ranking.lead) row[t] = 0;
    if (ranking.rest.length) row.others = 0;
    for (const e of bucket) {
      if (restSet.has(e.contentType)) row.others = (row.others as number) + e.n;
      else if (e.contentType in row) row[e.contentType] = (row[e.contentType] as number) + e.n;
    }
    return row;
  });
  return { data, series };
}
