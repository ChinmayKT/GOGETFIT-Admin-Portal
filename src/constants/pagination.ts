/**
 * Rows per page for every paginated table in the portal. The backend serves
 * every paginated list 25 at a time and clamps larger requests, so asking for
 * more never returns more.
 */
export const PAGE_SIZE = 25;

/** The deepest page the server serves (MAX_PAGE in the backend's utils/pagination.js). */
export const MAX_FETCH_ALL_PAGES = 10_000;

/**
 * Every row of a paged list, walked PAGE_SIZE at a time - for Export and for
 * pickers that must offer every option. Stops when the server's total is
 * reached or a page comes back empty; never just because a page was shorter
 * than the size asked for (the server clamps). Throws rather than return a
 * partial list when the rows run past the deepest page the server serves.
 */
export async function fetchAllPages<T>(fetchPage: (page: number) => Promise<{ rows: T[]; total: number }>): Promise<T[]> {
  const rows: T[] = [];
  let total = 0;
  for (let page = 1; page <= MAX_FETCH_ALL_PAGES; page += 1) {
    const next = await fetchPage(page);
    rows.push(...next.rows);
    total = next.total;
    if (next.rows.length === 0 || rows.length >= total) return rows;
  }
  throw new Error(`Only ${rows.length} of ${total} rows could be loaded. Narrow the filters and try again.`);
}
