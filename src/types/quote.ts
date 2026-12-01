/** One motivational quote from /api/admin/quotes (the app shows one at random per launch). */
export interface Quote {
  id: string;
  text: string;
  /** The legacy m_quote id for migrated quotes; null for quotes added here. */
  legacyQuoteId: number | null;
  /** The admin who last changed it; null for untouched migrated quotes. */
  updatedBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

/** Mirrors the backend's limit. */
export const QUOTE_TEXT_MAX = 500;
