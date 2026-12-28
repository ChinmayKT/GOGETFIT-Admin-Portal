import { useMemo, useState } from "react";
import { PAGE_SIZE } from "../../constants/pagination";

/**
 * Search, sort and pagination over aggregate rows already computed in memory
 * (the Brand Ambassador Analytics ranking), PAGE_SIZE per page.
 */
export interface TableState<T> {
  rows: T[];
  total: number;
  page: number;
  setPage: (p: number) => void;
  query: string;
  setQuery: (q: string) => void;
  sortKey: string;
  sortDir: "asc" | "desc";
  toggleSort: (key: string) => void;
  pageSize: number;
}

export function useTableState<T>(all: T[], opts: { sortKey: string; sortDir?: "asc" | "desc"; pageSize?: number; search?: (row: T) => string }): TableState<T> {
  const pageSize = opts.pageSize ?? PAGE_SIZE;
  const [query, setQueryRaw] = useState("");
  const [sortKey, setSortKey] = useState(opts.sortKey);
  const [sortDir, setSortDir] = useState<"asc" | "desc">(opts.sortDir ?? "desc");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q && opts.search ? all.filter((r) => opts.search!(r).toLowerCase().includes(q)) : all;
    const sorted = [...list].sort((a, b) => {
      const av = (a as Record<string, unknown>)[sortKey];
      const bv = (b as Record<string, unknown>)[sortKey];
      const cmp = typeof av === "number" && typeof bv === "number" ? av - bv : String(av ?? "").localeCompare(String(bv ?? ""));
      return sortDir === "asc" ? cmp : -cmp;
    });
    return sorted;
    // opts.search is a stable inline function per call site; the rows and query drive this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, query, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);

  return {
    rows: filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    total: filtered.length,
    page: safePage,
    setPage,
    query,
    setQuery: (q) => {
      setQueryRaw(q);
      setPage(1);
    },
    sortKey,
    sortDir,
    toggleSort: (key) => {
      if (key === sortKey) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
      else {
        setSortKey(key);
        setSortDir("desc");
      }
      setPage(1);
    },
    pageSize,
  };
}

