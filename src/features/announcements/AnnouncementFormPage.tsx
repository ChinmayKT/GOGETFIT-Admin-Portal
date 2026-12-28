import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, Expand, ImagePlus, Maximize2, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { PageHeader } from "../../components/layout/PageHeader";
import { GlassCard } from "../../components/ui/GlassCard";
import { Button } from "../../components/ui/Button";
import { ImageLightbox } from "../../components/ui/ImageLightbox";
import { Field } from "../../components/forms/Field";
import { Input } from "../../components/forms/Input";
import { Select } from "../../components/forms/Select";
import { Textarea } from "../../components/forms/Textarea";
import { SkeletonForm } from "../../components/feedback/Skeleton";
import { ErrorState } from "../../components/feedback/ErrorState";
import { useToast } from "../../components/feedback/ToastProvider";
import { cn } from "../../utils/cn";
import type {
  AnnouncementInput,
  AnnouncementType,
  Audience,
  BadgeColor,
  ButtonAction,
  ButtonLayout,
  Frequency,
  PrimaryActionType,
  Priority,
  PublishState,
  ScheduleMode,
  SecondaryActionType,
} from "../../types/announcements";
import { createAnnouncement, errorMessage, getAnnouncement, IS_SAMPLE_DATA, NotFoundError, updateAnnouncement } from "./dataSource";
import { effectiveStatus, formatLocalWindow, isCompleteWindow, LOCAL_STATUS_NOTE, targetKind, utcToZoned, validateAnnouncement, warningsFor, zoneAbbr, type Errors } from "./logic";
import { DateTimePicker } from "./DateTimePicker";
import {
  adminTimezone,
  APP_DESTINATIONS,
  AUDIENCE_OPTIONS,
  BADGE_COLORS,
  BADGE_PRESETS,
  FREQUENCY_HELP,
  FREQUENCY_OPTIONS,
  IMAGE_MAX_BYTES,
  IMAGE_TYPES,
  LIMITS,
  OFFER_SCREENS,
  primaryActionOptions,
  PRIORITIES,
  SCHEDULE_MODE_OPTIONS,
  secondaryActionOptions,
  TIMEZONES,
  TYPE_LABEL,
  TYPE_OPTIONS,
} from "./options";
import { listCoaches } from "../../api/coaches";
import { fetchAllPages, PAGE_SIZE } from "../../constants/pagination";
import { BannerTalkPicker } from "../content/BannerTalkPicker";
import { BANNER_DESTINATION_TARGET, type BannerDestinationChoice } from "../../types/content";
import { PhonePreview } from "./AnnouncementPopup";
import { actionSummary } from "./text";
import { Hint, LabelWithHint, PreviewModal, PublishConfirm, SampleBadge } from "./shared";
import { changeType, emptyForm, sampleForm, toForm, toInput, type FormState } from "./formModel";
import styles from "./Announcements.module.css";
import segment from "../users/AddUserPage.module.css";

const LIST = "/content/announcements";

const counter = (value: string, max: number) => `${value.trim().length}/${max}`;

function Section({ step, title, description, children }: { step: number; title: string; description: string; children: ReactNode }) {
  return (
    <GlassCard className={styles.section}>
      <div className={styles.sectionHead}>
        <span className={styles.step}>{step}</span>
        <div>
          <h2 className={styles.sectionTitle}>{title}</h2>
          <p className={styles.sectionText}>{description}</p>
        </div>
      </div>
      <div className={styles.fields}>{children}</div>
    </GlassCard>
  );
}

function Segment<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: { value: V; label: string }[]; onChange: (v: V) => void }) {
  return (
    <div className={segment.segmented} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={cn(segment.segment, value === o.value && segment.segmentActive)} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Warning({ children }: { children: ReactNode }) {
  return (
    <p className={styles.warning} role="status">
      <AlertTriangle size={14} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/** Image: optional; validated for type and size, warned about shape. */
function ImageField({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [viewing, setViewing] = useState(false);

  function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    setNote(null);
    if (!IMAGE_TYPES.includes(file.type)) return setError("Use a JPG, PNG or WEBP image.");
    if (file.size > IMAGE_MAX_BYTES) return setError(`The image is ${(file.size / 1024 / 1024).toFixed(1)} MB - the limit is 2 MB.`);
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      const img = new Image();
      img.onload = () => {
        const ratio = img.naturalWidth / img.naturalHeight;
        if (Math.abs(ratio - 1.91) > 0.25) setNote(`This image is ${img.naturalWidth} × ${img.naturalHeight}. It will be cropped to the popup's 1.91:1 shape - 1200 × 628 fits best.`);
        else if (img.naturalWidth < 800) setNote(`This image is only ${img.naturalWidth} px wide and may look soft on large phones.`);
      };
      img.src = url;
      onChange(url);
    };
    reader.onerror = () => setError("Could not read the image. Try another file.");
    reader.readAsDataURL(file);
  }

  return (
    <div className={styles.imageField}>
      <input ref={input} type="file" accept={IMAGE_TYPES.join(",")} hidden data-testid="image-input" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      {value ? (
        <div className={styles.imageBox}>
          <img src={value} alt="Announcement image" />
          <div className={styles.imageActions}>
            <Button size="sm" icon={<Maximize2 size={14} />} onClick={() => setViewing(true)}>Preview</Button>
            <Button size="sm" icon={<RefreshCw size={14} />} onClick={() => input.current?.click()}>Replace</Button>
            <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => { onChange(null); setNote(null); }}>Remove</Button>
          </div>
        </div>
      ) : (
        <button type="button" className={cn(styles.dropzone, error && styles.dropzoneError)} onClick={() => input.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files?.[0]); }}>
          <ImagePlus size={22} aria-hidden="true" />
          <strong>Upload image</strong>
          <span>JPG, PNG or WEBP, up to 2 MB · 1200 × 628 px (1.91:1)</span>
        </button>
      )}
      {error && <p className={styles.fieldError} role="alert">{error}</p>}
      {note && <Warning>{note}</Warning>}
      <ImageLightbox open={viewing && !!value} src={value ?? ""} alt="Announcement image" onClose={() => setViewing(false)} />
    </div>
  );
}

/** Active coaches for a Coach Profile destination - the same list Banners loads. */
function CoachPicker({ prefix, value, error, onChange, label = "Coach", onName }: {
  prefix: string;
  value: string;
  error?: string;
  onChange: (id: string) => void;
  label?: string;
  /** The chosen coach's name once the list has it ("" when none), for the preview. */
  onName?: (name: string) => void;
}) {
  const [options, setOptions] = useState<{ value: string; label: string }[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  useEffect(() => {
    let live = true;
    fetchAllPages((page) => listCoaches({ status: "active", page, pageSize: PAGE_SIZE }))
      .then((rows) => live && setOptions(rows.map((c) => ({ value: c.id, label: c.user?.name ?? "Unnamed coach" }))))
      .catch(() => live && setLoadError(true));
    return () => { live = false; };
  }, []);
  const list = options ?? [];
  // A saved coach missing from the active list stays selectable, so editing never drops it.
  const withSaved = value && options && !list.some((o) => o.value === value) ? [{ value, label: "Saved coach (not in the active list)" }, ...list] : list;
  const name = options ? (withSaved.find((o) => o.value === value)?.label ?? "") : "";
  useEffect(() => onName?.(name), [name, onName]);
  return (
    <Field label={label} required error={error ?? (loadError ? "Could not load the coach list." : undefined)}>
      <Select aria-label={`${prefix} coach`} value={value} error={!!error || loadError} placeholder={options ? "Select a coach" : "Loading coaches..."} disabled={!options} onChange={(e) => onChange(e.target.value)} options={withSaved} />
    </Field>
  );
}

type Action = ButtonAction<PrimaryActionType | SecondaryActionType>;

function ActionTarget({ action, audience, errors, onChange, prefix, onCoachName }: {
  action: Action;
  audience: Audience;
  errors: { target?: string; altTarget?: string; targetId?: string };
  onChange: (a: Action) => void;
  prefix: string;
  onCoachName?: (name: string) => void;
}) {
  const kind = targetKind(action.type);
  const { target } = action;
  if (kind === "offerScreen") {
    return (
      <>
        <Field label="Plan / Offer Screen" required error={errors.target}>
          {/* All Coaches drops a previously chosen coach. */}
          <Select aria-label={`${prefix} plan or offer screen`} value={target} error={!!errors.target} placeholder="Select a screen" onChange={(e) => onChange({ type: action.type, target: e.target.value, targetId: "" })} options={OFFER_SCREENS} />
        </Field>
        {target === "coach" && (
          <CoachPicker prefix={prefix} label="Select Coach" value={action.targetId ?? ""} error={errors.targetId} onChange={(id) => onChange({ ...action, targetId: id })} onName={onCoachName} />
        )}
      </>
    );
  }
  if (kind === "appScreen") {
    const needs = BANNER_DESTINATION_TARGET[target as BannerDestinationChoice];
    return (
      <>
        <Field label="Destination Screen" required error={errors.target} helperText="The same destinations as Banners.">
          {/* A new destination drops the previous coach or video. */}
          <Select aria-label={`${prefix} destination screen`} value={target} error={!!errors.target} placeholder="Select a screen" onChange={(e) => onChange({ type: action.type, target: e.target.value, targetId: "" })} options={APP_DESTINATIONS} />
        </Field>
        {needs === "Coach" && <CoachPicker prefix={prefix} value={action.targetId ?? ""} error={errors.targetId} onChange={(id) => onChange({ ...action, targetId: id })} onName={onCoachName} />}
        {needs === "Talk" && (
          <Field label="Talks Video" required>
            <BannerTalkPicker value={action.targetId ?? ""} error={errors.targetId} onChange={(id) => onChange({ ...action, targetId: id })} />
          </Field>
        )}
      </>
    );
  }
  if (kind === "store") {
    return (
      <>
        {audience !== "ios" && (
          <Field label="Play Store URL (Android)" required error={errors.altTarget}>
            <Input aria-label={`${prefix} Play Store URL`} value={action.altTarget ?? ""} error={!!errors.altTarget} placeholder="https://play.google.com/store/apps/details?id=..." onChange={(e) => onChange({ ...action, altTarget: e.target.value })} />
          </Field>
        )}
        {audience !== "android" && (
          <Field label="App Store URL (iOS)" required error={errors.target}>
            <Input aria-label={`${prefix} App Store URL`} value={target} error={!!errors.target} placeholder="https://apps.apple.com/app/..." onChange={(e) => onChange({ ...action, target: e.target.value })} />
          </Field>
        )}
      </>
    );
  }
  if (kind === "url") {
    return (
      <Field label="Website URL" required error={errors.target} helperText="Must start with https://">
        <Input aria-label={`${prefix} Website URL`} value={target} error={!!errors.target} placeholder="https://www.gogetfitonline.com/..." onChange={(e) => onChange({ ...action, target: e.target.value })} />
      </Field>
    );
  }
  return null;
}

/**
 * Create / edit an App Announcement: configuration on the left, delivery in the
 * middle, a live phone preview on the right. Nothing reaches published users
 * until it is saved; in sample mode nothing reaches the app at all.
 */
export function AnnouncementFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { show } = useToast();

  const [form, setForm] = useState<FormState>(() => emptyForm());
  const [state, setState] = useState<PublishState>("draft");
  const [loading, setLoading] = useState(Boolean(id));
  const [loadError, setLoadError] = useState<"notFound" | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [checked, setChecked] = useState<"draft" | "publish" | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState<{ input: AnnouncementInput; then: PublishState } | null>(null);
  const [platform, setPlatform] = useState<"android" | "ios">("android");
  const [fullscreen, setFullscreen] = useState(false);
  const [coachName, setCoachName] = useState("");

  useEffect(() => {
    if (!id) return;
    let live = true;
    getAnnouncement(id)
      .then((a) => {
        if (!live) return;
        setForm(toForm(a));
        setState(a.state);
        setLoading(false);
      })
      .catch((cause) => live && (setLoadError(cause instanceof NotFoundError ? "notFound" : "failed"), setLoading(false)));
    return () => {
      live = false;
    };
  }, [id, attempt]);

  const input = useMemo(() => toInput(form), [form]);
  const errors: Errors = checked ? validateAnnouncement(input, checked) : {};
  const warnings = warningsFor(input);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setWindow = (key: keyof FormState["localWindow"], value: string) => setForm((f) => ({ ...f, localWindow: { ...f.localWindow, [key]: value } }));
  const isPublished = state === "published";
  const wasStatus = id ? effectiveStatus({ state, startsAt: input.startsAt, endsAt: input.endsAt }) : "draft";

  async function save(then: PublishState, publishing: boolean) {
    setSaving(true);
    try {
      if (id) await updateAnnouncement(id, input, then);
      else await createAnnouncement(input, then);
      const where = IS_SAMPLE_DATA ? " (sample mode - not sent to the app)" : "";
      show(publishing ? `"${input.name}" published${where}` : then === "draft" ? `"${input.name}" saved as a draft` : `"${input.name}" updated${where}`, "info");
      navigate(LIST);
    } catch (error) {
      show(errorMessage(error, "Could not save the announcement. Please try again."), "error");
    } finally {
      setSaving(false);
    }
  }

  function saveDraft() {
    setChecked("draft");
    const e = validateAnnouncement(input, "draft");
    if (Object.keys(e).length) return show("Fix the highlighted fields to save the draft.", "error");
    void save("draft", false);
  }

  /** Publish, or save changes to something already published: the full checks, then the summary. */
  function publish(then: PublishState = "published") {
    setChecked("publish");
    const e = validateAnnouncement(input, "publish");
    if (Object.keys(e).length) return show(`Fix the ${Object.keys(e).length === 1 ? "highlighted field" : `${Object.keys(e).length} highlighted fields`} before publishing.`, "error");
    if (then === "paused") return void save("paused", false);
    setConfirming({ input, then });
  }

  const header = (
    <>
      <button className={styles.backLink} onClick={() => navigate(LIST)}>
        <ArrowLeft size={14} /> Back
      </button>
      <PageHeader
        title={id ? "Edit Announcement" : "Create Announcement"}
        breadcrumb={[{ label: "Content" }, { label: "App Announcements", path: LIST }, { label: id ? "Edit" : "Create" }]}
        description="Configure the popup, choose who sees it and when, and check it in the live preview."
        actions={
          <div className={styles.headerActions}>
            {IS_SAMPLE_DATA && <SampleBadge />}
            {!id && (
              <Button variant="ghost" icon={<Sparkles size={15} />} onClick={() => { setForm(sampleForm()); setChecked(null); }}>
                Fill with sample
              </Button>
            )}
          </div>
        }
      />
    </>
  );

  if (loading) return <>{header}<GlassCard><SkeletonForm fields={8} /></GlassCard></>;
  if (loadError) {
    return (
      <>
        {header}
        <ErrorState
          title={loadError === "notFound" ? "Announcement not found" : "Could not load the announcement"}
          description={loadError === "notFound" ? "It may have been deleted." : "Check your connection and try again."}
          onRetry={loadError === "failed" ? () => { setLoading(true); setLoadError(null); setAttempt((n) => n + 1); } : undefined}
        />
      </>
    );
  }

  const zone = zoneAbbr(form.timezone);
  // Today in the announcement's zone: earlier days cannot be picked.
  const today = utcToZoned(new Date().toISOString(), form.timezone).slice(0, 10);
  const duplicateWarning = warnings.find((w) => w.startsWith("Both buttons"));
  const otherWarnings = warnings.filter((w) => w !== duplicateWarning);

  return (
    <>
      {header}
      {isPublished && (
        <p className={styles.notice} role="note">
          This announcement is {wasStatus === "active" ? "live" : "published"}. Your changes stay in this form - users see nothing new until you choose Save Changes.
        </p>
      )}
      <div className={styles.formLayout}>
        <div className={styles.colConfig}>
          <Section step={1} title="Announcement Details" description="How admins find it, and what it is for.">
            <Field
              label={<LabelWithHint label="Announcement Name (Admin Only)" hint="Visible only in the Admin Portal - users never see it." />}
              required
              error={errors.name}
              helperText={`This name is visible only in the Admin Portal. Users will not see it. ${counter(form.name, LIMITS.name)}`}
            >
              <Input value={form.name} error={!!errors.name} maxLength={LIMITS.name + 20} placeholder="e.g., New Year Special Offer 2027" onChange={(e) => set("name", e.target.value)} />
            </Field>
            <Field
              label={<LabelWithHint label="Announcement Type" hint="Changing the type suggests a badge, buttons and delivery settings. The popup layout stays the same, and anything you changed yourself is kept." />}
              required
              helperText="Suggests a badge label and suitable button actions. You can customize them."
            >
              <Select aria-label="Announcement Type" value={form.type} onChange={(e) => setForm((f) => changeType(f, e.target.value as AnnouncementType))} options={TYPE_OPTIONS} />
            </Field>
          </Section>

          <Section step={2} title="Popup Content" description="Exactly what users see inside the popup.">
            <Field label={<LabelWithHint label="Badge Label" hint="The small label at the top of the popup. It tells users what kind of message this is at a glance." />} required error={errors.badgeLabel} helperText={counter(form.badgeLabel, LIMITS.badge)}>
              <Input value={form.badgeLabel} error={!!errors.badgeLabel} maxLength={LIMITS.badge + 8} placeholder="e.g., SPECIAL OFFER" onChange={(e) => set("badgeLabel", e.target.value.toUpperCase())} />
            </Field>
            <div className={styles.chips} role="group" aria-label="Suggested badge labels">
              {BADGE_PRESETS[form.type].map((p) => (
                <button key={p} type="button" className={cn(styles.chip, form.badgeLabel === p && styles.chipActive)} onClick={() => set("badgeLabel", p)}>
                  {p}
                </button>
              ))}
            </div>
            <Field label="Badge Color" helperText="A sensible default is set from the type - change it if you like.">
              <div className={styles.swatches} role="radiogroup" aria-label="Badge Color">
                {BADGE_COLORS.map((c) => (
                  <button key={c.value} type="button" role="radio" aria-checked={form.badgeColor === c.value} aria-label={c.label} title={c.label} className={cn(styles.swatch, form.badgeColor === c.value && styles.swatchActive)} onClick={() => set("badgeColor", c.value as BadgeColor)}>
                    <span style={{ background: c.hex }} />
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Title (Shown to Users)" required error={errors.title} helperText={`The main heading. Keep it short so it fits on mobile screens. ${counter(form.title, LIMITS.title)}`}>
              <Input value={form.title} error={!!errors.title} maxLength={LIMITS.title + 20} placeholder="Enter a short, clear title." onChange={(e) => set("title", e.target.value)} />
            </Field>
            <Field label="Message (Shown to Users)" required error={errors.message} helperText={`Explain it in simple words - it appears below the title. ${counter(form.message, LIMITS.message)}`}>
              <Textarea value={form.message} error={!!errors.message} rows={4} maxLength={LIMITS.message + 50} placeholder="e.g., Kickstart your fitness journey with 40% off on select plans. Limited time only!" onChange={(e) => set("message", e.target.value)} />
            </Field>
            <Field label={<LabelWithHint label="Image (Optional)" hint="Shown at the top of the popup. Without one, the popup shows a default illustration for the announcement type." />} helperText="Recommended 1200 × 628 px (about 1.91:1). Leave empty for the type's default illustration.">
              <ImageField value={form.imageUrl} onChange={(v) => set("imageUrl", v)} />
            </Field>
          </Section>

          <Section step={3} title="Action Buttons" description="What users can do from the popup.">
            <Field label="Button Layout" helperText="One main action, or an extra secondary action.">
              <Segment<ButtonLayout> label="Button Layout" value={form.buttonLayout} options={[{ value: "one", label: "One Button" }, { value: "two", label: "Two Buttons" }]} onChange={(v) => set("buttonLayout", v)} />
            </Field>
            <div className={styles.buttonGroup}>
              <p className={styles.groupTitle}>Primary Button</p>
              <Field label="Primary Button Text" required error={errors.primaryText} helperText={`The main button users tap. ${counter(form.primaryText, LIMITS.button)}`}>
                <Input value={form.primaryText} error={!!errors.primaryText} maxLength={LIMITS.button + 8} placeholder="e.g., Grab Offer" onChange={(e) => set("primaryText", e.target.value)} />
              </Field>
              <Field label="Primary Button Action" error={errors.primaryAction} helperText={`What happens when users tap the primary button. Options depend on the announcement type (${TYPE_LABEL[form.type]}).`}>
                <Select aria-label="Primary Button Action" value={form.primaryAction.type} error={!!errors.primaryAction} onChange={(e) => set("primaryAction", { type: e.target.value as PrimaryActionType, target: "" })} options={primaryActionOptions(form.type)} />
              </Field>
              <ActionTarget
                prefix="Primary"
                action={form.primaryAction}
                audience={form.audience}
                errors={{ target: errors.primaryTarget, altTarget: errors.primaryAltTarget, targetId: errors.primaryTargetId }}
                onCoachName={setCoachName}
                onChange={(a) => set("primaryAction", a as FormState["primaryAction"])}
              />
            </div>
            {form.buttonLayout === "two" && (
              <div className={styles.buttonGroup}>
                <p className={styles.groupTitle}>Secondary Button</p>
                <Field label="Secondary Button Text" required error={errors.secondaryText} helperText={`An alternative, such as dismissing the popup. ${counter(form.secondaryText, LIMITS.button)}`}>
                  <Input value={form.secondaryText} error={!!errors.secondaryText} maxLength={LIMITS.button + 8} placeholder="e.g., Maybe Later" onChange={(e) => set("secondaryText", e.target.value)} />
                </Field>
                <Field label="Secondary Button Action" error={errors.secondaryAction}>
                  <Select aria-label="Secondary Button Action" value={form.secondaryAction.type} error={!!errors.secondaryAction} onChange={(e) => set("secondaryAction", { type: e.target.value as SecondaryActionType, target: "" })} options={secondaryActionOptions(form.type)} />
                </Field>
                <ActionTarget
                  prefix="Secondary"
                  action={form.secondaryAction}
                  audience={form.audience}
                  errors={{ target: errors.secondaryTarget, targetId: errors.secondaryTargetId }}
                  onChange={(a) => set("secondaryAction", a as FormState["secondaryAction"])}
                />
                {duplicateWarning && <Warning>{duplicateWarning}</Warning>}
              </div>
            )}
          </Section>
        </div>

        <div className={styles.colDelivery}>
          <Section step={4} title="Audience" description="Users outside the audience never see it.">
            <Field label="Target Audience" helperText="Choose which platform users should see this announcement." error={errors.audience}>
              <Select aria-label="Target Audience" value={form.audience} onChange={(e) => set("audience", e.target.value as Audience)} options={AUDIENCE_OPTIONS} />
            </Field>
          </Section>

          <Section step={5} title="Display Frequency" description="How often the same user can see it.">
            <Field label={<LabelWithHint label="Display Frequency" hint={FREQUENCY_OPTIONS.map((o) => `${o.label}: ${FREQUENCY_HELP[o.value]}`).join(" ")} />} helperText={FREQUENCY_HELP[form.frequency]}>
              <Select aria-label="Display Frequency" value={form.frequency} onChange={(e) => set("frequency", e.target.value as Frequency)} options={FREQUENCY_OPTIONS} />
            </Field>
            {form.frequency === "everyOpen" && <Warning>{otherWarnings.find((w) => w.startsWith("Show Every"))}</Warning>}
            <p className={styles.smallNote}>Who has seen or acknowledged it is recorded per user on the server, not only on the phone.</p>
          </Section>

          <Section
            step={6}
            title="Schedule"
            description={form.scheduleMode === "localTime" ? "Times are read on each member's own clock." : `Times are in ${form.timezone} (${zone}).`}
          >
            <div className={styles.priorities} role="radiogroup" aria-label="Schedule mode">
              {SCHEDULE_MODE_OPTIONS.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  role="radio"
                  aria-checked={form.scheduleMode === m.value}
                  className={cn(styles.priority, form.scheduleMode === m.value && styles.priorityActive)}
                  onClick={() => set("scheduleMode", m.value as ScheduleMode)}
                >
                  <strong>{m.label}</strong>
                  <span>{m.description}</span>
                </button>
              ))}
            </div>
            {form.scheduleMode === "localTime" ? (
              <>
                <Field label="Days" required error={errors.windowDays} helperText="Shown on every day from the first to the last day (inclusive), by each member's own calendar.">
                  <div className={styles.zoneRow}>
                    <Input type="date" aria-label="First day" value={form.localWindow.startDay} min={today} error={!!errors.windowDays} onChange={(e) => setWindow("startDay", e.target.value)} />
                    <Input type="date" aria-label="Last day" value={form.localWindow.endDay} min={form.localWindow.startDay || today} error={!!errors.windowDays} onChange={(e) => setWindow("endDay", e.target.value)} />
                  </div>
                </Field>
                <Field label="Daily time window" required error={errors.windowTimes} helperText="From the start time up to (not including) the end time, on the same day. 17:00-18:00 shows at 5 PM India time in India and at 5 PM New York time in New York.">
                  <div className={styles.zoneRow}>
                    <Input type="time" aria-label="Start time" value={form.localWindow.startTime} error={!!errors.windowTimes} onChange={(e) => setWindow("startTime", e.target.value)} />
                    <Input type="time" aria-label="End time" value={form.localWindow.endTime} error={!!errors.windowTimes} onChange={(e) => setWindow("endTime", e.target.value)} />
                  </div>
                </Field>
                {isCompleteWindow(form.localWindow) && (
                  <p className={styles.smallNote} data-testid="local-window-summary">
                    {formatLocalWindow(form.localWindow)}, each member's local time. {LOCAL_STATUS_NOTE}
                  </p>
                )}
              </>
            ) : (
              <>
            <Field label="Start Date & Time" required error={errors.startsAt} helperText="Eligible for display from this moment.">
              <DateTimePicker label="Start Date & Time" value={form.startLocal} timezone={form.timezone} zoneLabel={zone} minDate={today} defaultTime="00:00" error={!!errors.startsAt} onChange={(v) => set("startLocal", v)} />
            </Field>
            <Field label="End Date & Time" required error={errors.endsAt} helperText="Expires automatically after this moment.">
              <DateTimePicker label="End Date & Time" value={form.endLocal} timezone={form.timezone} zoneLabel={zone} minDate={form.startLocal && form.startLocal.slice(0, 10) > today ? form.startLocal.slice(0, 10) : today} defaultTime="23:59" error={!!errors.endsAt} onChange={(v) => set("endLocal", v)} />
            </Field>
              </>
            )}
            <Field
              label={
                <LabelWithHint
                  label="Timezone"
                  hint={
                    form.scheduleMode === "localTime"
                      ? "Each member sees the window on their own clock. This zone is used for the analytics days and the portal's dates."
                      : "The start and end are read in this zone. They are stored in UTC, and this zone is kept for display."
                  }
                />
              }
            >
              <div className={styles.zoneRow}>
                <Select aria-label="Timezone" value={form.timezone} onChange={(e) => set("timezone", e.target.value)} options={TIMEZONES} />
                <Button size="sm" variant="ghost" onClick={() => set("timezone", adminTimezone())}>Use Admin Timezone</Button>
              </div>
            </Field>
          </Section>

          <Section step={7} title="Priority" description="How strongly it interrupts the user.">
            <div className={styles.priorities} role="radiogroup" aria-label="Announcement Priority">
              {PRIORITIES.map((p) => {
                const blocked = form.type === "offer" && p.value === "critical";
                return (
                  <button
                    key={p.value}
                    type="button"
                    role="radio"
                    aria-checked={form.priority === p.value}
                    disabled={blocked}
                    title={blocked ? "Offers cannot block users with a mandatory acknowledgement." : undefined}
                    className={cn(styles.priority, form.priority === p.value && styles.priorityActive, styles[`priority_${p.value}`])}
                    onClick={() => set("priority", p.value as Priority)}
                  >
                    <strong>{p.label}</strong>
                    <span>{blocked ? "Not available for offers." : p.description}</span>
                  </button>
                );
              })}
            </div>
            {errors.priority && <p className={styles.fieldError} role="alert">{errors.priority}</p>}
            {otherWarnings.filter((w) => w.startsWith("Important")).map((w) => <Warning key={w}>{w}</Warning>)}
          </Section>

          <GlassCard className={styles.section}>
            <h2 className={styles.sectionTitle}>How this announcement works</h2>
            <ol className={styles.howList}>
              <li>Configure the popup content.</li>
              <li>Select the users who should see it.</li>
              <li>Set display frequency and schedule.</li>
              <li>Preview the popup on Android and iOS.</li>
              <li>Save as Draft or Publish.</li>
              <li>Eligible users see the popup when they open GoGetFit.</li>
              <li>User interactions are recorded for reporting.</li>
            </ol>
          </GlassCard>

          <div className={styles.actionsBar}>
            {checked && Object.keys(errors).length > 0 && (
              <p className={styles.fieldError} role="alert">
                {Object.keys(errors).length === 1 ? "1 field needs attention." : `${Object.keys(errors).length} fields need attention.`}
              </p>
            )}
            <div className={styles.actionButtons}>
              {!isPublished && (
                <Button onClick={state === "paused" ? () => publish("paused") : saveDraft} disabled={saving}>
                  {state === "paused" ? "Save (stay paused)" : "Save as Draft"}
                </Button>
              )}
              <Button variant="ghost" icon={<Expand size={15} />} onClick={() => setFullscreen(true)}>
                Preview
              </Button>
              {isPublished ? (
                <Button variant="primary" loading={saving} onClick={() => publish("published")}>
                  Save Changes
                </Button>
              ) : (
                <Button variant="primary" loading={saving} onClick={() => publish("published")}>
                  Publish
                </Button>
              )}
            </div>
          </div>
        </div>

        <aside className={styles.colPreview} aria-label="Live preview">
          <GlassCard className={styles.previewCard}>
            <div className={styles.previewHead}>
              <h2 className={styles.sectionTitle}>Live Preview</h2>
              <Hint label="Live Preview" text="Updates as you type. Saved announcements change only when you save." />
            </div>
            <Segment<"android" | "ios"> label="Preview platform" value={platform} options={[{ value: "android", label: "Android" }, { value: "ios", label: "iOS" }]} onChange={setPlatform} />
            <div className={styles.phoneWrap}>
              <PhonePreview content={form} platform={platform} />
            </div>
            <p className={styles.previewNote} data-testid="preview-primary-action">
              {form.primaryText.trim() || "Primary button"} → {actionSummary(form.type, form.primaryAction)}
              {form.primaryAction.targetId && coachName ? ` - ${coachName}` : ""}
            </p>
            <Button variant="ghost" icon={<Maximize2 size={15} />} onClick={() => setFullscreen(true)}>
              Preview Fullscreen
            </Button>
          </GlassCard>
        </aside>
      </div>

      <PreviewModal open={fullscreen} content={form} onClose={() => setFullscreen(false)} />
      <PublishConfirm
        a={confirming?.input ?? null}
        open={!!confirming}
        loading={saving}
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          const then = confirming!.then;
          setConfirming(null);
          void save(then, !isPublished);
        }}
      />
    </>
  );
}
