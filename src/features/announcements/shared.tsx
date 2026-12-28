import { useState } from "react";
import { FlaskConical, Info } from "lucide-react";
import { GlassModal } from "../../components/ui/GlassModal";
import { GlassDrawer } from "../../components/ui/GlassDrawer";
import { Button } from "../../components/ui/Button";
import { StatusBadge } from "../../components/ui/StatusBadge";
import type { Announcement, AnnouncementInput, AnnouncementStatus } from "../../types/announcements";
import { AnnouncementPopup, PhonePreview, type PopupContent } from "./AnnouncementPopup";
import { actionSummary, audiencePhrase, SAMPLE_NOTE } from "./text";
import { audienceSummary, effectiveStatus, formatInZone, isLocalTime, LOCAL_STATUS_NOTE, scheduleText, STATUS_LABEL, STATUS_TONE, zoneAbbr } from "./logic";
import { FREQUENCY_LABEL, PRIORITIES, TYPE_LABEL } from "./options";
import styles from "./Announcements.module.css";

export function SampleBadge() {
  return (
    <span className={styles.sampleBadge} title={SAMPLE_NOTE}>
      <FlaskConical size={13} aria-hidden="true" />
      Sample data
    </span>
  );
}

export function AnnouncementStatusBadge({ status }: { status: AnnouncementStatus }) {
  return <StatusBadge label={STATUS_LABEL[status]} tone={STATUS_TONE[status]} />;
}

/** The ⓘ next to a label: a short explanation on hover or focus. */
export function Hint({ text, label }: { text: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      className={styles.hint}
      aria-label={`About ${label}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <Info size={13} />
      {open && (
        <span role="tooltip" className={styles.hintBubble}>
          {text}
        </span>
      )}
    </button>
  );
}

/** A label with its ⓘ, for Field. */
export function LabelWithHint({ label, hint }: { label: string; hint: string }) {
  return (
    <span className={styles.labelRow}>
      {label}
      <Hint text={hint} label={label} />
    </span>
  );
}

/** Full-screen preview: Android and iOS side by side. */
export function PreviewModal({ open, onClose, content, title = "Popup preview" }: { open: boolean; onClose: () => void; content: PopupContent | null; title?: string }) {
  return (
    <GlassModal open={open && !!content} onClose={onClose} title={title} size="lg">
      {content && (
        <div className={styles.previewPair}>
          <figure>
            <PhonePreview content={content} platform="android" size="lg" />
            <figcaption>Android</figcaption>
          </figure>
          <figure>
            <PhonePreview content={content} platform="ios" size="lg" />
            <figcaption>iOS</figcaption>
          </figure>
        </div>
      )}
      <p className={styles.previewNote}>The same GoGetFit popup on both platforms. This is a preview only - nothing is shown to users.</p>
    </GlassModal>
  );
}

export function PublishSummary({ a, status }: { a: AnnouncementInput; status: "scheduled" | "active" }) {
  const zone = zoneAbbr(a.timezone);
  const rows: [string, string][] = [
    ["Announcement", a.name],
    ["Type", TYPE_LABEL[a.type]],
    ["Audience", audienceSummary(a.audience)],
    ...((isLocalTime(a)
      ? [["Schedule", scheduleText(a)]]
      : [
          ["Start", `${formatInZone(a.startsAt, a.timezone)} ${zone}`],
          ["End", `${formatInZone(a.endsAt, a.timezone)} ${zone}`],
        ]) as [string, string][]),
    ["Frequency", FREQUENCY_LABEL[a.frequency]],
    ["Priority", PRIORITIES.find((p) => p.value === a.priority)!.label],
  ];
  return (
    <div className={styles.summary}>
      <p>
        You're about to publish <strong>{a.name}</strong> to {audiencePhrase(a.audience)}.{" "}
        {status === "scheduled" ? "It will be Scheduled and start showing at its start time." : "Its schedule has started, so it will be Active straight away."}
        {isLocalTime(a) && ` ${LOCAL_STATUS_NOTE}`}
      </p>
      <dl className={styles.summaryList}>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p className={styles.sampleNote}>
        <FlaskConical size={13} aria-hidden="true" /> Sample mode: publishing updates this portal only. No user receives this announcement until the backend is connected.
      </p>
    </div>
  );
}

export function PublishConfirm({ a, open, onCancel, onConfirm, loading }: { a: AnnouncementInput | null; open: boolean; onCancel: () => void; onConfirm: () => void; loading?: boolean }) {
  const status = a ? (effectiveStatus({ state: "published", startsAt: a.startsAt, endsAt: a.endsAt }) === "scheduled" ? "scheduled" : "active") : "active";
  return (
    <GlassModal
      open={open && !!a}
      onClose={onCancel}
      title="Publish announcement?"
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="primary" onClick={onConfirm} loading={loading}>
            Confirm Publish
          </Button>
        </>
      }
    >
      {a && <PublishSummary a={a} status={status} />}
    </GlassModal>
  );
}

/** Read-only details, opened from the list's View action. */
export function ViewDrawer({ a, onClose, onEdit }: { a: Announcement | null; onClose: () => void; onEdit?: () => void }) {
  const status = a ? effectiveStatus(a) : "draft";
  return (
    <GlassDrawer
      open={!!a}
      onClose={onClose}
      title={a?.name ?? ""}
      description={a ? <AnnouncementStatusBadge status={status} /> : undefined}
      width={520}
      footer={
        onEdit && status !== "expired" ? (
          <Button variant="primary" onClick={onEdit}>
            Edit announcement
          </Button>
        ) : undefined
      }
    >
      {a && (
        <div className={styles.viewBody}>
          <div className={styles.viewPopup}>
            <AnnouncementPopup content={a} />
          </div>
          <dl className={styles.summaryList}>
            {(
              [
                ["Type", TYPE_LABEL[a.type]],
                ["Audience", audienceSummary(a.audience)],
                ["Schedule", scheduleText(a)],
                ...(isLocalTime(a) ? ([["Status", LOCAL_STATUS_NOTE]] as [string, string][]) : []),
                ["Frequency", FREQUENCY_LABEL[a.frequency]],
                ["Priority", PRIORITIES.find((p) => p.value === a.priority)!.label],
                ["Primary button", `${a.primaryText} → ${actionSummary(a.type, a.primaryAction)}`],
                ...(a.buttonLayout === "two" ? ([["Secondary button", `${a.secondaryText} → ${actionSummary(a.type, a.secondaryAction, true)}`]] as [string, string][]) : []),
                ["Seen / Impressions", `${a.seen.toLocaleString("en-IN")} / ${a.impressions.toLocaleString("en-IN")}`],
                ["Button clicks", a.clicks.toLocaleString("en-IN")],
              ] as [string, string][]
            ).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </GlassDrawer>
  );
}
