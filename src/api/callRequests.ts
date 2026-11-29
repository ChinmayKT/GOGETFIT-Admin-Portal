import { apiRequest } from "./client";
import type { CallRequest, CallRequestSummary, CallStatus, PreferredTime } from "../types/callRequest";

/**
 * Callback requests admin API - /api/admin/call-requests, admin-only on the
 * server. Only /complete and /reopen change a request's status; both are atomic
 * on the server and answer 409 when the status already moved.
 */

export interface CallRequestListParams extends Record<string, unknown> {
  page?: number;
  pageSize?: number;
  /** Name or phone. */
  search?: string;
  productId?: string;
  preferredTime?: PreferredTime;
  status?: CallStatus;
  /** yyyy-mm-dd, inclusive. */
  from?: string;
  to?: string;
}

export interface CallRequestPage {
  rows: CallRequest[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  summary: CallRequestSummary;
}

const toQuery = (params: Record<string, unknown>): string => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
};

type One = { callRequest: CallRequest };

export async function listCallRequests(params: CallRequestListParams = {}): Promise<CallRequestPage> {
  const data = await apiRequest<{
    items: CallRequest[];
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    summary: CallRequestSummary;
  }>(`/admin/call-requests${toQuery(params)}`);
  const { items, ...rest } = data;
  return { ...rest, rows: items };
}

export async function getCallRequest(id: string): Promise<CallRequest> {
  return (await apiRequest<One>(`/admin/call-requests/${id}`)).callRequest;
}

/** NOT_DONE -> DONE with the admin's comment. 409 CALL_ALREADY_DONE if it already was. */
export async function completeCallRequest(id: string, comments: string): Promise<CallRequest> {
  return (await apiRequest<One>(`/admin/call-requests/${id}/complete`, { method: "PATCH", body: { comments } })).callRequest;
}

/** DONE -> NOT_DONE; the previous comment is kept. 409 CALL_NOT_DONE if it already was. */
export async function reopenCallRequest(id: string): Promise<CallRequest> {
  return (await apiRequest<One>(`/admin/call-requests/${id}/reopen`, { method: "PATCH" })).callRequest;
}
