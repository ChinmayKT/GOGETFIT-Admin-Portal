import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { GlassCard } from "../../components/ui/GlassCard";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { DataTable, type Column } from "../../components/data-display/DataTable";
import { Pagination } from "../../components/data-display/Pagination";
import { PAGE_SIZE } from "../../constants/pagination";
import { getCoachClients, type CoachClientsSummary, type CoachEnrollmentRow } from "../../api/coaches";
import { STATUS_LABELS } from "../../api/enrolledClients";
import { STATUS_TONE } from "../users/clientFormat";
import { formatPlanDay } from "../../utils/format";
import { formatNormalizedPhone } from "../../utils/phone";

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; summary: CoachClientsSummary; rows: CoachEnrollmentRow[]; total: number };

const dash = (v: string | number | null | undefined) => (v === null || v === undefined || v === "" ? "—" : String(v));

/**
 * The coach's clients, from their real enrollments (EnrolledClient.coachId):
 * summary cards (the whole coach) and one row per enrollment, 25 a page from
 * the backend. A member with several cycles has several rows; Unique Clients
 * counts the people. Legacy ids are shown for reference only.
 */
export function CoachClients({ coachId }: { coachId: string }) {
  const navigate = useNavigate();
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  // The page belongs to one coach: another coach starts again at page 1.
  const [paging, setPaging] = useState({ coachId, page: 1 });
  const page = paging.coachId === coachId ? paging.page : 1;
  const setPage = (next: number) => setPaging({ coachId, page: next });
  // The statistics come with page 1 only (later pages send null); kept per coach.
  const [kept, setKept] = useState<{ coachId: string; summary: CoachClientsSummary } | null>(null);
  const keptSummary = kept?.coachId === coachId ? kept.summary : null;

  useEffect(() => {
    let stale = false;
    setState({ status: "loading" });
    getCoachClients(coachId, page)
      .then((res) => {
        if (stale) return;
        const summary = res?.summary ?? keptSummary;
        // Anything that is not the expected shape is an error, never a crash.
        if (!summary || !Array.isArray(res?.enrollments)) setState({ status: "error" });
        else {
          if (res.summary) setKept({ coachId, summary: res.summary });
          setState({
            status: "ready",
            summary,
            rows: res.enrollments,
            total: res.pagination?.total ?? res.enrollments.length,
          });
        }
      })
      .catch(() => !stale && setState({ status: "error" }));
    return () => {
      stale = true;
    };
    // keptSummary is read, not watched: keeping it must not refetch the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coachId, page, attempt]);

  const columns: Column<CoachEnrollmentRow>[] = [
    {
      key: "client",
      header: "Client",
      render: (r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{dash(r.user.name)}</div>
          {r.user.email && <div className="text-caption">{r.user.email}</div>}
        </div>
      ),
    },
    { key: "phone", header: "Phone", render: (r) => formatNormalizedPhone(r.user.phone) },
    {
      key: "legacy",
      header: "Legacy ID",
      // The member's legacy user id; the enrollment's own legacy id underneath.
      render: (r) => (
        <div>
          <div>{dash(r.user.legacyUserId)}</div>
          {r.legacyEnrollmentId !== null && <div className="text-caption">Enrollment {r.legacyEnrollmentId}</div>}
        </div>
      ),
    },
    { key: "plan", header: "Plan", render: (r) => dash(r.plan.name) },
    { key: "enrollDate", header: "Enrolled", render: (r) => formatPlanDay(r.enrollDay, r.enrollDate) },
    { key: "startDate", header: "Start", render: (r) => formatPlanDay(r.startDay, r.startDate) },
    { key: "endDate", header: "End", render: (r) => formatPlanDay(r.endDay, r.endDate) },
    { key: "status", header: "Status", render: (r) => <StatusBadge label={STATUS_LABELS[r.status]} tone={STATUS_TONE[r.status]} /> },
  ];

  return (
    <GlassCard>
      <p className="text-title" style={{ marginBottom: 4 }}>
        Clients
      </p>
      <p className="text-caption" style={{ marginBottom: 16 }}>
        Every enrollment with this coach. A member who enrolled more than once appears once per enrollment.
      </p>

      {state.status === "loading" && (
        <p className="text-caption" role="status">
          Loading clients...
        </p>
      )}
      {state.status === "error" && (
        <p className="text-caption" role="alert">
          Could not load this coach&apos;s clients.{" "}
          <button type="button" onClick={() => setAttempt((n) => n + 1)} style={{ color: "var(--ggf-orange)", cursor: "pointer" }}>
            Retry
          </button>
        </p>
      )}
      {state.status === "ready" && (
        <>
          <div aria-label="Client statistics" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, marginBottom: 20 }}>
            <SummaryCard label="Total Enrollments" value={state.summary.totalEnrollments} />
            <SummaryCard label="Unique Clients" value={state.summary.uniqueClients} />
            <SummaryCard label="Active Clients" value={state.summary.activeClients} />
            <SummaryCard label="Pending Clients" value={state.summary.pendingClients} />
          </div>
          <DataTable
            columns={columns}
            rows={state.rows}
            getRowId={(r) => r.enrollmentId}
            rowOffset={(page - 1) * PAGE_SIZE}
            onRowClick={(r) => navigate(`/users/clients/${r.user.id}`)}
            emptyTitle="No clients yet"
            emptyDescription="No enrollment is assigned to this coach."
          />
          {state.total > PAGE_SIZE && <Pagination page={page} pageSize={PAGE_SIZE} total={state.total} onPageChange={setPage} />}
        </>
      )}
    </GlassCard>
  );
}

function SummaryCard({ label, value }: { label: string; value: number }) {
  return (
    <div
      aria-label={label}
      style={{ padding: "12px 14px", border: "1px solid var(--glass-border)", borderRadius: 12, background: "var(--glass-fill)" }}
    >
      <div className="text-caption">{label}</div>
      <div style={{ fontSize: "var(--fs-headline)", fontWeight: 600 }}>{value}</div>
    </div>
  );
}
