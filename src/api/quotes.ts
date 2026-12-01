import { apiRequest } from "./client";
import type { Quote } from "../types/quote";

/** Quotes admin API - requireAuth + requireRole("admin") on the server. */

/** Every quote matching [search] (text, legacy id or id) - in the { rows, total } shape usePagedQuery expects. */
export async function listQuotes(params: { search?: string } = {}) {
  const search = params.search?.trim();
  const qs = search ? `?${new URLSearchParams({ search })}` : "";
  const data = await apiRequest<{ quotes: Quote[]; total: number }>(`/admin/quotes${qs}`);
  return { rows: data.quotes, total: data.total };
}

export async function getQuote(id: string): Promise<Quote> {
  return (await apiRequest<{ quote: Quote }>(`/admin/quotes/${id}`)).quote;
}

export async function createQuote(text: string): Promise<Quote> {
  return (await apiRequest<{ quote: Quote }>("/admin/quotes", { method: "POST", body: { text } })).quote;
}

/** New text; the quote keeps its id and legacy id. */
export async function updateQuote(id: string, text: string): Promise<Quote> {
  return (await apiRequest<{ quote: Quote }>(`/admin/quotes/${id}`, { method: "PATCH", body: { text } })).quote;
}

export async function deleteQuote(id: string): Promise<void> {
  await apiRequest<unknown>(`/admin/quotes/${id}`, { method: "DELETE" });
}
