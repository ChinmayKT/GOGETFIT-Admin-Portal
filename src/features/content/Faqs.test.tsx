import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { FaqListPage } from "./FaqListPage";
import { FaqFormPage } from "./FaqFormPage";
import { ToastProvider } from "../../components/feedback/ToastProvider";
import { tokenStore, setUnauthorizedHandler } from "../../api/client";

/**
 * FAQs on the real API: the list (question, answer, edit, search, empty and
 * error states), Create (question and answer in one POST) and Edit (loads,
 * then PATCHes) - and no mock data left behind.
 */
const faq = (overrides: Record<string, unknown> = {}) => ({
  id: "f1",
  question: "How do I book a coach?",
  answer: "Open Coach + Plans, choose a coach and pick a plan.",
  legacyFaqId: 1,
  createdBy: null,
  updatedBy: null,
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
  ...overrides,
});

const json = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
const ok = (data: unknown, status = 200) => json(status, { success: true, data });
const fail = (status: number, code: string, message: string) => json(status, { success: false, error: { code, message } });
const list = (faqs: unknown[]) => ok({ faqs, total: faqs.length });

interface Captured { url: string; method: string; body: unknown }
const captured: Captured[] = [];
const stubFetch = (handler: (url: string, method: string) => Response | Promise<Response>) =>
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    captured.push({ url: String(input), method, body: typeof init?.body === "string" ? JSON.parse(init.body) : null });
    return handler(String(input), method);
  }));

const renderAt = (path: string) => {
  const router = createMemoryRouter(
    [
      { path: "/content/faqs", element: <FaqListPage /> },
      { path: "/content/faqs/new", element: <FaqFormPage /> },
      { path: "/content/faqs/:id/edit", element: <FaqFormPage /> },
    ],
    { initialEntries: [path] },
  );
  render(<ToastProvider><RouterProvider router={router} /></ToastProvider>);
  return router;
};

const lists = () => captured.filter((c) => c.method === "GET" && /\/admin\/faqs(\?|$)/.test(c.url));
const writes = () => captured.filter((c) => c.method !== "GET");
const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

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

describe("FAQ list", () => {
  it("loads the FAQs from the API: question, answer and an Edit action - nothing else", async () => {
    stubFetch(() => list([faq(), faq({ id: "f2", question: "Can I pause my plan?", answer: "Talk to your coach." })]));
    renderAt("/content/faqs");
    expect(await screen.findByText("How do I book a coach?")).toBeTruthy();
    expect(screen.getByText("Can I pause my plan?")).toBeTruthy();
    expect(screen.getByText("Talk to your coach.")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Edit" })).toHaveLength(2);
    for (const gone of [/delete/i, /publish/i, /archive/i, /move up/i, /move down/i]) {
      expect(screen.queryByRole("button", { name: gone })).toBeNull();
    }
    expect(screen.queryByText(/category/i)).toBeNull();
    expect(lists()[0].url).toMatch(/\/admin\/faqs\?page=1&pageSize=25$/);
  });

  it("searches on the server with ?search= (debounced), questions and answers alike", async () => {
    stubFetch((url) => (url.includes("search=") ? list([faq({ id: "f9", question: "Is there a refund?" })]) : list([faq()])));
    renderAt("/content/faqs");
    await screen.findByText("How do I book a coach?");
    fireEvent.change(screen.getByPlaceholderText(/search questions and answers/i), { target: { value: "refund" } });
    expect(await screen.findByText("Is there a refund?")).toBeTruthy();
    expect(lists().at(-1)!.url).toMatch(/\/admin\/faqs\?page=1&pageSize=25&search=refund$/);
    expect(lists().filter((c) => c.url.includes("search="))).toHaveLength(1);
  });

  it("empty: no FAQs yet offers Create; a search with no match says so", async () => {
    stubFetch(() => list([]));
    renderAt("/content/faqs");
    expect(await screen.findByText("No FAQs yet")).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText(/search questions and answers/i), { target: { value: "zzz" } });
    expect(await screen.findByText("No FAQs found")).toBeTruthy();
  });

  it("asks for 25 per page; Next/Previous respect the bounds; a new search goes back to page 1", async () => {
    // 60 FAQs on the server: pages of 25, 25 and 10.
    stubFetch((url) => {
      const page = Number(new URL(url, "http://x").searchParams.get("page"));
      const count = page < 3 ? 25 : 10;
      return ok({ faqs: Array.from({ length: count }, (_, i) => faq({ id: `p${page}-${i}`, question: `Page ${page} Q${i}` })), total: 60 });
    });
    renderAt("/content/faqs");
    await screen.findByText("Page 1 Q0");
    const param = (key: string) => new URL(lists().at(-1)!.url, "http://x").searchParams.get(key);
    expect(param("pageSize")).toBe("25");
    expect(screen.getAllByRole("button", { name: "Edit" })).toHaveLength(25);
    const prev = () => screen.getByRole("button", { name: /previous page/i }) as HTMLButtonElement;
    const next = () => screen.getByRole("button", { name: /next page/i }) as HTMLButtonElement;
    expect(prev().disabled).toBe(true);
    fireEvent.click(next());
    await screen.findByText("Page 2 Q0");
    expect(param("page")).toBe("2");
    fireEvent.click(next());
    await screen.findByText("Page 3 Q0");
    expect(screen.getAllByRole("button", { name: "Edit" })).toHaveLength(10);
    expect(next().disabled).toBe(true);
    fireEvent.change(screen.getByPlaceholderText(/search questions and answers/i), { target: { value: "coach" } });
    await waitFor(() => expect(param("search")).toBe("coach"));
    expect(param("page")).toBe("1");
    expect(lists().filter((c) => c.url.includes("search=") && !c.url.includes("page=1&"))).toHaveLength(0);
  });

  it("an error shows Retry, which loads again", async () => {
    let calls = 0;
    stubFetch(() => (calls++ === 0 ? fail(500, "INTERNAL", "boom") : list([faq()])));
    renderAt("/content/faqs");
    fireEvent.click(await screen.findByRole("button", { name: /retry|try again/i }));
    expect(await screen.findByText("How do I book a coach?")).toBeTruthy();
  });
});

describe("Create FAQ", () => {
  it("sends the question and the answer together in one POST, then returns to the list", async () => {
    stubFetch((_url, method) => (method === "POST" ? ok({ faq: faq({ id: "new" }) }, 201) : list([faq({ id: "new" })])));
    const router = renderAt("/content/faqs/new");
    fill(/question/i, "  How do I book a coach?  ");
    fill(/answer/i, "Open Coach + Plans.");
    fireEvent.click(screen.getByRole("button", { name: "Create FAQ" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/content/faqs"));
    expect(writes()).toHaveLength(1);
    expect(writes()[0]).toMatchObject({ method: "POST", body: { question: "How do I book a coach?", answer: "Open Coach + Plans." } });
    expect(writes()[0].url).toMatch(/\/admin\/faqs$/);
    expect(await screen.findByText("FAQ created")).toBeTruthy();
    expect(await screen.findByText("How do I book a coach?")).toBeTruthy();
  });

  it("blank or whitespace-only fields are blocked before any request", async () => {
    stubFetch(() => list([]));
    renderAt("/content/faqs/new");
    fireEvent.click(screen.getByRole("button", { name: "Create FAQ" }));
    expect(await screen.findByText("Question is required")).toBeTruthy();
    expect(screen.getByText("Answer is required")).toBeTruthy();
    fill(/question/i, "   ");
    fill(/answer/i, "Something");
    fireEvent.click(screen.getByRole("button", { name: "Create FAQ" }));
    expect(await screen.findByText("Question is required")).toBeTruthy();
    expect(writes()).toHaveLength(0);
  });

  it("a backend refusal shows its message and stays on the form", async () => {
    stubFetch((_url, method) => (method === "POST" ? fail(400, "VALIDATION_ERROR", "answer must be at most 5000 characters") : list([])));
    const router = renderAt("/content/faqs/new");
    fill(/question/i, "Q");
    fill(/answer/i, "A");
    fireEvent.click(screen.getByRole("button", { name: "Create FAQ" }));
    expect(await screen.findByText("answer must be at most 5000 characters")).toBeTruthy();
    expect(router.state.location.pathname).toBe("/content/faqs/new");
  });
});

describe("Edit FAQ", () => {
  it("loads the existing question and answer, then PATCHes both to the same FAQ", async () => {
    stubFetch((url, method) => {
      if (method === "PATCH") return ok({ faq: faq({ question: "How do I book my coach?" }) });
      if (/\/admin\/faqs\/f1$/.test(url)) return ok({ faq: faq() });
      return list([faq({ question: "How do I book my coach?" })]);
    });
    const router = renderAt("/content/faqs/f1/edit");
    expect(((await screen.findByLabelText(/question/i)) as HTMLInputElement).value).toBe("How do I book a coach?");
    expect((screen.getByLabelText(/answer/i) as HTMLTextAreaElement).value).toBe("Open Coach + Plans, choose a coach and pick a plan.");
    fill(/question/i, "How do I book my coach?");
    fireEvent.click(screen.getByRole("button", { name: "Update FAQ" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/content/faqs"));
    expect(writes()).toHaveLength(1);
    expect(writes()[0]).toMatchObject({
      method: "PATCH",
      body: { question: "How do I book my coach?", answer: "Open Coach + Plans, choose a coach and pick a plan." },
    });
    expect(writes()[0].url).toMatch(/\/admin\/faqs\/f1$/);
    expect(await screen.findByText("FAQ updated")).toBeTruthy();
    expect(await screen.findByText("How do I book my coach?")).toBeTruthy();
  });

  it("an unknown FAQ shows not found", async () => {
    stubFetch(() => fail(404, "FAQ_NOT_FOUND", "FAQ not found"));
    renderAt("/content/faqs/missing/edit");
    expect(await screen.findByText("FAQ not found")).toBeTruthy();
  });
});

it("no mock FAQ data remains", () => {
  expect(existsSync(resolve(__dirname, "../../mock/faqs"))).toBe(false);
});
