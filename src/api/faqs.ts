import { apiRequest } from "./client";
import { PAGE_SIZE } from "../constants/pagination";
import type { Faq, FaqInput } from "../types/faq";

/** FAQs admin API - requireAuth + requireRole("admin") on the server. No delete. */

/**
 * One page (PAGE_SIZE) of the FAQs matching [search] (question or answer),
 * oldest first; total is every match - the { rows, total } shape usePagedQuery expects.
 */
export async function listFaqs(params: { search?: string; page?: number } = {}) {
  const qs = new URLSearchParams({ page: String(params.page ?? 1), pageSize: String(PAGE_SIZE) });
  const search = params.search?.trim();
  if (search) qs.set("search", search);
  const data = await apiRequest<{ faqs: Faq[]; total: number }>(`/admin/faqs?${qs}`);
  return { rows: data.faqs, total: data.total };
}

export async function getFaq(id: string): Promise<Faq> {
  return (await apiRequest<{ faq: Faq }>(`/admin/faqs/${id}`)).faq;
}

/** The question and its answer, in one request. */
export async function createFaq(input: FaqInput): Promise<Faq> {
  return (await apiRequest<{ faq: Faq }>("/admin/faqs", { method: "POST", body: input })).faq;
}

/** Only the supplied fields change; the FAQ keeps its identity. */
export async function updateFaq(id: string, patch: Partial<FaqInput>): Promise<Faq> {
  return (await apiRequest<{ faq: Faq }>(`/admin/faqs/${id}`, { method: "PATCH", body: patch })).faq;
}
