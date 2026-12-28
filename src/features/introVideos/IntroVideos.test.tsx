import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { IntroVideoListPage } from "./IntroVideoListPage";
import { IntroVideoFormPage } from "./IntroVideoFormPage";
import { ToastProvider } from "../../components/feedback/ToastProvider";
import { tokenStore } from "../../api/client";
import type { IntroVideo } from "../../types/introVideo";

/**
 * Introductory Videos in the Admin Portal, against /api/admin/intro-videos
 * (fetch stubbed): the list's server-side search, status filter, sorting and
 * paging; create (one POST, then the files as raw bodies); edit (PUT, media
 * replaced or removed only when asked); archive and restore; validation.
 */

const video = (id: string, title: string, overrides: Partial<IntroVideo> = {}): IntroVideo => ({
  id,
  title,
  subtitle: `About ${title}`,
  description: "Lesson description",
  whatYoullLearn: ["Point one"],
  notes: null,
  tips: null,
  position: 1,
  durationSeconds: 95,
  video: { url: `http://10.0.2.2:3000/uploads/intro-videos/${id}/video/v.mp4`, storageKey: "k" },
  thumbnail: { url: `http://10.0.2.2:3000/uploads/intro-videos/${id}/thumbnail/t.png`, storageKey: "k" },
  hasVideo: true,
  status: "active",
  archivedAt: null,
  archivedBy: null,
  createdBy: null,
  updatedBy: null,
  createdAt: null,
  updatedAt: null,
  ...overrides,
});

const ok = (payload: unknown, status = 200) =>
  new Response(JSON.stringify({ success: true, data: payload }), { status, headers: { "Content-Type": "application/json" } });
const fail = () =>
  new Response(JSON.stringify({ success: false, error: { code: "INTERNAL_ERROR", message: "boom" } }), {
    status: 500,
    headers: { "Content-Type": "application/json" },
  });

interface Call {
  method: string;
  path: string;
  search: string;
  body: unknown;
  contentType: string | null;
}

const calls: Call[] = [];
let rows: IntroVideo[] = [];
let total = 0;
let listFails = false;
const stored = video("v1", "Understanding Basics", { position: 3 });

beforeEach(() => {
  calls.length = 0;
  rows = [video("v1", "Understanding Basics"), video("v2", "Diet Plan", { position: 2, hasVideo: false, video: null })];
  total = 2;
  listFails = false;
  tokenStore.set("t");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://portal.test");
      const method = init?.method ?? "GET";
      const headers = new Headers(init?.headers);
      const raw = init?.body;
      calls.push({
        method,
        path: url.pathname.replace(/^\/api/, ""),
        search: url.search,
        body: typeof raw === "string" ? JSON.parse(raw) : raw ?? null,
        contentType: headers.get("Content-Type"),
      });
      const path = url.pathname.replace(/^\/api/, "");
      if (path === "/admin/intro-videos" && method === "GET") {
        if (listFails) return fail();
        return ok({ introVideos: rows, pagination: { page: 1, pageSize: 10, total, totalPages: Math.max(1, Math.ceil(total / 10)) } });
      }
      if (path === "/admin/intro-videos" && method === "POST") return ok({ introVideo: video("new1", "Created") }, 201);
      if (path.endsWith("/restore")) return ok({ introVideo: video("v1", "x") });
      if (method === "DELETE" && /\/admin\/intro-videos\/[^/]+$/.test(path)) return ok({ introVideo: { ...stored, status: "archived" } });
      return ok({ introVideo: stored });
    }),
  );
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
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
      { path: "/fitness/intro-videos", element: <ToastProvider><IntroVideoListPage /></ToastProvider> },
      { path: "/fitness/intro-videos/new", element: <ToastProvider><IntroVideoFormPage /></ToastProvider> },
      { path: "/fitness/intro-videos/:id/edit", element: <ToastProvider><IntroVideoFormPage /></ToastProvider> },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
};

const lists = () => calls.filter((c) => c.method === "GET" && c.path === "/admin/intro-videos");
const file = (name: string, type: string) => new File([new Uint8Array([1, 2, 3])], name, { type });
const fileInputs = () => Array.from(document.querySelectorAll<HTMLInputElement>('input[type="file"]'));

describe("Introductory Videos list", () => {
  it("loads active videos in lesson order from the API, with thumbnails, video state and Play", async () => {
    renderAt("/fitness/intro-videos");
    expect(await screen.findByText("Understanding Basics")).toBeTruthy();
    expect(screen.getByText("Diet Plan")).toBeTruthy();
    const first = new URLSearchParams(lists()[0].search);
    expect(first.get("status")).toBe("active");
    expect(first.get("sortKey")).toBe("position");
    expect(first.get("sortDir")).toBe("asc");
    expect(screen.getByAltText("Understanding Basics thumbnail").getAttribute("src")).toBe(
      "/uploads/intro-videos/v1/thumbnail/t.png",
    );
    expect(screen.getByText("No video")).toBeTruthy();
    expect(screen.getByRole("button", { name: "No video for Diet Plan" }).getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Play Understanding Basics video" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

  it("search, status filter, sort and paging are server queries", async () => {
    total = 26; // 25 per page: one more than a page
    renderAt("/fitness/intro-videos");
    await screen.findByText("Understanding Basics");
    fireEvent.change(screen.getByPlaceholderText("Search by title or subtitle..."), { target: { value: "diet" } });
    await waitFor(() => expect(new URLSearchParams(lists().at(-1)!.search).get("search")).toBe("diet"));
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "archived" } });
    await waitFor(() => expect(new URLSearchParams(lists().at(-1)!.search).get("status")).toBe("archived"));
    fireEvent.change(screen.getByLabelText("Sort"), { target: { value: "title:desc" } });
    await waitFor(() => {
      const q = new URLSearchParams(lists().at(-1)!.search);
      expect([q.get("sortKey"), q.get("sortDir")]).toEqual(["title", "desc"]);
    });
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "active" } });
    await screen.findByText("Understanding Basics");
    fireEvent.click(await screen.findByRole("button", { name: /next/i }));
    await waitFor(() => expect(new URLSearchParams(lists().at(-1)!.search).get("page")).toBe("2"));
  });

  it("an error shows Try again; an empty list says so", async () => {
    listFails = true;
    renderAt("/fitness/intro-videos");
    const retry = await screen.findByRole("button", { name: /try again/i });
    listFails = false;
    rows = [];
    total = 0;
    fireEvent.click(retry);
    expect(await screen.findByText("No introductory videos yet")).toBeTruthy();
  });

  it("archive asks first, then DELETEs; restore POSTs to /restore", async () => {
    renderAt("/fitness/intro-videos");
    await screen.findByText("Understanding Basics");
    fireEvent.click(screen.getAllByRole("button", { name: "Archive" })[0]);
    expect(await screen.findByText("Archive video?")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Archive" }).at(-1)!);
    await waitFor(() =>
      expect(calls.some((c) => c.method === "DELETE" && c.path === "/admin/intro-videos/v1")).toBe(true),
    );

    rows = [video("v1", "Understanding Basics", { status: "archived" })];
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "archived" } });
    fireEvent.click(await screen.findByRole("button", { name: "Restore" }));
    await waitFor(() =>
      expect(calls.some((c) => c.method === "POST" && c.path === "/admin/intro-videos/v1/restore")).toBe(true),
    );
  });
});

describe("Add / Edit Introductory Video", () => {
  it("requires a title and a description; nothing is sent until they are there", async () => {
    renderAt("/fitness/intro-videos/new");
    fireEvent.click(await screen.findByRole("button", { name: "Create Video" }));
    expect(await screen.findByText("Title is required")).toBeTruthy();
    expect(screen.getByText("Description is required")).toBeTruthy();
    expect(calls.filter((c) => c.method !== "GET")).toHaveLength(0);
  });

  it("create: one POST with every field, then the video and thumbnail as raw bodies", async () => {
    const router = renderAt("/fitness/intro-videos/new");
    await screen.findByRole("button", { name: "Create Video" });
    const inputs = screen.getAllByRole("textbox");
    fireEvent.change(inputs[0], { target: { value: "  Welcome  " } }); // title
    fireEvent.change(inputs[1], { target: { value: "Start here" } }); // subtitle
    fireEvent.change(screen.getByLabelText("Learning point 1"), { target: { value: "How it fits together" } });
    fireEvent.click(screen.getByRole("button", { name: "Add point" }));
    fireEvent.change(screen.getByLabelText("Learning point 2"), { target: { value: "Where to start" } });
    const areas = Array.from(document.querySelectorAll("textarea"));
    fireEvent.change(areas[0], { target: { value: "A quick tour" } });
    fireEvent.change(areas[1], { target: { value: "Watch first" } });

    const [thumbInput, videoInput] = fileInputs();
    fireEvent.change(thumbInput, { target: { files: [file("t.png", "image/png")] } });
    fireEvent.change(videoInput, { target: { files: [file("v.mp4", "video/mp4")] } });

    fireEvent.click(screen.getByRole("button", { name: "Create Video" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/fitness/intro-videos"));

    const posts = calls.filter((c) => c.method === "POST");
    expect(posts).toHaveLength(1);
    expect(posts[0].path).toBe("/admin/intro-videos");
    expect(posts[0].body).toEqual({
      title: "Welcome",
      subtitle: "Start here",
      description: "A quick tour",
      whatYoullLearn: ["How it fits together", "Where to start"],
      notes: "Watch first",
      tips: null,
      durationSeconds: null,
    });
    const thumb = calls.find((c) => c.path === "/admin/intro-videos/new1/thumbnail")!;
    expect([thumb.method, thumb.contentType]).toEqual(["PUT", "image/png"]);
    expect(thumb.body).toBeInstanceOf(File);
    const vid = calls.find((c) => c.path === "/admin/intro-videos/new1/video")!;
    expect([vid.method, vid.contentType]).toEqual(["PUT", "video/mp4"]);
  });

  it("edit: loads the stored values, PUTs only text, and leaves the files alone unless changed", async () => {
    const router = renderAt("/fitness/intro-videos/v1/edit");
    expect(await screen.findByDisplayValue("Understanding Basics")).toBeTruthy();
    expect(screen.getByDisplayValue("3")).toBeTruthy(); // position
    expect(screen.getByDisplayValue("Point one")).toBeTruthy();
    fireEvent.change(screen.getByDisplayValue("Understanding Basics"), { target: { value: "Basics, explained" } });
    fireEvent.click(screen.getByRole("button", { name: "Update Video" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/fitness/intro-videos"));
    const put = calls.find((c) => c.method === "PUT" && c.path === "/admin/intro-videos/v1")!;
    expect((put.body as { title: string }).title).toBe("Basics, explained");
    expect((put.body as { position: number }).position).toBe(3);
    expect(calls.some((c) => /\/(video|thumbnail)$/.test(c.path))).toBe(false);
  });

  it("edit: replacing the video uploads it; removing the thumbnail deletes the stored one", async () => {
    const router = renderAt("/fitness/intro-videos/v1/edit");
    await screen.findByDisplayValue("Understanding Basics");
    fireEvent.click(screen.getAllByRole("button", { name: /remove/i }).find((b) => b.closest("div")?.textContent?.includes("Current thumbnail"))!);
    const [, videoInput] = fileInputs();
    fireEvent.change(videoInput, { target: { files: [file("new.mp4", "video/mp4")] } });
    fireEvent.click(screen.getByRole("button", { name: "Update Video" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/fitness/intro-videos"));
    expect(calls.some((c) => c.method === "DELETE" && c.path === "/admin/intro-videos/v1/thumbnail")).toBe(true);
    const vid = calls.find((c) => c.method === "PUT" && c.path === "/admin/intro-videos/v1/video")!;
    expect(vid.contentType).toBe("video/mp4");
    expect(calls.some((c) => c.method === "DELETE" && c.path === "/admin/intro-videos/v1/video")).toBe(false);
  });
});
