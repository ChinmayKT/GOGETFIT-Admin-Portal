import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { TalksListPage } from "./TalksListPage";
import { BannerTalkPicker } from "../content/BannerTalkPicker";
import { ToastProvider } from "../../components/feedback/ToastProvider";
import { tokenStore } from "../../api/client";
import { PAGE_SIZE } from "../../constants/pagination";
import type { Talk } from "../../types/talk";

/** Talks list paging against a fake server holding 60 talks: 25 per request, resets, bounds. */

const TOTAL = 60;
const talk = (i: number) =>
  ({
    id: `t${i}`,
    youtubeVideoId: "B6ecGgRE9D8",
    youtubeUrl: "https://www.youtube.com/watch?v=B6ecGgRE9D8",
    title: `Talk ${i}`,
    description: "",
    thumbnailUrl: null,
    customThumbnail: null,
    channelName: "Channel",
    isFeatured: false,
    displayOrder: i,
    status: "published",
    metadataStatus: "complete",
    counts: { hifi: 0, saves: 0, opens: 0, shares: 0 },
    createdAt: "2026-11-20T10:00:00.000Z",
    updatedAt: "2026-11-21T10:00:00.000Z",
  }) as unknown as Talk;

const lists: URLSearchParams[] = [];

beforeEach(() => {
  lists.length = 0;
  tokenStore.set("t");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://portal.test");
      const json = (data: unknown) =>
        new Response(JSON.stringify({ success: true, data }), { status: 200, headers: { "Content-Type": "application/json" } });
      if (url.pathname.endsWith("/admin/talks/stats")) return json({ stats: null });
      lists.push(url.searchParams);
      const page = Number(url.searchParams.get("page") ?? 1);
      const size = Number(url.searchParams.get("pageSize"));
      const all = Array.from({ length: TOTAL }, (_, i) => talk(i + 1));
      return json({
        talks: all.slice((page - 1) * size, page * size),
        pagination: { page, pageSize: size, total: TOTAL, totalPages: Math.ceil(TOTAL / size) },
      });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  tokenStore.clear();
});

const renderList = () =>
  render(
    <RouterProvider
      router={createMemoryRouter([{ path: "/", element: <ToastProvider><TalksListPage /></ToastProvider> }], { initialEntries: ["/"] })}
    />,
  );

describe("Talks list paging", () => {
  it("asks for 25 rows per request, pages within bounds, and resets to page 1 on filter or search", async () => {
    renderList();
    expect(await screen.findByText("Talk 1")).toBeTruthy();
    expect(lists[0].get("pageSize")).toBe(String(PAGE_SIZE));
    expect(PAGE_SIZE).toBe(25);
    expect(screen.getByText("Talk 25")).toBeTruthy();
    expect(screen.queryByText("Talk 26")).toBeNull();

    const prev = screen.getByRole("button", { name: "Previous page" }) as HTMLButtonElement;
    const next = () => screen.getByRole("button", { name: "Next page" }) as HTMLButtonElement;
    expect(prev.disabled).toBe(true);
    fireEvent.click(next());
    expect(await screen.findByText("Talk 26")).toBeTruthy();
    fireEvent.click(next());
    expect(await screen.findByText("Talk 60")).toBeTruthy();
    expect(next().disabled).toBe(true);
    expect(lists.map((p) => p.get("page"))).toEqual(["1", "2", "3"]);
    expect(lists.every((p) => p.get("pageSize") === "25")).toBe(true);

    fireEvent.click(screen.getByRole("tab", { name: /^Draft/ }));
    await waitFor(() => expect(lists.at(-1)!.get("status")).toBe("draft"));
    expect(lists.at(-1)!.get("page")).toBe("1");

    fireEvent.click(next());
    await waitFor(() => expect(lists.at(-1)!.get("page")).toBe("2"));
    fireEvent.change(screen.getByPlaceholderText("Search title, channel or video ID..."), { target: { value: "talk 5" } });
    await waitFor(() => expect(lists.at(-1)!.get("search")).toBe("talk 5"));
    expect(lists.at(-1)!.get("page")).toBe("1");
    expect(lists.at(-1)!.get("pageSize")).toBe("25");
  });
});

describe("BannerTalkPicker paging", () => {
  it("loads 25 published talks at a time with Load more, until all are shown", async () => {
    render(<BannerTalkPicker value="" onChange={() => {}} />);
    await screen.findByRole("radio", { name: "Talk 25" });
    expect(screen.getAllByRole("radio")).toHaveLength(PAGE_SIZE);
    expect(screen.getByText(`Showing ${PAGE_SIZE} of ${TOTAL}`)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByRole("radio", { name: "Talk 50" });
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByRole("radio", { name: `Talk ${TOTAL}` });
    expect(screen.getAllByRole("radio")).toHaveLength(TOTAL);
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
    expect(lists.map((q) => [q.get("page"), q.get("pageSize"), q.get("status")])).toEqual([
      ["1", "25", "published"],
      ["2", "25", "published"],
      ["3", "25", "published"],
    ]);
  });
});
