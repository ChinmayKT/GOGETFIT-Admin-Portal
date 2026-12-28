import { useMemo, useState } from "react";
import type { ShareActivityKey, ShareContentRow, ShareFunnel, ShareQuery, ShareUserRow } from "../../types/shareAnalytics";
import { DataTable, type Column } from "../../components/data-display/DataTable";
import { Pagination } from "../../components/data-display/Pagination";
import { SearchInput } from "../../components/data-display/SearchInput";
import { Avatar } from "../../components/ui/Avatar";
import { PAGE_SIZE } from "../../constants/pagination";
import { usePagedQuery } from "../../hooks/usePagedQuery";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { listShareContents, listShareUsers, type ShareRankingParams } from "../../api/shareAnalytics";
import { picture } from "./dataset";
import { CONTENT_TYPE_SHORT, fmtNumber, fmtPct } from "./analytics";
import { TypeTag } from "./components";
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

/**
 * A ranking served 25 per page: search, sort and filters go to the server
 * (over every row, not just this page), and any change starts again at page 1.
 */
function useRanking<T>(fetcher: (p: ShareRankingParams) => Promise<{ rows: T[]; total: number }>, query: ShareQuery, defaultDir: "asc" | "desc", activity?: ShareActivityKey) {
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState("shared");
  const [sortDir, setSortDir] = useState(defaultDir);
  const [page, setPage] = useState(1);
  const debounced = useDebouncedValue(search.trim());
  // A new period, filter or search starts at page 1.
  const scope = JSON.stringify([query, activity, debounced]);
  const [forScope, setForScope] = useState(scope);
  if (forScope !== scope) {
    setForScope(scope);
    setPage(1);
  }
  const params = useMemo<ShareRankingParams>(
    () => ({ ...query, activity, search: debounced || undefined, sort: sortKey, dir: sortDir, page: forScope === scope ? page : 1 }),
    [query, activity, debounced, sortKey, sortDir, page, forScope, scope],
  );
  const result = usePagedQuery(fetcher, params as unknown as Record<string, unknown> & ShareRankingParams);
  return {
    ...result,
    page: params.page,
    setPage,
    search,
    setSearch,
    sortKey,
    sortDir,
    toggleSort: (key: string) => {
      if (key === sortKey) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
      else {
        setSortKey(key);
        setSortDir("desc");
      }
      setPage(1);
    },
  };
}

interface ContentTableProps {
  query: ShareQuery;
  onOpen: (id: string) => void;
  sortDir?: "asc" | "desc";
  label: string;
}

export function ContentTable({ query, onOpen, sortDir = "desc", label }: ContentTableProps) {
  const table = useRanking(listShareContents, query, sortDir);
  const columns: Column<ShareContentRow>[] = [
    { key: "rank", header: "#", width: "48px", render: (r) => <span className={styles.rank}>{r.rank}</span> },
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
    num<ShareContentRow>("clicks", "Share Clicks"),
    num<ShareContentRow>("opened", "Sheet Opened"),
    num<ShareContentRow>("cancelled", "Cancelled"),
    num<ShareContentRow>("shared", "App Selected"),
    completion<ShareContentRow>(),
  ];
  return (
    <div>
      <div className={styles.toolbar}>
        <div className={styles.toolbarSearch}>
          <SearchInput value={table.search} onChange={table.setSearch} placeholder={`Search ${label.toLowerCase()}`} />
        </div>
        <span className={styles.rangeNote}>{fmtNumber(table.total)} items · click a row for details</span>
      </div>
      <DataTable
        hideSerial
        columns={columns}
        rows={table.rows}
        loading={table.loading}
        error={table.error}
        onRetry={table.retry}
        getRowId={(r) => r.id}
        onRowClick={(r) => onOpen(r.id)}
        sortKey={table.sortKey}
        sortDir={table.sortDir}
        onSortChange={table.toggleSort}
        emptyTitle={table.search ? "No content matches your search" : "No shared content"}
        emptyDescription={table.search ? "Try another title or content type." : "No share activity matches these filters."}
      />
      {table.total > PAGE_SIZE && <Pagination page={table.page} pageSize={PAGE_SIZE} total={table.total} onPageChange={table.setPage} showPageNumbers />}
    </div>
  );
}

interface UserTableProps {
  query: ShareQuery;
  onOpen: (id: string) => void;
  label: string;
  /** Only members at this activity level (app selections 10+ / 3-9 / 1-2). */
  activity?: ShareActivityKey;
}

export function UserTable({ query, onOpen, label, activity }: UserTableProps) {
  const table = useRanking(listShareUsers, query, "desc", activity);
  const columns: Column<ShareUserRow>[] = [
    { key: "rank", header: "#", width: "48px", render: (r) => <span className={styles.rank}>{r.rank}</span> },
    {
      key: "name",
      header: "User",
      sortable: true,
      render: (r) => (
        <span className={styles.cellMain}>
          <Avatar name={r.name} src={picture(r.profilePicture)} size="xs" />
          {r.name}
        </span>
      ),
    },
    { key: "typeLabel", header: "Type", sortable: true, render: (r) => <TypeTag label={r.typeLabel} color={USER_TYPE_COLOR[r.type]} /> },
    num<ShareUserRow>("shared", "App Selected"),
    num<ShareUserRow>("clicks", "Share Clicks"),
    num<ShareUserRow>("opened", "Sheet Opened"),
    num<ShareUserRow>("cancelled", "Cancelled"),
    completion<ShareUserRow>(),
  ];
  return (
    <div>
      <div className={styles.toolbar}>
        <div className={styles.toolbarSearch}>
          <SearchInput value={table.search} onChange={table.setSearch} placeholder={`Search ${label.toLowerCase()}`} />
        </div>
        <span className={styles.rangeNote}>{fmtNumber(table.total)} members · click a row for details</span>
      </div>
      <DataTable
        hideSerial
        columns={columns}
        rows={table.rows}
        loading={table.loading}
        error={table.error}
        onRetry={table.retry}
        getRowId={(r) => r.id}
        onRowClick={(r) => onOpen(r.id)}
        sortKey={table.sortKey}
        sortDir={table.sortDir}
        onSortChange={table.toggleSort}
        emptyTitle={table.search ? "No members match your search" : "No sharers"}
        emptyDescription={table.search ? "Try another name." : "No share activity matches these filters."}
      />
      {table.total > PAGE_SIZE && <Pagination page={table.page} pageSize={PAGE_SIZE} total={table.total} onPageChange={table.setPage} showPageNumbers />}
    </div>
  );
}
