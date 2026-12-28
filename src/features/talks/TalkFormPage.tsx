import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, CheckCircle2, ExternalLink, Loader2, RefreshCw, Clapperboard } from "lucide-react";
import { PageHeader } from "../../components/layout/PageHeader";
import { GlassCard } from "../../components/ui/GlassCard";
import { Button } from "../../components/ui/Button";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { Field } from "../../components/forms/Field";
import { Input } from "../../components/forms/Input";
import { Textarea } from "../../components/forms/Textarea";
import { Toggle } from "../../components/forms/Toggle";
import { FileUploader } from "../../components/media/FileUploader";
import { ImageCropDialog } from "../../components/media/ImageCropDialog";
import { MetricCard } from "../../components/charts/MetricCard";
import { SkeletonForm } from "../../components/feedback/Skeleton";
import { ErrorState } from "../../components/feedback/ErrorState";
import { useToast } from "../../components/feedback/ToastProvider";
import {
  createTalk,
  getTalk,
  previewTalk,
  publishTalk,
  refreshTalkMetadata,
  removeTalkThumbnail,
  unpublishTalk,
  updateTalk,
  uploadTalkThumbnail,
} from "../../api/talks";
import { resolveMediaUrl } from "../../api/media";
import { ApiError } from "../../api/client";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { formatDate } from "../../utils/format";
import {
  TALK_LIMITS as L,
  youtubeVideoIdOf,
  type Talk,
  type TalkInput,
  type TalkPreview,
} from "../../types/talk";
import { formatDuration, metadataBadge, parseDuration, statusBadge } from "./talkFormat";
import { TALKS_BASE } from "./TalksListPage";
import styles from "../users/UserFormPage.module.css";

/**
 * Add / edit a Talk. Adding starts from a YouTube link: once it is pasted the
 * server resolves it and fetches the title, channel and thumbnail (YouTube
 * oEmbed), shown as a preview. The admin only types what YouTube does not
 * give - a description, and optionally the duration and upload date - and
 * can replace the thumbnail. Editing never asks for the video again.
 */

type PreviewState =
  | { kind: "idle" }
  | { kind: "invalid" }
  | { kind: "loading" }
  | { kind: "ready"; preview: TalkPreview }
  | { kind: "error"; message: string };

/** A fresh form per talk: moving from Add to an existing talk (or between talks) never carries state over. */
export function TalkFormPage() {
  const { id } = useParams();
  return <TalkForm key={id ?? "new"} id={id} />;
}

function TalkForm({ id }: { id?: string }) {
  const isNew = !id;
  const navigate = useNavigate();
  const { show } = useToast();

  const [talk, setTalk] = useState<Talk | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [url, setUrl] = useState("");
  const [preview, setPreview] = useState<PreviewState>({ kind: "idle" });
  const [title, setTitle] = useState("");
  const [titleTouched, setTitleTouched] = useState(false);
  const [channelName, setChannelName] = useState("");
  const [channelTouched, setChannelTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [featured, setFeatured] = useState(false);
  const [displayOrder, setDisplayOrder] = useState("100");
  const [duration, setDuration] = useState("");
  const [uploadDate, setUploadDate] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [cropSource, setCropSource] = useState<File | null>(null);
  const [pendingThumb, setPendingThumb] = useState<Blob | null>(null);
  const [pendingThumbUrl, setPendingThumbUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState<"draft" | "publish" | "refresh" | null>(null);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);

  const fill = useCallback((t: Talk) => {
    setTalk(t);
    setUrl(t.youtubeUrl);
    setTitle(t.title);
    setChannelName(t.channelName ?? "");
    setDescription(t.description);
    setFeatured(t.isFeatured);
    setDisplayOrder(String(t.displayOrder));
    setDuration(formatDuration(t.durationSeconds) ?? "");
    // publishedAt is a calendar day (YouTube's upload date), sent as yyyy-mm-dd
    // and stored at UTC midnight - so its UTC date is the day, in every zone.
    setUploadDate(t.publishedAt ? t.publishedAt.slice(0, 10) : "");
  }, []);

  useEffect(() => {
    if (isNew) return;
    getTalk(id!)
      .then(fill)
      .catch((e) => setLoadError(e instanceof ApiError ? e.message : "Could not load this talk"));
  }, [id, isNew, fill]);

  // Adding: resolve the pasted link (debounced) - the server validates it,
  // fetches YouTube's metadata and says if the video is already in Talks.
  const debouncedUrl = useDebouncedValue(url, 450);
  useEffect(() => {
    if (!isNew) return;
    const text = debouncedUrl.trim();
    if (!text) return setPreview({ kind: "idle" });
    if (!youtubeVideoIdOf(text)) return setPreview({ kind: "invalid" });
    let cancelled = false;
    setPreview({ kind: "loading" });
    previewTalk(text)
      .then((p) => {
        if (cancelled) return;
        setPreview({ kind: "ready", preview: p });
        if (p.metadata) {
          if (!titleTouched) setTitle(p.metadata.title);
          if (!channelTouched) setChannelName(p.metadata.channelName ?? "");
        }
      })
      .catch((e) => !cancelled && setPreview({ kind: "error", message: e instanceof ApiError ? e.message : "Could not check this link" }));
    return () => {
      cancelled = true;
    };
    // The typed title / channel only decide whether to overwrite; they do not re-run the lookup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedUrl, isNew]);

  useEffect(() => () => {
    if (pendingThumbUrl) URL.revokeObjectURL(pendingThumbUrl);
  }, [pendingThumbUrl]);

  const ready = preview.kind === "ready" ? preview.preview : null;
  const existing = ready?.existing ?? null;
  const fetchedTitle = ready?.metadata?.title ?? null;
  const fetchedChannel = ready?.metadata?.channelName ?? null;

  const thumbnailShown =
    pendingThumbUrl ?? resolveMediaUrl(talk?.thumbnailUrl ?? null) ?? ready?.metadata?.thumbnailUrl ?? null;

  function validate(publish: boolean): { input: TalkInput } | null {
    const next: Record<string, string> = {};
    if (isNew && !youtubeVideoIdOf(url)) next.url = "Paste a YouTube video link";
    if (isNew && existing) next.url = "This video is already in Talks";
    const order = Number(displayOrder);
    if (!Number.isInteger(order) || order < 0 || order > L.maxDisplayOrder) next.displayOrder = `A whole number from 0 to ${L.maxDisplayOrder}`;
    const seconds = parseDuration(duration);
    if (seconds === undefined) next.duration = "Use minutes:seconds, e.g. 12:34";
    if (publish && !title.trim()) next.title = "A title is needed to publish";
    setErrors(next);
    if (Object.keys(next).length) return null;

    const input: TalkInput = {
      description: description.trim(),
      isFeatured: featured,
      displayOrder: order,
      durationSeconds: seconds ?? null,
      publishedAt: uploadDate || null,
    };
    if (isNew) {
      input.youtubeUrl = url.trim();
      // Only what differs from YouTube is sent as the admin's own.
      if (title.trim() && title.trim() !== fetchedTitle) input.title = title.trim();
      if (channelName.trim() && channelName.trim() !== fetchedChannel) input.channelName = channelName.trim();
    } else {
      if (title.trim() !== talk!.title) input.title = title.trim();
      if (channelName.trim() !== (talk!.channelName ?? "")) input.channelName = channelName.trim();
    }
    return { input };
  }

  async function save(publish: boolean) {
    const v = validate(publish);
    if (!v) return;
    setSaving(publish ? "publish" : "draft");
    try {
      let saved = isNew
        ? await createTalk({ ...v.input, status: publish ? "published" : "draft" })
        : await updateTalk(talk!.id, v.input);
      if (pendingThumb) {
        saved = await uploadTalkThumbnail(saved.id, pendingThumb);
        setPendingThumb(null);
        setPendingThumbUrl(null);
      }
      if (!isNew && publish && saved.status !== "published") saved = await publishTalk(saved.id);
      show(publish ? "Talk published" : isNew ? "Talk saved as draft" : "Changes saved");
      if (isNew) navigate(`${TALKS_BASE}/${saved.id}/edit`, { replace: true });
      else fill(saved);
    } catch (e) {
      show(e instanceof ApiError ? e.message : "Could not save the talk", "error");
      // Someone added the same video meanwhile: show the link to it.
      if (e instanceof ApiError && e.code === "TALK_DUPLICATE") {
        previewTalk(url.trim()).then((p) => setPreview({ kind: "ready", preview: p })).catch(() => {});
      }
    } finally {
      setSaving(null);
    }
  }

  async function refresh() {
    if (!talk) return;
    setSaving("refresh");
    try {
      const t = await refreshTalkMetadata(talk.id);
      fill(t);
      show(t.metadataStatus === "complete" ? "Metadata refreshed from YouTube" : (t.metadataError ?? "YouTube metadata unavailable"), t.metadataStatus === "complete" ? "success" : "error");
    } catch (e) {
      show(e instanceof ApiError ? e.message : "Could not refresh", "error");
    } finally {
      setSaving(null);
    }
  }

  async function useYouTubeThumbnail() {
    if (pendingThumb) {
      setPendingThumb(null);
      setPendingThumbUrl(null);
      return;
    }
    if (!talk?.customThumbnail) return;
    try {
      fill(await removeTalkThumbnail(talk.id));
      show("Using YouTube's thumbnail");
    } catch (e) {
      show(e instanceof ApiError ? e.message : "Could not change the thumbnail", "error");
    }
  }

  async function doUnpublish() {
    if (!talk) return;
    setConfirmUnpublish(false);
    try {
      fill(await unpublishTalk(talk.id));
      show("Talk unpublished");
    } catch (e) {
      show(e instanceof ApiError ? e.message : "Could not unpublish", "error");
    }
  }

  if (loadError) return <ErrorState title="Could not load the talk" description={loadError} onRetry={() => window.location.reload()} />;
  if (!isNew && !talk) return <SkeletonForm />;

  const badge = talk ? statusBadge(talk) : null;
  const metaStatus = talk?.metadataStatus ?? ready?.metadataStatus ?? null;

  return (
    <>
      <button type="button" className={styles.backLink} onClick={() => navigate(TALKS_BASE)}>
        <ArrowLeft size={14} /> Talks
      </button>
      <PageHeader
        title={isNew ? "Add Talk" : "Edit Talk"}
        breadcrumb={[{ label: "Content" }, { label: "Talks" }, { label: isNew ? "Add" : "Edit" }]}
        actions={badge ? <StatusBadge label={badge.label} tone={badge.tone} /> : undefined}
      />

      <div className={styles.sections}>
        <GlassCard>
          <p className="text-title" style={{ marginBottom: 16 }}>YouTube video</p>
          {isNew ? (
            <Field
              label="YouTube Video URL"
              required
              error={errors.url ?? (preview.kind === "invalid" ? "This is not a YouTube video link" : undefined)}
              helperText="youtu.be, youtube.com/watch, /shorts or /embed links"
            >
              <Input
                aria-label="YouTube Video URL"
                placeholder="https://youtu.be/..."
                value={url}
                autoFocus
                error={!!errors.url || preview.kind === "invalid"}
                onChange={(e) => setUrl(e.target.value)}
              />
            </Field>
          ) : (
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <code data-testid="talk-youtube-url">{talk!.youtubeUrl}</code>
              <Button variant="ghost" size="sm" icon={<ExternalLink size={14} />} onClick={() => window.open(talk!.youtubeUrl, "_blank", "noopener,noreferrer")}>
                Open on YouTube
              </Button>
            </div>
          )}

          {isNew && preview.kind === "loading" && (
            <p className="text-caption" style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 12 }}>
              <Loader2 size={14} className="spin" /> Fetching details from YouTube...
            </p>
          )}
          {isNew && preview.kind === "error" && (
            <p className="text-caption" role="alert" style={{ color: "var(--status-error, #ef4444)", marginTop: 12 }}>{preview.message}</p>
          )}
          {existing && (
            <div data-testid="talk-duplicate" role="alert" style={{ marginTop: 12, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <AlertTriangle size={16} color="var(--status-warning, #f59e0b)" />
              <span>This video is already in Talks{existing.title ? `: "${existing.title}"` : ""}.</span>
              <Button variant="secondary" size="sm" onClick={() => navigate(`${TALKS_BASE}/${existing.id}/edit`)}>Edit existing talk</Button>
            </div>
          )}

          {(ready || talk) && (
            <div data-testid="talk-preview" style={{ display: "flex", gap: 16, marginTop: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
              <div
                style={{
                  width: 240, aspectRatio: "16 / 9", borderRadius: 12, overflow: "hidden", flexShrink: 0,
                  background: "var(--glass-fill-bright)", border: "1px solid var(--glass-border)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}
              >
                {thumbnailShown ? (
                  <img data-testid="talk-thumbnail" src={thumbnailShown} alt="Thumbnail" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : (
                  <Clapperboard size={28} color="var(--text-muted)" aria-label="No thumbnail" />
                )}
              </div>
              <div style={{ display: "grid", gap: 6, minWidth: 220, flex: 1 }}>
                <strong>{title || <em>No title from YouTube - add one below</em>}</strong>
                <span className="text-caption">{channelName || "Channel unknown"}</span>
                {metaStatus && (
                  <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    {metaStatus === "complete" ? <CheckCircle2 size={14} color="var(--status-success, #22c55e)" /> : <AlertTriangle size={14} color="var(--status-warning, #f59e0b)" />}
                    <StatusBadge {...metadataBadge(metaStatus)} />
                  </span>
                )}
                {(talk?.metadataError ?? ready?.error) && metaStatus !== "complete" && (
                  <span className="text-caption">{talk?.metadataError ?? ready?.error} - fill in the details by hand.</span>
                )}
                {talk && (
                  <span className="text-caption">
                    {talk.metadataFetchedAt ? `Fetched ${formatDate(talk.metadataFetchedAt)}` : "Never fetched"}
                    {talk.metadataStale ? " - due a refresh" : ""}
                  </span>
                )}
                {talk && (
                  <div>
                    <Button variant="secondary" size="sm" icon={<RefreshCw size={14} />} loading={saving === "refresh"} disabled={saving !== null} onClick={refresh}>
                      Refresh Metadata
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}
        </GlassCard>

        <GlassCard>
          <p className="text-title" style={{ marginBottom: 20 }}>Details</p>
          <Field label="Video title" error={errors.title} helperText={`${title.length}/${L.title} - from YouTube; edit only if needed`}>
            <Input aria-label="Video title" value={title} maxLength={L.title} error={!!errors.title} onChange={(e) => { setTitle(e.target.value); setTitleTouched(true); }} />
          </Field>
          <Field label="Description" helperText={`${description.length}/${L.description} - YouTube does not share descriptions, so add one here`}>
            <Textarea aria-label="Description" rows={4} value={description} maxLength={L.description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <div className={styles.grid}>
            <Field label="Channel name" helperText="Filled in from YouTube">
              <Input aria-label="Channel name" value={channelName} maxLength={L.channelName} onChange={(e) => { setChannelName(e.target.value); setChannelTouched(true); }} />
            </Field>
            <Field label="Display order" error={errors.displayOrder} helperText="Lower numbers show first in the app.">
              <Input aria-label="Display order" inputMode="numeric" value={displayOrder} error={!!errors.displayOrder} onChange={(e) => setDisplayOrder(e.target.value)} />
            </Field>
            <Field label="Featured" helperText="Featured talks lead the TALKS tab in a carousel - up to 3.">
              <Toggle checked={featured} onChange={setFeatured} label="Feature this talk" />
            </Field>
            <Field label="Duration (optional)" error={errors.duration} helperText="minutes:seconds - YouTube does not share it without an API key">
              <Input aria-label="Duration" placeholder="12:34" value={duration} error={!!errors.duration} onChange={(e) => setDuration(e.target.value)} />
            </Field>
            <Field label="YouTube upload date (optional)">
              <Input aria-label="Upload date" type="date" value={uploadDate} onChange={(e) => setUploadDate(e.target.value)} />
            </Field>
          </div>
        </GlassCard>

        <GlassCard>
          <p className="text-title" style={{ marginBottom: 12 }}>Thumbnail</p>
          <p className="text-caption" style={{ marginBottom: 12 }}>
            {pendingThumb ? "Your thumbnail - saved with the talk." : talk?.customThumbnail ? "Your own thumbnail." : "YouTube's thumbnail is used. Replace it only if needed."}
          </p>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <FileUploader
              accept="image/jpeg,image/png"
              acceptLabel="JPG, PNG"
              files={[]}
              onAdd={(list) => list[0] && setCropSource(list[0])}
              onRemove={() => {}}
              hint="Upload a replacement - you can crop it to 16:9."
            />
            {(pendingThumb || talk?.customThumbnail) && (
              <Button variant="ghost" size="sm" onClick={useYouTubeThumbnail}>Use YouTube thumbnail</Button>
            )}
          </div>
        </GlassCard>

        {talk && (
          <GlassCard>
            <p className="text-title" style={{ marginBottom: 16 }}>Engagement</p>
            <div data-testid="talk-engagement" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12 }}>
              <MetricCard label="Opened on YouTube" value={String(talk.counts.opens)} />
              <MetricCard label="Hi-Fi" value={String(talk.counts.hifi)} />
              <MetricCard label="Saves" value={String(talk.counts.saves)} />
              <MetricCard label="Shares" value={String(talk.counts.shares)} />
            </div>
          </GlassCard>
        )}

        <div className={styles.footer}>
          <Button variant="ghost" onClick={() => navigate(TALKS_BASE)}>Cancel</Button>
          {talk?.status === "published" && (
            <Button variant="secondary" onClick={() => setConfirmUnpublish(true)}>Unpublish</Button>
          )}
          <Button variant="secondary" loading={saving === "draft"} disabled={saving !== null || (isNew && !!existing)} onClick={() => save(false)}>
            {isNew ? "Save as Draft" : "Save changes"}
          </Button>
          {talk?.status !== "published" && talk?.status !== "archived" && (
            <Button variant="primary" loading={saving === "publish"} disabled={saving !== null || (isNew && !!existing)} onClick={() => save(true)}>
              Publish
            </Button>
          )}
        </div>
      </div>

      <ImageCropDialog
        file={cropSource}
        title="Crop the thumbnail"
        aspect={16 / 9}
        outputWidth={1280}
        onCancel={() => setCropSource(null)}
        onApply={(cropped) => {
          setPendingThumb(cropped);
          setPendingThumbUrl(URL.createObjectURL(cropped));
          setCropSource(null);
        }}
      />

      <ConfirmDialog
        open={confirmUnpublish}
        title="Unpublish talk?"
        description="It leaves the app's TALKS tab. Hi-Fi, saves and statistics are kept, and you can publish it again."
        confirmLabel="Unpublish"
        tone="primary"
        onCancel={() => setConfirmUnpublish(false)}
        onConfirm={doUnpublish}
      />
    </>
  );
}
