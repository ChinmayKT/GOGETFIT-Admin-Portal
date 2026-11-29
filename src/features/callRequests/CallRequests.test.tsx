import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, RouterProvider, createMemoryRouter } from "react-router-dom";
import { CallRequestsPage } from "./CallRequestsPage";
import { ToastProvider } from "../../components/feedback/ToastProvider";
import { Sidebar } from "../../components/layout/Sidebar";
import { RoleProvider } from "../../app/providers/RoleProvider";
import { tokenStore } from "../../api/client";
import { NAV_GROUPS } from "../../constants/navigation";
import routesSource from "../../app/router/routes.tsx?raw";
import type { CallRequest } from "../../types/callRequest";

/**
 * CALLS REQUESTED against /api/admin/call-requests, fetch stubbed with a tiny
 * in-memory server: the list, filters, the comment-gated Done toggle, reopen,
 * comments, the dialer link and server-side pagination.
 */

const request = (id: string, name: string, overrides: Partial<CallRequest> = {}): CallRequest => ({
  id,
  userId: `u-${id}`,
  customerName: name,
  phoneNumber: "+919876543210",
  products: [
    {
      productId: "p1",
      cartItemId: `c-${id}`,
      productName: "24 Weeks GOGETFIT Plan",
      coachName: "Coach Prajwal",
      image: null,
      duration: "24 Weeks",
      price: 8999,
      quantity: 1,
    },
  ],
  preferredTime: "FIRST_HALF",
  callStatus: "NOT_DONE",
  comments: null,
  requestedAt: "2026-11-28T05:30:00.000Z",
  completedAt: null,
  completedBy: null,
  history: [],
  updatedAt: "2026-11-28T05:30:00.000Z",
  ...overrides,
});

const ok = (data: unknown) =>
  new Response(JSON.stringify({ success: true, data }), { status: 200, headers: { "Content-Type": "application/json" } });
const fail = (status: number, code: string, message: string) =>
  new Response(JSON.stringify({ success: false, error: { code, message } }), { status, headers: { "Content-Type": "application/json" } });

interface Call {
  method: string;
  path: string;
  params: URLSearchParams;
  body: unknown;
}

const calls: Call[] = [];
let rows: CallRequest[] = [];
let total: number | null = null;
/** Per-test override for a path; return undefined to fall through to the fake server. */
let intercept: (call: Call) => Response | undefined = () => undefined;

const summaryOf = () => ({
  total: rows.length,
  notDone: rows.filter((r) => r.callStatus === "NOT_DONE").length,
  done: rows.filter((r) => r.callStatus === "DONE").length,
});

beforeEach(() => {
  calls.length = 0;
  total = null;
  intercept = () => undefined;
  rows = [
    request("r1", "Rohit Sharma"),
    request("r2", "Anita Rao", { callStatus: "DONE", comments: "Spoke to her, will buy tomorrow.", preferredTime: "EVENING" }),
  ];
  tokenStore.set("t");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://portal.test");
      const method = init?.method ?? "GET";
      const path = url.pathname.replace(/^\/api/, "");
      const raw = init?.body;
      const call = { method, path, params: url.searchParams, body: typeof raw === "string" ? JSON.parse(raw) : null };
      calls.push(call);
      const overridden = intercept(call);
      if (overridden) return overridden;
      if (path === "/admin/gogetfit-plans") {
        return ok({
          plans: [{ id: "p1", name: "24 Weeks GOGETFIT Plan" }, { id: "p2", name: "12 Weeks GOGETFIT Plan" }],
          pagination: { page: 1, pageSize: 100, total: 2, totalPages: 1 },
        });
      }
      if (path === "/admin/call-requests") {
        const t = total ?? rows.length;
        return ok({ items: rows, page: Number(url.searchParams.get("page") ?? 1), pageSize: 20, total: t, totalPages: Math.ceil(t / 20), summary: summaryOf() });
      }
      const m = /^\/admin\/call-requests\/([^/]+)(?:\/(complete|reopen))?$/.exec(path);
      const row = m && rows.find((r) => r.id === m[1]);
      if (!m || !row) return fail(404, "NOT_FOUND", "Not found");
      if (m[2] === "complete") {
        if (row.callStatus === "DONE") return fail(409, "CALL_ALREADY_DONE", "Already done");
        Object.assign(row, { callStatus: "DONE", comments: (call.body as { comments: string }).comments, completedAt: "2026-11-29T06:00:00.000Z" });
      } else if (m[2] === "reopen") {
        if (row.callStatus === "NOT_DONE") return fail(409, "CALL_NOT_DONE", "Not done");
        Object.assign(row, { callStatus: "NOT_DONE", completedAt: null });
      }
      return ok({ callRequest: { ...row } });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  tokenStore.clear();
});

const renderPage = () => {
  const router = createMemoryRouter([{ path: "/commerce/calls-requested", element: <CallRequestsPage /> }], {
    initialEntries: ["/commerce/calls-requested"],
  });
  render(
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>,
  );
};

const lists = () => calls.filter((c) => c.path === "/admin/call-requests");
const lastList = () => lists()[lists().length - 1].params;
const patches = () => calls.filter((c) => c.method === "PATCH");
const toggleFor = (name: string) => screen.getByRole("switch", { name: new RegExp(`Call status for ${name}`) });
const rowOf = (name: string) => screen.getByText(name).closest("tr") as HTMLElement;
const summaryCard = (label: string) => within(screen.getByTestId("call-summary")).getByText(label).parentElement as HTMLElement;

describe("Calls Requested - navigation", () => {
  it("has a sidebar item next to In cart that routes to the page", () => {
    const commerce = NAV_GROUPS.find((g) => g.label === "Commerce")!.items.map((i) => i.path);
    expect(commerce.indexOf("/commerce/calls-requested")).toBe(commerce.indexOf("/commerce/in-cart") + 1);

    render(
      <RoleProvider>
        <MemoryRouter initialEntries={["/commerce/calls-requested"]}>
          <Sidebar collapsed={false} onToggle={() => {}} />
        </MemoryRouter>
      </RoleProvider>,
    );
    const link = screen.getByRole("link", { name: "Calls Requested" });
    expect(link.getAttribute("href")).toBe("/commerce/calls-requested");
    expect(link.getAttribute("aria-current")).toBe("page");

    // The route table itself (importing it would load every page of the portal).
    expect(routesSource).toContain('{ path: "commerce/calls-requested", element: <CallRequestsPage /> }');
  });
});

describe("Calls Requested - list", () => {
  it("shows the summary counts from the server", async () => {
    renderPage();
    await screen.findByText("Rohit Sharma");
    expect(within(summaryCard("Total Requests")).getByText("2")).toBeTruthy();
    expect(within(summaryCard("Not Done")).getByText("1")).toBeTruthy();
    expect(within(summaryCard("Done")).getByText("1")).toBeTruthy();
  });

  it("renders every product with its thumbnail, and says when there is none", async () => {
    rows = [
      request("r1", "Rohit Sharma", {
        products: [
          { productId: "p1", cartItemId: "c1", productName: "24 Weeks GOGETFIT Plan", coachName: null, image: "https://cdn.test/plan.jpg", duration: "24 Weeks", price: 8999, quantity: 1 },
          { productId: "p2", cartItemId: "c2", productName: "12 Weeks GOGETFIT Plan", coachName: null, image: null, duration: null, price: null, quantity: 1 },
        ],
      }),
      request("r3", "No Cart", { products: [] }),
    ];
    renderPage();
    await screen.findByText("Rohit Sharma");
    const row = rowOf("Rohit Sharma");
    expect(within(row).getByText("24 Weeks GOGETFIT Plan")).toBeTruthy();
    expect(within(row).getByText("12 Weeks GOGETFIT Plan")).toBeTruthy();
    expect((within(row).getByAltText("24 Weeks GOGETFIT Plan") as HTMLImageElement).src).toBe("https://cdn.test/plan.jpg");
    expect(within(rowOf("No Cart")).getByText("No product info")).toBeTruthy();
  });

  it("shows preferred time with its range and a tel: link with the country code", async () => {
    renderPage();
    await screen.findByText("Rohit Sharma");
    expect(within(rowOf("Rohit Sharma")).getByText("First Half")).toBeTruthy();
    expect(within(rowOf("Rohit Sharma")).getByText("9:00 AM - 12:00 PM")).toBeTruthy();
    expect(within(rowOf("Anita Rao")).getByText("Evening")).toBeTruthy();
    const call = screen.getByRole("link", { name: "Call Rohit Sharma" });
    expect(call.getAttribute("href")).toBe("tel:+919876543210");
  });

  it("sends search and every filter to the server and goes back to page 1", async () => {
    total = 45;
    renderPage();
    await screen.findByText("Rohit Sharma");
    expect(lastList().get("page")).toBe("1");
    expect(lastList().get("pageSize")).toBe("20");

    const toPage2 = async () => {
      fireEvent.click(screen.getByRole("button", { name: "Next page" }));
      await waitFor(() => expect(lastList().get("page")).toBe("2"));
      await screen.findByText("Rohit Sharma");
    };

    await toPage2();
    fireEvent.change(screen.getByLabelText("Search by name or phone..."), { target: { value: "98765" } });
    await waitFor(() => expect(lastList().get("search")).toBe("98765"));
    expect(lastList().get("page")).toBe("1");

    const cases: [string, string, string][] = [
      ["Product", "productId", "p2"],
      ["Preferred time", "preferredTime", "SECOND_HALF"],
      ["Status", "status", "DONE"],
      ["From date", "from", "2026-11-01"],
      ["To date", "to", "2026-11-30"],
    ];
    for (const [label, key, value] of cases) {
      await screen.findByText("Rohit Sharma");
      await toPage2();
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
      await waitFor(() => expect(lastList().get(key)).toBe(value));
      expect(lastList().get("page")).toBe("1");
    }
    // Filters combine.
    expect(lastList().get("search")).toBe("98765");
    expect(lastList().get("productId")).toBe("p2");
  });

  it("paginates on the server with page numbers", async () => {
    total = 45;
    renderPage();
    await screen.findByText("Rohit Sharma");
    expect(screen.getByText("1–20 of 45")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Page 1" }).getAttribute("aria-current")).toBe("page");
    expect((screen.getByRole("button", { name: "Previous page" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Page 3" }));
    await waitFor(() => expect(lastList().get("page")).toBe("3"));
    await screen.findByText("41–45 of 45");
    expect((screen.getByRole("button", { name: "Next page" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("collapses long page ranges around the current page", async () => {
    total = 400;
    renderPage();
    await screen.findByText("Rohit Sharma");
    const numbers = () => screen.getAllByRole("button", { name: /^Page \d+$/ }).map((b) => b.textContent);
    expect(numbers()).toEqual(["1", "2", "3", "4", "5", "20"]);
    fireEvent.click(screen.getByRole("button", { name: "Page 5" }));
    await waitFor(() => expect(lastList().get("page")).toBe("5"));
    await screen.findByText("Rohit Sharma");
    expect(numbers()).toEqual(["1", "4", "5", "6", "20"]);
  });

  it("tells 'no requests at all' apart from 'no results'", async () => {
    rows = [];
    renderPage();
    expect(await screen.findByText("No callback requests yet")).toBeTruthy();
    cleanup();

    intercept = (c) =>
      c.path === "/admin/call-requests" && c.params.get("search")
        ? ok({ items: [], page: 1, pageSize: 20, total: 0, totalPages: 0, summary: { total: 5, notDone: 5, done: 0 } })
        : undefined;
    rows = [request("r1", "Rohit Sharma")];
    renderPage();
    await screen.findByText("Rohit Sharma");
    fireEvent.change(screen.getByLabelText("Search by name or phone..."), { target: { value: "zzz" } });
    expect(await screen.findByText("No requests match")).toBeTruthy();
  });

  it("shows an error with retry when the API fails", async () => {
    let failing = true;
    intercept = (c) => (failing && c.path === "/admin/call-requests" ? fail(500, "INTERNAL_ERROR", "boom") : undefined);
    renderPage();
    expect(await screen.findByText("Something went wrong")).toBeTruthy();
    failing = false;
    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    expect(await screen.findByText("Rohit Sharma")).toBeTruthy();
  });
});

describe("Calls Requested - status toggle", () => {
  it("is red for Not Done and green for Done", async () => {
    renderPage();
    await screen.findByText("Rohit Sharma");
    const notDone = toggleFor("Rohit Sharma");
    const done = toggleFor("Anita Rao");
    expect(notDone.getAttribute("aria-checked")).toBe("false");
    expect(done.getAttribute("aria-checked")).toBe("true");
    expect(notDone.closest("[data-status]")!.getAttribute("data-status")).toBe("NOT_DONE");
    expect(done.closest("[data-status]")!.getAttribute("data-status")).toBe("DONE");
    expect(within(rowOf("Rohit Sharma")).getByText("Not Done")).toBeTruthy();
    expect(within(rowOf("Anita Rao")).getByText("Done")).toBeTruthy();
  });

  it("Not Done -> Done opens the comment modal without changing the status", async () => {
    renderPage();
    await screen.findByText("Rohit Sharma");
    fireEvent.click(toggleFor("Rohit Sharma"));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Add Comments to Mark as Done")).toBeTruthy();
    expect(within(dialog).getByText("Please add comments for this call.")).toBeTruthy();
    expect(toggleFor("Rohit Sharma").getAttribute("aria-checked")).toBe("false");
    expect(patches()).toHaveLength(0);
  });

  it("cannot submit an empty or whitespace comment; caps at 500 with a live counter", async () => {
    renderPage();
    await screen.findByText("Rohit Sharma");
    fireEvent.click(toggleFor("Rohit Sharma"));
    const submit = screen.getByRole("button", { name: "Submit & Mark as Done" }) as HTMLButtonElement;
    const box = screen.getByLabelText("Comments") as HTMLTextAreaElement;
    expect(screen.getByText("0 / 500")).toBeTruthy();
    expect(submit.disabled).toBe(true);
    fireEvent.change(box, { target: { value: "   \n  " } });
    expect(submit.disabled).toBe(true);
    fireEvent.click(submit);
    expect(patches()).toHaveLength(0);
    expect(box.maxLength).toBe(500);
    fireEvent.change(box, { target: { value: "Hello" } });
    expect(screen.getByText("5 / 500")).toBeTruthy();
    expect(submit.disabled).toBe(false);
  });

  it("Cancel closes the modal with no API call and stays Not Done", async () => {
    renderPage();
    await screen.findByText("Rohit Sharma");
    fireEvent.click(toggleFor("Rohit Sharma"));
    fireEvent.change(screen.getByLabelText("Comments"), { target: { value: "Busy" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(patches()).toHaveLength(0);
    expect(toggleFor("Rohit Sharma").getAttribute("aria-checked")).toBe("false");
  });

  it("submit marks Done from the server response, shows the comment and refreshes counts", async () => {
    renderPage();
    await screen.findByText("Rohit Sharma");
    fireEvent.click(toggleFor("Rohit Sharma"));
    fireEvent.change(screen.getByLabelText("Comments"), { target: { value: "  Called, sending payment link.  " } });
    fireEvent.click(screen.getByRole("button", { name: "Submit & Mark as Done" }));

    await waitFor(() => expect(toggleFor("Rohit Sharma").getAttribute("aria-checked")).toBe("true"));
    expect(patches()).toEqual([expect.objectContaining({ path: "/admin/call-requests/r1/complete", body: { comments: "Called, sending payment link." } })]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(within(rowOf("Rohit Sharma")).getByText("Called, sending payment link.")).toBeTruthy();
    expect(await screen.findByText("Call marked as done")).toBeTruthy();
    await waitFor(() => expect(within(summaryCard("Done")).getByText("2")).toBeTruthy());
    expect(within(summaryCard("Not Done")).getByText("0")).toBeTruthy();
  });

  it("a failed submit stays Not Done, keeps the text and shows the error; retry works", async () => {
    let failing = true;
    intercept = (c) => (failing && c.path.endsWith("/complete") ? fail(500, "INTERNAL_ERROR", "Database unavailable") : undefined);
    renderPage();
    await screen.findByText("Rohit Sharma");
    fireEvent.click(toggleFor("Rohit Sharma"));
    fireEvent.change(screen.getByLabelText("Comments"), { target: { value: "Called" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit & Mark as Done" }));

    const dialog = screen.getByRole("dialog");
    expect(await within(dialog).findByText("Database unavailable")).toBeTruthy();
    expect((screen.getByLabelText("Comments") as HTMLTextAreaElement).value).toBe("Called");
    expect(toggleFor("Rohit Sharma").getAttribute("aria-checked")).toBe("false");
    // Nothing changed on the server, so the counts did not move (the lock stays).
    expect(within(summaryCard("Not Done")).getByText("1")).toBeTruthy();
    expect(within(summaryCard("Done")).getByText("1")).toBeTruthy();
    expect(lists()).toHaveLength(1);

    failing = false;
    fireEvent.click(screen.getByRole("button", { name: "Submit & Mark as Done" }));
    await waitFor(() => expect(toggleFor("Rohit Sharma").getAttribute("aria-checked")).toBe("true"));
  });

  it("409 CALL_ALREADY_DONE refreshes the row from the server and says so", async () => {
    renderPage();
    await screen.findByText("Rohit Sharma");
    // Someone else completes it meanwhile.
    Object.assign(rows[0], { callStatus: "DONE", comments: "Done by a colleague" });
    fireEvent.click(toggleFor("Rohit Sharma"));
    fireEvent.change(screen.getByLabelText("Comments"), { target: { value: "Me too" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit & Mark as Done" }));
    expect(await screen.findByText("This request was already marked as done.")).toBeTruthy();
    expect(toggleFor("Rohit Sharma").getAttribute("aria-checked")).toBe("true");
    expect(within(rowOf("Rohit Sharma")).getByText("Done by a colleague")).toBeTruthy();
  });

  it("Done -> Not Done needs a confirm; cancel keeps Done, confirm reopens and keeps the comment", async () => {
    renderPage();
    await screen.findByText("Anita Rao");
    fireEvent.click(toggleFor("Anita Rao"));
    expect(screen.getByText("Are you sure you want to reopen this callback request?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(patches()).toHaveLength(0);
    expect(toggleFor("Anita Rao").getAttribute("aria-checked")).toBe("true");

    fireEvent.click(toggleFor("Anita Rao"));
    fireEvent.click(screen.getByRole("button", { name: "Reopen" }));
    await waitFor(() => expect(toggleFor("Anita Rao").getAttribute("aria-checked")).toBe("false"));
    expect(patches()).toEqual([expect.objectContaining({ path: "/admin/call-requests/r2/reopen" })]);
    expect(within(rowOf("Anita Rao")).getByText("Spoke to her, will buy tomorrow.")).toBeTruthy();
    await waitFor(() => expect(within(summaryCard("Not Done")).getByText("2")).toBeTruthy());
  });
});

describe("Calls Requested - one pending request per customer", () => {
  it("reopen refused with 409 CALL_REQUEST_PENDING keeps the row Done and says why", async () => {
    intercept = (c) =>
      c.path.endsWith("/reopen") ? fail(409, "CALL_REQUEST_PENDING", "This customer already has a pending callback request.") : undefined;
    renderPage();
    await screen.findByText("Anita Rao");
    fireEvent.click(toggleFor("Anita Rao"));
    fireEvent.click(screen.getByRole("button", { name: "Reopen" }));

    const toast = await screen.findByText("This customer already has a pending callback request.");
    expect(toast.className).toMatch(/error/);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(toggleFor("Anita Rao").getAttribute("aria-checked")).toBe("true");
    expect(within(rowOf("Anita Rao")).getByText("Spoke to her, will buy tomorrow.")).toBeTruthy();
    expect(within(summaryCard("Done")).getByText("1")).toBeTruthy();
    expect(within(summaryCard("Not Done")).getByText("1")).toBeTruthy();
  });
});

describe("Calls Requested - comments", () => {
  const restore: (() => void)[] = [];
  const stubHeight = (prop: "scrollHeight" | "clientHeight", get: (el: HTMLElement) => number) => {
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, prop);
    Object.defineProperty(HTMLElement.prototype, prop, { configurable: true, get() { return get(this as HTMLElement); } });
    restore.push(() => original && Object.defineProperty(HTMLElement.prototype, prop, original));
  };
  afterEach(() => restore.splice(0).forEach((undo) => undo()));

  it("clamps a long comment with a View link that opens the full text; short ones have no View", async () => {
    const long = `Line one of a long note.\n${"Customer wants a discount and a call back next week. ".repeat(8)}`;
    rows = [request("r1", "Rohit Sharma", { callStatus: "DONE", comments: long }), request("r2", "Anita Rao", { callStatus: "DONE", comments: "Short" }), request("r3", "No Comment")];
    // jsdom has no layout: overflowing means text longer than ~2 lines.
    stubHeight("clientHeight", () => 40);
    stubHeight("scrollHeight", (el) => ((el.textContent ?? "").length > 100 ? 160 : 40));
    renderPage();
    await screen.findByText("Rohit Sharma");

    expect(within(rowOf("Anita Rao")).queryByRole("button", { name: "View" })).toBeNull();
    expect(within(rowOf("No Comment")).getByText("—")).toBeTruthy();

    fireEvent.click(within(rowOf("Rohit Sharma")).getByRole("button", { name: "View" }));
    const full = screen.getByTestId("full-comment");
    expect(full.textContent).toBe(long);
    // The footer's Close (the header has an X with the same label).
    fireEvent.click(within(screen.getByRole("dialog")).getAllByRole("button", { name: "Close" }).at(-1)!);
    expect(screen.queryByTestId("full-comment")).toBeNull();

    // Clicking the comment itself opens it too.
    fireEvent.click(within(rowOf("Anita Rao")).getByText("Short"));
    expect(screen.getByTestId("full-comment").textContent).toBe("Short");
  });
});
