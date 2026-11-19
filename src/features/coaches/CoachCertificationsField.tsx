import { useEffect, useMemo, useRef, useState } from "react";
import { FileText, Pencil, Plus, RefreshCw, Trash2, Upload } from "lucide-react";
import { GlassCard } from "../../components/ui/GlassCard";
import { Button } from "../../components/ui/Button";
import { Field } from "../../components/forms/Field";
import { Input } from "../../components/forms/Input";
import { ApiError } from "../../api/client";
import {
  COACH_CERTIFICATE_MAX_BYTES,
  COACH_CERTIFICATE_TYPES,
  addCoachCertification,
  removeCoachCertification,
  replaceCoachCertificationFile,
  updateCoachCertification,
  type CoachCertificationDetails,
} from "../../api/coaches";
import { resolveMediaUrl } from "../../api/media";
import type { CoachCertification, CoachRecord } from "../../types/coach";

/** A certification chosen on Create Coach, uploaded once the coach exists. */
export interface PendingCertification {
  key: string;
  details: CoachCertificationDetails;
  file: File;
}

type Props =
  | { mode: "pending"; items: PendingCertification[]; onChange: (items: PendingCertification[]) => void }
  | {
      mode: "live";
      coachId: string;
      certifications: CoachCertification[];
      /** Every action saves at once; the coach the backend returns comes back here. */
      onCoachChange: (coach: CoachRecord) => void;
    };

/** Client-side check for fast feedback only; the backend re-checks the bytes. */
export function checkCertificateFile(file: File): string | null {
  if (!COACH_CERTIFICATE_TYPES.includes(file.type)) return "Use a JPEG, PNG or WEBP image, or a PDF.";
  if (file.size > COACH_CERTIFICATE_MAX_BYTES) return "File is larger than 5 MB.";
  return null;
}

const NO_PENDING: PendingCertification[] = [];

const EMPTY = { name: "" };
type Draft = typeof EMPTY;

const toDraft = (c: CoachCertificationDetails): Draft => ({ name: c.name });

/** The draft as details, or the first problem with it. A name is all it takes. */
function toDetails(draft: Draft): CoachCertificationDetails | string {
  const name = draft.name.trim();
  if (!name) return "Certification name is required.";
  if (name.length > 120) return "Use at most 120 characters.";
  return { name };
}

const message = (cause: unknown, fallback: string) => (cause instanceof ApiError && cause.message ? cause.message : fallback);

/**
 * Coach Certifications: each one a name and an image or PDF. On Create Coach they wait in the form ("pending") and upload
 * right after the coach is created; on Edit Coach every add, edit, replace and
 * delete saves at once ("live") through the certification endpoints - never
 * through the profile save, so saving the profile cannot erase them.
 */
export function CoachCertificationsField(props: Props) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const replacing = useRef<string | null>(null);

  const pendingItems = props.mode === "pending" ? props.items : NO_PENDING;
  const pendingPreviews = useMemo(() => {
    const out = new Map<string, string>();
    for (const item of pendingItems) out.set(item.key, URL.createObjectURL(item.file));
    return out;
  }, [pendingItems]);
  useEffect(() => () => pendingPreviews.forEach((url) => URL.revokeObjectURL(url)), [pendingPreviews]);

  /** One row per certification, whichever mode. */
  const rows =
    props.mode === "pending"
      ? props.items.map((item) => ({
          id: item.key,
          details: item.details,
          kind: item.file.type === "application/pdf" ? ("pdf" as const) : ("image" as const),
          url: pendingPreviews.get(item.key) ?? null,
          fileName: item.file.name,
        }))
      : props.certifications.map((c) => ({
          id: c.id,
          details: { name: c.name },
          kind: c.file.type,
          url: resolveMediaUrl(c.file.url),
          fileName: null as string | null,
        }));

  async function run(id: string, action: () => Promise<CoachRecord>, fallback: string) {
    if (props.mode !== "live") return false;
    setBusy(id);
    setError(null);
    try {
      props.onCoachChange(await action());
      return true;
    } catch (cause) {
      setError(message(cause, fallback));
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function add(details: CoachCertificationDetails, file: File) {
    if (props.mode === "pending") {
      props.onChange([...props.items, { key: `${Date.now()}-${Math.random()}`, details, file }]);
      return true;
    }
    const { coachId } = props;
    return run("new", () => addCoachCertification(coachId, details, file), "Could not upload the certification. Please try again.");
  }

  async function save(id: string, details: CoachCertificationDetails) {
    if (props.mode === "pending") {
      props.onChange(props.items.map((item) => (item.key === id ? { ...item, details } : item)));
      return true;
    }
    const { coachId } = props;
    return run(id, () => updateCoachCertification(coachId, id, details), "Could not save the certification. Please try again.");
  }

  function remove(id: string) {
    if (props.mode === "pending") {
      props.onChange(props.items.filter((item) => item.key !== id));
      return;
    }
    const { coachId } = props;
    void run(id, () => removeCoachCertification(coachId, id), "Could not delete the certification. Please try again.");
  }

  return (
    <GlassCard>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 16 }}>
        <div>
          <p className="text-title" style={{ marginBottom: 4 }}>Coach Certifications</p>
          <p className="text-caption">Shown on the coach's profile in the app. Image (JPEG, PNG, WEBP) or PDF, up to 5 MB each.</p>
        </div>
        {!adding && (
          <Button variant="secondary" size="sm" icon={<Plus size={14} />} onClick={() => setAdding(true)} disabled={busy !== null}>
            Add Certification
          </Button>
        )}
      </div>

      {rows.length === 0 && !adding && <p className="text-caption">No certifications yet.</p>}

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {rows.map((row) =>
          editing === row.id ? (
            <CertificationForm
              key={row.id}
              initial={toDraft(row.details)}
              submitLabel="Save"
              busy={busy === row.id}
              onCancel={() => setEditing(null)}
              onSubmit={async (details) => {
                if (await save(row.id, details)) setEditing(null);
              }}
            />
          ) : (
            <div
              key={row.id}
              data-testid="certification-row"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: 10,
                borderRadius: "var(--radius-md, 12px)",
                border: "1px solid var(--glass-border)",
                opacity: busy === row.id ? 0.6 : 1,
              }}
            >
              <a
                href={row.url ?? undefined}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open ${row.details.name}`}
                style={{
                  width: 52,
                  height: 52,
                  flex: "0 0 52px",
                  borderRadius: 10,
                  overflow: "hidden",
                  border: "1px solid var(--glass-border)",
                  background: "#141414",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--text-muted)",
                }}
              >
                {row.kind === "image" && row.url ? (
                  <img src={row.url} alt={`${row.details.name} preview`} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : (
                  <FileText size={22} aria-label="PDF document" />
                )}
              </a>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.details.name}</p>
                <p className="text-caption" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {row.fileName ?? (row.kind === "pdf" ? "PDF" : "Image")}
                </p>
              </div>
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "flex-end" }}>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Pencil size={14} />}
                  disabled={busy !== null}
                  onClick={() => setEditing(row.id)}
                  aria-label={`Edit ${row.details.name}`}
                >
                  Edit
                </Button>
                {props.mode === "live" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<RefreshCw size={14} />}
                    disabled={busy !== null}
                    onClick={() => {
                      replacing.current = row.id;
                      replaceRef.current?.click();
                    }}
                    aria-label={`Replace file of ${row.details.name}`}
                  >
                    Replace
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Trash2 size={14} />}
                  disabled={busy !== null}
                  loading={busy === row.id && editing !== row.id}
                  onClick={() => remove(row.id)}
                  aria-label={`${props.mode === "live" ? "Delete" : "Remove"} ${row.details.name}`}
                >
                  {props.mode === "live" ? "Delete" : "Remove"}
                </Button>
              </div>
            </div>
          ),
        )}

        {adding && (
          <CertificationForm
            initial={EMPTY}
            withFile
            submitLabel={props.mode === "live" ? "Upload Certification" : "Add Certification"}
            busy={busy === "new"}
            onCancel={() => setAdding(false)}
            onSubmit={async (details, file) => {
              if (file && (await add(details, file))) setAdding(false);
            }}
          />
        )}
      </div>

      {error && (
        <p role="alert" className="text-caption" style={{ color: "var(--status-error, #e5484d)", marginTop: 10 }}>
          {error}
        </p>
      )}

      <input
        ref={replaceRef}
        type="file"
        accept={COACH_CERTIFICATE_TYPES.join(",")}
        aria-label="Replacement certificate file"
        style={{ display: "none" }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          const id = replacing.current;
          replacing.current = null;
          if (!file || !id || props.mode !== "live") return;
          const problem = checkCertificateFile(file);
          if (problem) {
            setError(problem);
            return;
          }
          const { coachId } = props;
          void run(id, () => replaceCoachCertificationFile(coachId, id, file), "Could not replace the file. Please try again.");
        }}
      />
    </GlassCard>
  );
}

/** The name - and, when adding, the file with its preview. */
function CertificationForm({
  initial,
  withFile = false,
  submitLabel,
  busy,
  onSubmit,
  onCancel,
}: {
  initial: Draft;
  withFile?: boolean;
  submitLabel: string;
  busy: boolean;
  onSubmit: (details: CoachCertificationDetails, file: File | null) => Promise<void>;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(initial);
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const preview = useMemo(() => (file && file.type !== "application/pdf" ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const set = (key: keyof Draft) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: e.target.value }));

  return (
    <div
      data-testid="certification-form"
      style={{ padding: 14, borderRadius: "var(--radius-md, 12px)", border: "1px solid var(--glass-border)", background: "rgba(255, 255, 255, 0.02)" }}
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
        <Field label="Certification Name" required>
          <Input value={draft.name} onChange={set("name")} maxLength={120} placeholder="e.g. ISSA Certified Personal Trainer" />
        </Field>
      </div>

      {withFile && (
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 12 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 10,
              overflow: "hidden",
              border: "1px solid var(--glass-border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "var(--text-muted)",
            }}
          >
            {preview ? (
              <img src={preview} alt="Certificate preview" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : (
              <FileText size={20} />
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <Button variant="secondary" size="sm" icon={<Upload size={14} />} onClick={() => fileRef.current?.click()}>
              {file ? "Change File" : "Choose File"}
            </Button>
            <p className="text-caption" style={{ marginTop: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {file ? file.name : "JPEG, PNG, WEBP or PDF, up to 5 MB."}
            </p>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept={COACH_CERTIFICATE_TYPES.join(",")}
            aria-label="Certificate file"
            style={{ display: "none" }}
            onChange={(e) => {
              const picked = e.target.files?.[0];
              e.target.value = "";
              if (!picked) return;
              const bad = checkCertificateFile(picked);
              setProblem(bad);
              if (!bad) setFile(picked);
            }}
          />
        </div>
      )}

      {problem && (
        <p role="alert" className="text-caption" style={{ color: "var(--status-error, #e5484d)", marginTop: 8 }}>
          {problem}
        </p>
      )}

      <div style={{ display: "flex", gap: 8, marginTop: 12, justifyContent: "flex-end" }}>
        <Button variant="ghost" size="sm" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button
          variant="primary"
          size="sm"
          loading={busy}
          disabled={busy}
          onClick={() => {
            const details = toDetails(draft);
            if (typeof details === "string") return setProblem(details);
            if (withFile && !file) return setProblem("Choose the certificate file.");
            setProblem(null);
            void onSubmit(details, file);
          }}
        >
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
