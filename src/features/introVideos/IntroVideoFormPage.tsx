import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Film, ImageOff, Plus, X } from "lucide-react";
import { PageHeader } from "../../components/layout/PageHeader";
import { GlassCard } from "../../components/ui/GlassCard";
import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import { Field } from "../../components/forms/Field";
import { Input } from "../../components/forms/Input";
import { Textarea } from "../../components/forms/Textarea";
import { FileUploader, toUploadedFile, type UploadedFile } from "../../components/media/FileUploader";
import { SkeletonForm } from "../../components/feedback/Skeleton";
import { ErrorState } from "../../components/feedback/ErrorState";
import { useToast } from "../../components/feedback/ToastProvider";
import {
  createIntroVideo,
  getIntroVideo,
  removeIntroVideoFile,
  removeIntroVideoThumbnail,
  updateIntroVideo,
  uploadIntroVideoFile,
  uploadIntroVideoThumbnail,
} from "../../api/introVideos";
import { resolveMediaUrl } from "../../api/media";
import { ApiError } from "../../api/client";
import { INTRO_VIDEO_LIMITS as L, type IntroVideo, type IntroVideoInput } from "../../types/introVideo";
import styles from "../users/UserFormPage.module.css";

/**
 * Add / Edit Introductory Video, backed by /api/admin/intro-videos - the
 * Workout form's pattern: the record is saved first and the files uploaded
 * against its id; on edit a file is only sent when a new one was chosen, and a
 * stored file removed in the form is deleted on save.
 */

const BASE = "/fitness/intro-videos";

interface FormState {
  title: string;
  subtitle: string;
  position: string;
  durationSeconds: string;
  description: string;
  whatYoullLearn: string[];
  notes: string;
  tips: string;
}

const EMPTY: FormState = {
  title: "", subtitle: "", position: "", durationSeconds: "", description: "", whatYoullLearn: [""], notes: "", tips: "",
};

const asFormState = (v: IntroVideo): FormState => ({
  title: v.title,
  subtitle: v.subtitle ?? "",
  position: String(v.position),
  durationSeconds: v.durationSeconds == null ? "" : String(v.durationSeconds),
  description: v.description ?? "",
  whatYoullLearn: v.whatYoullLearn.length ? [...v.whatYoullLearn] : [""],
  notes: v.notes ?? "",
  tips: v.tips ?? "",
});

/** The chosen file's length in whole seconds, read by the browser; null if it cannot tell. */
function readVideoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    if (typeof URL.createObjectURL !== "function") return resolve(null);
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const done = (value: number | null) => {
      URL.revokeObjectURL(url);
      resolve(value);
    };
    video.preload = "metadata";
    video.onloadedmetadata = () => done(Number.isFinite(video.duration) ? Math.round(video.duration) : null);
    video.onerror = () => done(null);
    video.src = url;
  });
}

type Errors = Partial<Record<keyof FormState, string>>;

export function IntroVideoFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { show } = useToast();

  const [form, setForm] = useState<FormState>(EMPTY);
  const [video, setVideo] = useState<IntroVideo | null>(null);
  const [thumbFiles, setThumbFiles] = useState<UploadedFile[]>([]);
  const [videoFiles, setVideoFiles] = useState<UploadedFile[]>([]);
  const [pendingThumb, setPendingThumb] = useState<File | null>(null);
  const [pendingVideo, setPendingVideo] = useState<File | null>(null);
  /** A stored file the admin removed: deleted on save. */
  const [dropThumb, setDropThumb] = useState(false);
  const [dropVideo, setDropVideo] = useState(false);

  const [loading, setLoading] = useState(isEdit);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Errors>({});

  useEffect(() => {
    if (!id) return;
    let stale = false;
    setLoading(true);
    setLoadFailed(false);
    getIntroVideo(id)
      .then((v) => {
        if (stale) return;
        setVideo(v);
        setForm(asFormState(v));
        const thumb = resolveMediaUrl(v.thumbnail?.url);
        setThumbFiles(
          thumb ? [{ id: "existing", name: "Current thumbnail", sizeLabel: "", previewUrl: thumb, progress: 100, status: "done" }] : [],
        );
        setVideoFiles(
          v.video?.url ? [{ id: "existing", name: "Current video (.mp4)", sizeLabel: "", progress: 100, status: "done" }] : [],
        );
      })
      .catch(() => {
        if (!stale) setLoadFailed(true);
      })
      .finally(() => {
        if (!stale) setLoading(false);
      });
    return () => {
      stale = true;
    };
  }, [id]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function setLearn(i: number, value: string) {
    setForm((f) => ({ ...f, whatYoullLearn: f.whatYoullLearn.map((item, j) => (j === i ? value : item)) }));
  }

  const wholeNumber = (raw: string, min: number, max: number) => {
    if (!/^\d+$/.test(raw.trim())) return null;
    const n = Number(raw.trim());
    return n >= min && n <= max ? n : null;
  };

  function validate(): boolean {
    const next: Errors = {};
    if (!form.title.trim()) next.title = "Title is required";
    else if (form.title.trim().length > L.title) next.title = `At most ${L.title} characters`;
    if (form.subtitle.trim().length > L.subtitle) next.subtitle = `At most ${L.subtitle} characters`;
    if (!form.description.trim()) next.description = "Description is required";
    else if (form.description.trim().length > L.description) next.description = `At most ${L.description} characters`;
    if (form.position.trim() && wholeNumber(form.position, 1, L.maxPosition) == null) {
      next.position = `A whole number from 1 to ${L.maxPosition}`;
    }
    if (form.durationSeconds.trim() && wholeNumber(form.durationSeconds, 0, L.maxDurationSeconds) == null) {
      next.durationSeconds = `A whole number of seconds (up to ${L.maxDurationSeconds})`;
    }
    const items = form.whatYoullLearn.map((s) => s.trim()).filter(Boolean);
    if (items.length > L.learnItems) next.whatYoullLearn = `At most ${L.learnItems} points`;
    else if (items.some((s) => s.length > L.learnItem)) next.whatYoullLearn = `Each point at most ${L.learnItem} characters`;
    if (form.notes.trim().length > L.note) next.notes = `At most ${L.note} characters`;
    if (form.tips.trim().length > L.note) next.tips = `At most ${L.note} characters`;
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit() {
    if (!validate()) return;
    setSaving(true);
    try {
      const orNull = (s: string) => (s.trim() === "" ? null : s.trim());
      const payload: IntroVideoInput = {
        title: form.title.trim(),
        subtitle: orNull(form.subtitle),
        description: form.description.trim(),
        whatYoullLearn: form.whatYoullLearn.map((s) => s.trim()).filter(Boolean),
        notes: orNull(form.notes),
        tips: orNull(form.tips),
        durationSeconds: form.durationSeconds.trim() === "" ? null : Number(form.durationSeconds.trim()),
        // Left empty on a new video: placed after the last one.
        ...(form.position.trim() ? { position: Number(form.position.trim()) } : {}),
      };

      const saved = isEdit && id ? await updateIntroVideo(id, payload) : await createIntroVideo(payload);

      if (pendingThumb) await uploadIntroVideoThumbnail(saved.id, pendingThumb);
      else if (dropThumb && video?.thumbnail) await removeIntroVideoThumbnail(saved.id);
      if (pendingVideo) await uploadIntroVideoFile(saved.id, pendingVideo);
      else if (dropVideo && video?.video) await removeIntroVideoFile(saved.id);

      show(isEdit ? "Introductory video updated" : "Introductory video created");
      navigate(BASE);
    } catch (error) {
      show(error instanceof ApiError ? error.message : "Could not save this video. Please try again.", "error");
    } finally {
      setSaving(false);
    }
  }

  const thumbPreview = thumbFiles[0]?.previewUrl ?? null;

  if (loading) return <GlassCard><SkeletonForm fields={8} /></GlassCard>;

  if (loadFailed) {
    return (
      <GlassCard>
        <ErrorState
          title="Could not load this video"
          description="The introductory videos could not be reached, or this video no longer exists."
          onRetry={() => navigate(BASE)}
        />
      </GlassCard>
    );
  }

  return (
    <>
      <button className={styles.backLink} onClick={() => navigate(-1)}>
        <ArrowLeft size={14} /> Back
      </button>
      <PageHeader
        title={isEdit ? "Edit Introductory Video" : "Add Introductory Video"}
        breadcrumb={[
          { label: "Fitness", path: BASE },
          { label: "Introductory Videos", path: BASE },
          { label: isEdit ? "Edit" : "Add" },
        ]}
        description={video?.status === "archived" ? "Archived - not shown in the app until restored." : undefined}
      />

      <div className={styles.sections}>
        <GlassCard>
          <p className="text-title" style={{ marginBottom: 20 }}>Lesson</p>
          <div className={styles.grid}>
            <Field label="Title" required error={errors.title}>
              <Input value={form.title} maxLength={L.title} error={!!errors.title} onChange={(e) => set("title", e.target.value)} />
            </Field>
            <Field label="Subtitle" error={errors.subtitle}>
              <Input value={form.subtitle} maxLength={L.subtitle} onChange={(e) => set("subtitle", e.target.value)} placeholder="Optional" />
            </Field>
            <Field label="Lesson Order" error={errors.position} helperText={isEdit ? "1 is shown first." : "Leave empty to add it after the last one."}>
              <Input inputMode="numeric" value={form.position} error={!!errors.position} onChange={(e) => set("position", e.target.value)} />
            </Field>
            <Field label="Duration (seconds)" error={errors.durationSeconds} helperText="Optional. Filled in from the video you choose.">
              <Input inputMode="numeric" value={form.durationSeconds} error={!!errors.durationSeconds} onChange={(e) => set("durationSeconds", e.target.value)} />
            </Field>
          </div>

          <div style={{ marginTop: 16, display: "grid", gap: 16 }}>
            <Field label="About this video" required error={errors.description} helperText={`${form.description.length}/${L.description}`}>
              <Textarea
                rows={4}
                maxLength={L.description}
                value={form.description}
                error={!!errors.description}
                onChange={(e) => set("description", e.target.value)}
              />
            </Field>

            <Field label="What you'll learn" error={errors.whatYoullLearn} helperText={`Up to ${L.learnItems} points.`}>
              <div style={{ display: "grid", gap: 8 }}>
                {form.whatYoullLearn.map((item, i) => (
                  <div key={i} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Input
                        aria-label={`Learning point ${i + 1}`}
                        value={item}
                        maxLength={L.learnItem}
                        onChange={(e) => setLearn(i, e.target.value)}
                      />
                    </div>
                    <IconButton
                      icon={<X size={14} />}
                      label={`Remove point ${i + 1}`}
                      size="sm"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          whatYoullLearn: f.whatYoullLearn.length > 1 ? f.whatYoullLearn.filter((_, j) => j !== i) : [""],
                        }))
                      }
                    />
                  </div>
                ))}
                <div>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Plus size={14} />}
                    disabled={form.whatYoullLearn.length >= L.learnItems}
                    onClick={() => setForm((f) => ({ ...f, whatYoullLearn: [...f.whatYoullLearn, ""] }))}
                  >
                    Add point
                  </Button>
                </div>
              </div>
            </Field>

            <Field label="Helpful notes" error={errors.notes}>
              <Textarea rows={3} maxLength={L.note} value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Optional" />
            </Field>
            <Field label="Tips" error={errors.tips}>
              <Textarea rows={3} maxLength={L.note} value={form.tips} onChange={(e) => set("tips", e.target.value)} placeholder="Optional" />
            </Field>
          </div>
        </GlassCard>

        <GlassCard>
          <p className="text-title" style={{ marginBottom: 20 }}>Media</p>

          {(thumbPreview || video?.video) && (
            <div
              style={{
                display: "flex", gap: 16, alignItems: "flex-start", marginBottom: 20,
                padding: 16, borderRadius: 10, border: "1px solid var(--glass-border)", background: "var(--glass-fill)",
              }}
            >
              <div
                style={{
                  width: 240, height: 135, borderRadius: 8, overflow: "hidden", flexShrink: 0,
                  background: "var(--glass-fill-bright)", display: "flex", alignItems: "center", justifyContent: "center",
                }}
              >
                {thumbPreview ? (
                  <img src={thumbPreview} alt="Video thumbnail" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                ) : (
                  <ImageOff size={22} color="var(--text-muted)" aria-label="No thumbnail" />
                )}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
                <span style={{ fontWeight: 600 }}>
                  {pendingThumb ? "New thumbnail (not saved yet)" : thumbPreview ? "Current thumbnail" : "No thumbnail"}
                </span>
                <span className="text-caption">
                  {pendingVideo
                    ? "A new MP4 will be uploaded when you save."
                    : video?.video && !dropVideo
                      ? "An MP4 is stored for this video."
                      : "No video stored - it will not appear in the app until one is uploaded."}
                </span>
              </div>
            </div>
          )}

          <div style={{ display: "grid", gap: 16 }}>
            <Field label="Thumbnail" helperText="JPG, JPEG or PNG only">
              <FileUploader
                accept="image/jpeg,image/jpg,image/png"
                acceptLabel="JPG, JPEG, PNG"
                files={thumbFiles}
                onAdd={(list) => {
                  const file = list[0];
                  if (!file) return;
                  setPendingThumb(file);
                  setDropThumb(false);
                  setThumbFiles([toUploadedFile(file, "pending-thumb")]);
                }}
                onRemove={() => {
                  setPendingThumb(null);
                  setDropThumb(Boolean(video?.thumbnail));
                  setThumbFiles([]);
                }}
              />
            </Field>

            <Field
              label="Video"
              helperText={
                video?.video
                  ? "An MP4 is already stored. Choosing a new file replaces it; leaving this alone keeps it."
                  : "MP4 only. Required for the video to appear in the app."
              }
            >
              <FileUploader
                accept="video/mp4"
                acceptLabel="MP4"
                files={videoFiles}
                onAdd={(list) => {
                  const file = list[0];
                  if (!file) return;
                  setPendingVideo(file);
                  setDropVideo(false);
                  setVideoFiles([toUploadedFile(file, "pending-video")]);
                  void readVideoDuration(file).then((seconds) => {
                    if (seconds != null) setForm((f) => ({ ...f, durationSeconds: String(seconds) }));
                  });
                }}
                onRemove={() => {
                  setPendingVideo(null);
                  setDropVideo(Boolean(video?.video));
                  setVideoFiles([]);
                }}
              />
            </Field>

            {video?.video?.url && !pendingVideo && !dropVideo && (
              <p className="text-caption" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Film size={13} /> Stored video kept unless you choose a new one or remove it.
              </p>
            )}
          </div>
        </GlassCard>

        <div className={styles.footer}>
          <Button variant="ghost" onClick={() => navigate(-1)}>Cancel</Button>
          <Button variant="primary" loading={saving} onClick={handleSubmit}>
            {isEdit ? "Update Video" : "Create Video"}
          </Button>
        </div>
      </div>
    </>
  );
}
