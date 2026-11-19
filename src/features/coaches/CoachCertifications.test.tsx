import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent, within } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { CoachFormPage } from "./CoachFormPage";
import { ToastProvider } from "../../components/feedback/ToastProvider";
import { tokenStore, setUnauthorizedHandler } from "../../api/client";

/**
 * Coach Certifications on Create and Edit Coach: pending on create (uploaded
 * once the coach exists), saved at once on edit, never part of the profile
 * save - so editing other details can never erase them.
 */

const cert = (id: string, name: string, type: "image" | "pdf" = "image") => ({
  id,
  name,
  issuer: "ISSA",
  issueDate: "2024-03-01",
  expiryDate: null,
  file: {
    url: `http://10.0.2.2:3000/uploads/coaches/c1/certifications/${id}.${type === "pdf" ? "pdf" : "jpg"}`,
    storageKey: `coaches/c1/certifications/${id}`,
    type,
    mimeType: type === "pdf" ? "application/pdf" : "image/jpeg",
  },
  uploadedAt: "2026-11-19T00:00:00.000Z",
});

const coachRecord = (certifications: unknown[] = []) => ({
  id: "c1",
  userId: "u1",
  user: { id: "u1", name: "Asha Rao", phone: "919876543210", email: null, gender: null, city: null, profilePicture: null, roles: ["user", "coach"], status: "active" },
  profile: {
    profilePicture: null,
    coverPicture: null,
    level: "LEVEL 3",
    specialization: "Fat loss",
    description: null,
    languages: [],
    facebook: null,
    instagram: null,
    linkedin: null,
    transformations: 0,
    monthlySlots: 10,
  },
  certifications,
  status: "active",
  createdBy: "a1",
  updatedBy: "a1",
  createdAt: "2026-09-01T00:00:00.000Z",
  updatedAt: "2026-09-01T00:00:00.000Z",
});

const searchResult = {
  user: {
    id: "u1",
    phone: { raw: "9876543210", normalized: "919876543210" },
    profile: { name: "Asha Rao", email: null, gender: null, city: null, profilePicture: null },
    roles: ["user"],
    status: "active",
  },
  coach: null,
};

const json = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
const ok = (data: unknown, status = 200) => json(status, { success: true, data });

interface Captured {
  url: string;
  method: string;
  contentType: string | null;
  file: Blob | null;
  body: Record<string, unknown> | null;
}
const captured: Captured[] = [];

const stubFetch = (handler: (url: string, method: string) => Response | Promise<Response>) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const headers = (init?.headers ?? {}) as Record<string, string>;
      captured.push({
        url: String(input),
        method,
        contentType: headers["Content-Type"] ?? null,
        file: init?.body instanceof Blob ? init.body : null,
        body: typeof init?.body === "string" ? JSON.parse(init.body) : null,
      });
      return handler(String(input), method);
    }),
  );
};

const renderAt = (path: string) => {
  const router = createMemoryRouter(
    [
      { path: "/coaches/new", element: <CoachFormPage /> },
      { path: "/coaches/:id/edit", element: <CoachFormPage /> },
      { path: "/coaches/:id", element: <p>coach detail page</p> },
    ],
    { initialEntries: [path] },
  );
  render(
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>,
  );
  return router;
};

const jpeg = (name = "cert.jpg") => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], name, { type: "image/jpeg" });
const pdf = (name = "cert.pdf") => new File(["%PDF-1.4"], name, { type: "application/pdf" });

const certWrites = () => captured.filter((c) => c.url.includes("/certifications") && c.method !== "GET");

/** Opens the Add form, fills it and submits; by default waits for it to close (saved). */
const addCertification = async (name: string, file: File, { closes = true } = {}) => {
  fireEvent.click(screen.getByRole("button", { name: "Add Certification" }));
  const form = await screen.findByTestId("certification-form");
  fireEvent.change(within(form).getByLabelText(/certification name/i), { target: { value: name } });
  // A name and a file are all the form asks for.
  for (const gone of [/issuing organisation/i, /issue date/i, /expiry date/i]) {
    expect(within(form).queryByLabelText(gone)).toBeNull();
  }
  fireEvent.change(within(form).getByLabelText("Certificate file"), { target: { files: [file] } });
  fireEvent.click(within(form).getByRole("button", { name: /^(add|upload) certification$/i }));
  if (closes) await waitFor(() => expect(screen.queryByTestId("certification-form")).toBeNull());
};

const toCreateForm = async () => {
  renderAt("/coaches/new");
  fireEvent.change(screen.getByLabelText(/phone number/i), { target: { value: "9876543210" } });
  fireEvent.click(screen.getByRole("button", { name: /search user/i }));
  fireEvent.click(await screen.findByRole("button", { name: /continue/i }));
  await screen.findByText("Coach Certifications");
};

// Multi-step forms in jsdom: slow when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

beforeEach(() => {
  captured.length = 0;
  tokenStore.set("test-admin-token");
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  tokenStore.clear();
  setUnauthorizedHandler(() => {});
});

describe("Create Coach - certifications", () => {
  it("uploads every pending certification right after the coach is created", async () => {
    stubFetch((url, method) => {
      if (method === "POST" && url.includes("/certifications")) return ok({ coach: coachRecord() }, 201);
      if (method === "POST") return ok({ coach: coachRecord() }, 201);
      return ok(searchResult);
    });
    await toCreateForm();
    await addCertification("ISSA Certified Trainer", jpeg());
    await addCertification("First Aid", pdf());
    expect(screen.getAllByTestId("certification-row")).toHaveLength(2);
    expect(certWrites()).toHaveLength(0); // nothing is sent before the coach exists

    fireEvent.change(screen.getByLabelText(/coach level/i), { target: { value: "LEVEL 3" } });
    fireEvent.change(screen.getByLabelText(/monthly slots/i), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: /create coach/i }));

    await waitFor(() => expect(certWrites()).toHaveLength(2));
    const [first, second] = certWrites();
    expect(first.url).toMatch(/\/admin\/coaches\/c1\/certifications\?name=ISSA\+Certified\+Trainer$/);
    expect(first.contentType).toBe("image/jpeg");
    expect(second.url).toContain("name=First+Aid");
    expect(second.url).not.toContain("issuer=");
    expect(second.contentType).toBe("application/pdf");
    // The coach itself was created without them.
    const create = captured.find((c) => c.method === "POST" && !c.url.includes("/certifications"))!;
    expect(create.body).not.toHaveProperty("certifications");
    expect(create.body?.profile).not.toHaveProperty("certifications");
  });

  it("a pending certification can be removed before saving", async () => {
    stubFetch((_url, method) => (method === "POST" ? ok({ coach: coachRecord() }, 201) : ok(searchResult)));
    await toCreateForm();
    await addCertification("Keep", jpeg());
    await addCertification("Drop", jpeg());
    fireEvent.click(screen.getByRole("button", { name: "Remove Drop" }));
    expect(screen.getAllByTestId("certification-row")).toHaveLength(1);

    fireEvent.change(screen.getByLabelText(/coach level/i), { target: { value: "LEVEL 3" } });
    fireEvent.change(screen.getByLabelText(/monthly slots/i), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: /create coach/i }));
    await waitFor(() => expect(certWrites()).toHaveLength(1));
    expect(certWrites()[0].url).toContain("name=Keep");
  });

  it("rejects an unsupported or oversized file, and a missing name, before anything is sent", async () => {
    stubFetch(() => ok(searchResult));
    await toCreateForm();
    fireEvent.click(screen.getByRole("button", { name: "Add Certification" }));
    const form = await screen.findByTestId("certification-form");
    const input = within(form).getByLabelText("Certificate file");

    fireEvent.change(input, { target: { files: [new File(["x"], "cert.docx", { type: "application/msword" })] } });
    expect(within(form).getByRole("alert").textContent).toContain("JPEG, PNG or WEBP image, or a PDF");

    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.pdf", { type: "application/pdf" });
    fireEvent.change(input, { target: { files: [big] } });
    expect(within(form).getByRole("alert").textContent).toContain("larger than 5 MB");

    fireEvent.change(input, { target: { files: [pdf()] } });
    fireEvent.click(within(form).getByRole("button", { name: "Add Certification" }));
    expect(within(form).getByRole("alert").textContent).toContain("name is required");
    expect(screen.queryAllByTestId("certification-row")).toHaveLength(0);
  });
});

describe("Edit Coach - certifications", () => {
  it("lists existing ones; add, edit details, replace the file and delete each save at once", async () => {
    let current = [cert("a1", "ISSA Trainer"), cert("b2", "First Aid", "pdf")];
    stubFetch((url, method) => {
      if (method === "POST") current = [...current, cert("c3", "Nutrition")];
      if (method === "PATCH" && url.includes("/certifications/a1")) current = [{ ...current[0], name: "ISSA Elite Trainer" }, ...current.slice(1)];
      if (method === "DELETE") current = current.filter((c) => !url.endsWith(`/certifications/${c.id}`));
      return ok({ coach: coachRecord(current) });
    });
    renderAt("/coaches/c1/edit");
    await screen.findByText("ISSA Trainer");
    expect(screen.getByText("First Aid")).toBeTruthy();
    // Image thumbnail from the portal's own origin; a PDF shows its icon.
    expect(screen.getByAltText("ISSA Trainer preview").getAttribute("src")).toBe("/uploads/coaches/c1/certifications/a1.jpg");
    expect(screen.getByRole("link", { name: "Open First Aid" }).getAttribute("href")).toBe("/uploads/coaches/c1/certifications/b2.pdf");

    await addCertification("Nutrition", jpeg());
    await screen.findByText("Nutrition");
    expect(certWrites().at(-1)).toMatchObject({ method: "POST", contentType: "image/jpeg" });

    fireEvent.click(screen.getByRole("button", { name: "Edit ISSA Trainer" }));
    const form = await screen.findByTestId("certification-form");
    fireEvent.change(within(form).getByLabelText(/certification name/i), { target: { value: "ISSA Elite Trainer" } });
    fireEvent.click(within(form).getByRole("button", { name: "Save" }));
    await screen.findByText("ISSA Elite Trainer");
    const patch = certWrites().at(-1)!;
    expect(patch.method).toBe("PATCH");
    expect(patch.url).toContain("/admin/coaches/c1/certifications/a1");
    expect(patch.body).toEqual({ name: "ISSA Elite Trainer" });

    fireEvent.click(screen.getByRole("button", { name: "Replace file of First Aid" }));
    fireEvent.change(screen.getByLabelText("Replacement certificate file"), { target: { files: [pdf("new.pdf")] } });
    await waitFor(() => expect(certWrites().at(-1)?.method).toBe("PUT"));
    expect(certWrites().at(-1)!.url).toContain("/admin/coaches/c1/certifications/b2/file");

    fireEvent.click(screen.getByRole("button", { name: "Delete First Aid" }));
    await waitFor(() => expect(screen.queryByText("First Aid")).toBeNull());
    expect(certWrites().at(-1)!.url).toMatch(/\/admin\/coaches\/c1\/certifications\/b2$/);
    // The others stay.
    expect(screen.getByText("ISSA Elite Trainer")).toBeTruthy();
    expect(screen.getByText("Nutrition")).toBeTruthy();
  });

  it("Save Changes never sends certifications or calls their endpoints, so they are kept", async () => {
    stubFetch(() => ok({ coach: coachRecord([cert("a1", "ISSA Trainer")]) }));
    const router = renderAt("/coaches/c1/edit");
    await screen.findByText("ISSA Trainer");
    fireEvent.change(screen.getByLabelText(/specialization/i), { target: { value: "Strength" } });
    fireEvent.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/coaches/c1"));
    const patch = captured.find((c) => c.method === "PATCH")!;
    expect(patch.url).toMatch(/\/admin\/coaches\/c1$/);
    expect(patch.body).not.toHaveProperty("certifications");
    expect(patch.body?.profile).not.toHaveProperty("certifications");
    expect(certWrites()).toHaveLength(0);
  });

  it("a failed upload shows the backend's message and keeps the list", async () => {
    stubFetch((_url, method) =>
      method === "POST"
        ? json(400, { success: false, error: { code: "UNSUPPORTED_FILE_TYPE", message: "Unsupported certificate file." } })
        : ok({ coach: coachRecord([cert("a1", "ISSA Trainer")]) }),
    );
    renderAt("/coaches/c1/edit");
    await screen.findByText("ISSA Trainer");
    await addCertification("Fake", jpeg(), { closes: false });
    expect((await screen.findByText("Unsupported certificate file."))).toBeTruthy();
    expect(screen.getAllByTestId("certification-row")).toHaveLength(1);
  });
});
