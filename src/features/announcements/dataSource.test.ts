import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tokenStore } from "../../api/client";
import { emptyForm, toInput } from "./formModel";
import { createAnnouncement, deleteAnnouncement, errorMessage, getAnnouncement, listAnnouncements, NotFoundError, setAnnouncementState, updateAnnouncement } from "./dataSource";

/** The real API module against a stubbed fetch: what the portal actually sends. */

const ok = (data: unknown, status = 200) => new Response(JSON.stringify({ success: true, data }), { status, headers: { "Content-Type": "application/json" } });
const fail = (status: number, code: string, message: string) => new Response(JSON.stringify({ success: false, error: { code, message } }), { status, headers: { "Content-Type": "application/json" } });

const saved = (patch: Record<string, unknown> = {}) => ({ announcement: { ...toInput(emptyForm("Asia/Kolkata")), id: "a1", state: "draft", status: "draft", seen: 0, impressions: 0, clicks: 0, createdAt: "", updatedAt: "", imageUrl: null, ...patch } });

let fetchMock: ReturnType<typeof vi.fn>;
const calls = () => fetchMock.mock.calls.map(([url, init]) => ({ url: String(url), method: init?.method ?? "GET", body: init?.body }));

beforeEach(() => {
  tokenStore.set("test-token");
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  tokenStore.clear();
});

describe("announcements data source (real API calls)", () => {
  it("lists with the filters as query parameters", async () => {
    fetchMock.mockResolvedValueOnce(ok({ announcements: [], pagination: { page: 2, pageSize: 10, total: 0, totalPages: 1 }, summary: { total: 0, draft: 0, scheduled: 0, active: 0, paused: 0, expired: 0 } }));
    const result = await listAnnouncements({ search: "new year", status: "active", type: "", platform: "android", page: 2, pageSize: 10 });
    expect(result.total).toBe(0);
    expect(calls()[0].url).toMatch(/\/admin\/announcements\?search=new\+year&status=active&platform=android&page=2&pageSize=10$/);
  });

  it("sends only the editable fields, never the image or server fields", async () => {
    fetchMock.mockResolvedValueOnce(ok(saved(), 201));
    const input = { ...toInput({ ...emptyForm("Asia/Kolkata"), name: "X" }), id: "sneaky", seen: 9, status: "active" } as never;
    await createAnnouncement(input, "draft");
    const body = JSON.parse(calls()[0].body as string);
    expect(calls()[0]).toMatchObject({ method: "POST" });
    expect(body.state).toBe("draft");
    expect(body.name).toBe("X");
    for (const key of ["id", "seen", "status", "imageUrl", "impressions", "createdAt"]) expect(body).not.toHaveProperty(key);
  });

  it("an unpicked Talks video goes as an unfinished draft target", async () => {
    fetchMock.mockResolvedValueOnce(ok(saved(), 201));
    const input = toInput({ ...emptyForm("Asia/Kolkata"), name: "X", type: "feature", primaryAction: { type: "appScreen", target: "talkVideo", targetId: "" } });
    await createAnnouncement(input, "draft");
    expect(JSON.parse(calls()[0].body as string).primaryAction).toEqual({ type: "appScreen", target: "" });
  });

  it("a new picture: saved as draft, image uploaded, then published", async () => {
    fetchMock
      .mockResolvedValueOnce(ok(saved(), 201))
      .mockResolvedValueOnce(ok(saved({ imageUrl: "/uploads/announcements/a1/x.png" })))
      .mockResolvedValueOnce(ok(saved({ state: "published", imageUrl: "/uploads/announcements/a1/x.png" })));
    const png = "data:image/png;base64,iVBORw0KGgo=";
    const input = { ...toInput({ ...emptyForm("Asia/Kolkata"), name: "X" }), imageUrl: png };
    const result = await createAnnouncement(input, "published");
    const sent = calls();
    expect(sent.map((c) => `${c.method} ${c.url.replace(/^.*\/admin/, "")}`)).toEqual([
      "POST /announcements",
      "PUT /announcements/a1/image",
      "POST /announcements/a1/publish",
    ]);
    expect(JSON.parse(sent[0].body as string).state).toBe("draft");
    expect(sent[1].body).toBeInstanceOf(Blob);
    expect(result.state).toBe("published");
  });

  it("a removed picture is deleted; an unchanged one is left alone", async () => {
    fetchMock.mockResolvedValueOnce(ok(saved({ imageUrl: "/uploads/announcements/a1/x.png" }))).mockResolvedValueOnce(ok(saved()));
    await updateAnnouncement("a1", { ...toInput({ ...emptyForm("Asia/Kolkata"), name: "X" }), imageUrl: null });
    expect(calls().map((c) => c.method)).toEqual(["PATCH", "DELETE"]);

    fetchMock.mockReset().mockResolvedValueOnce(ok(saved({ imageUrl: "/uploads/announcements/a1/x.png" })));
    await updateAnnouncement("a1", { ...toInput({ ...emptyForm("Asia/Kolkata"), name: "X" }), imageUrl: "/uploads/announcements/a1/x.png" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("pause, publish and resume call their endpoints", async () => {
    fetchMock.mockImplementation(async () => ok(saved()));
    await setAnnouncementState("a1", "paused");
    await setAnnouncementState("a1", "published", "draft");
    await setAnnouncementState("a1", "published", "paused");
    expect(calls().map((c) => c.url.replace(/^.*\/admin/, ""))).toEqual(["/announcements/a1/pause", "/announcements/a1/publish", "/announcements/a1/resume"]);
  });

  it("404 becomes NotFoundError; a refused delete keeps the server's reason", async () => {
    fetchMock.mockResolvedValueOnce(fail(404, "ANNOUNCEMENT_NOT_FOUND", "Announcement not found"));
    await expect(getAnnouncement("nope")).rejects.toBeInstanceOf(NotFoundError);
    fetchMock.mockResolvedValueOnce(fail(409, "ANNOUNCEMENT_LIVE", "Pause the announcement before deleting it"));
    const error = await deleteAnnouncement("a1").catch((e) => e);
    expect(errorMessage(error, "fallback")).toBe("Pause the announcement before deleting it");
    expect(errorMessage(new Error("boom"), "fallback")).toBe("fallback");
  });
});
