import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "../../components/layout/PageHeader";
import { GlassCard } from "../../components/ui/GlassCard";
import { Button } from "../../components/ui/Button";
import { Field } from "../../components/forms/Field";
import { Input } from "../../components/forms/Input";
import { Select } from "../../components/forms/Select";
import { Toggle } from "../../components/forms/Toggle";
import { SkeletonForm } from "../../components/feedback/Skeleton";
import { ErrorState } from "../../components/feedback/ErrorState";
import { useToast } from "../../components/feedback/ToastProvider";
import { ApiError } from "../../api/client";
import { resolveMediaUrl } from "../../api/media";
import { listCoaches } from "../../api/coaches";
import { fetchAllPages, PAGE_SIZE } from "../../constants/pagination";
import {
  BANNER_ASPECT,
  BANNER_OUTPUT_WIDTH,
  createBanner,
  deleteBanner,
  getBanner,
  listBanners,
  updateBanner,
  uploadBannerImage,
  uploadBannerMedia,
} from "../../api/banners";
import { CoachImageField } from "../coaches/CoachImageField";
import { BANNER_DESTINATION_TARGET, BANNER_DESTINATIONS, BANNER_MEDIA_TYPES, type BannerDestinationChoice, type BannerInput, type BannerMediaType } from "../../types/content";
import { BannerTalkPicker } from "./BannerTalkPicker";
import { BannerMediaField } from "./BannerMediaField";
import styles from "../users/UserFormPage.module.css";
import segment from "../users/AddUserPage.module.css";
import { cn } from "../../utils/cn";

const IMAGE_HINT = "Recommended 1698 × 900 px (849:450, the app's banner shape). JPEG, PNG or WEBP - saved as JPEG so the app loads it fast. You can position and zoom before saving.";
const LIST = "/content/banners";

/** Which destinations open one record, and what the picker is called. */
const TARGET = BANNER_DESTINATION_TARGET;

interface FormState {
  name: string;
  isActive: boolean;
  /** "Always Visible" in the schedule radio; false = "Date Range". */
  isAlwaysVisible: boolean;
  startDate: string;
  endDate: string;
  /** A string so an empty box stays empty while typing. */
  displayOrder: string;
  destination: BannerDestinationChoice;
  targetId: string;
}

type Errors = Partial<Record<keyof FormState | "image", string>>;

const EMPTY: FormState = { name: "", isActive: true, isAlwaysVisible: false, startDate: "", endDate: "", displayOrder: "", destination: "none", targetId: "" };

const MEDIA_NOUN: Record<BannerMediaType, string> = { image: "image", gif: "GIF", video: "video" };

export function validateBannerForm(form: FormState, hasImage: boolean, mediaType: BannerMediaType = "image"): Errors {
  const errors: Errors = {};
  if (!form.name.trim()) errors.name = "Banner name is required";
  else if (form.name.trim().length > 100) errors.name = "At most 100 characters";
  if (!form.isAlwaysVisible) {
    if (!form.startDate) errors.startDate = "Start date is required";
    if (!form.endDate) errors.endDate = "End date is required";
    else if (form.startDate && form.endDate < form.startDate) errors.endDate = "End date must be on or after the start date";
  }
  const order = Number(form.displayOrder);
  if (!/^\d+$/.test(form.displayOrder.trim()) || order < 1 || order > 10000) errors.displayOrder = "Enter a whole number from 1 to 10000";
  const target = TARGET[form.destination];
  if (target && !form.targetId) errors.targetId = target === "Talk" ? "Choose a video" : `Choose a ${target.toLowerCase()}`;
  if (!hasImage) errors.image = `A banner ${MEDIA_NOUN[mediaType]} is required`;
  return errors;
}

const toInput = (form: FormState): BannerInput => ({
  name: form.name.trim(),
  isActive: form.isActive,
  isAlwaysVisible: form.isAlwaysVisible,
  startDate: form.isAlwaysVisible ? null : form.startDate,
  endDate: form.isAlwaysVisible ? null : form.endDate,
  displayOrder: Number(form.displayOrder),
  destination: form.destination === "talkVideo" ? "talks" : form.destination,
  targetId: TARGET[form.destination] ? form.targetId : null,
});

const message = (cause: unknown, fallback: string) =>
  cause instanceof ApiError && cause.status > 0 && cause.status < 500 ? cause.message : fallback;

export function BannerFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { show } = useToast();

  const [form, setForm] = useState<FormState>(EMPTY);
  const [initial, setInitial] = useState<FormState>(EMPTY);
  const [savedImage, setSavedImage] = useState<string | null>(null);
  const [pendingImage, setPendingImage] = useState<File | null>(null);
  // The media type chosen, and the one the saved file is. A file only counts
  // for the type it was picked for.
  const [mediaType, setMediaType] = useState<BannerMediaType>("image");
  const [savedMediaType, setSavedMediaType] = useState<BannerMediaType>("image");
  const savedForType = savedMediaType === mediaType ? savedImage : null;
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState<"notFound" | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [options, setOptions] = useState<{ Coach?: { label: string; value: string }[]; Talk?: { label: string; value: string }[] }>({});
  const [optionsError, setOptionsError] = useState<string | null>(null);

  const pendingPreview = useMemo(() => (pendingImage ? URL.createObjectURL(pendingImage) : null), [pendingImage]);
  useEffect(() => () => { if (pendingPreview) URL.revokeObjectURL(pendingPreview); }, [pendingPreview]);

  useEffect(() => {
    let cancelled = false;
    if (id) {
      setLoading(true);
      setLoadError(null);
      getBanner(id)
        .then((b) => {
          if (cancelled) return;
          const loaded: FormState = {
            name: b.name, isActive: b.isActive, isAlwaysVisible: b.isAlwaysVisible, startDate: b.startDate ?? "", endDate: b.endDate ?? "",
            displayOrder: String(b.displayOrder), destination: b.destination === "talks" && b.targetId ? "talkVideo" : b.destination, targetId: b.targetId ?? "",
          };
          setForm(loaded);
          setInitial(loaded);
          setSavedImage(b.imageUrl);
          setSavedMediaType(b.mediaType ?? "image");
          setMediaType(b.mediaType ?? "image");
          setLoading(false);
        })
        .catch((cause) => {
          if (cancelled) return;
          setLoadError(cause instanceof ApiError && cause.status === 404 ? "notFound" : "failed");
          setLoading(false);
        });
    } else {
      // A new banner goes last by default.
      listBanners({ page: 1, pageSize: PAGE_SIZE })
        .then((r) => { if (!cancelled) setForm((f) => (f.displayOrder ? f : { ...f, displayOrder: String(r.total + 1) })); })
        .catch(() => { /* the admin types the order instead */ });
    }
    return () => { cancelled = true; };
  }, [id, attempt]);

  // The coach picker loads only when its destination is chosen (the video picker loads its own).
  const target = TARGET[form.destination];
  useEffect(() => {
    if (target !== "Coach" || options[target]) return;
    let cancelled = false;
    setOptionsError(null);
    fetchAllPages((page) => listCoaches({ status: "active", page, pageSize: PAGE_SIZE }))
      .then((rows) => rows.map((c) => ({ value: c.id, label: c.user?.name ?? "Unnamed coach" })))
      .then((list) => { if (!cancelled) setOptions((o) => ({ ...o, [target]: list })); })
      .catch(() => { if (!cancelled) setOptionsError(`Could not load the ${target.toLowerCase()} list.`); });
    return () => { cancelled = true; };
  }, [target, options]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function setSchedule(isAlwaysVisible: boolean) {
    if (isAlwaysVisible === form.isAlwaysVisible) return;
    // Either way the dates start empty: switching back to Date Range asks for them again.
    setForm((f) => ({ ...f, isAlwaysVisible, startDate: "", endDate: "" }));
    setErrors((e) => ({ ...e, startDate: undefined, endDate: undefined }));
  }

  function chooseMediaType(next: BannerMediaType) {
    if (next === mediaType) return;
    // A file picked for the old type never uploads as the new one; the saved
    // media stays until a file of the new type replaces it on save.
    setMediaType(next);
    setPendingImage(null);
    setErrors((e) => ({ ...e, image: undefined }));
  }

  const upload = (bannerId: string, file: File) =>
    mediaType === "image" ? uploadBannerImage(bannerId, file) : uploadBannerMedia(bannerId, mediaType, file);

  function setDestination(destination: BannerDestinationChoice) {
    // A coach or talk chosen for the old destination never travels with the new one.
    setForm((f) => ({ ...f, destination, targetId: "" }));
    setErrors((e) => ({ ...e, targetId: undefined }));
  }

  async function handleSubmit() {
    const next = validateBannerForm(form, Boolean(pendingImage || savedForType), mediaType);
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSaving(true);
    setFormError(null);
    try {
      if (isEdit && id) {
        const before = toInput(initial);
        const after = toInput(form);
        const patch = Object.fromEntries(
          Object.entries(after).filter(([key, value]) => before[key as keyof BannerInput] !== value),
        ) as Partial<BannerInput>;
        if (Object.keys(patch).length > 0) await updateBanner(id, patch);
        if (pendingImage) {
          try {
            await upload(id, pendingImage);
          } catch (cause) {
            // The details are saved; the old media stays until a new one uploads.
            setInitial(form);
            setFormError(message(cause, `Banner details saved, but the new ${MEDIA_NOUN[mediaType]} could not be uploaded. The previous ${MEDIA_NOUN[savedMediaType]} is kept - try again.`));
            return;
          }
        }
        show("Banner updated");
      } else {
        const created = await createBanner(toInput(form));
        try {
          await upload(created.id, pendingImage!);
        } catch (cause) {
          // Never leave a banner without its media: undo the create and let the admin retry.
          await deleteBanner(created.id).catch(() => undefined);
          setFormError(message(cause, `The ${MEDIA_NOUN[mediaType]} could not be uploaded, so the banner was not created. Please try again.`));
          return;
        }
        show("Banner created");
      }
      navigate(LIST);
    } catch (cause) {
      setFormError(message(cause, `Could not ${isEdit ? "update" : "create"} the banner. Please try again.`));
    } finally {
      setSaving(false);
    }
  }

  const header = (
    <>
      <button className={styles.backLink} onClick={() => navigate(LIST)}>
        <ArrowLeft size={14} /> Back
      </button>
      <PageHeader
        title={isEdit ? "Edit Banner" : "Create Banner"}
        breadcrumb={[{ label: "Content" }, { label: "Banner Management", path: LIST }, { label: isEdit ? "Edit" : "Create" }]}
      />
    </>
  );

  if (loading) return <>{header}<GlassCard><SkeletonForm fields={6} /></GlassCard></>;
  if (loadError) {
    return (
      <>
        {header}
        <ErrorState
          title={loadError === "notFound" ? "Banner not found" : "Could not load the banner"}
          description={loadError === "notFound" ? "It may have been deleted." : "Check your connection and try again."}
          onRetry={loadError === "failed" ? () => setAttempt((a) => a + 1) : undefined}
        />
      </>
    );
  }

  const targetOptions = target ? options[target] ?? [] : [];

  return (
    <>
      {header}
      <div className={styles.sections}>
        <GlassCard>
          <p className="text-title" style={{ marginBottom: 16 }}>Banner Media</p>
          <div style={{ maxWidth: 260, marginBottom: 16 }}>
            <Field label="Banner Media Type" required>
              <Select
                aria-label="Banner Media Type"
                value={mediaType}
                onChange={(e) => chooseMediaType(e.target.value as BannerMediaType)}
                options={BANNER_MEDIA_TYPES}
              />
            </Field>
          </div>
          {mediaType === "image" ? (
            <CoachImageField
              label="Banner Image"
              shape="cover"
              aspect={BANNER_ASPECT}
              outputWidth={BANNER_OUTPUT_WIDTH}
              jpeg
              imageUrl={pendingPreview ?? resolveMediaUrl(savedForType)}
              error={errors.image}
              hint={IMAGE_HINT}
              onSelect={(file) => { setPendingImage(file); setErrors((e) => ({ ...e, image: undefined })); }}
              onRemove={() => { setPendingImage(null); if (!pendingImage) setSavedImage(null); }}
            />
          ) : (
            <BannerMediaField
              type={mediaType}
              file={pendingImage}
              savedUrl={resolveMediaUrl(savedForType)}
              error={errors.image}
              onSelect={setPendingImage}
              onError={(problem) => setErrors((e) => ({ ...e, image: problem ?? undefined }))}
            />
          )}
          {pendingImage && savedImage && (
            <p className="text-caption" style={{ marginTop: 6 }}>The new {MEDIA_NOUN[mediaType]} replaces the current {MEDIA_NOUN[savedMediaType]} when you save.</p>
          )}
          {!pendingImage && savedImage && !savedForType && (
            <p className="text-caption" style={{ marginTop: 6 }}>Upload {mediaType === "image" ? "an" : "a"} {MEDIA_NOUN[mediaType]} - it replaces the current {MEDIA_NOUN[savedMediaType]} when you save.</p>
          )}
        </GlassCard>

        <GlassCard>
          <p className="text-title" style={{ marginBottom: 20 }}>Banner Details</p>
          <div className={styles.grid}>
            <Field label="Banner Name" required error={errors.name} helperText="For admins only - the app shows just the image.">
              <Input value={form.name} error={!!errors.name} maxLength={100} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Diwali coach offer" />
            </Field>
            <Field label="Display Order" required error={errors.displayOrder} helperText="1 shows first.">
              <Input type="number" min={1} step={1} value={form.displayOrder} error={!!errors.displayOrder} onChange={(e) => set("displayOrder", e.target.value)} />
            </Field>
            <Field label="Banner Display Schedule" required>
              <div className={segment.segmented} role="radiogroup" aria-label="Banner Display Schedule">
                {[{ value: true, label: "Always Visible" }, { value: false, label: "Date Range" }].map((o) => (
                  <button
                    key={o.label}
                    type="button"
                    role="radio"
                    aria-checked={form.isAlwaysVisible === o.value}
                    className={cn(segment.segment, form.isAlwaysVisible === o.value && segment.segmentActive)}
                    onClick={() => setSchedule(o.value)}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </Field>
            {!form.isAlwaysVisible && (
              <>
                <Field label="Start Date" required error={errors.startDate} helperText="Shows from the start of this day (India time).">
                  <Input type="date" value={form.startDate} error={!!errors.startDate} onChange={(e) => set("startDate", e.target.value)} />
                </Field>
                <Field label="End Date" required error={errors.endDate} helperText="Shows until the end of this day (India time).">
                  <Input type="date" value={form.endDate} min={form.startDate || undefined} error={!!errors.endDate} onChange={(e) => set("endDate", e.target.value)} />
                </Field>
              </>
            )}
            <Field label="Destination" required>
              <Select
                aria-label="Destination"
                value={form.destination}
                onChange={(e) => setDestination(e.target.value as BannerDestinationChoice)}
                options={BANNER_DESTINATIONS}
              />
            </Field>
            {target === "Talk" && (
              <div style={{ gridColumn: "1 / -1" }}>
                <Field label="Talks Video" required>
                  <BannerTalkPicker value={form.targetId} error={errors.targetId} onChange={(id) => set("targetId", id)} />
                </Field>
              </div>
            )}
            {target === "Coach" && (
              <Field label={target} required error={errors.targetId ?? optionsError ?? undefined}>
                <Select
                  aria-label={target}
                  value={form.targetId}
                  error={!!errors.targetId}
                  placeholder={options[target] ? `Choose a ${target.toLowerCase()}` : "Loading..."}
                  onChange={(e) => set("targetId", e.target.value)}
                  options={
                    form.targetId && !targetOptions.some((o) => o.value === form.targetId)
                      ? [{ value: form.targetId, label: `Current ${target.toLowerCase()} (no longer available)` }, ...targetOptions]
                      : targetOptions
                  }
                />
              </Field>
            )}
            <Field label="Status" required>
              <Toggle checked={form.isActive} onChange={(v) => set("isActive", v)} label={form.isActive ? "Active" : "Inactive"} />
            </Field>
          </div>
        </GlassCard>

        {formError && <p role="alert" style={{ color: "var(--status-error, #e5484d)" }}>{formError}</p>}

        <div className={styles.footer}>
          <Button variant="ghost" disabled={saving} onClick={() => navigate(LIST)}>Cancel</Button>
          <Button variant="primary" loading={saving} onClick={handleSubmit}>
            {saving ? "Saving..." : isEdit ? "Update Banner" : "Create Banner"}
          </Button>
        </div>
      </div>
    </>
  );
}
