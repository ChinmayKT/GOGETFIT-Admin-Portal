import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { QuotesPage } from "./QuotesPage";
import { ToastProvider } from "../../components/feedback/ToastProvider";
import { tokenStore, setUnauthorizedHandler } from "../../api/client";

/**
 * Quotes on the real API (/api/admin/quotes): the list (ID, text, dates,
 * count), search, inline add and edit, delete after confirming - and errors
 * that never lose text or drop a row the server still has.
 */
const quote = (overrides: Record<string, unknown> = {}) => ({
  id: "q1",
  text: "There is no success without hardwork.",
  legacyQuoteId: 1,
  updatedBy: null,
  createdAt: "2026-12-01T07:26:51.000Z",
  updatedAt: "2026-12-01T07:26:51.000Z",
  ...overrides,
});

const json = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
const ok = (data: unknown, status = 200) => json(status, { success: true, data });
const fail = (status: number, code: string, message: string) => json(status, { success: false, error: { code, message } });
const list = (quotes: unknown[]) => ok({ quotes, total: quotes.length });

interface Captured { url: string; method: string; body: unknown }
const captured: Captured[] = [];
const stubFetch = (handler: (url: string, method: string) => Response | Promise<Response>) =>
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    captured.push({ url: String(input), method, body: typeof init?.body === "string" ? JSON.parse(init.body) : null });
    return handler(String(input), method);
  }));

const renderPage = () => render(<ToastProvider><QuotesPage /></ToastProvider>);
const lists = () => captured.filter((c) => c.method === "GET" && /\/admin\/quotes(\?|$)/.test(c.url));
const writes = () => captured.filter((c) => c.method !== "GET");
const two = [quote(), quote({ id: "q2", text: "Say NO to defeat.", legacyQuoteId: 8 })];

beforeEach(() => {
  captured.length = 0;
  tokenStore.set("t");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  tokenStore.clear();
  setUnauthorizedHandler(() => {});
});

describe("Quotes", () => {
  it("lists the quotes from the API with their legacy ID and a total", async () => {
    stubFetch(() => list([...two, quote({ id: "q3", text: "Added in the portal.", legacyQuoteId: null, updatedBy: "Asha" })]));
    renderPage();
    expect(await screen.findByText("There is no success without hardwork.")).toBeTruthy();
    expect(screen.getByText("Say NO to defeat.")).toBeTruthy();
    expect(screen.getByText("8")).toBeTruthy();
    expect(screen.getByText("New")).toBeTruthy();
    expect(screen.getByText(/by Asha/)).toBeTruthy();
    expect(screen.getByText(/3 in total/)).toBeTruthy();
  });

  it("asks for 25 per page; Next/Previous respect the bounds; a new search goes back to page 1", async () => {
    stubFetch((url) => {
      const page = Number(new URL(url, "http://x").searchParams.get("page"));
      const count = page === 1 ? 25 : 5;
      return ok({ quotes: Array.from({ length: count }, (_, i) => quote({ id: `p${page}-${i}`, text: `Page ${page} quote ${i}` })), total: 30 });
    });
    renderPage();
    await screen.findByText("Page 1 quote 0");
    const param = (key: string) => new URL(lists().at(-1)!.url, "http://x").searchParams.get(key);
    expect(param("pageSize")).toBe("25");
    expect(param("page")).toBe("1");
    const prev = () => screen.getByRole("button", { name: /previous page/i }) as HTMLButtonElement;
    const next = () => screen.getByRole("button", { name: /next page/i }) as HTMLButtonElement;
    expect(prev().disabled).toBe(true);
    fireEvent.click(next());
    await screen.findByText("Page 2 quote 0");
    expect(param("page")).toBe("2");
    expect(next().disabled).toBe(true);
    fireEvent.change(screen.getByPlaceholderText(/search by quote text or id/i), { target: { value: "grit" } });
    await waitFor(() => expect(param("search")).toBe("grit"));
    expect(param("page")).toBe("1");
  });

  it("searches on the server by text or id", async () => {
    stubFetch(() => list(two));
    renderPage();
    await screen.findByText("Say NO to defeat.");
    fireEvent.change(screen.getByPlaceholderText(/search by quote text or id/i), { target: { value: "defeat" } });
    await waitFor(() => expect(lists().at(-1)?.url).toContain("search=defeat"));
  });

  it("adds a quote: trimmed text POSTed, then the list reloads", async () => {
    stubFetch((_, method) => (method === "POST" ? ok({ quote: quote({ id: "n1", text: "Keep going." }) }, 201) : list(two)));
    renderPage();
    await screen.findByText("Say NO to defeat.");
    fireEvent.click(screen.getAllByRole("button", { name: /add quote/i })[0]);
    fireEvent.change(screen.getByLabelText("Quote text"), { target: { value: "  Keep going.  " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(writes()).toEqual([expect.objectContaining({ method: "POST", body: { text: "Keep going." } })]));
    await waitFor(() => expect(lists().length).toBe(2));
    expect(await screen.findByText("Quote added")).toBeTruthy();
  });

  it("a new quote is listed last: after adding, the page jumps to the last page and clears the search", async () => {
    stubFetch((url, method) => {
      if (method === "POST") return ok({ quote: quote({ id: "n1", text: "Keep going." }) }, 201);
      const p = new URL(url, "http://x").searchParams;
      // 50 quotes in all; a search matches 3. With the new one: 51 -> page 3.
      if (p.get("search")) return ok({ quotes: [quote({ id: "s1", text: "Match" })], total: 3 });
      return ok({ quotes: [quote({ id: `p${p.get("page")}`, text: `Page ${p.get("page")}` })], total: 51 });
    });
    renderPage();
    await screen.findByText("Page 1");
    fireEvent.change(screen.getByPlaceholderText(/search/i), { target: { value: "Match" } });
    await screen.findByText("Match");
    fireEvent.click(screen.getAllByRole("button", { name: /add quote/i })[0]);
    fireEvent.change(screen.getByLabelText("Quote text"), { target: { value: "Keep going." } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Page 3")).toBeTruthy();
    const last = new URL(lists().at(-1)!.url, "http://x").searchParams;
    expect(last.get("page")).toBe("3");
    expect(last.get("search")).toBeNull();
    expect((screen.getByPlaceholderText(/search/i) as HTMLInputElement).value).toBe("");
  });

  it("an empty quote is not sent", async () => {
    stubFetch(() => list(two));
    renderPage();
    await screen.findByText("Say NO to defeat.");
    fireEvent.click(screen.getAllByRole("button", { name: /add quote/i })[0]);
    fireEvent.change(screen.getByLabelText("Quote text"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Quote text is required")).toBeTruthy();
    expect(writes()).toEqual([]);
  });

  it("edits a quote with PATCH; a duplicate shows the server's message and keeps the text", async () => {
    let patches = 0;
    stubFetch((_, method) => {
      if (method !== "PATCH") return list(two);
      patches += 1;
      return patches === 1
        ? fail(409, "QUOTE_DUPLICATE", "This quote already exists")
        : ok({ quote: quote({ text: "No success without hard work." }) });
    });
    renderPage();
    await screen.findByText("There is no success without hardwork.");
    fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[0]);
    fireEvent.change(screen.getByLabelText("Quote text"), { target: { value: "No success without hard work." } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("This quote already exists")).toBeTruthy();
    expect((screen.getByLabelText("Quote text") as HTMLTextAreaElement).value).toBe("No success without hard work.");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(patches).toBe(2));
    expect(writes().at(-1)).toEqual(
      expect.objectContaining({ method: "PATCH", body: { text: "No success without hard work." } }),
    );
    expect(writes().at(-1)?.url).toMatch(/\/admin\/quotes\/q1$/);
    expect(await screen.findByText("Quote updated")).toBeTruthy();
  });

  it("deletes only after confirming, then reloads", async () => {
    stubFetch((_, method) => (method === "DELETE" ? ok({}) : list(two)));
    renderPage();
    await screen.findByText("Say NO to defeat.");
    fireEvent.click(screen.getAllByRole("button", { name: "Delete" })[1]);
    expect(writes()).toEqual([]);
    fireEvent.click(screen.getAllByRole("button", { name: "Delete" }).at(-1)!);
    await waitFor(() => expect(writes()).toEqual([expect.objectContaining({ method: "DELETE" })]));
    expect(writes()[0].url).toMatch(/\/admin\/quotes\/q2$/);
    await waitFor(() => expect(lists().length).toBe(2));
  });

  it("a failed delete keeps the row and says so", async () => {
    stubFetch((_, method) => (method === "DELETE" ? fail(500, "INTERNAL", "") : list(two)));
    renderPage();
    await screen.findByText("Say NO to defeat.");
    fireEvent.click(screen.getAllByRole("button", { name: "Delete" })[1]);
    fireEvent.click(screen.getAllByRole("button", { name: "Delete" }).at(-1)!);
    expect(await screen.findByText(/couldn't delete the quote|request failed/i)).toBeTruthy();
    expect(screen.getByText("Say NO to defeat.")).toBeTruthy();
    expect(lists().length).toBe(1);
  });

  it("an error shows Retry, which loads again; empty and no-match states", async () => {
    let calls = 0;
    stubFetch(() => (calls++ === 0 ? fail(500, "INTERNAL", "boom") : list([])));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /retry|try again/i }));
    expect(await screen.findByText("No quotes yet")).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText(/search by quote text or id/i), { target: { value: "zzz" } });
    expect(await screen.findByText("No quotes found")).toBeTruthy();
  });

  it("no mock quote data is left in the portal", () => {
    expect(existsSync(resolve(__dirname, "../../mock/quotes"))).toBe(false);
  });
});
