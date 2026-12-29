import { ApiError, apiRequest, tokenStore } from "./client";
import { apiConfig } from "./config";
import type { AccountDeletionRecordsPage, AccountDeletionSummary, DeletionGranularity, DeletionStatus } from "../types/accountDeletions";

/** The period (IST yyyy-mm-dd) and, for the records, search / status / page / sort. */
export interface DeletionQuery {
  from: string;
  to: string;
  granularity?: DeletionGranularity;
}
export interface DeletionRecordsQuery extends DeletionQuery {
  search?: string;
  status?: DeletionStatus | "all";
  dir?: "asc" | "desc";
  page?: number;
}

const qs = (q: Record<string, string | number | undefined>) => {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    if (v !== undefined && v !== "" && v !== "all") params.set(k, String(v));
  }
  const s = params.toString();
  return s ? `?${s}` : "";
};

/** KPI cards, reason split and trend - admin only (requireRole("admin") on the server). */
export function getAccountDeletionSummary(q: DeletionQuery, signal?: AbortSignal): Promise<AccountDeletionSummary> {
  return apiRequest<AccountDeletionSummary>(`/admin/account-deletions${qs({ ...q })}`, { signal });
}

/** One page (25) of anonymous deletion records. */
export function getAccountDeletionRecords(q: DeletionRecordsQuery, signal?: AbortSignal): Promise<AccountDeletionRecordsPage> {
  return apiRequest<AccountDeletionRecordsPage>(`/admin/account-deletions/records${qs({ ...q })}`, { signal });
}

/**
 * Downloads the filtered records as CSV (Deleted At (IST), Reason, Status).
 * The server builds it and audits the export; this only saves the file.
 */
export async function downloadAccountDeletionsCsv(q: DeletionRecordsQuery): Promise<void> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetch(`${apiConfig.apiBaseUrl}/admin/account-deletions/export${qs({ ...q, page: undefined })}`, { headers });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Could not reach the server");
  }
  if (!response.ok) {
    let message = `Export failed with status ${response.status}`;
    let code = "UNKNOWN_ERROR";
    try {
      const body = (await response.json()) as { error?: { code?: string; message?: string } };
      message = body.error?.message ?? message;
      code = body.error?.code ?? code;
    } catch {
      /* not JSON */
    }
    throw new ApiError(response.status, code, message);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `account-deletions-${q.from}-to-${q.to}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
