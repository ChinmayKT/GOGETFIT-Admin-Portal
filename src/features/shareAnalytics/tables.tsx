import { useMemo } from "react";
import type { ShareFunnel } from "../../types/shareAnalytics";
import { DataTable, type Column } from "../../components/data-display/DataTable";
import { Pagination } from "../../components/data-display/Pagination";
import { SearchInput } from "../../components/data-display/SearchInput";
import { Avatar } from "../../components/ui/Avatar";
import { userPicture } from "./dataset";
import { CONTENT_TYPE_SHORT, fmtNumber, fmtPct, rankByShares, type ContentRow, type UserRow } from "./analytics";
import { TypeTag } from "./components";
import { useTableState } from "./useTableState";
import { ContentTypeIcon } from "./meta";
import { CONTENT_TYPE_COLOR, USER_TYPE_COLOR } from "./palette";
import styles from "./ShareAnalytics.module.css";


function num<T extends ShareFunnel>(key: "clicks" | "opened" | "cancelled" | "shared", header: string): Column<T> {
  return {
    key,
    header,
    sortable: true,
    align: "right",
    render: (r) => (key === "shared" ? <span className={styles.appSelected}>{fmtNumber(r[key])}</span> : fmtNumber(r[key])),
  };
}

function completion<T extends ShareFunnel>(): Column<T> {
  return { key: "completionRate", header: "Selection Rate", sortable: true, align: "right", render: (r) => <span className={styles.appSelected}>{fmtPct(r.completionRate)}</span> };
}

interface ContentTableProps {
  rows: ContentRow[];
  onOpen: (id: string) => void;
  sortDir?: "asc" | "desc";
  label: string;
}

export function ContentTable({ rows, onOpen, sortDir = "desc", label }: ContentTableProps) {
  const ranks = useMemo(() => rankByShares(rows), [rows]);
  // Rows in rank order, so ties keep their rank order under the (stable) column sort.
  const ranked = useMemo(() => [...rows].sort((a, b) => ranks.get(a.id)! - ranks.get(b.id)!), [rows, ranks]);
  const table = useTableState(ranked, { sortKey: "shared", sortDir, search: (r) => `${r.title} ${r.typeLabel} ${r.id}` });
  const columns: Column<ContentRow>[] = [
    { key: "rank", header: "#", width: "48px", render: (r) => <span className={styles.rank}>{ranks.get(r.id)}</span> },
    {
      key: "title",
      header: "Content",
      sortable: true,
      render: (r) => (
        <span className={styles.cellMain}>
          <span className={styles.thumb}>
            <ContentTypeIcon type={r.type} />
          </span>
          <span className={styles.cellTitle}>{r.title}</span>
        </span>
      ),
    },
    { key: "typeLabel", header: "Type", sortable: true, render: (r) => <TypeTag label={CONTENT_TYPE_SHORT[r.type]} color={CONTENT_TYPE_COLOR[r.type]} /> },
    num<ContentRow>("clicks", "Share Clicks"),
    num<ContentRow>("opened", "Sheet Opened"),
    num<ContentRow>("cancelled", "Cancelled"),
    num<ContentRow>("shared", "App Selected"),
    completion<ContentRow>(),
  ];
  return (
    <div>
      <div className={styles.toolbar}>
        <div className={styles.toolbarSearch}>
          <SearchInput value={table.query} onChange={table.setQuery} placeholder={`Search ${label.toLowerCase()}`} />
        </div>
        <span className={styles.rangeNote}>{fmtNumber(table.total)} items · click a row for details</span>
      </div>
      <DataTable
        hideSerial
        columns={columns}
        rows={table.rows}
        getRowId={(r) => r.id}
        onRowClick={(r) => onOpen(r.id)}
        sortKey={table.sortKey}
        sortDir={table.sortDir}
        onSortChange={table.toggleSort}
        emptyTitle={table.query ? "No content matches your search" : "No shared content"}
        emptyDescription={table.query ? "Try another title or content type." : "No share activity matches these filters."}
      />
      {table.total > table.pageSize && <Pagination page={table.page} pageSize={table.pageSize} total={table.total} onPageChange={table.setPage} showPageNumbers />}
    </div>
  );
}

interface UserTableProps {
  rows: UserRow[];
  onOpen: (id: string) => void;
  label: string;
}

export function UserTable({ rows, onOpen, label }: UserTableProps) {
  const ranks = useMemo(() => rankByShares(rows), [rows]);
  const ranked = useMemo(() => [...rows].sort((a, b) => ranks.get(a.id)! - ranks.get(b.id)!), [rows, ranks]);
  const table = useTableState(ranked, { sortKey: "shared", search: (r) => `${r.name} ${r.id} ${r.typeLabel}` });
  const columns: Column<UserRow>[] = [
    { key: "rank", header: "#", width: "48px", render: (r) => <span className={styles.rank}>{ranks.get(r.id)}</span> },
    {
      key: "name",
      header: "User",
      sortable: true,
      render: (r) => (
        <span className={styles.cellMain}>
          <Avatar name={r.name} src={userPicture(r.id)} size="xs" />
          {r.name}
        </span>
      ),
    },
    { key: "typeLabel", header: "Type", sortable: true, render: (r) => <TypeTag label={r.typeLabel} color={USER_TYPE_COLOR[r.type]} /> },
    num<UserRow>("shared", "App Selected"),
    num<UserRow>("clicks", "Share Clicks"),
    num<UserRow>("opened", "Sheet Opened"),
    num<UserRow>("cancelled", "Cancelled"),
    completion<UserRow>(),
  ];
  return (
    <div>
      <div className={styles.toolbar}>
        <div className={styles.toolbarSearch}>
          <SearchInput value={table.query} onChange={table.setQuery} placeholder={`Search ${label.toLowerCase()}`} />
        </div>
        <span className={styles.rangeNote}>{fmtNumber(table.total)} members · click a row for details</span>
      </div>
      <DataTable
        hideSerial
        columns={columns}
        rows={table.rows}
        getRowId={(r) => r.id}
        onRowClick={(r) => onOpen(r.id)}
        sortKey={table.sortKey}
        sortDir={table.sortDir}
        onSortChange={table.toggleSort}
        emptyTitle={table.query ? "No members match your search" : "No sharers"}
        emptyDescription={table.query ? "Try another name." : "No share activity matches these filters."}
      />
      {table.total > table.pageSize && <Pagination page={table.page} pageSize={table.pageSize} total={table.total} onPageChange={table.setPage} showPageNumbers />}
    </div>
  );
}
