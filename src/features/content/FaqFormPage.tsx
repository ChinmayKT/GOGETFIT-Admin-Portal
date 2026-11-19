import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "../../components/layout/PageHeader";
import { GlassCard } from "../../components/ui/GlassCard";
import { Button } from "../../components/ui/Button";
import { Field } from "../../components/forms/Field";
import { Input } from "../../components/forms/Input";
import { Textarea } from "../../components/forms/Textarea";
import { SkeletonForm } from "../../components/feedback/Skeleton";
import { ErrorState } from "../../components/feedback/ErrorState";
import { useToast } from "../../components/feedback/ToastProvider";
import { ApiError } from "../../api/client";
import { createFaq, getFaq, updateFaq } from "../../api/faqs";
import { FAQ_ANSWER_MAX, FAQ_QUESTION_MAX, type FaqInput } from "../../types/faq";
import styles from "../users/UserFormPage.module.css";

type Errors = Partial<Record<keyof FaqInput, string>>;

function validate(form: FaqInput): Errors {
  const errors: Errors = {};
  if (!form.question.trim()) errors.question = "Question is required";
  else if (form.question.trim().length > FAQ_QUESTION_MAX) errors.question = `At most ${FAQ_QUESTION_MAX} characters`;
  if (!form.answer.trim()) errors.answer = "Answer is required";
  else if (form.answer.trim().length > FAQ_ANSWER_MAX) errors.answer = `At most ${FAQ_ANSWER_MAX} characters`;
  return errors;
}

/** Text for a failed save: the backend's own message when it gave one. */
function saveError(cause: unknown, fallback: string) {
  if (!(cause instanceof ApiError)) return fallback;
  if (cause.status === 401) return "Your session has expired. Please sign in again.";
  if (cause.status === 403) return "You need admin access to manage FAQs.";
  if (cause.status === 404) return "FAQ not found.";
  return cause.message || fallback;
}

/**
 * Create or edit one FAQ: the question and its answer, saved together in one
 * request. Then back to the list, which loads again.
 */
export function FaqFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { show } = useToast();
  const [form, setForm] = useState<FaqInput>({ question: "", answer: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState<"notFound" | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let stale = false;
    setLoading(true);
    setLoadError(null);
    getFaq(id)
      .then((f) => {
        if (stale) return;
        setForm({ question: f.question, answer: f.answer });
        setLoading(false);
      })
      .catch((cause) => {
        if (stale) return;
        setLoadError(cause instanceof ApiError && cause.status === 404 ? "notFound" : "failed");
        setLoading(false);
      });
    return () => {
      stale = true;
    };
  }, [id, attempt]);

  function set(key: keyof FaqInput, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  }

  async function handleSubmit() {
    const next = validate(form);
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setSaving(true);
    setFormError(null);
    const input = { question: form.question.trim(), answer: form.answer.trim() };
    try {
      if (isEdit && id) {
        await updateFaq(id, input);
        show("FAQ updated");
      } else {
        await createFaq(input);
        show("FAQ created");
      }
      navigate("/content/faqs");
    } catch (cause) {
      setFormError(saveError(cause, `Could not ${isEdit ? "update" : "create"} the FAQ. Please try again.`));
    } finally {
      setSaving(false);
    }
  }

  const header = (
    <>
      <button className={styles.backLink} onClick={() => navigate("/content/faqs")}>
        <ArrowLeft size={14} /> Back
      </button>
      <PageHeader
        title={isEdit ? "Edit FAQ" : "Create FAQ"}
        breadcrumb={[{ label: "Content", path: "/content/faqs" }, { label: "FAQs", path: "/content/faqs" }, { label: isEdit ? "Edit" : "Create" }]}
      />
    </>
  );

  if (loading) return <GlassCard><SkeletonForm fields={2} /></GlassCard>;
  if (loadError) {
    return (
      <>
        {header}
        {loadError === "notFound"
          ? <ErrorState title="FAQ not found" description="This FAQ does not exist." />
          : <ErrorState description="We couldn't load this FAQ." onRetry={() => setAttempt((n) => n + 1)} />}
      </>
    );
  }

  return (
    <>
      {header}
      <div className={styles.sections}>
        <GlassCard>
          <p className="text-title" style={{ marginBottom: 20 }}>FAQ</p>
          <Field label="Question" required error={errors.question}>
            <Input
              value={form.question}
              maxLength={FAQ_QUESTION_MAX}
              error={!!errors.question}
              placeholder="Enter the question"
              onChange={(e) => set("question", e.target.value)}
            />
          </Field>
          <div style={{ marginTop: 16 }}>
            <Field label="Answer" required error={errors.answer} helperText={`${form.answer.length}/${FAQ_ANSWER_MAX}`}>
              <Textarea
                rows={6}
                value={form.answer}
                maxLength={FAQ_ANSWER_MAX}
                error={!!errors.answer}
                placeholder="Enter the answer"
                onChange={(e) => set("answer", e.target.value)}
              />
            </Field>
          </div>
          {formError && (
            <p role="alert" className="text-caption" style={{ color: "var(--color-danger, #ff4d3a)", marginTop: 12 }}>
              {formError}
            </p>
          )}
        </GlassCard>

        <div className={styles.footer}>
          <Button variant="ghost" onClick={() => navigate("/content/faqs")} disabled={saving}>Cancel</Button>
          <Button variant="primary" loading={saving} onClick={handleSubmit}>
            {isEdit ? "Update FAQ" : "Create FAQ"}
          </Button>
        </div>
      </div>
    </>
  );
}
