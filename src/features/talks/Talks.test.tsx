import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { TalksListPage } from "./TalksListPage";
import { TalkFormPage } from "./TalkFormPage";
import { formatDuration, metadataBadge, parseDuration, statusBadge } from "./talkFormat";
import { ToastProvider } from "../../components/feedback/ToastProvider";
import { tokenStore } from "../../api/client";
import { NAV_GROUPS } from "../../constants/navigation";
import { youtubeVideoIdOf, type Talk, type TalkPreview, type TalksStats } from "../../types/talk";

/**
 * TALKS MANAGEMENT (YouTube links) against /api/admin/talks, fetch stubbed:
 * the list (thumbnail, channel, status, no categories, row actions), and
 * the form - paste a link, the preview fills from YouTube, duplicates point
 * at the existing talk, metadata failure lets the admin fill in by hand,
 * thumbnail replacement, edit, publish / unpublish, refresh metadata.
 */

const talk = (id: string, title: string, overrides: Partial<Talk> = {}): Talk => ({
  id,
  youtubeVideoId: "B6ecGgRE9D8",
  youtubeUrl: "https://www.youtube.com/watch?v=B6ecGgRE9D8",
  title,
  titleEdited: false,
  description: "",
  thumbnailUrl: "https://i.ytimg.com/vi/B6ecGgRE9D8/hqdefault.jpg",
  youtubeThumbnailUrl: "https://i.ytimg.com/vi/B6ecGgRE9D8/hqdefault.jpg",
  customThumbnail: null,
  channelName: "Digital Maadhyama",
  channelUrl: "https://www.youtube.com/@DigitalMadhyama",
  durationSeconds: null,
  publishedAt: null,
  viewCount: null,
  isFeatured: false,
  displayOrder: 1,
  status: "published",
  listedAt: "2026-11-20T11:00:00.000Z",
  archivedAt: null,
  metadataStatus: "complete",
  metadataError: null,
  metadataFetchedAt: "2026-11-25T10:00:00.000Z",
  metadataStale: false,
  counts: { hifi: 4, saves: 2, opens: 31, shares: 1 },
  createdBy: null,
  updatedBy: null,
  createdAt: "2026-11-20T10:00:00.000Z",
  updatedAt: "2026-11-21T10:00:00.000Z",
  ...overrides,
});

const stats: TalksStats = { total: 3, published: 1, draft: 1, unpublished: 0, archived: 1, attention: 1, hifi: 4, saves: 2, opens: 31, shares: 1 };

const preview = (overrides: Partial<TalkPreview> = {}): TalkPreview => ({
  youtubeVideoId: "8VpKjJvjhX8",
  youtubeUrl: "https://www.youtube.com/watch?v=8VpKjJvjhX8",
  metadataStatus: "complete",
  metadata: {
    title: "90 KG to 62 KG",
    channelName: "Digital Maadhyama",
    channelUrl: "https://www.youtube.com/@DigitalMadhyama",
    thumbnailUrl: "https://i.ytimg.com/vi/8VpKjJvjhX8/hqdefault.jpg",
    thumbnailWidth: 480,
    thumbnailHeight: 360,
  },
  error: null,
  existing: null,
  ...overrides,
});

const ok = (payload: unknown, status = 200) =>
  new Response(JSON.stringify({ success: true, data: payload }), { status, headers: { "Content-Type": "application/json" } });
const fail = (status: number, code: string, message: string) =>
  new Response(JSON.stringify({ success: false, error: { code, message } }), { status, headers: { "Content-Type": "application/json" } });

interface Call {
  method: string;
  path: string;
  search: string;
  body: unknown;
}

const calls: Call[] = [];
let rows: Talk[] = [];
let previewAnswer: TalkPreview = preview();

beforeEach(() => {
  calls.length = 0;
  previewAnswer = preview();
  rows = [
    talk("t1", "Nandini: 100 kg to 65 kg", { isFeatured: true }),
    talk("t2", "", { status: "draft", metadataStatus: "pending", metadataError: "Could not reach YouTube oEmbed", thumbnailUrl: null, channelName: null }),
    talk("t3", "Old talk", { status: "archived" }),
  ];
  tokenStore.set("t");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://portal.test");
      const method = init?.method ?? "GET";
      const raw = init?.body;
      const path = url.pathname.replace(/^\/api/, "");
      const body = typeof raw === "string" ? JSON.parse(raw) : (raw ?? null);
      calls.push({ method, path, search: url.search, body });
      if (path === "/admin/talks/stats") return ok({ stats });
      if (path === "/admin/talks/preview") return ok({ preview: previewAnswer });
      if (path === "/admin/talks" && method === "GET") {
        return ok({ talks: rows, pagination: { page: 1, pageSize: 10, total: rows.length, totalPages: 1 } });
      }
      if (path === "/admin/talks" && method === "POST") {
        const b = body as { status: string; title?: string };
        return ok({ talk: talk("new1", b.title ?? previewAnswer.metadata?.title ?? "", { status: b.status as Talk["status"] }) }, 201);
      }
      if (path.endsWith("/thumbnail") && method === "PUT") return ok({ talk: talk("new1", "x", { customThumbnail: { url: "http://10.0.2.2:3000/uploads/talks/new1/thumbnail/a.jpg" } }) });
      if (path.endsWith("/refresh-metadata")) return ok({ talk: talk("t2", "", { status: "draft", metadataStatus: "unavailable", metadataError: "YouTube reports this video as unavailable (HTTP 404)" }) });
      if (path.endsWith("/publish")) return ok({ talk: talk("t2", "Typed title") });
      if (path.endsWith("/unpublish")) return ok({ talk: talk("t1", "Nandini: 100 kg to 65 kg", { status: "unpublished" }) });
      if (path.endsWith("/archive")) return ok({ talk: talk("t1", "x", { status: "archived" }) });
      if (path.endsWith("/restore")) return ok({ talk: talk("t3", "Old talk", { status: "unpublished" }) });
      if (method === "DELETE") return ok({ id: "t2", deleted: true });
      if (/\/admin\/talks\/[^/]+$/.test(path) && method === "GET") return ok({ talk: rows.find((r) => path.endsWith(r.id)) ?? rows[0] });
      if (/\/admin\/talks\/[^/]+$/.test(path) && method === "PUT") return ok({ talk: { ...rows.find((r) => path.endsWith(r.id))!, ...(body as object), status: "draft" } });
      return fail(404, "NOT_FOUND", "Not found");
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  tokenStore.clear();
});

const renderAt = (path: string) => {
  const router = createMemoryRouter(
    [
      { path: "/content/talks", element: <ToastProvider><TalksListPage /></ToastProvider> },
      { path: "/content/talks/new", element: <ToastProvider><TalkFormPage /></ToastProvider> },
      { path: "/content/talks/:id/edit", element: <ToastProvider><TalkFormPage /></ToastProvider> },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
};

const lists = () => calls.filter((c) => c.method === "GET" && c.path === "/admin/talks");
const rowOf = (text: string) => screen.getByText(text).closest("tr") as HTMLElement;

describe("helpers", () => {
  it("YouTube links, durations, badges; Talks keeps its navigation item", () => {
    for (const u of [
      "https://youtu.be/B6ecGgRE9D8?si=4rAMw8bOYnfY4EIl",
      "https://www.youtube.com/watch?v=B6ecGgRE9D8",
      "https://youtube.com/watch?v=B6ecGgRE9D8",
      "https://www.youtube.com/shorts/B6ecGgRE9D8",
      "https://www.youtube.com/embed/B6ecGgRE9D8",
    ]) {
      expect(youtubeVideoIdOf(u)).toBe("B6ecGgRE9D8");
    }
    for (const u of ["https://vimeo.com/1", "https://youtube.com/watch?v=bad", "nonsense"]) expect(youtubeVideoIdOf(u)).toBeNull();
    expect(formatDuration(754)).toBe("12:34");
    expect(parseDuration("12:34")).toBe(754);
    expect(parseDuration("")).toBeNull();
    expect(parseDuration("12:99")).toBeUndefined();
    expect(parseDuration("abc")).toBeUndefined();
    expect(statusBadge({ status: "published" }).label).toBe("Published");
    expect(metadataBadge("unavailable").label).toBe("Unavailable on YouTube");
    const item = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.label === "Talks");
    expect(item?.path).toBe("/content/talks");
  });
});

describe("Talks Management list", () => {
  it("shows every talk with thumbnail, channel, featured and status (no category); pending metadata is flagged", async () => {
    renderAt("/content/talks");
    expect(await screen.findByText("Nandini: 100 kg to 65 kg")).toBeTruthy();
    const row = rowOf("Nandini: 100 kg to 65 kg");
    expect(within(row).getByAltText("Nandini: 100 kg to 65 kg thumbnail").getAttribute("src")).toBe("https://i.ytimg.com/vi/B6ecGgRE9D8/hqdefault.jpg");
    expect(within(row).getByText("Digital Maadhyama")).toBeTruthy();
    expect(screen.queryByText("Category")).toBeNull();
    expect(within(row).getByLabelText("Featured")).toBeTruthy();
    expect(within(row).getByText("Published")).toBeTruthy();
    expect(screen.getByText("Title needed")).toBeTruthy();
    expect(screen.getByText("Metadata pending")).toBeTruthy();
    const statsCard = screen.getByTestId("talks-stats");
    expect(within(statsCard).getByText("31")).toBeTruthy();
  });

  it("status tabs and search are server queries; there is no category filter", async () => {
    renderAt("/content/talks");
    await screen.findByText("Nandini: 100 kg to 65 kg");
    fireEvent.click(screen.getByRole("tab", { name: /Needs review/ }));
    await waitFor(() => expect(lists().at(-1)!.search).toContain("status=attention"));
    expect(screen.queryByRole("combobox", { name: "Category" })).toBeNull();
    fireEvent.change(screen.getByPlaceholderText("Search title, channel or video ID..."), { target: { value: "nandini" } });
    await waitFor(() => expect(lists().at(-1)!.search).toContain("search=nandini"));
  });

  it("row actions: preview on YouTube, publish, unpublish after confirming, restore, delete with confirmation", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    renderAt("/content/talks");
    await screen.findByText("Nandini: 100 kg to 65 kg");
    const live = rowOf("Nandini: 100 kg to 65 kg");
    fireEvent.click(within(live).getByRole("button", { name: "Preview on YouTube" }));
    expect(open).toHaveBeenCalledWith("https://www.youtube.com/watch?v=B6ecGgRE9D8", "_blank", "noopener,noreferrer");
    expect(within(live).queryByRole("button", { name: "Delete" })).toBeNull();
    fireEvent.click(within(live).getByRole("button", { name: "Unpublish" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Unpublish" }));
    await waitFor(() => expect(calls.some((c) => c.path === "/admin/talks/t1/unpublish")).toBe(true));

    fireEvent.click(within(rowOf("Old talk")).getByRole("button", { name: "Restore" }));
    await waitFor(() => expect(calls.some((c) => c.path === "/admin/talks/t3/restore")).toBe(true));

    const draft = rowOf("Title needed");
    fireEvent.click(within(draft).getByRole("button", { name: "Delete" }));
    expect(within(screen.getByRole("dialog")).getByText(/YouTube video itself is not affected/)).toBeTruthy();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete permanently" }));
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE" && c.path === "/admin/talks/t2")).toBe(true));
  });
});

describe("Add / edit talk", () => {
  const paste = (value: string) => fireEvent.change(screen.getByLabelText("YouTube Video URL"), { target: { value } });

  it("paste a link: the preview fills title, channel and thumbnail from YouTube; Publish sends only the link and choices", async () => {
    const router = renderAt("/content/talks/new");
    paste("https://youtu.be/8VpKjJvjhX8?si=_0QjDo3PZC7ihIJj");
    expect(await screen.findByTestId("talk-preview")).toBeTruthy();
    expect(calls.find((c) => c.path === "/admin/talks/preview")!.body).toEqual({ youtubeUrl: "https://youtu.be/8VpKjJvjhX8?si=_0QjDo3PZC7ihIJj" });
    expect((screen.getByLabelText("Video title") as HTMLInputElement).value).toBe("90 KG to 62 KG");
    expect((screen.getByLabelText("Channel name") as HTMLInputElement).value).toBe("Digital Maadhyama");
    expect(screen.getByTestId("talk-thumbnail").getAttribute("src")).toBe("https://i.ytimg.com/vi/8VpKjJvjhX8/hqdefault.jpg");
    expect(screen.getByText("From YouTube")).toBeTruthy();

    expect(screen.queryByRole("combobox", { name: "Category" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Typed by the admin." } });
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/content/talks/new1/edit"));
    const post = calls.find((c) => c.method === "POST" && c.path === "/admin/talks")!;
    expect(post.body).toEqual({
      youtubeUrl: "https://youtu.be/8VpKjJvjhX8?si=_0QjDo3PZC7ihIJj",
      description: "Typed by the admin.",
      isFeatured: false,
      displayOrder: 100,
      durationSeconds: null,
      publishedAt: null,
      status: "published",
    });
  });

  it("a link that is not YouTube is flagged at once and never sent", async () => {
    renderAt("/content/talks/new");
    paste("https://vimeo.com/76979871");
    expect(await screen.findByText("This is not a YouTube video link")).toBeTruthy();
    await new Promise((r) => setTimeout(r, 600));
    expect(calls.some((c) => c.path === "/admin/talks/preview")).toBe(false);
  });

  it("a video already in Talks: says so, offers to edit it, and cannot be added again", async () => {
    previewAnswer = preview({ existing: { id: "t1", title: "Nandini: 100 kg to 65 kg", status: "published" } });
    const router = renderAt("/content/talks/new");
    paste("https://www.youtube.com/watch?v=B6ecGgRE9D8");
    const notice = await screen.findByTestId("talk-duplicate");
    expect(within(notice).getByText(/already in Talks/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Publish" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(notice).getByRole("button", { name: "Edit existing talk" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/content/talks/t1/edit"));
  });

  it("YouTube metadata fails: marked pending, the admin types the title and saves a draft", async () => {
    previewAnswer = preview({ metadataStatus: "pending", metadata: null, error: "Could not reach YouTube oEmbed: timeout" });
    renderAt("/content/talks/new");
    paste("https://youtu.be/8VpKjJvjhX8");
    expect(await screen.findByText("Metadata pending")).toBeTruthy();
    expect(screen.getByText(/fill in the details by hand/)).toBeTruthy();
    // Publishing needs a title.
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText("A title is needed to publish")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Video title"), { target: { value: "Typed title" } });
    fireEvent.change(screen.getByLabelText("Channel name"), { target: { value: "GOGETFIT" } });
    fireEvent.change(screen.getByLabelText("Duration"), { target: { value: "12:34" } });
    fireEvent.click(screen.getByRole("button", { name: "Save as Draft" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.path === "/admin/talks")).toBe(true));
    const body = calls.find((c) => c.method === "POST" && c.path === "/admin/talks")!.body as Record<string, unknown>;
    expect(body).toMatchObject({ title: "Typed title", channelName: "GOGETFIT", durationSeconds: 754, status: "draft" });
  });

  it("edit: no video upload; changes save; a pending talk refreshes its metadata; publish and unpublish", async () => {
    renderAt("/content/talks/t2/edit");
    expect(await screen.findByText("Metadata pending")).toBeTruthy();
    expect(screen.queryByLabelText("YouTube Video URL")).toBeNull();
    expect(screen.getByTestId("talk-youtube-url").textContent).toBe("https://www.youtube.com/watch?v=B6ecGgRE9D8");

    fireEvent.click(screen.getByRole("button", { name: "Refresh Metadata" }));
    expect(await screen.findByText("Unavailable on YouTube")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Video title"), { target: { value: "Typed title" } });
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(calls.some((c) => c.path === "/admin/talks/t2/publish")).toBe(true));
    const put = calls.find((c) => c.method === "PUT" && c.path === "/admin/talks/t2")!.body as Record<string, unknown>;
    expect(put).toMatchObject({ title: "Typed title" });
    expect(put.youtubeUrl).toBeUndefined();
  });

  it("featuring a fourth talk: the server's limit message is shown and nothing changes", async () => {
    renderAt("/content/talks/t3/edit");
    await screen.findByTestId("talk-youtube-url");
    vi.mocked(fetch).mockImplementationOnce(async () =>
      fail(409, "TALK_FEATURED_LIMIT", "Up to 3 talks can be featured. Unfeature one before featuring this talk."),
    );
    fireEvent.click(screen.getByLabelText("Feature this talk"));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Up to 3 talks can be featured. Unfeature one before featuring this talk.")).toBeTruthy();
    expect(screen.getByText(/up to 3/)).toBeTruthy();
  });

  it("edit a live talk: engagement shown; Unpublish asks first", async () => {
    renderAt("/content/talks/t1/edit");
    const engagement = await screen.findByTestId("talk-engagement");
    expect(within(engagement).getByText("31")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Unpublish" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Unpublish" }));
    await waitFor(() => expect(calls.some((c) => c.path === "/admin/talks/t1/unpublish")).toBe(true));
  });
});
