import { IconButton } from "../ui/IconButton";
import styles from "./Pagination.module.css";

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  /** Numbered page buttons between prev/next (first, last and the pages around the current one). */
  showPageNumbers?: boolean;
}

/** 1 … 4 5 6 … 20 - at most 7 slots; null is a gap. */
function pageWindow(page: number, totalPages: number): (number | null)[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const start = Math.max(2, Math.min(page - 1, totalPages - 4));
  const end = Math.min(totalPages - 1, Math.max(page + 1, 5));
  const out: (number | null)[] = [1];
  if (start > 2) out.push(null);
  for (let n = start; n <= end; n++) out.push(n);
  if (end < totalPages - 1) out.push(null);
  out.push(totalPages);
  return out;
}

export function Pagination({ page, pageSize, total, onPageChange, showPageNumbers }: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  return (
    <div className={styles.root}>
      <span className={styles.summary}>
        {start}–{end} of {total}
      </span>
      <div className={styles.controls}>
        <IconButton
          icon={<ChevronLeft />}
          label="Previous page"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        />
        {showPageNumbers &&
          pageWindow(page, totalPages).map((n, i) =>
            n === null ? (
              <span key={`gap${i}`} className={styles.gap} aria-hidden="true">…</span>
            ) : (
              <button
                key={n}
                type="button"
                className={styles.pageNumber}
                aria-current={n === page ? "page" : undefined}
                aria-label={`Page ${n}`}
                onClick={() => n !== page && onPageChange(n)}
              >
                {n}
              </button>
            ),
          )}
        <span className={styles.pageLabel}>
          Page {page} of {totalPages}
        </span>
        <IconButton
          icon={<ChevronRight />}
          label="Next page"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        />
      </div>
    </div>
  );
}

function ChevronLeft() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <path d="M9 3L5 7L9 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function ChevronRight() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <path d="M5 3L9 7L5 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
