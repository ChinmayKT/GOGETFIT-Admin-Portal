import { ApiError, apiRequest } from "./client";
import type { Pagination } from "../types/admin";
import { PAGE_SIZE, fetchAllPages } from "../constants/pagination";
import type {
  Ambassador,
  AmbassadorActivity,
  AmbassadorDetail,
  AmbassadorPayout,
  AmbassadorStatus,
  AmbassadorSummary,
  PayoutInput,
  ReferralOrder,
} from "../types/ambassador";

/** Brand Ambassadors admin API - requireAuth + requireRole("admin") on the server. */

export interface AmbassadorListParams {
  query?: string;
  status?: string;
  /** Registered within the last N days. */
  joinedWithinDays?: number;
  sortKey?: string;
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
  [key: string]: unknown;
}

export interface ReferralListParams {
  query?: string;
  planId?: string;
  paymentStatus?: string;
  referralStatus?: string;
  /** Inclusive YYYY-MM-DD bounds on the purchase date. */
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
  [key: string]: unknown;
}

const toQuery = (params: Record<string, unknown>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
};

type ListResponse = { ambassadors: Ambassador[]; pagination: Pagination; summary: AmbassadorSummary };

export async function listAmbassadors(params: AmbassadorListParams = {}) {
  const data = await apiRequest<ListResponse>(`/admin/ambassadors${toQuery(params)}`);
  return { rows: data.ambassadors, total: data.pagination.total };
}

/** Every ambassador matching the filters, for Export. */
export async function exportAmbassadors(params: AmbassadorListParams = {}) {
  // Export walks every page, 25 at a time.
  const rows = await fetchAllPages((page) => listAmbassadors({ ...params, page, pageSize: PAGE_SIZE }));
  return { rows, total: rows.length };
}

export async function ambassadorSummary(): Promise<AmbassadorSummary> {
  return (await apiRequest<{ summary: AmbassadorSummary }>("/admin/ambassadors/summary")).summary;
}

/** Null when there is no such ambassador (404); other failures throw. */
export async function getAmbassador(id: string): Promise<AmbassadorDetail | null> {
  try {
    return (await apiRequest<{ ambassador: AmbassadorDetail }>(`/admin/ambassadors/${encodeURIComponent(id)}`)).ambassador;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function setAmbassadorStatus(id: string, status: AmbassadorStatus, reason?: string) {
  return (
    await apiRequest<{ ambassador: AmbassadorDetail }>(`/admin/ambassadors/${id}/status`, {
      method: "PATCH",
      body: { status, ...(reason ? { reason } : {}) },
    })
  ).ambassador;
}

type ReferralResponse = { referrals: ReferralOrder[]; pagination: Pagination; plans: { id: string; name: string }[] };

export async function listReferralOrders(ambassadorId: string, params: ReferralListParams = {}) {
  const data = await apiRequest<ReferralResponse>(`/admin/ambassadors/${ambassadorId}/referrals${toQuery(params)}`);
  return { rows: data.referrals, total: data.pagination.total };
}

export async function exportReferralOrders(ambassadorId: string, params: ReferralListParams = {}) {
  return fetchAllPages((page) => listReferralOrders(ambassadorId, { ...params, page, pageSize: PAGE_SIZE }));
}

/** The plans this ambassador's referrals were for - the Plan filter's options. */
export async function getReferralPlanOptions(ambassadorId: string) {
  const data = await apiRequest<{ plans: ReferralResponse["plans"] }>(`/admin/ambassadors/${ambassadorId}/referral-plans`);
  return data.plans.map((p) => ({ label: p.name, value: p.id }));
}

export async function getPayouts(ambassadorId: string): Promise<AmbassadorPayout[]> {
  return (await apiRequest<{ payouts: AmbassadorPayout[] }>(`/admin/ambassadors/${ambassadorId}/payouts`)).payouts;
}

/** One page (25) of the audit trail, newest first. */
export async function getActivity(ambassadorId: string, page = 1): Promise<{ rows: AmbassadorActivity[]; total: number }> {
  const data = await apiRequest<{ activity: AmbassadorActivity[]; pagination: Pagination }>(
    `/admin/ambassadors/${ambassadorId}/activity${toQuery({ page, pageSize: PAGE_SIZE })}`,
  );
  return { rows: data.activity, total: data.pagination.total };
}

/** Changes the rate for this ambassador's future referrals; past ones keep theirs. */
export async function setAmbassadorCommission(id: string, commissionPercent: number, reason?: string) {
  return (
    await apiRequest<{ ambassador: AmbassadorDetail }>(`/admin/ambassadors/${id}/commission`, {
      method: "PATCH",
      body: { commissionPercent, ...(reason ? { reason } : {}) },
    })
  ).ambassador;
}

/** Records a payout made outside the system; returns the updated periods. */
export async function recordPayout(ambassadorId: string, input: PayoutInput): Promise<AmbassadorPayout[]> {
  return (await apiRequest<{ payouts: AmbassadorPayout[] }>(`/admin/ambassadors/${ambassadorId}/payouts`, { method: "POST", body: input })).payouts;
}
