import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent, within } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { BannerListPage } from "./BannerListPage";
import { BannerFormPage, validateBannerForm } from "./BannerFormPage";
import { ToastProvider } from "../../components/feedback/ToastProvider";
import { tokenStore, setUnauthorizedHandler } from "../../api/client";
import { cropToBlob, loadImage } from "../../components/media/cropImage";
import { readVideoSeconds } from "../../components/media/videoDuration";

// jsdom cannot decode images or draw on a canvas; the crop passes the bytes through.
vi.mock("../../components/media/cropImage", () => ({ loadImage: vi.fn(), cropToBlob: vi.fn() }));
// jsdom cannot play video: the length a real browser would read is given per test.
vi.mock("../../components/media/videoDuration", () => ({ readVideoSeconds: vi.fn() }));
let lastPicked: File | null = null;

const banner = (overrides: Record<string, unknown> = {}) => ({
  id: "b1",
  name: "Diwali offer",
  imageUrl: "http://10.0.2.2:3000/uploads/banners/b1/a.jpg",
  mediaType: "image",
  mediaDurationSeconds: null,
  isActive: true,
  isAlwaysVisible: false,
  isLive: true,
  startDate: "2026-12-01",
  endDate: "2026-12-31",
  displayOrder: 1,
  destination: "results",
  targetId: null,
  createdAt: null,
  updatedAt: null,
  ...overrides,
});
const page = (banners: unknown[], total = banners.length) => ({ banners, pagination: { page: 1, pageSize: 10, total, totalPages: 1 } });

const json = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
const ok = (data: unknown, status = 200) => json(status, { success: true, data });
const fail = (status: number, message: string) => json(status, { success: false, error: { code: "X", message } });

interface Captured { url: string; method: string; body: unknown; file: Blob | null }
const captured: Captured[] = [];
const stubFetch = (handler: (url: string, method: string) => Response | Promise<Response>) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      captured.push({
        url: String(input).replace(/^.*\/api/, ""),
        method,
        body: typeof init?.body === "string" ? JSON.parse(init.body) : null,
        file: init?.body instanceof Blob ? init.body : null,
      });
      return handler(String(input).replace(/^.*\/api/, ""), method);
    }),
  );
const writes = () => captured.filter((c) => c.method !== "GET").map((c) => `${c.method} ${c.url}`);

const renderAt = (path: string) => {
  const router = createMemoryRouter(
    [
      { path: "/content/banners", element: <BannerListPage /> },
      { path: "/content/banners/new", element: <BannerFormPage /> },
      { path: "/content/banners/:id/edit", element: <BannerFormPage /> },
    ],
    { initialEntries: [path] },
  );
  render(<ToastProvider><RouterProvider router={router} /></ToastProvider>);
  return router;
};

const jpeg = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 1])], "b.jpg", { type: "image/jpeg" });
const png = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "b.png", { type: "image/png" });
const pick = async (file = jpeg()) => {
  lastPicked = file;
  fireEvent.change(screen.getByLabelText("Banner Image file"), { target: { files: [lastPicked] } });
  const dialog = await screen.findByRole("dialog");
  await within(dialog).findByAltText("Image being cropped");
  fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
};
const fill = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const fillDetails = () => {
  fill(/Banner Name/, "Coach launch");
  fill(/Start Date/, "2026-12-01");
  fill(/End Date/, "2026-12-31");
};

beforeEach(() => {
  captured.length = 0;
  tokenStore.set("t");
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
  vi.mocked(loadImage).mockResolvedValue({ element: {} as HTMLImageElement, width: 3000, height: 1600 });
  vi.mocked(cropToBlob).mockImplementation(async () => lastPicked!);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  tokenStore.clear();
  setUnauthorizedHandler(() => {});
});

describe("validateBannerForm", () => {
  const good = { name: "x", isActive: true, isAlwaysVisible: false, startDate: "2026-12-01", endDate: "2026-12-01", displayOrder: "1", destination: "none" as const, targetId: "" };
  it("accepts a one-day banner and rejects bad input", () => {
    expect(validateBannerForm(good, true)).toEqual({});
    expect(Object.keys(validateBannerForm({ ...good, name: " ", startDate: "", displayOrder: "0" }, false)).sort())
      .toEqual(["displayOrder", "image", "name", "startDate"]);
    expect(validateBannerForm({ ...good, endDate: "2026-11-30" }, true).endDate).toMatch(/on or after/);
    expect(validateBannerForm({ ...good, displayOrder: "1.5" }, true).displayOrder).toBeTruthy();
    expect(validateBannerForm({ ...good, destination: "talks" }, true)).toEqual({}); // Talks screen: no video needed
    expect(validateBannerForm({ ...good, destination: "talkVideo" }, true).targetId).toBe("Choose a video");
    expect(validateBannerForm({ ...good, destination: "coachProfile" }, true).targetId).toBe("Choose a coach");
    // Always visible needs no dates; a date range needs both.
    expect(validateBannerForm({ ...good, isAlwaysVisible: true, startDate: "", endDate: "" }, true)).toEqual({});
    expect(Object.keys(validateBannerForm({ ...good, startDate: "", endDate: "" }, true)).sort()).toEqual(["endDate", "startDate"]);
  });
});

describe("Banner list", () => {
  it("loads from the backend and shows order, destination, dates and live status", async () => {
    stubFetch(() => ok(page([
      banner(),
      banner({ id: "b2", name: "Future", isLive: false, displayOrder: 2, destination: "coachProfile", targetId: "c1" }),
      banner({ id: "b3", name: "Off", isActive: false, isLive: false, displayOrder: 3 }),
      banner({ id: "b4", name: "Evergreen", isAlwaysVisible: true, startDate: null, endDate: null, imageUrl: null, isLive: false, displayOrder: 4 }),
    ])));
    renderAt("/content/banners");
    expect(await screen.findByText("Diwali offer")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Banner Management" })).toBeTruthy();
    expect(screen.getAllByText("Results Screen")).toHaveLength(3);
    expect(screen.getByText("Coach Profile")).toBeTruthy();
    expect(screen.getAllByText("01/12/2026")).toHaveLength(3);
    expect(screen.queryByText("Active · Live")).toBeNull();
    expect(screen.queryByText("SL NO")).toBeNull();
    expect(screen.getAllByRole("columnheader")[0].textContent).toBe("Order");
    expect(screen.getByText("Not in dates")).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Off active" }).getAttribute("aria-checked")).toBe("false");
    expect(screen.getByLabelText("Reorder Diwali offer: drag, or use the arrow up and down keys")).toBeTruthy();
    expect(screen.getByText("Always visible")).toBeTruthy();
    expect(screen.getByText("No image")).toBeTruthy();
  });

  it("sends search and status to the server and hides reordering while filtered", async () => {
    stubFetch(() => ok(page([banner()])));
    renderAt("/content/banners");
    await screen.findByText("Diwali offer");
    fill("Status", "inactive");
    await waitFor(() => expect(captured.at(-1)!.url).toContain("status=inactive"));
    expect(screen.queryByLabelText(/^Reorder Diwali offer/)).toBeNull();
    fireEvent.change(screen.getByPlaceholderText("Search by banner name..."), { target: { value: "diwali" } });
    await waitFor(() => expect(captured.at(-1)!.url).toContain("search=diwali"));
  });

  it("switches a banner active or inactive from the list without opening it", async () => {
    let failPatch = false;
    stubFetch((_, method) => (method === "PATCH" ? (failPatch ? fail(500, "boom") : ok({ banner: banner({ isActive: false }) })) : ok(page([banner(), banner({ id: "b2", name: "Other" })]))));
    renderAt("/content/banners");
    const toggle = await screen.findByRole("switch", { name: "Diwali offer active" });
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(toggle);
    // Flips at once; no switch is disabled (that dimmed the whole column).
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    for (const s of screen.getAllByRole("switch")) expect((s as HTMLButtonElement).disabled).toBe(false);
    await waitFor(() => expect(writes()).toEqual(["PATCH /admin/banners/b1"]));
    expect(captured.find((c) => c.method === "PATCH")!.body).toEqual({ isActive: false });
    expect(await screen.findByText("Diwali offer is now inactive")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Banner Management" })).toBeTruthy(); // stayed on the list
    await waitFor(() => expect(captured.filter((c) => c.method === "GET")).toHaveLength(2));

    failPatch = true;
    const again = await screen.findByRole("switch", { name: "Diwali offer active" });
    fireEvent.click(again);
    expect(again.getAttribute("aria-checked")).toBe("false");
    expect(await screen.findByText("Could not change the status. Please try again.")).toBeTruthy();
    expect(again.getAttribute("aria-checked")).toBe("true"); // flipped back
  });

  it("the image opens full screen; the rest of the row opens the editor", async () => {
    stubFetch((url) => (url.startsWith("/admin/banners/b1") ? ok({ banner: banner() }) : ok(page([banner()]))));
    renderAt("/content/banners");
    fireEvent.click(await screen.findByLabelText("View Diwali offer full screen"));
    const viewer = screen.getByRole("dialog", { name: "Diwali offer" });
    expect(within(viewer).getByRole("img").getAttribute("src")).toContain("/uploads/banners/b1/a.jpg");
    fireEvent.click(within(viewer).getByLabelText("Close"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("heading", { name: "Banner Management" })).toBeTruthy(); // still on the list

    fireEvent.click(screen.getByText("Diwali offer").closest("tr")!);
    expect(await screen.findByRole("heading", { name: /Edit/ })).toBeTruthy();
  });

  describe("drag-and-drop ordering", () => {
    const three = () => page([
      banner({ id: "b1", name: "Alpha", displayOrder: 1 }),
      banner({ id: "b2", name: "Beta", displayOrder: 2, isActive: false, isLive: false }),
      banner({ id: "b3", name: "Gamma", displayOrder: 3, isLive: false, startDate: "2027-01-01", endDate: "2027-01-31" }),
    ]);
    const names = () => screen.getAllByText(/^(Alpha|Beta|Gamma)$/).map((e) => e.textContent);
    const handle = (name: string) => screen.getByLabelText(`Reorder ${name}: drag, or use the arrow up and down keys`);
    const row = (name: string) => screen.getByText(name).closest("tr")!;
    const dragOnto = (from: string, to: string) => {
      fireEvent.pointerDown(handle(from));
      fireEvent.dragStart(row(from));
      fireEvent.dragOver(row(to));
      fireEvent.drop(row(to));
    };
    // The move answers only when released, to see the list before the save lands.
    let release: (r: Response) => void = () => {};
    const stubMove = () =>
      stubFetch((_, method) => (method === "POST" ? new Promise<Response>((r) => { release = r; }) : ok(three())));

    it("drags a banner down: the list changes at once, the slot is saved, then reloads", async () => {
      stubMove();
      renderAt("/content/banners");
      await screen.findByText("Alpha");
      dragOnto("Alpha", "Gamma");
      expect(names()).toEqual(["Beta", "Gamma", "Alpha"]);
      expect(row("Alpha").textContent).toContain("3");
      await waitFor(() => expect(writes()).toEqual(["POST /admin/banners/b1/move"]));
      expect(captured.find((c) => c.method === "POST")!.body).toEqual({ position: 3 });
      release(ok({ banner: banner() }));
      await waitFor(() => expect(captured.filter((c) => c.method === "GET")).toHaveLength(2));
      await waitFor(() => expect(names()).toEqual(["Alpha", "Beta", "Gamma"])); // the server's order wins
    });

    it("drags a banner up, and shows a marker while dragging", async () => {
      stubMove();
      renderAt("/content/banners");
      await screen.findByText("Alpha");
      fireEvent.pointerDown(handle("Gamma"));
      expect(row("Gamma").getAttribute("draggable")).toBe("true");
      fireEvent.dragStart(row("Gamma"));
      fireEvent.dragOver(row("Alpha"));
      expect(row("Gamma").style.opacity).toBe("0.45");
      expect(row("Alpha").style.boxShadow).toContain("var(--ggf-orange)");
      fireEvent.drop(row("Alpha"));
      expect(names()).toEqual(["Gamma", "Alpha", "Beta"]);
      await waitFor(() => expect(captured.find((c) => c.method === "POST")?.body).toEqual({ position: 1 }));
      expect(captured.find((c) => c.method === "POST")!.url).toBe("/admin/banners/b3/move");
    });

    it("restores the previous order and says so when the save fails", async () => {
      stubFetch((_, method) => (method === "POST" ? fail(500, "boom") : ok(three())));
      renderAt("/content/banners");
      await screen.findByText("Alpha");
      dragOnto("Alpha", "Gamma");
      expect(await screen.findByText("Could not save the new order. The previous order is back.")).toBeTruthy();
      expect(names()).toEqual(["Alpha", "Beta", "Gamma"]);
      expect(captured.filter((c) => c.method === "GET")).toHaveLength(1);
    });

    it("moves with the arrow keys on the handle; the first stays first", async () => {
      stubMove();
      renderAt("/content/banners");
      await screen.findByText("Alpha");
      fireEvent.keyDown(handle("Alpha"), { key: "ArrowUp" });
      expect(writes()).toEqual([]);
      fireEvent.keyDown(handle("Beta"), { key: "ArrowUp" });
      expect(names()).toEqual(["Beta", "Alpha", "Gamma"]);
      await waitFor(() => expect(captured.find((c) => c.method === "POST")?.body).toEqual({ position: 1 }));
    });

    it("only the handle starts a drag; clicking it or Edit never drags or saves", async () => {
      stubMove();
      renderAt("/content/banners");
      await screen.findByText("Alpha");
      fireEvent.pointerDown(screen.getByLabelText("Edit Alpha"));
      expect(row("Alpha").getAttribute("draggable")).toBe("false");
      fireEvent.click(handle("Alpha"));
      expect(screen.getByRole("heading", { name: "Banner Management" })).toBeTruthy(); // did not open the editor
      fireEvent.dragStart(row("Alpha"));
      fireEvent.drop(row("Alpha"));
      expect(writes()).toEqual([]);
    });
  });

  it("deletes only after confirmation, and reports a failure", async () => {
    let failDelete = false;
    stubFetch((_, method) => (method === "DELETE" ? (failDelete ? fail(500, "boom") : ok({})) : ok(page([banner()]))));
    renderAt("/content/banners");
    fireEvent.click(await screen.findByLabelText("Delete Diwali offer"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(writes()).toEqual([]);

    fireEvent.click(screen.getByLabelText("Delete Diwali offer"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(writes()).toEqual(["DELETE /admin/banners/b1"]));
    expect(await screen.findByText("Banner deleted")).toBeTruthy();

    failDelete = true;
    fireEvent.click(await screen.findByLabelText("Delete Diwali offer"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Could not delete the banner. Please try again.")).toBeTruthy();
  });

  it("shows the error state when the list fails", async () => {
    stubFetch(() => fail(500, "down"));
    renderAt("/content/banners");
    expect(await screen.findByRole("button", { name: /retry|try again/i })).toBeTruthy();
  });
});

describe("Banner form", () => {
  it("crops at the app's 849:450, then creates the banner and uploads the cropped image", async () => {
    stubFetch((_url, method) =>
      method === "POST" ? ok({ banner: banner({ id: "new1", imageUrl: null }) }, 201)
        : method === "PUT" ? ok({ banner: banner({ id: "new1" }) })
          : ok(page([banner()], 4)));
    const router = renderAt("/content/banners/new");
    await waitFor(() => expect((screen.getByLabelText(/Display Order/) as HTMLInputElement).value).toBe("5"));
    // The default order reads total from a standard 25-row page request.
    const countUrl = new URL(captured.find((c) => c.method === "GET" && /\/admin\/banners\?/.test(c.url))!.url, "http://x");
    expect(countUrl.searchParams.get("pageSize")).toBe("25");
    expect(countUrl.searchParams.get("page")).toBe("1");
    const titles = screen.getAllByText(/^Banner (Media|Details)$/, { selector: "p.text-title" }).map((e) => e.textContent);
    expect(titles).toEqual(["Banner Media", "Banner Details"]); // upload first, then details
    const empty = screen.getByRole("img", { name: "No banner image" });
    expect((empty.parentElement as HTMLElement).style.aspectRatio).toContain(String(849 / 450));

    await pick(png());
    expect(vi.mocked(cropToBlob).mock.calls[0][2]).toBe(1698);
    // A picked PNG is still saved as JPEG: a 1698 px PNG banner was ~2.7 MB.
    expect(vi.mocked(cropToBlob).mock.calls[0][3]).toBe("image/jpeg");
    expect(screen.getByAltText("Banner Image preview").getAttribute("src")).toBe("blob:preview");
    expect(writes()).toEqual([]);

    fillDetails();
    fireEvent.click(screen.getByRole("button", { name: "Create Banner" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/content/banners"));
    expect(writes()).toEqual(["POST /admin/banners", "PUT /admin/banners/new1/image"]);
    expect(captured.find((c) => c.method === "POST")!.body).toEqual({
      name: "Coach launch", isActive: true, isAlwaysVisible: false, startDate: "2026-12-01", endDate: "2026-12-31", displayOrder: 5, destination: "none", targetId: null,
    });
    expect(captured.find((c) => c.method === "PUT")!.file!.size).toBe(lastPicked!.size);
  });

  it("a failed image upload undoes the create and keeps the admin on the form", async () => {
    stubFetch((_url, method) =>
      method === "POST" ? ok({ banner: banner({ id: "new1", imageUrl: null }) }, 201)
        : method === "PUT" ? fail(400, "Image is larger than the 5 MB limit")
          : method === "DELETE" ? ok({}) : ok(page([])));
    const router = renderAt("/content/banners/new");
    await pick();
    fillDetails();
    fireEvent.click(screen.getByRole("button", { name: "Create Banner" }));
    expect(await screen.findByText("Image is larger than the 5 MB limit")).toBeTruthy();
    expect(writes()).toEqual(["POST /admin/banners", "PUT /admin/banners/new1/image", "DELETE /admin/banners/new1"]);
    expect(router.state.location.pathname).toBe("/content/banners/new");
  });

  describe("GIF and video media", () => {
    const gifFile = () => new File([new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])], "promo.gif", { type: "image/gif" });
    const mp4File = () => new File([new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70])], "promo.mp4", { type: "video/mp4" });
    const choose = (file: File, label: string) => fireEvent.change(screen.getByLabelText(label), { target: { files: [file] } });
    const createStub = () =>
      stubFetch((_url, method) =>
        method === "POST" ? ok({ banner: banner({ id: "new1", imageUrl: null }) }, 201)
          : method === "PUT" ? ok({ banner: banner({ id: "new1" }) })
            : ok(page([banner()], 4)));

    it("offers Image, GIF and Video; Image keeps the crop field", async () => {
      stubFetch(() => ok(page([])));
      renderAt("/content/banners/new");
      const select = screen.getByLabelText("Banner Media Type") as HTMLSelectElement;
      expect([...select.options].map((o) => o.textContent)).toEqual(["Image", "GIF", "Video"]);
      expect(select.value).toBe("image");
      expect(screen.getByLabelText("Banner Image file")).toBeTruthy();
    });

    it("uploads a GIF as is - no crop - with an animated preview", async () => {
      createStub();
      renderAt("/content/banners/new");
      fill("Banner Media Type", "gif");
      expect(screen.queryByLabelText("Banner Image file")).toBeNull();
      const file = gifFile();
      choose(file, "Banner GIF file");
      const preview = await screen.findByAltText("Banner GIF preview");
      expect(preview.getAttribute("src")).toBe("blob:preview");
      expect(vi.mocked(cropToBlob)).not.toHaveBeenCalled();
      fillDetails();
      fireEvent.click(screen.getByRole("button", { name: "Create Banner" }));
      await waitFor(() => expect(writes()).toEqual(["POST /admin/banners", "PUT /admin/banners/new1/media?type=gif"]));
      expect(captured.find((c) => c.method === "PUT")!.file).toBe(file);
    });

    it("takes a 3-5 s MP4 with a playable muted preview; refuses other lengths and types", async () => {
      createStub();
      renderAt("/content/banners/new");
      fill("Banner Media Type", "video");

      vi.mocked(readVideoSeconds).mockResolvedValueOnce(7.2);
      choose(mp4File(), "Banner MP4 video file");
      expect(await screen.findByText("A banner video must be 3 to 5 seconds long (this one is 7.2 s).")).toBeTruthy();
      expect(screen.queryByLabelText("Banner video preview")).toBeNull();

      choose(gifFile(), "Banner MP4 video file");
      expect(await screen.findByText("Choose a MP4 video file.")).toBeTruthy();

      vi.mocked(readVideoSeconds).mockResolvedValueOnce(4);
      const file = mp4File();
      choose(file, "Banner MP4 video file");
      const preview = (await screen.findByLabelText("Banner video preview")) as HTMLVideoElement;
      expect(preview.muted).toBe(true);
      expect(preview.loop).toBe(true);
      expect(preview.controls).toBe(true);

      fillDetails();
      fireEvent.click(screen.getByRole("button", { name: "Create Banner" }));
      await waitFor(() => expect(writes()).toEqual(["POST /admin/banners", "PUT /admin/banners/new1/media?type=video"]));
      expect(captured.find((c) => c.method === "PUT")!.file).toBe(file);
    });

    it("requires media of the chosen type; switching type drops a file picked for the other", async () => {
      stubFetch(() => ok(page([])));
      renderAt("/content/banners/new");
      fill("Banner Media Type", "gif");
      choose(gifFile(), "Banner GIF file");
      await screen.findByAltText("Banner GIF preview");
      fill("Banner Media Type", "video");
      fireEvent.click(screen.getByRole("button", { name: "Create Banner" }));
      expect(await screen.findByText("A banner video is required")).toBeTruthy();
      expect(writes()).toEqual([]);
    });

    it("editing loads the saved video; a new image must be uploaded to switch to Image", async () => {
      const saved = banner({ mediaType: "video", mediaDurationSeconds: 4, imageUrl: "http://10.0.2.2:3000/uploads/banners/b1/v.mp4" });
      stubFetch((_url, method) => (method === "GET" ? ok({ banner: saved }) : ok({ banner: saved })));
      renderAt("/content/banners/b1/edit");
      await waitFor(() => expect((screen.getByLabelText("Banner Media Type") as HTMLSelectElement).value).toBe("video"));
      expect((screen.getByLabelText("Banner video preview") as HTMLVideoElement).getAttribute("src")).toContain("/uploads/banners/b1/v.mp4");

      fill("Banner Media Type", "image");
      expect(screen.getByText("Upload an image - it replaces the current video when you save.")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: /Save|Update/ }));
      expect(await screen.findByText("A banner image is required")).toBeTruthy();
      expect(writes()).toEqual([]);
    });
  });

  it("requires an image and the fields before calling the server", async () => {
    stubFetch(() => ok(page([])));
    renderAt("/content/banners/new");
    fireEvent.click(screen.getByRole("button", { name: "Create Banner" }));
    expect(await screen.findByText("A banner image is required")).toBeTruthy();
    expect(screen.getByText("Banner name is required")).toBeTruthy();
    expect(writes()).toEqual([]);
  });

  it("shows a coach picker only for Coach Profile, a video picker only for Talks – Specific Video, and clears the choice on change", async () => {
    stubFetch((url) =>
      url.startsWith("/admin/coaches") ? ok({ coaches: [{ id: "c1", user: { name: "Prajwal" } }], pagination: { total: 1 } })
        : url.startsWith("/admin/talks") ? ok({ talks: [{ id: "t1", title: "Sleep better", youtubeVideoId: "abc", status: "published", thumbnailUrl: "https://i.ytimg.com/vi/abc/hq.jpg" }], pagination: { total: 1 } })
          : ok(page([])));
    renderAt("/content/banners/new");
    expect(screen.queryByLabelText("Coach")).toBeNull();

    fill("Destination", "coachProfile");
    await screen.findByRole("option", { name: "Prajwal" });
    expect(captured.some((c) => c.url.includes("/admin/coaches?status=active"))).toBe(true);
    fill("Coach", "c1");
    expect((screen.getByLabelText("Coach") as HTMLSelectElement).value).toBe("c1");

    fill("Destination", "talks");
    expect(screen.queryByLabelText("Coach")).toBeNull();
    expect(screen.queryByRole("radiogroup", { name: "Talks video" })).toBeNull(); // Talks screen: no picker

    fill("Destination", "talkVideo");
    const video = await screen.findByRole("radio", { name: "Sleep better" });
    expect(captured.some((c) => c.url.includes("/admin/talks?status=published"))).toBe(true);
    expect(video.getAttribute("aria-checked")).toBe("false");
    expect(video.querySelector("img")!.getAttribute("src")).toBe("https://i.ytimg.com/vi/abc/hq.jpg");
    fireEvent.click(video);
    expect(video.getAttribute("aria-checked")).toBe("true");

    fill("Destination", "coachProfile");
    expect((screen.getByLabelText("Coach") as HTMLSelectElement).value).toBe("");
  });

  it("edit loads the banner and sends only what changed; no new image means no upload", async () => {
    stubFetch((url, method) =>
      method === "PATCH" ? ok({ banner: banner({ name: "Renamed" }) })
        : url.startsWith("/admin/talks") ? ok({ talks: [{ id: "t1", title: "Sleep better", youtubeVideoId: "abc", status: "published", thumbnailUrl: "https://i.ytimg.com/vi/abc/hq.jpg" }], pagination: { total: 1 } })
          : ok({ banner: banner({ destination: "talks", targetId: "t1" }) }));
    const router = renderAt("/content/banners/b1/edit");
    expect(await screen.findByDisplayValue("Diwali offer")).toBeTruthy();
    expect(screen.getByAltText("Banner Image preview").getAttribute("src")).toContain("/uploads/banners/b1/a.jpg");
    expect((screen.getByLabelText("Destination") as HTMLSelectElement).value).toBe("talkVideo");
    expect((await screen.findByRole("radio", { name: "Sleep better" })).getAttribute("aria-checked")).toBe("true");

    fill(/Banner Name/, "Renamed");
    fireEvent.click(screen.getByRole("button", { name: "Update Banner" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/content/banners"));
    expect(writes()).toEqual(["PATCH /admin/banners/b1"]);
    expect(captured.find((c) => c.method === "PATCH")!.body).toEqual({ name: "Renamed" });
  });

  it("creates a Talks – Screen banner with no video, and a Specific Video banner with the chosen video", async () => {
    stubFetch((url, method) =>
      method === "POST" ? ok({ banner: banner({ id: "new1", imageUrl: null }) }, 201)
        : method === "PUT" ? ok({ banner: banner({ id: "new1" }) })
          : url.startsWith("/admin/talks") ? ok({ talks: [{ id: "t1", title: "Sleep better", youtubeVideoId: "abc", status: "published", thumbnailUrl: "https://i.ytimg.com/vi/abc/hq.jpg" }], pagination: { total: 1 } })
            : ok(page([])));
    for (const [choice, expected] of [["talks", null], ["talkVideo", "t1"]] as const) {
      captured.length = 0;
      const router = renderAt("/content/banners/new");
      await pick();
      fillDetails();
      fill(/Display Order/, "1");
      fill("Destination", choice);
      if (choice === "talkVideo") {
        fireEvent.click(screen.getByRole("button", { name: "Create Banner" }));
        expect(await screen.findByText("Choose a video")).toBeTruthy();
        fireEvent.click(await screen.findByRole("radio", { name: "Sleep better" }));
      }
      fireEvent.click(screen.getByRole("button", { name: "Create Banner" }));
      await waitFor(() => expect(router.state.location.pathname).toBe("/content/banners"));
      expect(captured.find((c) => c.method === "POST")!.body).toMatchObject({ destination: "talks", targetId: expected });
      cleanup();
    }
  });

  it("edit: switching Specific Video to Talks – Screen sends only targetId: null", async () => {
    stubFetch((url, method) =>
      method === "PATCH" ? ok({ banner: banner({ destination: "talks" }) })
        : url.startsWith("/admin/talks") ? ok({ talks: [{ id: "t1", title: "Sleep better", youtubeVideoId: "abc", status: "published", thumbnailUrl: "https://i.ytimg.com/vi/abc/hq.jpg" }], pagination: { total: 1 } })
          : ok({ banner: banner({ destination: "talks", targetId: "t1" }) }));
    renderAt("/content/banners/b1/edit");
    await screen.findByDisplayValue("Diwali offer");
    fill("Destination", "talks");
    fireEvent.click(screen.getByRole("button", { name: "Update Banner" }));
    await waitFor(() => expect(captured.some((c) => c.method === "PATCH")).toBe(true));
    expect(captured.find((c) => c.method === "PATCH")!.body).toEqual({ targetId: null });
  });

  it("edit: a saved video that is no longer published stays selected and is flagged", async () => {
    stubFetch((url) =>
      url.startsWith("/admin/talks/t9") ? ok({ talk: { id: "t9", title: "Old talk", youtubeVideoId: "zzz", status: "unpublished", thumbnailUrl: null } })
        : url.startsWith("/admin/talks") ? ok({ talks: [{ id: "t1", title: "Sleep better", youtubeVideoId: "abc", status: "published", thumbnailUrl: "https://i.ytimg.com/vi/abc/hq.jpg" }], pagination: { total: 1 } })
          : ok({ banner: banner({ destination: "talks", targetId: "t9" }) }));
    renderAt("/content/banners/b1/edit");
    const old = await screen.findByRole("radio", { name: "Old talk" });
    expect(old.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText(/Not published/)).toBeTruthy();
  });

  it("edit: a failed replacement keeps the saved image and says so", async () => {
    stubFetch((_url, method) => (method === "PUT" ? fail(500, "disk") : ok({ banner: banner() })));
    const router = renderAt("/content/banners/b1/edit");
    await screen.findByDisplayValue("Diwali offer");
    await pick();
    fireEvent.click(screen.getByRole("button", { name: "Update Banner" }));
    expect(await screen.findByText(/previous image is kept/)).toBeTruthy();
    expect(writes()).toEqual(["PUT /admin/banners/b1/image"]);
    expect(router.state.location.pathname).toBe("/content/banners/b1/edit");
  });

  it("Always Visible hides the dates and creates the banner without them", async () => {
    stubFetch((_url, method) =>
      method === "POST" ? ok({ banner: banner({ id: "new1", imageUrl: null, isAlwaysVisible: true }) }, 201)
        : method === "PUT" ? ok({ banner: banner({ id: "new1" }) })
          : ok(page([], 0)));
    const router = renderAt("/content/banners/new");
    expect(screen.getByRole("radio", { name: "Date Range" }).getAttribute("aria-checked")).toBe("true");
    fill(/Start Date/, "2026-12-01");
    fireEvent.click(screen.getByRole("radio", { name: "Always Visible" }));
    expect(screen.queryByLabelText(/Start Date/)).toBeNull();
    expect(screen.queryByLabelText(/End Date/)).toBeNull();
    await pick();
    fill(/Banner Name/, "Evergreen");
    fill(/Display Order/, "1");
    fireEvent.click(screen.getByRole("button", { name: "Create Banner" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/content/banners"));
    expect(captured.find((c) => c.method === "POST")!.body).toMatchObject({ isAlwaysVisible: true, startDate: null, endDate: null });
  });

  it("switching back to Date Range asks for the dates again", async () => {
    stubFetch(() => ok(page([])));
    renderAt("/content/banners/new");
    fill(/Start Date/, "2026-12-01");
    fill(/End Date/, "2026-12-09");
    fireEvent.click(screen.getByRole("radio", { name: "Always Visible" }));
    fireEvent.click(screen.getByRole("radio", { name: "Date Range" }));
    expect((screen.getByLabelText(/Start Date/) as HTMLInputElement).value).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Create Banner" }));
    expect(await screen.findByText("Start date is required")).toBeTruthy();
    expect(screen.getByText("End date is required")).toBeTruthy();
  });

  it("edit: an always-visible banner opens in that mode; switching to a range sends the new dates", async () => {
    stubFetch((_url, method) =>
      method === "PATCH" ? ok({ banner: banner() }) : ok({ banner: banner({ isAlwaysVisible: true, startDate: null, endDate: null }) }));
    const router = renderAt("/content/banners/b1/edit");
    await screen.findByDisplayValue("Diwali offer");
    expect(screen.getByRole("radio", { name: "Always Visible" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByLabelText(/Start Date/)).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Date Range" }));
    fill(/Start Date/, "2026-12-05");
    fill(/End Date/, "2026-12-06");
    fireEvent.click(screen.getByRole("button", { name: "Update Banner" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/content/banners"));
    expect(captured.find((c) => c.method === "PATCH")!.body).toEqual({ isAlwaysVisible: false, startDate: "2026-12-05", endDate: "2026-12-06" });
  });

  it("edit: a date-range banner opens in Date Range; switching to Always clears the dates", async () => {
    stubFetch((_url, method) => (method === "PATCH" ? ok({ banner: banner({ isAlwaysVisible: true }) }) : ok({ banner: banner() })));
    renderAt("/content/banners/b1/edit");
    await screen.findByDisplayValue("Diwali offer");
    expect(screen.getByRole("radio", { name: "Date Range" }).getAttribute("aria-checked")).toBe("true");
    expect((screen.getByLabelText(/Start Date/) as HTMLInputElement).value).toBe("2026-12-01");
    fireEvent.click(screen.getByRole("radio", { name: "Always Visible" }));
    fireEvent.click(screen.getByRole("button", { name: "Update Banner" }));
    await waitFor(() => expect(captured.some((c) => c.method === "PATCH")).toBe(true));
    expect(captured.find((c) => c.method === "PATCH")!.body).toEqual({ isAlwaysVisible: true, startDate: null, endDate: null });
  });

  it("a missing banner shows not found", async () => {
    stubFetch(() => fail(404, "Banner not found"));
    renderAt("/content/banners/nope/edit");
    expect(await screen.findByText("Banner not found")).toBeTruthy();
  });
});
