/**
 * GET /api/admin/account-deletions[/records] - anonymous account deletion
 * events. Nothing here can identify the person: no user id, name, phone or
 * email exists on these records.
 */
export type DeletionReasonKey =
  | "no_longer_need_app"
  | "not_seeing_results"
  | "technical_issues"
  | "too_expensive"
  | "switching_app"
  | "privacy_concerns"
  | "other";

export type DeletionStatus = "deleted" | "pending" | "failed";
export type DeletionGranularity = "day" | "week" | "month";

export interface AccountDeletionSummary {
  updatedAt: string;
  today: string;
  from: string;
  to: string;
  granularity: DeletionGranularity;
  kpis: {
    totalDeleted: number;
    thisMonth: number;
    thisWeek: number;
    /** completed / (completed + failed) among the period's requests; null when none finished. */
    successRate: number | null;
  };
  period: { requested: number; deleted: number; failed: number; pending: number };
  reasons: { reason: DeletionReasonKey; label: string; count: number; percent: number }[];
  /** One point per day (yyyy-mm-dd), week (its Monday) or month (yyyy-mm). */
  trend: { key: string; count: number }[];
}

export interface AccountDeletionRecord {
  id: string;
  deletedAt: string | null;
  requestedAt: string;
  reason: DeletionReasonKey;
  reasonLabel: string;
  status: DeletionStatus;
}

export interface AccountDeletionRecordsPage {
  records: AccountDeletionRecord[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number; hasMore: boolean };
}
