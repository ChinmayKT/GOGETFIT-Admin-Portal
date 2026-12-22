/**
 * CSV export of the tab on screen: the filters, the headline figures and the
 * tab's main table, all computed from the same events the screen shows.
 */
import {
  CONTENT_TYPE_LABEL,
  DATE_PRESETS,
  DESTINATIONS,
  PLATFORM_LABEL,
  USER_TYPE_LABEL,
  contentRows,
  countBy,
  fmtPct,
  funnel,
  groupBy,
  rangeLabel,
  destinationEvents,
  sharerSegments,
  typeRows,
  uniqueSharers,
  userRows,
} from "./analytics";
import { SHARE_TABS, type ShareCtx, type ShareTabKey } from "./context";

type Cell = string | number | null;

export function buildShareExport(tab: ShareTabKey, ctx: ShareCtx): { fileName: string; header: string[]; rows: Cell[][] } {
  const label = SHARE_TABS.find((t) => t.key === tab)!.label;
  const f = funnel(ctx.events);
  const rows: Cell[][] = [
    ["Data", "Recorded share taps"],
    ["Period", `${DATE_PRESETS.find((p) => p.key === ctx.filters.preset)?.label} (${rangeLabel(ctx.range)})`],
    ["Content type", ctx.filters.contentType === "all" ? "All content types" : CONTENT_TYPE_LABEL[ctx.filters.contentType]],
    ["Platform", ctx.filters.platform === "all" ? "All platforms" : PLATFORM_LABEL[ctx.filters.platform]],
    [],
    ["Metric", "Value"],
    ["Share clicks", f.clicks],
    ["Share sheet opened", f.opened],
    ["Share cancelled", f.cancelled],
    ["App selected (excl. Copy)", f.shared],
    ["Copied (iOS, not counted as app selected)", f.copied],
    ["Unique sharers", uniqueSharers(ctx.events)],
    ["Selection rate", fmtPct(f.completionRate)],
    [],
  ];

  if (tab === "overview" || tab === "trends") {
    rows.push(["Content type", "Share clicks", "Sheet opened", "Cancelled", "App selected", "Selection rate"]);
    for (const t of typeRows(ctx.events)) rows.push([t.label, t.clicks, t.opened, t.cancelled, t.shared, fmtPct(t.completionRate)]);
  } else if (tab === "content") {
    rows.push(["Content ID", "Title", "Type", "Share clicks", "Sheet opened", "Cancelled", "App selected", "Selection rate", "Unique sharers"]);
    for (const c of contentRows(ctx.events).sort((a, b) => b.shared - a.shared)) {
      rows.push([c.id, c.title, c.typeLabel, c.clicks, c.opened, c.cancelled, c.shared, fmtPct(c.completionRate), c.uniqueSharers]);
    }
  } else if (tab === "users") {
    const seg = sharerSegments(ctx.events, ctx.range);
    rows.push(["Repeat sharers", seg.repeat], ["First-time sharers", seg.firstTime], []);
    rows.push(["User ID", "Name", "User type", "Share clicks", "Sheet opened", "Cancelled", "App selected", "Selection rate", "Top content type (app selections)"]);
    for (const u of userRows(ctx.events).sort((a, b) => b.shared - a.shared)) {
      rows.push([u.id, u.name, u.typeLabel, u.clicks, u.opened, u.cancelled, u.shared, fmtPct(u.completionRate), u.topContentType ? CONTENT_TYPE_LABEL[u.topContentType] : ""]);
    }
  } else if (tab === "destinations") {
    rows.push(["Content type", ...DESTINATIONS.map((d) => d.label), "Total destination selections"]);
    for (const [type, list] of groupBy(destinationEvents(ctx.events), (e) => e.contentType)) {
      const c = countBy(list, (e) => e.destination);
      rows.push([CONTENT_TYPE_LABEL[type], ...DESTINATIONS.map((d) => c.get(d.key) ?? 0), list.length]);
    }
  } else {
    rows.push(["User type", "Share clicks", "Sheet opened", "Cancelled", "App selected", "Selection rate", "Unique sharers"]);
    for (const [type, list] of groupBy(ctx.events, (e) => e.userType)) {
      const t = funnel(list);
      rows.push([USER_TYPE_LABEL[type], t.clicks, t.opened, t.cancelled, t.shared, fmtPct(t.completionRate), uniqueSharers(list)]);
    }
  }

  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return { fileName: `share-analytics-${slug}-${ctx.filters.preset}.csv`, header: ["GoGetFit Share Analytics", label], rows };
}
