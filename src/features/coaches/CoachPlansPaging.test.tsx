import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { CoachListPage } from "./CoachListPage";
import { GogetfitPlansPage } from "../content/GogetfitPlansPage";
import { ToastProvider } from "../../components/feedback/ToastProvider";
import { tokenStore, setUnauthorizedHandler } from "../../api/client";

/**
 * The 25-per-page standard on the admin Coaches list and GoGetFit Plans:
 * every request asks for 25, a search/filter goes back to page 1, and
 * Previous/Next stop at the first and last page.
 */

const TOTAL = 60;
const coach = (i: number) => ({
  id: `c${i}`,
  userId: `u${i}`,
  user: { id: `u${i}`, name: `Coach ${i}`, phone: null, email: null, roles: ["coach"], status: "active" },
  profile: { level: "LEVEL 1", languages: [], profilePicture: null, coverPicture: null },
  certifications: [],
  status: "active",
  createdAt: "2026-09-29T10:09:00.000Z",
  updatedAt: "2026-09-29T10:09:00.000Z",
});
const plan = (i: number) => ({
  id: `p${i}`,
  name: `PLAN ${i}`,
  planType: "Enrollment",
  coachLevel: "LEVEL 1",
  durationWeeks: 12,
  personsAllowed: 1,
  pricing: { basePrice: 4999, reward: 0, currency: "INR" },
  image: null,
  status: "active",
  legacyPackageId: null,
  createdAt: "2026-09-29T10:09:00.000Z",
  updatedAt: "2026-09-29T10:09:00.000Z",
});

const urls: URL[] = [];

/** A server holding TOTAL rows that pages at whatever size it is asked (capped at 25 like the backend). */
const stubServer = (key: "coaches" | "plans", make: (i: number) => unknown) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://portal.test");
      urls.push(url);
      const page = Number(url.searchParams.get("page") ?? 1);
      const size = Math.min(Number(url.searchParams.get("pageSize") ?? 25), 25);
      const total = url.searchParams.get("search") ? 1 : TOTAL;
      const rows = Array.from({ length: total }, (_, i) => make(i)).slice((page - 1) * size, page * size);
      const totalPages = Math.max(1, Math.ceil(total / size));
      return new Response(
        JSON.stringify({ success: true, data: { [key]: rows, pagination: { page, pageSize: size, total, totalPages, hasMore: page < totalPages } } }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }),
  );
};

const renderPage = (element: React.ReactNode) => {
  const router = createMemoryRouter([{ path: "/", element }], { initialEntries: ["/"] });
  render(
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>,
  );
};

const last = () => urls.at(-1)!.searchParams;
const bodyRows = () => screen.getAllByRole("row").length - 1; // minus the header row

beforeEach(() => {
  urls.length = 0;
  tokenStore.set("test-token");
  setUnauthorizedHandler(() => {});
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  tokenStore.clear();
});

describe.each([
  { name: "Coaches", key: "coaches" as const, make: coach, element: <CoachListPage />, first: "Coach 0", search: "Search by name, phone, email, specialization..." },
  { name: "GoGetFit Plans", key: "plans" as const, make: plan, element: <GogetfitPlansPage />, first: "PLAN 0", search: "Search plans by name..." },
])("$name list paging", ({ key, make, element, first, search }) => {
  it("asks for 25 a page and shows 25 rows", async () => {
    stubServer(key, make);
    renderPage(element);
    await screen.findByText(first);
    expect(last().get("pageSize")).toBe("25");
    expect(last().get("page")).toBe("1");
    expect(bodyRows()).toBe(25);
  });

  it("Previous is disabled on page 1, Next on the last page", async () => {
    stubServer(key, make);
    renderPage(element);
    await screen.findByText(first);
    const prev = screen.getByRole("button", { name: "Previous page" }) as HTMLButtonElement;
    const next = screen.getByRole("button", { name: "Next page" }) as HTMLButtonElement;
    expect(prev.disabled).toBe(true);

    fireEvent.click(next);
    await waitFor(() => expect(last().get("page")).toBe("2"));
    await screen.findByText(first.replace("0", "25"));
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(last().get("page")).toBe("3"));
    // 60 rows at 25: page 3 is the last (10 rows).
    await waitFor(() => expect(bodyRows()).toBe(10));
    expect((screen.getByRole("button", { name: "Next page" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Previous page" }) as HTMLButtonElement).disabled).toBe(false);
    expect(urls.every((u) => u.searchParams.get("pageSize") === "25")).toBe(true);
  });

  it("a search or a filter goes back to page 1", async () => {
    stubServer(key, make);
    renderPage(element);
    await screen.findByText(first);
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(last().get("page")).toBe("2"));

    fireEvent.change(screen.getByPlaceholderText(search), { target: { value: "needle" } });
    await waitFor(() => expect(last().get("search")).toBe("needle"));
    expect(last().get("page")).toBe("1");

    fireEvent.change(screen.getByPlaceholderText(search), { target: { value: "" } });
    await waitFor(() => expect(last().get("search")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(last().get("page")).toBe("2"));
    const [filter] = screen.getAllByRole("combobox") as HTMLSelectElement[];
    const value = [...filter.options].map((o) => o.value).find((v) => v && v !== filter.value)!;
    fireEvent.change(filter, { target: { value } });
    await waitFor(() => expect(last().get("page")).toBe("1"));
  });
});
