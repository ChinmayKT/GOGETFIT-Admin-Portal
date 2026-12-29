import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Dumbbell, Search, UserX, Users, X } from "lucide-react";
import { Avatar } from "../../../components/ui/Avatar";
import { Button } from "../../../components/ui/Button";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { GlassCard } from "../../../components/ui/GlassCard";
import { StatusBadge } from "../../../components/ui/StatusBadge";
import { Field } from "../../../components/forms/Field";
import { Input } from "../../../components/forms/Input";
import { ApiError } from "../../../api/client";
import {
  assignGroupMembers,
  getGroupPurchase,
  searchGroupCandidates,
  searchGroupPurchases,
  type GroupPerson,
  type GroupPurchase,
} from "../../../api/groupPurchases";
import { resolveMediaUrl } from "../../../api/media";
import { cn } from "../../../utils/cn";
import { formatPlanDay } from "../../../utils/format";
import { durationLabel } from "./draft";
import { formatNormalizedPhone } from "../../../utils/phone";
import { Pair, StepHeading } from "./AddClientSteps";
import { Stepper } from "./Stepper";
import shared from "./AddClientPage.module.css";
import styles from "./MultiMemberEnrollment.module.css";

const STEPS = ["Client", "Plan Owner", "Members", "Review"] as const;
const OWNER = 1;
const MEMBERS = 2;
const REVIEW = 3;

const NOT_REGISTERED =
  "This member has not registered in GoGetFit. Please contact the plan owner and ask the member to log in/register before assigning.";

const personName = (p: GroupPerson) => p.name ?? "Unnamed user";
const planName = (p: GroupPurchase) => p.plan?.name ?? "Group plan";
const members = (n: number) => `${n} member${n === 1 ? "" : "s"}`;
/** The server's own words when it refuses; [fallback] when it broke, whose text means nothing to an admin. */
const errorText = (cause: unknown, fallback: string) => {
  if (!(cause instanceof ApiError) || cause.status >= 500) return fallback;
  return cause.isForbidden ? "You don't have permission to assign plan members." : cause.message;
};

/** One id per set of chosen members, so retrying the same submission is recognised by the server. */
const newRequestId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/**
 * Add Client → Multi-Member Plan: enrolls the other members of a group plan
 * that is already paid for. Their numbers were collected from the plan owner in
 * person; this only finds the registered accounts and assigns them.
 */
export function MultiMemberEnrollment({ onExit }: { onExit: () => void }) {
  const [step, setStep] = useState(OWNER);
  const [ownerQuery, setOwnerQuery] = useState("");
  const [purchase, setPurchase] = useState<GroupPurchase | null>(null);
  const [selected, setSelectedState] = useState<GroupPerson[]>([]);
  const [requestId, setRequestId] = useState(newRequestId);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<{ purchase: GroupPurchase; added: GroupPerson[] } | null>(null);

  const setSelected = (next: GroupPerson[]) => {
    setSelectedState(next);
    setRequestId(newRequestId());
    setSubmitError(null);
  };
  const choosePurchase = (next: GroupPurchase) => {
    if (next.id !== purchase?.id) setSelected([]);
    setPurchase(next);
  };

  const ownerReady = purchase !== null && purchase.remaining > 0;
  const membersReady = ownerReady && selected.length > 0 && selected.length <= purchase.remaining;
  const reachable = (s: number) => s <= step || (s === MEMBERS && ownerReady) || (s === REVIEW && membersReady);
  const goTo = (s: number) => (s < OWNER ? onExit() : setStep(s));

  const assign = async () => {
    if (!purchase || !membersReady || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const done = await assignGroupMembers(purchase.id, selected.map((m) => m.id), requestId);
      setResult({ purchase: done.groupPurchase, added: selected });
    } catch (cause) {
      // Refused: someone else may have changed this group, so show it as it is now.
      // (A lost connection keeps everything as it was, so a retry is the same request.)
      if (cause instanceof ApiError && (cause.status === 409 || cause.status === 400)) {
        const latest = await getGroupPurchase(purchase.id).catch(() => null);
        if (latest) {
          const taken = new Set(latest.members.map((m) => m.id));
          setPurchase(latest);
          if (selected.some((m) => taken.has(m.id))) setSelected(selected.filter((m) => !taken.has(m.id)));
        }
      }
      setSubmitError(errorText(cause, "Could not assign the members. Please try again."));
    } finally {
      setSubmitting(false);
      setConfirming(false);
    }
  };

  if (result) return <Success {...result} onAddAnother={onExit} />;

  return (
    <>
      <Stepper steps={STEPS} step={step} reachable={reachable} onSelect={goTo} />
      <GlassCard className={shared.main}>
        {step === OWNER && <OwnerStep query={ownerQuery} onQuery={setOwnerQuery} purchase={purchase} onChoose={choosePurchase} />}
        {step === MEMBERS && purchase && <MembersStep purchase={purchase} selected={selected} onChange={setSelected} />}
        {step === REVIEW && purchase && <GroupReview purchase={purchase} selected={selected} />}

        {submitError && step === REVIEW && (
          <div className={shared.submitError} role="alert">
            {submitError}
          </div>
        )}

        <div className={shared.footer}>
          <Button variant="ghost" icon={<ArrowLeft size={15} />} onClick={() => goTo(step - 1)}>
            Back
          </Button>
          <div className={shared.footerActions}>
            {step < REVIEW ? (
              <Button variant="primary" disabled={step === OWNER ? !ownerReady : !membersReady} onClick={() => setStep(step + 1)}>
                Continue <ArrowRight size={15} />
              </Button>
            ) : (
              <Button variant="primary" size="lg" loading={submitting} disabled={!membersReady} onClick={() => setConfirming(true)}>
                Assign Members ({selected.length})
              </Button>
            )}
          </div>
        </div>
      </GlassCard>

      {purchase && (
        <ConfirmDialog
          open={confirming}
          title={`Assign ${members(selected.length)}?`}
          description={`${selected.map(personName).join(", ")} will be enrolled under ${personName(purchase.owner)}'s ${planName(purchase)}. No additional payment is taken.`}
          confirmLabel="Confirm & Assign"
          tone="primary"
          loading={submitting}
          onConfirm={assign}
          onCancel={() => !submitting && setConfirming(false)}
        />
      )}
    </>
  );
}

// --- search -----------------------------------------------------------------------------

type SearchState<T> = { status: "idle" | "loading" } | { status: "error"; message: string } | { status: "ready"; data: T; query: string };

/** Debounced server search; a slow answer to an earlier term is never shown for a later one. */
function useSearch<T>(query: string, load: (search: string) => Promise<T>) {
  const search = query.trim();
  const [state, setState] = useState<SearchState<T>>({ status: "idle" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (search.length < 2) {
      setState({ status: "idle" });
      return;
    }
    let stale = false;
    setState({ status: "loading" });
    const timer = window.setTimeout(() => {
      load(search)
        .then((data) => !stale && setState({ status: "ready", data, query: search }))
        .catch((cause) => !stale && setState({ status: "error", message: errorText(cause, "Search failed.") }));
    }, 300);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
    // `load` is recreated every render; the term and a retry are what start a search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, attempt]);

  return { state, retry: () => setAttempt((n) => n + 1) };
}

function SearchField({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <div className={shared.searchWrap}>
        <Search size={16} className={shared.searchIcon} aria-hidden="true" />
        <Input className={shared.searchInput} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoFocus />
      </div>
    </Field>
  );
}

function SearchStatus({ state, retry }: { state: SearchState<unknown>; retry: () => void }) {
  if (state.status === "loading") return <p className={cn(styles.note, "text-caption")} role="status">Searching…</p>;
  if (state.status !== "error") return null;
  return (
    <div className={styles.note} role="alert">
      <span>{state.message}</span>
      <Button size="sm" variant="ghost" onClick={retry}>
        Try Again
      </Button>
    </div>
  );
}

const MoreMatches = () => <p className="text-caption">More matches than shown. Type a fuller name or the phone number.</p>;

function Person({ person, detail }: { person: GroupPerson; detail?: ReactNode }) {
  return (
    <>
      <Avatar name={personName(person)} src={resolveMediaUrl(person.profilePicture) ?? undefined} size="md" />
      <span className={shared.userText}>
        <span className={shared.userName}>{personName(person)}</span>
        <span className="text-caption">{formatNormalizedPhone(person.phone)}</span>
        {detail && <span className="text-caption">{detail}</span>}
      </span>
    </>
  );
}

// --- Step 2: Plan Owner -------------------------------------------------------------------

function OwnerStep({
  query,
  onQuery,
  purchase,
  onChoose,
}: {
  query: string;
  onQuery: (q: string) => void;
  purchase: GroupPurchase | null;
  onChoose: (p: GroupPurchase) => void;
}) {
  const { state, retry } = useSearch(query, searchGroupPurchases);
  return (
    <section>
      <StepHeading title="Select Plan Owner (Original Purchaser)" helper="Search the user who purchased the multi-member plan." />
      <SearchField label="Search Plan Owner" placeholder="Search by name, phone, user ID or purchase reference" value={query} onChange={onQuery} />
      <SearchStatus state={state} retry={retry} />

      {state.status === "ready" && state.data.groupPurchases.length === 0 && (
        <div className={styles.note}>
          <span>
            No paid multi-member purchase matches “{state.query}”.{" "}
            <span className="text-caption">Only the person who bought the plan can be found here.</span>
          </span>
        </div>
      )}
      {state.status === "ready" && state.data.groupPurchases.length > 0 && (
        <div className={styles.rows} role="radiogroup" aria-label="Group plan purchases">
          {state.data.groupPurchases.map((p) => {
            const full = p.remaining === 0;
            const active = p.id === purchase?.id;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={full}
                className={cn(styles.row, active && styles.rowActive)}
                onClick={() => onChoose(p)}
              >
                <Person
                  person={p.owner}
                  detail={`${planName(p)} · Purchased ${formatPlanDay(p.enrollDate)} · Ref ${p.paymentReference ?? "—"}`}
                />
                <span className={styles.badges}>
                  <StatusBadge label="Purchased Plan" tone="success" dot={false} />
                  {full && <StatusBadge label="Fully Assigned" tone="neutral" dot={false} />}
                  {p.assignmentStatus === "partially_assigned" && <StatusBadge label="Partially Assigned" tone="warning" dot={false} />}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {state.status === "ready" && state.data.hasMore && <MoreMatches />}

      {purchase && (
        <div className={styles.panel} aria-label="Purchased plan details">
          <p className={styles.panelTitle}>Purchased Plan Details</p>
          <PlanSummary purchase={purchase} subtitle="Multi-Member Plan">
            <span>Total Members: {purchase.totalMembers}</span>
            <span>
              Used: {purchase.assignedMembers}
              {purchase.assignedMembers === 1 && " (Buyer)"}
            </span>
            <span className={styles.good}>Remaining: {purchase.remaining}</span>
          </PlanSummary>
          <div className={shared.grid4}>
            <Pair label="Plan Owner" value={personName(purchase.owner)} />
            <Pair label="Coach" value={purchase.coach?.name ?? "—"} />
            <Pair label="Purchase Reference" value={purchase.paymentReference ?? "—"} />
            <Pair label="Payment" value={purchase.paymentStatus === "Success" ? "Paid" : (purchase.paymentStatus ?? "—")} />
          </div>
        </div>
      )}
    </section>
  );
}

function PlanSummary({ purchase, subtitle, children }: { purchase: GroupPurchase; subtitle: string; children: ReactNode }) {
  return (
    <div className={styles.plan}>
      <span className={styles.planIcon} aria-hidden="true">
        <Dumbbell size={22} />
      </span>
      <span className={shared.userText}>
        <span className={shared.userName}>{planName(purchase)}</span>
        <span className="text-caption">{subtitle}</span>
      </span>
      <span className={styles.planCounts}>{children}</span>
    </div>
  );
}

// --- Step 3: Members ----------------------------------------------------------------------

function MembersStep({ purchase, selected, onChange }: { purchase: GroupPurchase; selected: GroupPerson[]; onChange: (next: GroupPerson[]) => void }) {
  const [query, setQuery] = useState("");
  const { state, retry } = useSearch(query, (search) => searchGroupCandidates(purchase.id, search));
  const left = purchase.remaining - selected.length;
  const isSelected = (id: string) => selected.some((m) => m.id === id);
  const remove = (id: string) => onChange(selected.filter((m) => m.id !== id));

  return (
    <section>
      <StepHeading title="Add Members to Plan" helper="Search and add the remaining members for this plan." />
      <div className={styles.panel} aria-label="Plan places">
        <PlanSummary purchase={purchase} subtitle={`Total Members: ${purchase.totalMembers}`}>
          <span>
            Members Selected: <b className={styles.good}>{selected.length} / {purchase.remaining}</b>
          </span>
          <span className={styles.good}>Remaining: {Math.max(0, left)}</span>
        </PlanSummary>
      </div>

      <SearchField
        label={`Add Members (Select ${members(purchase.remaining)})`}
        placeholder="Search by name or phone number"
        value={query}
        onChange={setQuery}
      />
      <SearchStatus state={state} retry={retry} />

      {state.status === "ready" && state.data.unregisteredPhone && (
        <div className={styles.unregistered} role="status">
          <UserX size={20} aria-hidden="true" />
          <div className={shared.userText}>
            <span className={shared.userName}>User Not Registered</span>
            <span className="text-caption">{formatNormalizedPhone(state.data.unregisteredPhone)}</span>
            <span>{NOT_REGISTERED}</span>
          </div>
        </div>
      )}
      {state.status === "ready" && state.data.candidates.length === 0 && !state.data.unregisteredPhone && (
        <div className={styles.note}>
          <span>
            No registered user matches “{state.query}”. <span className="text-caption">Try the member's full phone number.</span>
          </span>
        </div>
      )}
      {state.status === "ready" && state.data.candidates.length > 0 && (
        <div className={styles.rows} role="group" aria-label="Registered users">
          {state.data.candidates.map((c) => {
            const checked = isSelected(c.id);
            const disabled = !c.eligible || (!checked && left <= 0);
            return (
              <label key={c.id} className={cn(styles.row, checked && styles.rowActive, disabled && styles.rowDisabled)}>
                <Person person={c} />
                {!c.eligible && <StatusBadge label={c.reasonMessage ?? "Not eligible"} tone="neutral" dot={false} />}
                <input
                  type="checkbox"
                  className={styles.check}
                  aria-label={`Select ${personName(c)}`}
                  checked={checked}
                  disabled={disabled}
                  onChange={() => (checked ? remove(c.id) : onChange([...selected, c]))}
                />
              </label>
            );
          })}
        </div>
      )}

      {state.status === "ready" && state.data.hasMore && <MoreMatches />}

      {selected.length > 0 && (
        <div className={styles.group}>
          <p className={styles.groupTitle}>Selected Members ({selected.length})</p>
          <ul className={styles.rows} aria-label="Selected members">
            {selected.map((m) => (
              <li key={m.id} className={cn(styles.row, styles.rowActive)}>
                <Person person={m} />
                <Button size="sm" variant="ghost" icon={<X size={14} />} aria-label={`Remove ${personName(m)}`} onClick={() => remove(m.id)}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
          <p className="text-caption" role="status">
            {left > 0
              ? `You can continue now and add the other ${left} later.`
              : left === 0
                ? "All places are filled. Remove someone to choose another member."
                : `Only ${members(purchase.remaining)} can still be added. Remove ${-left} to continue.`}
          </p>
        </div>
      )}

      {purchase.members.length > 0 && <AssignedList purchase={purchase} />}
    </section>
  );
}

/** Members added on an earlier visit. */
function AssignedList({ purchase }: { purchase: GroupPurchase }) {
  return (
    <div className={styles.group}>
      <p className={styles.groupTitle}>Already Assigned ({purchase.members.length})</p>
      <ul className={styles.rows} aria-label="Already assigned members">
        {purchase.members.map((m) => (
          <li key={m.id} className={styles.row}>
            <Person person={m} />
            <StatusBadge label={`Member ${m.memberNumber}`} tone="neutral" dot={false} />
          </li>
        ))}
      </ul>
    </div>
  );
}

// --- Step 4: Review -----------------------------------------------------------------------

function GroupReview({ purchase, selected }: { purchase: GroupPurchase; selected: GroupPerson[] }) {
  const after = purchase.assignedMembers + selected.length;
  const rows: [string, ReactNode][] = [
    ["Coach", purchase.coach?.name ?? "—"],
    ["Duration", purchase.plan?.durationWeeks ? durationLabel(purchase.plan.durationWeeks) : "—"],
    ["Purchase Reference", purchase.paymentReference ?? "—"],
    ["Validity", purchase.startDate && purchase.endDate ? `${formatPlanDay(purchase.startDate)} – ${formatPlanDay(purchase.endDate)}` : "Not started yet"],
    ["Total Members", purchase.totalMembers],
    ["Newly Selected", selected.length],
    ["Assigned After This", after],
    ["Remaining", Math.max(0, purchase.totalMembers - after)],
  ];
  return (
    <section>
      <StepHeading title="Review Enrollment" helper="Check the details before assigning the members." />
      <div className={shared.layout}>
        <div className={styles.reviewPeople}>
          <div className={styles.group}>
            <p className={styles.groupTitle}>Plan Owner (Buyer)</p>
            <div className={styles.row}>
              <Person person={purchase.owner} />
              <StatusBadge label="Member 1 (Buyer)" tone="success" dot={false} />
            </div>
          </div>
          {purchase.members.length > 0 && <AssignedList purchase={purchase} />}
          <div className={styles.group}>
            <p className={styles.groupTitle}>Additional Members ({selected.length})</p>
            <ul className={styles.rows} aria-label="Additional members">
              {selected.map((m, i) => (
                <li key={m.id} className={styles.row}>
                  <Person person={m} />
                  <StatusBadge label={`Member ${purchase.assignedMembers + i + 1}`} tone="success" dot={false} />
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className={styles.panel} aria-label="Plan details">
          <p className={styles.panelTitle}>Plan Details</p>
          <div className={styles.plan}>
            <span className={styles.planIcon} aria-hidden="true">
              <Dumbbell size={22} />
            </span>
            <span className={shared.userName}>{planName(purchase)}</span>
          </div>
          {rows.map(([label, value]) => (
            <div key={label} className={shared.summaryRow}>
              <span>{label}</span>
              <span className={styles.rowValue}>{value}</span>
            </div>
          ))}
          <div className={styles.payment}>
            <div className={shared.summaryRow}>
              <span>Additional Payment</span>
              <span>₹0</span>
            </div>
            <span className={styles.good}>Covered by Original Purchase</span>
          </div>
        </div>
      </div>
      <p className="text-caption">Each member's own plan starts when the coach starts it for them.</p>
    </section>
  );
}

// --- Success ------------------------------------------------------------------------------

function Success({ purchase, added, onAddAnother }: { purchase: GroupPurchase; added: GroupPerson[]; onAddAnother: () => void }) {
  const navigate = useNavigate();
  const complete = purchase.remaining === 0;
  return (
    <GlassCard className={shared.success}>
      <span className={styles.successIcon} aria-hidden="true">
        <Check size={40} />
      </span>
      <h2 className={shared.successTitle}>{complete ? "All Members Assigned Successfully!" : "Members Assigned Successfully"}</h2>
      <p className="text-secondary">
        {members(added.length)} {added.length === 1 ? "has" : "have"} been enrolled under {personName(purchase.owner)}'s {planName(purchase)}.
      </p>
      <ul className={cn(styles.rows, styles.added)} aria-label="Members assigned">
        {added.map((m) => (
          <li key={m.id} className={styles.row}>
            <Person person={m} />
          </li>
        ))}
      </ul>
      <div className={styles.usage} aria-label="Plan usage">
        <Users size={26} aria-hidden="true" />
        <div className={styles.usageMain}>
          <span>
            Plan Usage: <b className={styles.good}>{purchase.assignedMembers} / {purchase.totalMembers}</b> Members
          </span>
          <span className={styles.dots} aria-hidden="true">
            {Array.from({ length: purchase.totalMembers }, (_, i) => (
              <span key={i} className={cn(styles.dot, i < purchase.assignedMembers && styles.dotFilled)} />
            ))}
          </span>
        </div>
        <StatusBadge label={complete ? "Fully Assigned" : "Partially Assigned"} tone={complete ? "success" : "warning"} dot={!complete} />
      </div>
      {!complete && <p className="text-caption">{members(purchase.remaining)} can still be added to this plan later.</p>}
      <div className={shared.successActions}>
        <Button variant="primary" onClick={() => navigate(`/users/clients/${purchase.owner.id}`)}>
          View Plan Details
        </Button>
        <Button variant="secondary" onClick={onAddAnother}>
          Add Another Client
        </Button>
        <Button variant="secondary" onClick={() => navigate("/users/clients")}>
          Back to Clients
        </Button>
      </div>
    </GlassCard>
  );
}
