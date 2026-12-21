import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { AddClientPage } from "./AddClientPage";
import { tokenStore } from "../../../api/client";
import type { GroupCandidate, GroupPerson, GroupPurchase } from "../../../api/groupPurchases";

const NOT_REGISTERED =
  "This member has not registered in GoGetFit. Please contact the plan owner and ask the member to log in/register before assigning.";

const person = (id: string, name: string, phone: string): GroupPerson => ({ id, name, phone, profilePicture: null });
const OWNER = person("o1", "Chinmay Test", "919741678165");
const FRIENDS = Array.from({ length: 6 }, (_, i) => person(`f${i + 1}`, `Friend ${i + 1}`, `91900000000${i + 1}`));

const purchase = (total: number, assigned: GroupPerson[] = [], over: Partial<GroupPurchase> = {}): GroupPurchase => ({
  id: "g1",
  owner: OWNER,
  coach: { id: "c1", name: "Coach Siri", level: "LEVEL 1" },
  plan: { id: "p1", name: "12 WEEKS GOGETFIT PLAN", durationWeeks: 12 },
  paymentReference: "pay_123",
  paymentStatus: "Success",
  enrollDate: "2026-12-10T06:00:00.000Z",
  startDate: null,
  endDate: null,
  totalMembers: total,
  assignedMembers: 1 + assigned.length,
  remaining: total - 1 - assigned.length,
  assignmentStatus: assigned.length === total - 1 ? "fully_assigned" : assigned.length ? "partially_assigned" : "not_assigned",
  members: assigned.map((m, i) => ({ ...m, enrollmentId: `e-${m.id}`, memberNumber: i + 2 })),
  ...over,
});

// --- a fake backend holding one group's state -------------------------------------------------

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const ok = (data: unknown, status = 200) => json(status, { success: true, data });
const refuse = (status: number, code: string, message: string) => json(status, { success: false, error: { code, message } });

let purchases: GroupPurchase[];
let extraCandidates: GroupCandidate[];
let hasMore: boolean;
let posts: { url: string; body: { userIds: string[]; requestId: string } }[];
let gets: string[];
/** Answers instead of the backend while it returns something. */
let intercept: (method: string, path: string) => Response | Promise<Response> | undefined;

const backend = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(input), "http://x");
  const path = url.pathname.replace(/^.*\/api/, "");
  const method = init?.method ?? "GET";
  const search = (url.searchParams.get("search") ?? "").toLowerCase();
  if (method === "POST") posts.push({ url: path, body: JSON.parse(String(init?.body)) });
  else gets.push(`${path}${url.search}`);
  const early = intercept(method, path);
  if (early) return early;

  if (path === "/admin/group-purchases") {
    return ok({ groupPurchases: purchases.filter((p) => `${p.owner.name} ${p.owner.phone} ${p.paymentReference}`.toLowerCase().includes(search)), hasMore });
  }
  const [, id, action] = /^\/admin\/group-purchases\/([^/]+)(?:\/(\w+))?$/.exec(path) ?? [];
  const group = purchases.find((p) => p.id === id);
  if (group && action === "candidates") {
    const taken = new Set(group.members.map((m) => m.id));
    const all: GroupCandidate[] = [
      { ...OWNER, eligible: false, reasonMessage: "Plan owner - already Member 1" },
      ...FRIENDS.map((f) => ({ ...f, eligible: !taken.has(f.id), reasonMessage: taken.has(f.id) ? "Already Assigned" : null })),
      ...extraCandidates,
    ];
    const candidates = all.filter((c) => `${c.name} ${c.phone}`.toLowerCase().includes(search));
    return ok({ candidates, hasMore, unregisteredPhone: candidates.length === 0 && /^\d{10}$/.test(search) ? `91${search}` : null });
  }
  if (group && action === "members") {
    const { userIds } = posts[posts.length - 1].body;
    const added = userIds.map((u) => FRIENDS.find((f) => f.id === u)!);
    const next = purchase(group.totalMembers, [...group.members, ...added], { id: group.id });
    purchases = purchases.map((p) => (p.id === id ? next : p));
    return ok({ groupPurchase: next, assignedNow: userIds.length, idempotentReplay: false }, 201);
  }
  if (group) return ok({ groupPurchase: group });
  return refuse(404, "NOT_FOUND", "not found");
};

// --- driving the page -------------------------------------------------------------------------

const button = (name: RegExp | string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const cont = () => button(/Continue/);
const type = (placeholder: RegExp, value: string) => fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
const searchOwner = (value: string) => type(/purchase reference/, value);
const searchMember = (value: string) => type(/^Search by name or phone number$/, value);
const box = (name: string) => screen.getByRole("checkbox", { name: `Select ${name}` }) as HTMLInputElement;
const tick = async (name: string) => {
  searchMember(name);
  fireEvent.click(await screen.findByRole("checkbox", { name: `Select ${name}` }));
};

const open = () => {
  const router = createMemoryRouter(
    [
      { path: "/users/clients", element: <p>Clients page</p> },
      { path: "/users/clients/add", element: <AddClientPage /> },
      { path: "/users/clients/:userId", element: <p>Client details page</p> },
    ],
    { initialEntries: ["/users/clients/add"] },
  );
  render(<RouterProvider router={router} />);
  return router;
};
const toOwner = () => {
  const router = open();
  fireEvent.click(screen.getByRole("radio", { name: "Multi-Member Plan" }));
  fireEvent.click(cont());
  return router;
};
const toMembers = async () => {
  const router = toOwner();
  searchOwner("chinmay");
  fireEvent.click(await screen.findByRole("radio", { name: /Chinmay Test/ }));
  fireEvent.click(cont());
  return router;
};
const toReview = async (...names: string[]) => {
  const router = await toMembers();
  for (const name of names) await tick(name);
  fireEvent.click(cont());
  return router;
};
const submit = () => {
  fireEvent.click(button(/^Assign Members/));
  fireEvent.click(button("Confirm & Assign"));
};

beforeEach(() => {
  purchases = [purchase(4)];
  extraCandidates = [];
  hasMore = false;
  posts = [];
  gets = [];
  intercept = () => undefined;
  tokenStore.set("t");
  vi.stubGlobal("fetch", vi.fn(backend));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  tokenStore.clear();
});

describe("choosing the enrollment type", () => {
  it("offers both, starts on Normal Enrollment, and Back returns to the choice", () => {
    open();
    expect(screen.getByText("Choose how this client will be enrolled.")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Normal Enrollment" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Multi-Member Plan" }));
    fireEvent.click(cont());
    expect(screen.getByRole("heading", { name: "Select Plan Owner (Original Purchaser)" })).toBeTruthy();
    expect(screen.getByRole("button", { current: "step" }).textContent).toBe("2Plan Owner");
    fireEvent.click(button(/^Back$/));
    expect(screen.getByRole("radio", { name: "Multi-Member Plan" }).getAttribute("aria-checked")).toBe("true");
  });
});

describe("plan owner", () => {
  it("searches the server and shows the purchase before continuing", async () => {
    toOwner();
    expect(cont().disabled).toBe(true);
    searchOwner("c");
    expect(gets).toEqual([]);
    searchOwner("pay_123");
    fireEvent.click(await screen.findByRole("radio", { name: /Chinmay Test/ }));
    expect(gets).toEqual(["/admin/group-purchases?search=pay_123"]);
    const details = within(screen.getByLabelText("Purchased plan details"));
    for (const text of ["12 WEEKS GOGETFIT PLAN", "Total Members: 4", "Used: 1 (Buyer)", "Remaining: 3", "Coach Siri", "pay_123", "Paid"]) {
      expect(details.getByText(text)).toBeTruthy();
    }
    expect(cont().disabled).toBe(false);
  });

  it("several purchases by one owner are chosen one by one; a full one cannot be", async () => {
    purchases = [purchase(4), purchase(2, [FRIENDS[0]], { id: "g2", paymentReference: "pay_full" }), purchase(3, [], { id: "g3", paymentReference: "pay_three" })];
    toOwner();
    searchOwner("chinmay");
    const full = (await screen.findByRole("radio", { name: /pay_full/ })) as HTMLButtonElement;
    expect(full.disabled).toBe(true);
    expect(within(full).getByText("Fully Assigned")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: /pay_three/ }));
    expect(screen.getByText("Total Members: 3")).toBeTruthy();
    fireEvent.click(cont());
    expect(screen.getByText("0 / 2")).toBeTruthy();
  });

  it("no match, a failed search with retry, and no permission", async () => {
    toOwner();
    searchOwner("nobody");
    expect(await screen.findByText(/No paid multi-member purchase matches “nobody”/)).toBeTruthy();

    intercept = () => refuse(500, "INTERNAL_ERROR", "Something broke");
    searchOwner("chinmay");
    expect((await screen.findByRole("alert")).textContent).toContain("Search failed.");
    intercept = () => undefined;
    fireEvent.click(button("Try Again"));
    expect(await screen.findByRole("radio", { name: /Chinmay Test/ })).toBeTruthy();

    intercept = () => refuse(403, "FORBIDDEN", "x");
    searchOwner("chinmay t");
    expect((await screen.findByRole("alert")).textContent).toContain("You don't have permission to assign plan members.");
  });

  it("an earlier, slower search never replaces a later one", async () => {
    let release = () => {};
    intercept = () => {
      intercept = () => undefined;
      return new Promise<Response>((resolve) => {
        release = () => resolve(ok({ groupPurchases: [], hasMore: false }));
      });
    };
    toOwner();
    searchOwner("slow");
    await waitFor(() => expect(gets.length).toBe(1));
    searchOwner("chinmay");
    await screen.findByRole("radio", { name: /Chinmay Test/ });
    release();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByRole("radio", { name: /Chinmay Test/ })).toBeTruthy();
  });
});

describe("members", () => {
  it.each([2, 3, 4, 6])("a %i-member plan allows exactly the other members", async (total) => {
    purchases = [purchase(total)];
    await toMembers();
    expect(cont().disabled).toBe(true);
    searchMember("friend");
    await screen.findByRole("checkbox", { name: "Select Friend 1" });
    for (let i = 1; i < total; i += 1) fireEvent.click(box(`Friend ${i}`));
    expect(screen.getByText(`${total - 1} / ${total - 1}`)).toBeTruthy();
    expect(screen.getByText("Remaining: 0")).toBeTruthy();
    expect(box(`Friend ${total}`).disabled).toBe(true);
    expect(box("Friend 1").disabled).toBe(false);
    expect(cont().disabled).toBe(false);
  });

  it("the selection survives new searches, and can be removed or unticked", async () => {
    await toMembers();
    await tick("Friend 1");
    await tick("Friend 2");
    const list = within(screen.getByRole("list", { name: "Selected members" }));
    expect(list.getAllByRole("listitem")).toHaveLength(2);
    fireEvent.click(list.getByRole("button", { name: "Remove Friend 1" }));
    expect(screen.getByText("1 / 3")).toBeTruthy();
    fireEvent.click(box("Friend 2"));
    expect(screen.getByText("0 / 3")).toBeTruthy();
    expect(cont().disabled).toBe(true);
  });

  it("people who cannot join are shown with the reason and cannot be ticked", async () => {
    purchases = [purchase(4, [FRIENDS[0]])];
    extraCandidates = [{ ...person("x", "Old Friend", "919111111111"), eligible: false, reasonMessage: "Account is inactive" }];
    await toMembers();
    searchMember("friend");
    await screen.findByRole("checkbox", { name: "Select Friend 1" });
    expect(box("Friend 1").disabled).toBe(true);
    expect(screen.getByText("Already Assigned")).toBeTruthy();
    expect(box("Old Friend").disabled).toBe(true);
    expect(screen.getByText("Account is inactive")).toBeTruthy();
    searchMember("chinmay");
    await screen.findByText("Plan owner - already Member 1");
    expect(box("Chinmay Test").disabled).toBe(true);
    expect(within(screen.getByRole("list", { name: "Already assigned members" })).getByText("Member 2")).toBeTruthy();
  });

  it("says when a search has more matches than it lists", async () => {
    await toMembers();
    searchMember("friend");
    await screen.findByRole("checkbox", { name: "Select Friend 1" });
    expect(screen.queryByText(/More matches than shown/)).toBeNull();
    hasMore = true;
    searchMember("frien");
    expect(await screen.findByText(/More matches than shown/)).toBeTruthy();
  });

  it("an unregistered number says what to do and offers no way to create or select anyone", async () => {
    await toMembers();
    searchMember("9111122222");
    expect(await screen.findByText("User Not Registered")).toBeTruthy();
    expect(screen.getByText(NOT_REGISTERED)).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /Create/ })).toBeNull();
    searchMember("zzz");
    expect(await screen.findByText(/No registered user matches “zzz”/)).toBeTruthy();
    expect(screen.queryByText("User Not Registered")).toBeNull();
  });

  it("Back keeps the owner and the members; choosing another purchase clears the members", async () => {
    purchases = [purchase(4), purchase(3, [], { id: "g3", paymentReference: "pay_three" })];
    toOwner();
    searchOwner("chinmay");
    fireEvent.click(await screen.findByRole("radio", { name: /pay_123/ }));
    fireEvent.click(cont());
    await tick("Friend 1");
    fireEvent.click(button(/^Back$/));
    expect(screen.getByLabelText("Purchased plan details")).toBeTruthy();
    fireEvent.click(cont());
    expect(screen.getByText("1 / 3")).toBeTruthy();
    fireEvent.click(button(/^Back$/));
    fireEvent.click(await screen.findByRole("radio", { name: /pay_three/ }));
    fireEvent.click(cont());
    expect(screen.getByText("0 / 2")).toBeTruthy();
  });
});

describe("review and assign", () => {
  it("shows everything, asks to confirm, sends only ids, and reports a complete group", async () => {
    const router = await toReview("Friend 1", "Friend 2", "Friend 3");
    expect(screen.getByText("Member 1 (Buyer)")).toBeTruthy();
    expect(within(screen.getByRole("list", { name: "Additional members" })).getAllByText(/^Member \d$/).map((b) => b.textContent)).toEqual(["Member 2", "Member 3", "Member 4"]);
    const details = screen.getByLabelText("Plan details").textContent!;
    for (const text of ["12 WEEKS GOGETFIT PLAN", "Coach Siri", "12 weeks", "pay_123", "Total Members4", "Newly Selected3", "Assigned After This4", "Remaining0", "Additional Payment₹0", "Covered by Original Purchase"]) {
      expect(details).toContain(text);
    }

    fireEvent.click(button("Assign Members (3)"));
    expect(posts).toHaveLength(0);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(posts).toHaveLength(0);
    submit();

    expect(await screen.findByText("All Members Assigned Successfully!")).toBeTruthy();
    expect(posts).toHaveLength(1);
    expect(posts[0].url).toBe("/admin/group-purchases/g1/members");
    expect(posts[0].body).toEqual({ userIds: ["f1", "f2", "f3"], requestId: expect.any(String) });
    expect(screen.getByText("3 members have been enrolled under Chinmay Test's 12 WEEKS GOGETFIT PLAN.")).toBeTruthy();
    expect(within(screen.getByRole("list", { name: "Members assigned" })).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      expect.stringContaining("Friend 1"),
      expect.stringContaining("Friend 2"),
      expect.stringContaining("Friend 3"),
    ]);
    expect(screen.getByText("4 / 4")).toBeTruthy();
    expect(screen.getByText("Fully Assigned")).toBeTruthy();

    fireEvent.click(button("View Plan Details"));
    await waitFor(() => expect(router.state.location.pathname).toBe("/users/clients/o1"));
  });

  it("a partial assignment is never called complete, and can be finished later", async () => {
    await toReview("Friend 1");
    submit();
    expect(await screen.findByText("Members Assigned Successfully")).toBeTruthy();
    expect(screen.getByText("1 member has been enrolled under Chinmay Test's 12 WEEKS GOGETFIT PLAN.")).toBeTruthy();
    expect(screen.getByText("Partially Assigned")).toBeTruthy();
    expect(screen.queryByText("Fully Assigned")).toBeNull();
    expect(screen.getByText("2 members can still be added to this plan later.")).toBeTruthy();

    fireEvent.click(button("Add Another Client"));
    expect(screen.getByRole("radiogroup", { name: "Enrollment type" })).toBeTruthy();
    fireEvent.click(cont());
    searchOwner("chinmay");
    fireEvent.click(await screen.findByRole("radio", { name: /Partially Assigned/ }));
    fireEvent.click(cont());
    expect(screen.getByText("0 / 2")).toBeTruthy();
  });

  it("clicking confirm twice sends one request", async () => {
    let finish = () => {};
    await toReview("Friend 1");
    intercept = (method) =>
      method === "POST" ? new Promise<Response>((resolve) => (finish = () => resolve(ok({ groupPurchase: purchase(4, [FRIENDS[0]]), assignedNow: 1 }, 201)))) : undefined;
    submit();
    const confirm = button("Confirm & Assign");
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    expect(posts).toHaveLength(1);
    finish();
    expect(await screen.findByText("Members Assigned Successfully")).toBeTruthy();
  });

  it("a lost connection keeps the review, and the retry is the same request", async () => {
    await toReview("Friend 1", "Friend 2");
    intercept = (method) => (method === "POST" ? Promise.reject(new TypeError("offline")) : undefined);
    submit();
    expect((await screen.findByRole("alert")).textContent).toBe("Could not reach the server");
    expect(screen.queryByText(/Assigned Successfully/)).toBeNull();
    intercept = () => undefined;
    submit();
    expect(await screen.findByText("Members Assigned Successfully")).toBeTruthy();
    expect(posts).toHaveLength(2);
    expect(posts[1].body).toEqual(posts[0].body);
  });

  it("a server outage reads as one, and nothing claims success", async () => {
    await toReview("Friend 1");
    intercept = (method) => (method === "POST" ? new Response("Service Unavailable", { status: 503 }) : undefined);
    submit();
    expect((await screen.findByRole("alert")).textContent).toBe("Could not assign the members. Please try again.");
    expect(screen.queryByText(/Assigned Successfully/)).toBeNull();
  });

  it("when another admin got there first, shows why and the group as it is now", async () => {
    await toReview("Friend 1", "Friend 2");
    purchases = [purchase(4, [FRIENDS[0]])];
    intercept = (method) => (method === "POST" ? refuse(409, "GROUP_MEMBER_NOT_ELIGIBLE", "Friend 1 cannot be assigned: Already Assigned") : undefined);
    submit();
    expect((await screen.findByRole("alert")).textContent).toBe("Friend 1 cannot be assigned: Already Assigned");
    expect(within(screen.getByRole("list", { name: "Already assigned members" })).getByText("Friend 1")).toBeTruthy();
    expect(within(screen.getByRole("list", { name: "Additional members" })).getByText("Member 3")).toBeTruthy();

    intercept = () => undefined;
    submit();
    expect(await screen.findByText("Members Assigned Successfully")).toBeTruthy();
    expect(posts[1].body.userIds).toEqual(["f2"]);
    expect(posts[1].body.requestId).not.toBe(posts[0].body.requestId);
  });

  it("when places ran out, the extra members must be removed before continuing", async () => {
    await toReview("Friend 1", "Friend 2");
    purchases = [purchase(4, [FRIENDS[4], FRIENDS[5]])];
    intercept = (method) => (method === "POST" ? refuse(409, "GROUP_SEATS_EXCEEDED", "Only 1 member can still be added to this plan") : undefined);
    submit();
    expect((await screen.findByRole("alert")).textContent).toBe("Only 1 member can still be added to this plan");
    expect(button(/^Assign Members/).disabled).toBe(true);
    fireEvent.click(button(/^Back$/));
    expect(screen.getByText(/Remove 1 to continue/)).toBeTruthy();
    expect(cont().disabled).toBe(true);
    fireEvent.click(button("Remove Friend 2"));
    expect(cont().disabled).toBe(false);
  });
});
