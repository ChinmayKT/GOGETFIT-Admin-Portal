import { useMemo, useState } from "react";
import { Crown } from "lucide-react";
import { DataTable, type Column } from "../../components/data-display/DataTable";
import { Pagination } from "../../components/data-display/Pagination";
import { SearchInput } from "../../components/data-display/SearchInput";
import { Select } from "../../components/forms/Select";
import { Avatar } from "../../components/ui/Avatar";
import { resolveMediaUrl } from "../../api/media";
import { Button } from "../../components/ui/Button";
import type { AmbassadorAnalyticsRow } from "../../types/ambassadorAnalytics";
import { fmtNumber, fmtPct, pct } from "../shareAnalytics/analytics";
import { EmptyPanel, Panel, RankBars } from "../shareAnalytics/components";
import { useTableState } from "../shareAnalytics/useTableState";
import shareStyles from "../shareAnalytics/ShareAnalytics.module.css";
import { NOT_TRACKED, RANK_OPTIONS, ambassadorLabel, fmtINR, rankRows, type RankBy } from "./analytics";
import type { AmbCtx } from "./context";
import styles from "./AmbassadorAnalytics.module.css";

type Ranked = AmbassadorAnalyticsRow & { rank: number; label: string; clicks: number | null; shared: number | null; shareRate: number | null };

const METRIC: Record<RankBy, { format: (n: number) => string; unit: string }> = {
  enrollments: { format: fmtNumber, unit: "enrollments" },
  revenue: { format: fmtINR, unit: "revenue" },
  couponUses: { format: fmtNumber, unit: "coupon uses" },
};

export function RankingTab({ ctx }: { ctx: AmbCtx }) {
  const [rankBy, setRankBy] = useState<RankBy>("enrollments");
  const share = ctx.data.share;
  const ranked = useMemo<Ranked[]>(
    () =>
      rankRows(ctx.data.ambassadors, rankBy).map((r, i) => {
        const s = share.tracked ? share.byAmbassador?.[r.id] : undefined;
        return { ...r, rank: i + 1, label: ambassadorLabel(r), clicks: s?.clicks ?? null, shared: s?.shared ?? null, shareRate: s?.shared ? pct(r.uniqueCouponUsers, s.shared) : null };
      }),
    [ctx.data.ambassadors, rankBy, share],
  );
  const table = useTableState(ranked, { sortKey: "rank", sortDir: "asc", search: (r) => `${r.label} ${r.couponCode}` });
  const shareCell = (v: number | null, format: (n: number) => string = fmtNumber) => (v === null ? <span className={styles.notTracked}>{NOT_TRACKED}</span> : format(v));

  const columns: Column<Ranked>[] = [
    {
      key: "rank",
      header: "Rank",
      sortable: true,
      width: "64px",
      render: (r) => (
        <span className={shareStyles.rank}>
          {r.rank}
          {r.rank === 1 && r[rankBy] > 0 && <Crown size={14} className={styles.crown} aria-label="Top performer" />}
        </span>
      ),
    },
    {
      key: "label",
      header: "Ambassador Name",
      sortable: true,
      render: (r) => (
        <span className={shareStyles.cellMain}>
          <Avatar name={r.label} src={resolveMediaUrl(r.profilePicture) ?? undefined} size="xs" />
          <span style={r.rank <= 3 && r[rankBy] > 0 ? { color: "var(--ggf-orange)" } : undefined}>{r.label}</span>
        </span>
      ),
    },
    { key: "couponCode", header: "Coupon Code", sortable: true, render: (r) => <span className={styles.code}>{r.couponCode}</span> },
    { key: "clicks", header: "Share Clicks", align: "right", render: (r) => shareCell(r.clicks) },
    { key: "shared", header: "Successfully Shared", align: "right", render: (r) => shareCell(r.shared) },
    { key: "uniqueCouponUsers", header: "Unique Coupon Users", sortable: true, align: "right", render: (r) => fmtNumber(r.uniqueCouponUsers) },
    { key: "enrollments", header: "Enrollments", sortable: true, align: "right", render: (r) => fmtNumber(r.enrollments) },
    { key: "revenue", header: "Revenue", sortable: true, align: "right", render: (r) => fmtINR(r.revenue) },
    {
      key: "shareRate",
      header: "Share-to-Coupon Usage Rate",
      align: "right",
      render: (r) =>
        r.shareRate === null ? (
          shareCell(null)
        ) : (
          <span>
            {fmtPct(r.shareRate)}
            <span className={styles.sample}>n={fmtNumber(r.shared ?? 0)} shares</span>
          </span>
        ),
    },
  ];

  const m = METRIC[rankBy];
  const top10 = ranked.filter((r) => r[rankBy] > 0).slice(0, 10);

  return (
    <>
      <div className={shareStyles.fullRow}>
        <Panel
          title="Top Brand Ambassadors"
          subtitle={`Ranked by ${RANK_OPTIONS.find((o) => o.key === rankBy)!.label.toLowerCase()}. Rankings use counts, never a rate on its own.`}
          action={
            <div className={shareStyles.filterSelect}>
              <Select
                aria-label="Rank ambassadors by"
                value={rankBy}
                onChange={(e) => setRankBy(e.target.value as RankBy)}
                options={RANK_OPTIONS.filter((o) => o.key !== "shared" || share.tracked).map((o) => ({ value: o.key, label: o.label }))}
              />
            </div>
          }
        >
          <div className={shareStyles.toolbar}>
            <div className={shareStyles.toolbarSearch}>
              <SearchInput value={table.query} onChange={table.setQuery} placeholder="Search ambassadors or coupon codes" />
            </div>
            <span className={shareStyles.rangeNote}>{fmtNumber(table.total)} ambassadors</span>
          </div>
          <DataTable
            hideSerial
            columns={columns}
            rows={table.rows}
            getRowId={(r) => r.id}
            onRowClick={(r) => ctx.openAmbassador(r.id)}
            sortKey={table.sortKey}
            sortDir={table.sortDir}
            onSortChange={table.toggleSort}
            rowActions={(r) => (
              <Button size="sm" variant="ghost" onClick={() => ctx.openAmbassador(r.id)}>
                View Details
              </Button>
            )}
            emptyTitle={table.query ? "No ambassadors match your search" : "No ambassadors"}
            emptyDescription={table.query ? "Try another name or coupon code." : "No ambassadors match these filters."}
          />
          {table.total > table.pageSize && <Pagination page={table.page} pageSize={table.pageSize} total={table.total} onPageChange={table.setPage} showPageNumbers />}
        </Panel>
      </div>

      <div className={shareStyles.fullRow}>
        <Panel title="Top 10 by the selected ranking" subtitle={RANK_OPTIONS.find((o) => o.key === rankBy)!.label}>
          {top10.length === 0 ? (
            <EmptyPanel text="No coupon activity in this period." />
          ) : (
            <RankBars unit={m.unit} format={m.format} items={top10.map((r) => ({ id: r.id, label: `${r.label} · ${r.couponCode}`, value: r[rankBy], icon: <Avatar name={r.label} src={resolveMediaUrl(r.profilePicture) ?? undefined} size="xs" /> }))} onSelect={ctx.openAmbassador} />
          )}
        </Panel>
      </div>
    </>
  );
}
