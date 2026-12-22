import { useEffect, useMemo, useRef, useState } from "react";
import { Upload, X } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { readVideoSeconds } from "../../components/media/videoDuration";
import { BANNER_ASPECT, BANNER_VIDEO_SECONDS } from "../../api/banners";

export type MotionMediaType = "gif" | "video";

const RULES: Record<MotionMediaType, { accept: string; mime: string; maxBytes: number; label: string }> = {
  gif: { accept: ".gif,image/gif", mime: "image/gif", maxBytes: 8 * 1024 * 1024, label: "GIF" },
  video: { accept: ".mp4,video/mp4", mime: "video/mp4", maxBytes: 10 * 1024 * 1024, label: "MP4 video" },
};

/** Client-side checks for fast feedback; the backend checks the bytes again. */
export async function checkBannerMedia(file: File, type: MotionMediaType): Promise<string | null> {
  const rule = RULES[type];
  if (file.type !== rule.mime) return `Choose a ${rule.label} file.`;
  if (file.size > rule.maxBytes) return `${rule.label} is larger than ${rule.maxBytes / (1024 * 1024)} MB.`;
  if (type === "video") {
    const seconds = await readVideoSeconds(file).catch(() => null);
    if (seconds === null || !Number.isFinite(seconds)) return "The video could not be read. Use an MP4 file.";
    // The same hair of slack the server allows for encoder rounding.
    if (seconds < BANNER_VIDEO_SECONDS.min - 0.1 || seconds > BANNER_VIDEO_SECONDS.max + 0.1) {
      return `A banner video must be ${BANNER_VIDEO_SECONDS.min} to ${BANNER_VIDEO_SECONDS.max} seconds long (this one is ${seconds.toFixed(1)} s).`;
    }
  }
  return null;
}

interface BannerMediaFieldProps {
  type: MotionMediaType;
  /** The picked file, not yet uploaded. */
  file: File | null;
  /** The saved media's URL, when it is of this type. */
  savedUrl: string | null;
  error?: string;
  onSelect: (file: File | null) => void;
  onError: (message: string | null) => void;
}

/**
 * A GIF or a short video for a banner: uploaded as is - never cropped or
 * re-encoded, so a GIF keeps its animation - and previewed in the app's
 * 849:450 frame, a video muted, looping and with controls to play it.
 */
export function BannerMediaField({ type, file, savedUrl, error, onSelect, onError }: BannerMediaFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const [checking, setChecking] = useState(false);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const src = preview ?? savedUrl;
  const rule = RULES[type];

  async function pick(picked: File | undefined) {
    if (!picked) return;
    setChecking(true);
    const problem = await checkBannerMedia(picked, type);
    setChecking(false);
    onError(problem);
    if (!problem) onSelect(picked);
  }

  return (
    <div>
      <div style={{ aspectRatio: String(BANNER_ASPECT), maxWidth: 520, borderRadius: 12, overflow: "hidden", background: "var(--glass-fill-bright)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        {!src ? (
          <span className="text-caption">No {rule.label} yet</span>
        ) : type === "gif" ? (
          <img src={src} alt="Banner GIF preview" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
        ) : (
          <video src={src} aria-label="Banner video preview" muted loop autoPlay playsInline controls style={{ width: "100%", height: "100%", objectFit: "contain" }} />
        )}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <Button variant="secondary" icon={<Upload size={15} />} onClick={() => input.current?.click()} loading={checking}>
          {src ? `Change ${rule.label}` : `Upload ${rule.label}`}
        </Button>
        {file && (
          <Button variant="ghost" icon={<X size={15} />} onClick={() => { onSelect(null); onError(null); }}>
            Remove
          </Button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        hidden
        accept={rule.accept}
        aria-label={`Banner ${rule.label} file`}
        onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }}
      />
      {error ? (
        <p className="text-caption" role="alert" style={{ color: "var(--status-error)", marginTop: 6 }}>{error}</p>
      ) : (
        <p className="text-caption" style={{ marginTop: 6 }}>
          {type === "gif"
            ? "GIF up to 8 MB, 849:450 (e.g. 1698 × 900). Uploaded as is, so it stays animated."
            : `MP4 up to 10 MB, ${BANNER_VIDEO_SECONDS.min}-${BANNER_VIDEO_SECONDS.max} seconds, 849:450. Plays muted and looped in the app.`}
        </p>
      )}
    </div>
  );
}
