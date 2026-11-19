/** One FAQ from /api/admin/faqs: a question and its answer, saved together. */
export interface Faq {
  id: string;
  question: string;
  answer: string;
  /** The legacy m_faq id for migrated FAQs; null for FAQs created here. */
  legacyFaqId: number | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface FaqInput {
  question: string;
  answer: string;
}

/** Mirrors the backend's limits. */
export const FAQ_QUESTION_MAX = 500;
export const FAQ_ANSWER_MAX = 5000;
