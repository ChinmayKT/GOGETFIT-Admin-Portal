import { useEffect, useState } from "react";
import { GlassCard } from "../../components/ui/GlassCard";
import { EmptyState } from "../../components/feedback/EmptyState";
import { ErrorState } from "../../components/feedback/ErrorState";
import { SkeletonRows } from "../../components/feedback/Skeleton";
import { Pagination } from "../../components/data-display/Pagination";
import { PAGE_SIZE } from "../../constants/pagination";
import { getActivity } from "../../api/ambassadors";
import { formatDateTime } from "../../utils/format";
import type { AmbassadorActivity } from "../../types/ambassador";
import styles from "./Ambassadors.module.css";

/** What happened to this ambassador and their code, newest first, and who did it - 25 a page. */
export function ActivityLogTab({ ambassadorId }: { ambassadorId: string }) {
  const [rows, setRows] = useState<AmbassadorActivity[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Another ambassador starts on page 1.
  const [shownFor, setShownFor] = useState(ambassadorId);
  if (shownFor !== ambassadorId) {
    setShownFor(ambassadorId);
    setPage(1);
  }

  useEffect(() => {
    let live = true;
    setRows(null);
    setFailed(false);
    getActivity(ambassadorId, page)
      .then((r) => {
        if (!live) return;
        setRows(r.rows);
        setTotal(r.total);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [ambassadorId, page, attempt]);

  return (
    <GlassCard>
      {failed ? (
        <ErrorState onRetry={() => setAttempt((a) => a + 1)} />
      ) : rows === null ? (
        <SkeletonRows rows={6} columns={3} />
      ) : rows.length === 0 ? (
        <EmptyState title="No activity yet" />
      ) : (
        <ol className={styles.timeline} aria-label="Activity log">
          {rows.map((r) => (
            <li key={r.id} className={styles.timelineItem}>
              <span className={styles.timelineDot} aria-hidden="true" />
              <span className={styles.whoText}>
                <span className={styles.timelineAction}>{r.action}</span>
                <span className={styles.sub}>{r.detail}</span>
              </span>
              <span className={styles.timelineMeta}>
                {formatDateTime(r.at, { zone: true })}
                <br />
                by {r.actor}
              </span>
            </li>
          ))}
        </ol>
      )}
      {!failed && rows !== null && total > PAGE_SIZE && <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />}
    </GlassCard>
  );
}
