import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Package, Phone } from "lucide-react";
import { PageHeader } from "../../components/layout/PageHeader";
import { FilterBar } from "../../components/data-display/FilterBar";
import { SearchInput } from "../../components/data-display/SearchInput";
import { DataTable, type Column } from "../../components/data-display/DataTable";
import { Pagination } from "../../components/data-display/Pagination";
import { MetricCard } from "../../components/charts/MetricCard";
import { Select } from "../../components/forms/Select";
import { Input } from "../../components/forms/Input";
import { Textarea } from "../../components/forms/Textarea";
import { Button } from "../../components/ui/Button";
import { GlassModal } from "../../components/ui/GlassModal";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { useToast } from "../../components/feedback/ToastProvider";
import {
  completeCallRequest,
  getCallRequest,
  listCallRequests,
  reopenCallRequest,
  type CallRequestPage,
} from "../../api/callRequests";
import { listGogetfitPlans } from "../../api/gogetfitPlans";
import { resolveMediaUrl } from "../../api/media";
import { ApiError } from "../../api/client";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { ADMIN_TIMEZONE_LABEL, formatCurrencyINR, formatDateTime } from "../../utils/format";
import {
  CALL_COMMENT_MAX,
  PREFERRED_TIMES,
  type CallRequest,
  type CallStatus,
  type PreferredTime,
} from "../../types/callRequest";
import styles from "./CallRequestsPage.module.css";
import { PAGE_SIZE, fetchAllPages } from "../../constants/pagination";
import { formatPhone } from "../../utils/phone";

/**
 * Calls Requested - members who asked GOGETFIT to call them about their cart.
 *
 * The status toggle never flips on its own: NOT_DONE -> DONE only after the
 * admin submits a comment and the server accepts it; DONE -> NOT_DONE only after
 * a confirm and the server's reopen. The row is always replaced with what the
 * server returned, never set optimistically.
 */


const errorText = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Please try again.");

/** tel: wants the bare number: "+91 98765 43210" -> "+919876543210". */
const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

export function CallRequestsPage() {
  const { show } = useToast();
  const [query, setQuery] = useState("");
  const [productId, setProductId] = useState("");
  const [preferredTime, setPreferredTime] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(query);

  // Any filter or search change goes back to page 1.
  const filter = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  const [plans, setPlans] = useState<{ label: string; value: string }[]>([]);
  useEffect(() => {
    let stale = false;
    // Every plan for the filter, walked 25 a page.
    fetchAllPages((page) => listGogetfitPlans({ page, pageSize: PAGE_SIZE }))
      .then((rows) => !stale && setPlans(rows.map((p) => ({ label: p.name, value: p.id }))))
      .catch(() => { /* the filter is optional; the list still works without it */ });
    return () => { stale = true; };
  }, []);

  const params = useMemo(
    () => ({
      page,
      pageSize: PAGE_SIZE,
      search: search.trim() || undefined,
      productId: productId || undefined,
      preferredTime: (preferredTime || undefined) as PreferredTime | undefined,
      status: (status || undefined) as CallStatus | undefined,
      from: from || undefined,
      to: to || undefined,
    }),
    [page, search, productId, preferredTime, status, from, to],
  );

  // Own loader rather than usePagedQuery: the summary rides on the list response,
  // and after a status change it is refreshed silently, without a table skeleton.
  const [data, setData] = useState<CallRequestPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const requestId = useRef(0);
  const load = useCallback(
    (silent = false) => {
      const id = ++requestId.current;
      if (!silent) {
        setLoading(true);
        setError(false);
      }
      listCallRequests(params)
        .then((res) => {
          if (id !== requestId.current) return;
          setData(res);
          setError(false);
        })
        .catch(() => {
          if (id === requestId.current && !silent) setError(true);
        })
        .finally(() => {
          if (id === requestId.current) setLoading(false);
        });
    },
    [params],
  );
  useEffect(() => load(), [load]);

  const rows = data?.rows ?? [];
  const summary = data?.summary;

  /** Puts the server's copy of one request into the table, then refreshes the counts. */
  const replaceRow = (next: CallRequest) => {
    setData((d) => d && { ...d, rows: d.rows.map((r) => (r.id === next.id ? next : r)) });
    load(true);
  };

  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [completing, setCompleting] = useState<CallRequest | null>(null);
  const [comment, setComment] = useState("");
  const [completeError, setCompleteError] = useState<string | null>(null);
  const [reopening, setReopening] = useState<CallRequest | null>(null);
  const [viewing, setViewing] = useState<CallRequest | null>(null);

  const openComplete = (r: CallRequest) => {
    setCompleting(r);
    setComment("");
    setCompleteError(null);
  };
  const closeComplete = () => {
    if (updatingId) return;
    setCompleting(null);
  };

  /** The server's copy after a 409: someone else already moved this request. */
  async function resync(id: string, message: string) {
    try {
      replaceRow(await getCallRequest(id));
    } catch {
      load(true);
    }
    show(message, "info");
  }

  async function submitComplete() {
    const target = completing;
    const text = comment.trim();
    if (!target || !text || updatingId) return;
    setUpdatingId(target.id);
    setCompleteError(null);
    try {
      const saved = await completeCallRequest(target.id, text);
      setCompleting(null);
      replaceRow(saved);
      show("Call marked as done");
    } catch (e) {
      if (e instanceof ApiError && e.code === "CALL_ALREADY_DONE") {
        setCompleting(null);
        await resync(target.id, "This request was already marked as done.");
      } else {
        // Stays NOT_DONE; the modal and the typed comment stay for a retry.
        setCompleteError(errorText(e));
      }
    } finally {
      setUpdatingId(null);
    }
  }

  async function confirmReopen() {
    const target = reopening;
    if (!target || updatingId) return;
    setUpdatingId(target.id);
    try {
      const saved = await reopenCallRequest(target.id);
      setReopening(null);
      replaceRow(saved);
      show("Callback request reopened");
    } catch (e) {
      if (e instanceof ApiError && e.code === "CALL_NOT_DONE") {
        setReopening(null);
        await resync(target.id, "This request is already open.");
      } else if (e instanceof ApiError && e.code === "CALL_REQUEST_PENDING") {
        // One pending request per customer: a newer one exists, so this stays Done. Retrying cannot help.
        setReopening(null);
        show("This customer already has a pending callback request.", "error");
      } else {
        show(errorText(e), "error");
      }
    } finally {
      setUpdatingId(null);
    }
  }

  const columns: Column<CallRequest>[] = [
    { key: "name", header: "Name", render: (r) => <span style={{ fontWeight: 600 }}>{r.customerName || "—"}</span> },
    { key: "phone", header: "Phone Number", render: (r) => <span style={{ whiteSpace: "nowrap" }}>{formatPhone(r.phoneNumber)}</span> },
    { key: "products", header: "Product in Cart", render: (r) => <ProductsCell request={r} /> },
    {
      key: "preferredTime",
      header: "Preferred Time",
      render: (r) => {
        const slot = PREFERRED_TIMES[r.preferredTime];
        return slot ? (
          <div>
            <div>{slot.label}</div>
            <div className="text-caption">{slot.range}</div>
          </div>
        ) : (
          "—"
        );
      },
    },
    { key: "requestedAt", header: `Requested At (${ADMIN_TIMEZONE_LABEL})`, render: (r) => formatDateTime(r.requestedAt) },
    {
      key: "status",
      header: "Call Status",
      render: (r) => (
        <StatusToggle
          request={r}
          updating={updatingId === r.id}
          onToggle={() => (r.callStatus === "DONE" ? setReopening(r) : openComplete(r))}
        />
      ),
    },
    { key: "comments", header: "Comments", render: (r) => <CommentCell text={r.comments} onOpen={() => setViewing(r)} /> },
    {
      key: "actions",
      header: "Actions",
      render: (r) =>
        r.phoneNumber ? (
          <a className={styles.callLink} href={telHref(r.phoneNumber)} aria-label={`Call ${r.customerName}`} title={`Call ${formatPhone(r.phoneNumber)}`}>
            <Phone size={15} />
          </a>
        ) : (
          "—"
        ),
    },
  ];

  const filtered = Boolean(search.trim() || productId || preferredTime || status || from || to);
  const nothingAtAll = !filtered && summary?.total === 0;
  const canSubmit = comment.trim().length > 0 && !updatingId;

  return (
    <>
      <PageHeader
        title="Calls Requested"
        breadcrumb={[{ label: "Commerce" }, { label: "Calls Requested" }]}
        description="Members who asked for a call about the plans in their cart. Mark a call as done with a comment once you have spoken to them."
      />

      <div className={styles.summary} data-testid="call-summary">
        <MetricCard label="Total Requests" value={summary ? String(summary.total) : "—"} />
        <MetricCard label="Not Done" value={summary ? String(summary.notDone) : "—"} />
        <MetricCard label="Done" value={summary ? String(summary.done) : "—"} />
      </div>

      <FilterBar>
        <SearchInput value={query} onChange={filter(setQuery)} placeholder="Search by name or phone..." />
        <Select
          value={productId}
          aria-label="Product"
          onChange={(e) => filter(setProductId)(e.target.value)}
          options={[{ label: "All products", value: "" }, ...plans]}
        />
        <Select
          value={preferredTime}
          aria-label="Preferred time"
          onChange={(e) => filter(setPreferredTime)(e.target.value)}
          options={[
            { label: "Any time", value: "" },
            ...Object.entries(PREFERRED_TIMES).map(([value, t]) => ({ label: `${t.label} (${t.range})`, value })),
          ]}
        />
        <Select
          value={status}
          aria-label="Status"
          onChange={(e) => filter(setStatus)(e.target.value)}
          options={[
            { label: "All statuses", value: "" },
            { label: "Not Done", value: "NOT_DONE" },
            { label: "Done", value: "DONE" },
          ]}
        />
        <Input type="date" aria-label="From date" value={from} max={to || undefined} onChange={(e) => filter(setFrom)(e.target.value)} />
        <Input type="date" aria-label="To date" value={to} min={from || undefined} onChange={(e) => filter(setTo)(e.target.value)} />
      </FilterBar>

      <DataTable
        rowOffset={(page - 1) * PAGE_SIZE}
        columns={columns}
        rows={rows}
        getRowId={(r) => r.id}
        loading={loading}
        error={error}
        onRetry={() => load()}
        emptyTitle={nothingAtAll ? "No callback requests yet" : "No requests match"}
        emptyDescription={
          nothingAtAll
            ? "When a member asks for a call from their cart, the request appears here."
            : "Try a different search or clear the filters."
        }
      />

      {!loading && !error && rows.length > 0 && (
        <Pagination page={page} pageSize={PAGE_SIZE} total={data?.total ?? 0} onPageChange={setPage} showPageNumbers />
      )}

      <GlassModal
        open={completing !== null}
        onClose={closeComplete}
        title="Add Comments to Mark as Done"
        footer={
          <>
            <Button variant="ghost" onClick={closeComplete} disabled={Boolean(updatingId)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={submitComplete} disabled={!canSubmit} loading={Boolean(updatingId)}>
              Submit &amp; Mark as Done
            </Button>
          </>
        }
      >
        <p className="text-secondary" style={{ marginBottom: 12 }}>
          Please add comments for this call.
        </p>
        <Textarea
          aria-label="Comments"
          rows={5}
          maxLength={CALL_COMMENT_MAX}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          autoFocus
        />
        <div className={styles.counter}>
          {comment.length} / {CALL_COMMENT_MAX}
        </div>
        {completeError && (
          <p role="alert" className={styles.error}>
            {completeError}
          </p>
        )}
      </GlassModal>

      <ConfirmDialog
        open={reopening !== null}
        title="Reopen callback request?"
        description="Are you sure you want to reopen this callback request?"
        confirmLabel="Reopen"
        tone="primary"
        loading={Boolean(updatingId)}
        onCancel={() => !updatingId && setReopening(null)}
        onConfirm={confirmReopen}
      />

      <GlassModal
        open={viewing !== null}
        onClose={() => setViewing(null)}
        title={`Comment${viewing?.customerName ? ` - ${viewing.customerName}` : ""}`}
        footer={<Button onClick={() => setViewing(null)}>Close</Button>}
      >
        <p className={styles.fullComment} data-testid="full-comment">
          {viewing?.comments}
        </p>
      </GlassModal>
    </>
  );
}

function ProductsCell({ request }: { request: CallRequest }) {
  if (!request.products?.length) return <span className="text-caption">No product info</span>;
  return (
    <ul className={styles.products}>
      {request.products.map((p) => {
        const image = resolveMediaUrl(p.image);
        const details = [p.duration, p.coachName, p.price != null ? formatCurrencyINR(p.price) : null, p.quantity > 1 ? `x${p.quantity}` : null]
          .filter(Boolean)
          .join(" · ");
        return (
          <li key={p.cartItemId || p.productId} className={styles.product}>
            <span className={styles.thumb}>
              {image ? <img src={image} alt={p.productName} loading="lazy" /> : <Package size={16} aria-label="No image" />}
            </span>
            <span>
              <span className={styles.productName}>{p.productName || "Unnamed product"}</span>
              {details && <span className="text-caption">{details}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function StatusToggle({ request, updating, onToggle }: { request: CallRequest; updating: boolean; onToggle: () => void }) {
  const done = request.callStatus === "DONE";
  return (
    <span className={styles.status} data-status={request.callStatus}>
      <button
        type="button"
        role="switch"
        aria-checked={done}
        aria-label={`Call status for ${request.customerName}: ${done ? "Done" : "Not Done"}`}
        className={styles.track}
        disabled={updating}
        onClick={onToggle}
      >
        <span className={styles.knob} />
      </button>
      <span className={styles.statusText}>{updating ? "Updating…" : done ? "Done" : "Not Done"}</span>
    </span>
  );
}

/** Whether the clamped text overflows its 2 lines. jsdom has no layout, so tests stub the heights. */
const isClamped = (el: HTMLElement) => el.scrollHeight > el.clientHeight + 1;

function CommentCell({ text, onOpen }: { text: string | null; onOpen: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [truncated, setTruncated] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setTruncated(isClamped(el));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text]);

  if (!text || !text.trim()) return <span className="text-caption">—</span>;
  return (
    <div className={styles.comment}>
      <button type="button" ref={ref} className={styles.commentText} onClick={onOpen} title="View full comment">
        {text}
      </button>
      {truncated && (
        <button type="button" className={styles.viewLink} onClick={onOpen}>
          View
        </button>
      )}
    </div>
  );
}
