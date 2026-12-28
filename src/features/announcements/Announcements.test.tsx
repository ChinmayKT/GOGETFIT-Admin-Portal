import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { ToastProvider } from "../../components/feedback/ToastProvider";
import { AnnouncementListPage } from "./AnnouncementListPage";
import { AnnouncementFormPage } from "./AnnouncementFormPage";
import { AnnouncementAnalyticsPage } from "./AnnouncementAnalyticsPage";
import { AnnouncementPopup } from "./AnnouncementPopup";
import { allMemoryAnnouncements, resetMemoryAnnouncements } from "../../mock/announcements/memoryApi";
import { changeType, emptyForm, toForm, toInput } from "./formModel";
import { ACTIONS_BY_TYPE, adminTimezone, APP_DESTINATIONS, primaryActionOptions, secondaryActionOptions } from "./options";
import { BANNER_DESTINATIONS } from "../../types/content";
import { audiencePhrase } from "./text";
import { audiencePlatforms, effectiveStatus, formatInZone, formatLocalWindow, localWindowEnvelope, utcToZoned, validateAnnouncement, warningsFor, zonedToUtc } from "./logic";
import type { AnnouncementInput } from "../../types/announcements";

// The pages call the announcements API; here an in-memory double answers instead.
vi.mock("../../api/announcements", async () => await import("../../mock/announcements/memoryApi"));
// The destination pickers read the same APIs as Banners; here they answer with fixtures.
vi.mock("../../api/coaches", () => ({
  listCoaches: vi.fn(async () => ({ rows: [{ id: "coach_1", user: { name: "Asha Rao" } }, { id: "coach_2", user: { name: "Vikram Shetty" } }], total: 2 })),
}));
vi.mock("../../api/talks", () => ({
  listTalks: vi.fn(async () => ({ rows: [{ id: "talk_1", title: "Morning Mobility", youtubeVideoId: "abc", thumbnailUrl: null, status: "published" }], total: 1 })),
  getTalk: vi.fn(async () => { throw new Error("not found"); }),
}));

/** Christmas Eve 2026, 11:30 AM IST - the sample data's statuses hold at this moment. */
const NOW = new Date("2026-12-24T06:00:00.000Z");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  resetMemoryAnnouncements();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const renderAt = (path: string) => {
  const router = createMemoryRouter(
    [
      { path: "/content/announcements", element: <AnnouncementListPage /> },
      { path: "/content/announcements/new", element: <AnnouncementFormPage /> },
      { path: "/content/announcements/:id/edit", element: <AnnouncementFormPage /> },
      { path: "/content/announcements/:id/analytics", element: <AnnouncementAnalyticsPage /> },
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

/** A complete, publishable announcement. */
const valid = (patch: Partial<AnnouncementInput> = {}): AnnouncementInput => ({
  ...toInput(emptyForm("Asia/Kolkata")),
  name: "Test",
  title: "Title",
  message: "Message",
  primaryAction: { type: "offerScreen", target: "allCoaches" },
  startsAt: "2026-12-25T00:00:00.000Z",
  endsAt: "2026-12-31T00:00:00.000Z",
  ...patch,
});

describe("time zones", () => {
  it("reads the schedule in the chosen zone and stores UTC", () => {
    expect(zonedToUtc("2027-01-01T00:00", "Asia/Kolkata")).toBe("2026-12-31T18:30:00.000Z");
    expect(utcToZoned("2026-12-31T18:30:00.000Z", "Asia/Kolkata")).toBe("2027-01-01T00:00");
    // New York: winter is UTC-5, summer UTC-4.
    expect(zonedToUtc("2027-01-15T09:00", "America/New_York")).toBe("2027-01-15T14:00:00.000Z");
    expect(zonedToUtc("2027-07-15T09:00", "America/New_York")).toBe("2027-07-15T13:00:00.000Z");
    expect(formatInZone("2027-01-07T18:29:00.000Z", "Asia/Kolkata")).toBe("07/01/2027, 11:59 PM");
    expect(zonedToUtc("", "UTC")).toBeNull();
  });
});

describe("status", () => {
  const at = (startsAt: string, endsAt: string, state: "draft" | "published" | "paused") => effectiveStatus({ state, startsAt, endsAt }, NOW);
  it("comes from what the admin did, read against the clock", () => {
    expect(at("2026-12-25T00:00:00Z", "2026-12-31T00:00:00Z", "published")).toBe("scheduled");
    expect(at("2026-12-20T00:00:00Z", "2026-12-31T00:00:00Z", "published")).toBe("active");
    expect(at("2026-12-01T00:00:00Z", "2026-12-10T00:00:00Z", "published")).toBe("expired");
    expect(at("2026-12-20T00:00:00Z", "2026-12-31T00:00:00Z", "paused")).toBe("paused");
    expect(at("2026-12-01T00:00:00Z", "2026-12-10T00:00:00Z", "paused")).toBe("expired");
    expect(at("2026-12-01T00:00:00Z", "2026-12-10T00:00:00Z", "draft")).toBe("draft");
  });
});

describe("validation", () => {
  it("a draft needs only its name; publishing needs everything", () => {
    const blank = toInput(emptyForm());
    expect(Object.keys(validateAnnouncement(blank, "draft", NOW))).toEqual(["name"]);
    const errors = validateAnnouncement(blank, "publish", NOW);
    for (const key of ["name", "title", "message", "primaryTarget", "startsAt", "endsAt"]) expect(errors).toHaveProperty(key);
    expect(validateAnnouncement(valid(), "publish", NOW)).toEqual({});
  });

  it("the end must follow the start, and an expired announcement cannot be published", () => {
    expect(validateAnnouncement(valid({ endsAt: "2026-12-24T00:00:00.000Z", startsAt: "2026-12-23T00:00:00.000Z" }), "publish", NOW).endsAt).toMatch(/already passed/);
    expect(validateAnnouncement(valid({ endsAt: "2026-12-25T00:00:00.000Z", startsAt: "2026-12-26T00:00:00.000Z" }), "draft", NOW).endsAt).toBe("End must be after the start");
  });

  it("checks each action's input: screens, https URLs and store hosts", () => {
    const err = (primaryAction: AnnouncementInput["primaryAction"]) => validateAnnouncement(valid({ primaryAction }), "publish", NOW);
    expect(err({ type: "website", target: "http://example.com" }).primaryTarget).toBeTruthy();
    expect(err({ type: "website", target: "https://gogetfitonline.com/offer" }).primaryTarget).toBeUndefined();
    expect(err({ type: "storeByPlatform", target: "https://play.google.com/x", altTarget: "https://play.google.com/store/apps/details?id=x" }).primaryTarget).toBeTruthy();
    expect(err({ type: "storeByPlatform", target: "https://apps.apple.com/app/x", altTarget: "" }).primaryAltTarget).toBeTruthy();
    expect(err({ type: "appScreen", target: "nowhere" }).primaryTarget).toBeTruthy();
    expect(validateAnnouncement(valid({ type: "maintenance", priority: "critical", primaryAction: { type: "dismiss", target: "" } }), "publish", NOW)).toEqual({});
  });

  it("accepts only the three audiences, and keeps offers off Critical", () => {
    for (const audience of ["all", "android", "ios"] as const) expect(validateAnnouncement(valid({ audience }), "publish", NOW).audience).toBeUndefined();
    expect(validateAnnouncement(valid({ audience: "versions" as never }), "publish", NOW).audience).toBeTruthy();
    expect(validateAnnouncement(valid({ priority: "critical" }), "publish", NOW).priority).toBeTruthy();
    expect(validateAnnouncement(valid({ type: "maintenance", priority: "critical" }), "publish", NOW).priority).toBeUndefined();
  });

  it("warns when both buttons do the same thing, and about Every App Open", () => {
    const twin = valid({ buttonLayout: "two", primaryAction: { type: "dismiss", target: "" }, secondaryAction: { type: "dismiss", target: "" } });
    expect(warningsFor(twin)[0]).toMatch(/same thing/);
    expect(warningsFor(valid({ frequency: "everyOpen" })).join()).toMatch(/interrupt/);
    expect(warningsFor(valid())).toEqual([]);
  });

  it("reads platforms from the audience", () => {
    expect(audiencePlatforms("all")).toEqual(["android", "ios"]);
    expect(audiencePlatforms("android")).toEqual(["android"]);
    expect(audiencePlatforms("ios")).toEqual(["ios"]);
    expect([audiencePhrase("all"), audiencePhrase("android"), audiencePhrase("ios")]).toEqual(["all Android and iOS users", "Android users", "iOS users"]);
  });
});

describe("form model", () => {
  it("changing the type swaps suggestions but keeps what the admin changed - never the layout", () => {
    const custom = { ...emptyForm(), title: "Hello", primaryText: "Claim it" };
    const next = changeType(custom, "maintenance");
    expect(next.badgeLabel).toBe("MAINTENANCE");
    expect(next.badgeColor).toBe("red");
    expect(next.priority).toBe("critical");
    expect(next.primaryText).toBe("Claim it");
    expect(next.title).toBe("Hello");
    expect(changeType(next, "offer").priority).toBe("normal");
  });

  it("drops inputs the chosen options do not use", () => {
    const f = { ...emptyForm("Asia/Kolkata"), buttonLayout: "one" as const, secondaryText: "Later", primaryAction: { type: "dismiss" as const, target: "https://old.example" }, startLocal: "2027-01-01T00:00" };
    const out = toInput(f);
    expect(out.primaryAction).toEqual({ type: "dismiss", target: "" });
    expect(out.secondaryText).toBe("");
    expect(out.startsAt).toBe("2026-12-31T18:30:00.000Z");
  });
});

describe("listing page", () => {
  const kpi = (label: string) => within(screen.getByTestId(`kpi-${label}`)).getByTestId("kpi-value").textContent;
  /**
   * The listed names, first cell of each body row. Read straight from the
   * table: *ByRole runs an accessibility check (getComputedStyle up the tree)
   * on every element, and waitFor repeats this read every 50 ms - with 7 rows
   * x their cells that alone took seconds per filter step on a busy machine,
   * which is what made "tabs, search and filters" hit the 5 s test timeout
   * (in any TZ - New York was not the cause), and its still-running steps
   * then clicked through the next test's page.
   */
  const names = () => Array.from(screen.getByRole("table").querySelectorAll("tbody tr")).map((r) => r.querySelector("td")?.querySelector("strong")?.textContent);

  it("shows the summary and every announcement from the server", async () => {
    renderAt("/content/announcements");
    expect(await screen.findByText("GoGetFit App Update December")).toBeTruthy();
    expect(screen.queryByText("Sample data")).toBeNull();
    expect([kpi("Total Announcements"), kpi("Active"), kpi("Scheduled"), kpi("Expired")]).toEqual(["7", "2", "2", "1"]);
    expect(names()).toHaveLength(7);
  });

  it("tabs, search and filters narrow the list (server-side)", async () => {
    renderAt("/content/announcements");
    await screen.findByText("GoGetFit App Update December");
    const expectNames = (expected: (string | undefined)[] | ((n: (string | undefined)[]) => void)) =>
      waitFor(() => (typeof expected === "function" ? expected(names()) : expect(names()).toEqual(expected)));
    fireEvent.click(screen.getByRole("tab", { name: /Draft/ }));
    await expectNames(["Republic Day Offer 2027"]);
    // The KPI cards count everything, whatever the filters.
    expect(kpi("Total Announcements")).toBe("7");
    fireEvent.click(screen.getByRole("tab", { name: /All/ }));
    fireEvent.change(screen.getByLabelText("Platform"), { target: { value: "ios" } });
    await expectNames((n) => {
      expect(n).not.toContain("Diwali Festive Offer 2026");
      expect(n).toContain("December Step Challenge");
    });
    fireEvent.change(screen.getByLabelText("Platform"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Audience"), { target: { value: "android" } });
    await expectNames(["Diwali Festive Offer 2026"]);
    fireEvent.change(screen.getByLabelText("Audience"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Announcement type"), { target: { value: "maintenance" } });
    await expectNames(["Scheduled Platform Maintenance"]);
    fireEvent.change(screen.getByLabelText("Announcement type"), { target: { value: "" } });
    fireEvent.change(screen.getByPlaceholderText("Search announcements..."), { target: { value: "visual" } });
    await expectNames(["Visual Stats Feature Launch"]);
  });

  it("offers only the actions that fit each status", async () => {
    renderAt("/content/announcements");
    await screen.findByText("GoGetFit App Update December");
    const menu = (name: string) => {
      fireEvent.click(screen.getByRole("button", { name: `Actions for ${name}` }));
      const items = screen.getAllByRole("button").filter((b) => b.closest("[class*=menu]")).map((b) => b.textContent);
      fireEvent.mouseDown(document.body);
      return items;
    };
    expect(menu("GoGetFit App Update December")).toEqual(["View", "Analytics", "Edit", "Preview", "Duplicate", "Pause"]);
    expect(menu("Republic Day Offer 2027")).toEqual(["View", "Edit", "Preview", "Duplicate", "Publish", "Delete"]);
    expect(menu("Diwali Festive Offer 2026")).toEqual(["View", "Analytics", "Preview", "Duplicate", "Delete"]);
  });

  it("pause, publish with its summary, and duplicate change the list", async () => {
    renderAt("/content/announcements");
    await screen.findByText("GoGetFit App Update December");
    const choose = (name: string, action: string) => {
      fireEvent.click(screen.getByRole("button", { name: `Actions for ${name}` }));
      fireEvent.click(screen.getByRole("button", { name: action }));
    };

    choose("GoGetFit App Update December", "Pause");
    await waitFor(() => expect(within(screen.getByText("GoGetFit App Update December").closest("tr")!).getByText("Paused")).toBeTruthy());

    choose("Republic Day Offer 2027", "Publish");
    const dialog = await screen.findByRole("dialog", { name: "Publish announcement?" });
    expect(dialog.textContent).toContain("You're about to publish Republic Day Offer 2027");
    expect(dialog.textContent).toContain("No user receives this announcement until the backend is connected");
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm Publish" }));
    await waitFor(() => expect(within(screen.getByText("Republic Day Offer 2027").closest("tr")!).getByText("Scheduled")).toBeTruthy());

    choose("Visual Stats Feature Launch", "Duplicate");
    expect(await screen.findByText("Visual Stats Feature Launch (Copy)")).toBeTruthy();
    const copy = allMemoryAnnouncements().find((a) => a.name === "Visual Stats Feature Launch (Copy)")!;
    expect([copy.state, copy.seen, copy.clicks]).toEqual(["draft", 0, 0]);
  });

  it("previews any announcement on Android and iOS", async () => {
    renderAt("/content/announcements");
    await screen.findByText("GoGetFit App Update December");
    fireEvent.click(screen.getByRole("button", { name: "Actions for Scheduled Platform Maintenance" }));
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(await screen.findByTestId("phone-android")).toBeTruthy();
    expect(screen.getByTestId("phone-ios")).toBeTruthy();
    expect(within(screen.getByTestId("phone-ios")).queryByLabelText("Close")).toBeNull();
  });

  it("no announcement preview has a close button, whatever its priority or type", () => {
    for (const priority of ["normal", "important", "critical"] as const) {
      for (const type of ["offer", "update", "maintenance", "feature"] as const) {
        for (const buttonLayout of ["one", "two"] as const) {
          const content = { ...valid({ type, priority: type === "offer" && priority === "critical" ? "important" : priority, buttonLayout, secondaryText: "Later" }) };
          const { unmount } = render(<AnnouncementPopup content={content} />);
          expect(screen.queryByLabelText("Close")).toBeNull();
          expect(screen.getByText(content.primaryText)).toBeTruthy();
          if (buttonLayout === "two") expect(screen.getByText("Later")).toBeTruthy();
          unmount();
        }
      }
    }
  });
});

describe("create page", () => {
  const preview = () => screen.getAllByTestId("announcement-popup")[0];

  it("the live preview follows every content change", async () => {
    renderAt("/content/announcements/new");
    fireEvent.change(screen.getByPlaceholderText("Enter a short, clear title."), { target: { value: "Big news" } });
    fireEvent.change(screen.getByPlaceholderText(/Kickstart your fitness/), { target: { value: "Something new is here." } });
    fireEvent.click(screen.getByRole("button", { name: "LIMITED TIME" }));
    fireEvent.click(screen.getByRole("radio", { name: "Purple" }));
    fireEvent.click(screen.getByRole("radio", { name: "Two Buttons" }));
    fireEvent.change(screen.getByPlaceholderText("e.g., Maybe Later"), { target: { value: "Not now" } });
    const p = preview();
    expect(p.textContent).toContain("Big news");
    expect(p.textContent).toContain("Something new is here.");
    expect(within(p).getByTestId("popup-badge").textContent).toBe("LIMITED TIME");
    expect(within(p).getByTestId("popup-badge").getAttribute("style")).toContain("rgb(144, 133, 233)");
    expect(p.textContent).toContain("Not now");
    expect(within(p).getByTestId("popup-illustration")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "iOS" }));
    expect(screen.getByTestId("phone-ios")).toBeTruthy();
  });

  it("shows only the inputs the chosen options need", async () => {
    renderAt("/content/announcements/new");
    expect(screen.queryByText("Secondary Button")).toBeNull();
    expect(screen.getByLabelText("Primary plan or offer screen")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Primary Button Action"), { target: { value: "website" } });
    expect(screen.getByLabelText("Primary Website URL")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Primary Button Action"), { target: { value: "dismiss" } });
    expect(screen.queryByLabelText("Primary Website URL")).toBeNull();
    const audience = screen.getByRole("combobox", { name: "Target Audience" });
    expect([...audience.querySelectorAll("option")].map((o) => o.textContent)).toEqual(["All Users", "Android Users", "iOS Users"]);
    expect(screen.getByText("Choose which platform users should see this announcement.")).toBeTruthy();
    fireEvent.change(audience, { target: { value: "ios" } });
    expect(screen.queryByPlaceholderText("e.g., 2.0.0")).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: "Display Frequency" }), { target: { value: "everyOpen" } });
    expect(screen.getByText(/may interrupt users/)).toBeTruthy();
  });

  it("offers cannot pick Critical; maintenance can", async () => {
    renderAt("/content/announcements/new");
    expect((screen.getByRole("radio", { name: /Critical/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByRole("combobox", { name: "Announcement Type" }), { target: { value: "maintenance" } });
    const critical = screen.getByRole("radio", { name: /Critical/ }) as HTMLButtonElement;
    expect(critical.disabled).toBe(false);
    expect(critical.getAttribute("aria-checked")).toBe("true");
    expect((screen.getByDisplayValue("MAINTENANCE") as HTMLInputElement).value).toBe("MAINTENANCE");
  });

  it("publishing an incomplete form shows the problems and no confirmation", async () => {
    renderAt("/content/announcements/new");
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText("Title is required")).toBeTruthy();
    expect(screen.getByText("Start date and time is required")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("publishes after a summary; a future start makes it Scheduled", async () => {
    const router = renderAt("/content/announcements/new");
    fireEvent.click(screen.getByRole("button", { name: "Fill with sample" }));
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    const dialog = await screen.findByRole("dialog", { name: "Publish announcement?" });
    expect(dialog.textContent).toContain("You're about to publish New Year Special Offer 2027 to all Android and iOS users.");
    expect(dialog.textContent).toContain("01/01/2027, 12:00 AM IST");
    expect(dialog.textContent).toContain("07/01/2027, 11:59 PM IST");
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm Publish" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/content/announcements"));
    const created = allMemoryAnnouncements().filter((a) => a.name === "New Year Special Offer 2027");
    expect(created).toHaveLength(2);
    const mine = created.find((a) => a.id !== "ann_offer_newyear")!;
    expect(effectiveStatus(mine)).toBe("scheduled");
    expect(mine.startsAt).toBe("2026-12-31T18:30:00.000Z");
  });


  it("saving a draft needs only a name", async () => {
    renderAt("/content/announcements/new");
    fireEvent.change(screen.getByPlaceholderText("e.g., New Year Special Offer 2027"), { target: { value: "Idea for March" } });
    fireEvent.click(screen.getByRole("button", { name: "Save as Draft" }));
    await waitFor(async () => expect(allMemoryAnnouncements().find((a) => a.name === "Idea for March")?.state).toBe("draft"));
  });

  it("edits of a live announcement change nothing until saved", async () => {
    renderAt("/content/announcements/ann_update_dec/edit");
    const title = await screen.findByDisplayValue("GoGetFit Just Got Better!");
    expect(screen.getByRole("note").textContent).toMatch(/live/);
    fireEvent.change(title, { target: { value: "Changed title" } });
    expect(preview().textContent).toContain("Changed title");
    expect(allMemoryAnnouncements().find((a) => a.id === "ann_update_dec")!.title).toBe("GoGetFit Just Got Better!");
    expect(screen.queryByRole("button", { name: "Save as Draft" })).toBeNull();
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeTruthy();
  });
});

describe("action options by announcement type", () => {
  const labels = (opts: { label: string }[]) => opts.map((o) => o.label);
  const optionsOf = (name: string) => [...screen.getByRole("combobox", { name }).querySelectorAll("option")].map((o) => o.textContent);
  const typeSelect = () => screen.getByRole("combobox", { name: "Announcement Type" });
  const preview = () => screen.getAllByTestId("announcement-popup")[0];

  it("each type offers exactly its actions", () => {
    expect(labels(primaryActionOptions("offer"))).toEqual(["Open Offer / Plan Screen", "Open Website"]);
    expect(labels(secondaryActionOptions("offer"))).toEqual(["Dismiss Popup", "Open Website"]);
    expect(labels(primaryActionOptions("update"))).toEqual(["Open App Store / Play Store"]);
    expect(labels(secondaryActionOptions("update"))).toEqual(["Dismiss Popup"]);
    expect(labels(primaryActionOptions("maintenance"))).toEqual(["Dismiss / Acknowledge"]);
    expect(labels(secondaryActionOptions("maintenance"))).toEqual(["No Action"]);
    expect(labels(primaryActionOptions("feature"))).toEqual(["Dismiss Popup", "Open Specific App Screen"]);
    expect(labels(secondaryActionOptions("feature"))).toEqual(["Dismiss Popup", "Open Specific App Screen", "Open Website"]);
  });

  it("app screens are the Banners destinations, not a second list", () => {
    expect(APP_DESTINATIONS).toEqual(BANNER_DESTINATIONS.filter((d) => d.value !== "none"));
    expect(APP_DESTINATIONS[0]).toBe(BANNER_DESTINATIONS[0]);
  });

  it("the dropdowns follow the selected type", async () => {
    renderAt("/content/announcements/new");
    expect(optionsOf("Primary Button Action")).toEqual(["Open Offer / Plan Screen", "Open Website"]);
    fireEvent.change(typeSelect(), { target: { value: "update" } });
    expect(optionsOf("Primary Button Action")).toEqual(["Open App Store / Play Store"]);
    expect(optionsOf("Secondary Button Action")).toEqual(["Dismiss Popup"]);
    fireEvent.change(typeSelect(), { target: { value: "maintenance" } });
    expect(optionsOf("Primary Button Action")).toEqual(["Dismiss / Acknowledge"]);
    fireEvent.change(typeSelect(), { target: { value: "feature" } });
    expect(optionsOf("Primary Button Action")).toEqual(["Dismiss Popup", "Open Specific App Screen"]);
    expect(optionsOf("Secondary Button Action")).toEqual(["Dismiss Popup", "Open Specific App Screen", "Open Website"]);
  });

  it("the destination dropdown lists the Banners destinations", async () => {
    renderAt("/content/announcements/new");
    fireEvent.change(typeSelect(), { target: { value: "feature" } });
    expect(optionsOf("Primary destination screen").slice(1)).toEqual(APP_DESTINATIONS.map((d) => d.label));
  });

  it("a type change resets actions it does not offer and clears their inputs; the preview follows", async () => {
    renderAt("/content/announcements/new");
    fireEvent.change(screen.getByRole("combobox", { name: "Primary Button Action" }), { target: { value: "website" } });
    fireEvent.change(screen.getByLabelText("Primary Website URL"), { target: { value: "https://gogetfitonline.com/sale" } });
    // Website is valid for New Feature's second button only: the primary resets, URL gone.
    fireEvent.change(typeSelect(), { target: { value: "feature" } });
    expect((screen.getByRole("combobox", { name: "Primary Button Action" }) as HTMLSelectElement).value).toBe("appScreen");
    expect(screen.queryByLabelText("Primary Website URL")).toBeNull();
    fireEvent.change(typeSelect(), { target: { value: "update" } });
    expect((screen.getByRole("combobox", { name: "Primary Button Action" }) as HTMLSelectElement).value).toBe("storeByPlatform");
    expect(screen.queryByLabelText("Primary Website URL")).toBeNull();
    fireEvent.change(typeSelect(), { target: { value: "maintenance" } });
    expect((screen.getByRole("combobox", { name: "Primary Button Action" }) as HTMLSelectElement).value).toBe("dismiss");
    expect(screen.queryByLabelText(/Store URL/)).toBeNull();
    expect(preview().textContent).toContain("Got It");
    // Switching back finds nothing stale.
    fireEvent.change(typeSelect(), { target: { value: "offer" } });
    expect(toInput({ ...emptyForm(), type: "offer" }).primaryAction).toEqual({ type: "offerScreen", target: "" });
    expect(screen.queryByLabelText("Primary Website URL")).toBeNull();
  });

  it("a type change in the model resets disallowed actions", () => {
    const f = { ...emptyForm(), type: "feature" as const, buttonLayout: "two" as const, primaryAction: { type: "appScreen" as const, target: "coachProfile", targetId: "coach_1" }, secondaryAction: { type: "website" as const, target: "https://x.com" } };
    const m = changeType(f, "maintenance");
    expect(m.primaryAction).toEqual({ type: "dismiss", target: "" });
    expect(m.secondaryAction).toEqual({ type: "none", target: "" });
    // App Update has no app screen action: it falls back to Dismiss Popup.
    const u = changeType({ ...f, secondaryAction: { type: "appScreen", target: "results" } }, "update");
    expect(u.secondaryAction).toEqual({ type: "dismiss", target: "" });
    expect(changeType(f, "offer").secondaryAction).toEqual(f.secondaryAction);
    expect(changeType(f, "offer").primaryAction).toEqual({ type: "offerScreen", target: "" });
  });

  it("an action the type does not offer is never saved, even as a draft", () => {
    const bad = valid({ type: "maintenance", priority: "critical", primaryAction: { type: "website", target: "https://x.com" } });
    expect(validateAnnouncement(bad, "draft", NOW).primaryAction).toMatch(/not available/);
    const badSecondary = valid({ buttonLayout: "two", secondaryText: "Later", secondaryAction: { type: "appScreen", target: "results" } });
    expect(validateAnnouncement(badSecondary, "draft", NOW).secondaryAction).toMatch(/not available/);
  });

  it("saves destinations the way banners do", () => {
    const save = (primaryAction: AnnouncementInput["primaryAction"]) => toInput({ ...emptyForm(), type: "feature", primaryAction }).primaryAction;
    expect(save({ type: "appScreen", target: "results", targetId: "stale" })).toEqual({ type: "appScreen", target: "results" });
    expect(save({ type: "appScreen", target: "coachProfile", targetId: "coach_1" })).toEqual({ type: "appScreen", target: "coachProfile", targetId: "coach_1" });
    expect(save({ type: "appScreen", target: "talkVideo", targetId: "talk_1" })).toEqual({ type: "appScreen", target: "talks", targetId: "talk_1" });
    // A saved video reopens as the Specific Video choice.
    const reopened = toForm({ ...valid({ type: "feature" }), primaryAction: { type: "appScreen", target: "talks", targetId: "talk_1" } });
    expect(reopened.primaryAction).toEqual({ type: "appScreen", target: "talkVideo", targetId: "talk_1" });
  });

  it("a missing destination, coach or video blocks publishing", () => {
    const err = (primaryAction: AnnouncementInput["primaryAction"]) => validateAnnouncement(valid({ type: "feature", primaryAction }), "publish", NOW);
    expect(err({ type: "appScreen", target: "" }).primaryTarget).toBe("Choose the app screen");
    expect(err({ type: "appScreen", target: "none" }).primaryTarget).toBe("Choose the app screen");
    expect(err({ type: "appScreen", target: "coachProfile", targetId: "" }).primaryTargetId).toBe("Choose the coach");
    expect(err({ type: "appScreen", target: "talkVideo", targetId: "" }).primaryTargetId).toBe("Choose the Talks video");
    expect(err({ type: "appScreen", target: "g21d" })).toEqual({});
  });

  it("store links follow the audience's platforms", async () => {
    const err = (audience: AnnouncementInput["audience"], target: string, altTarget: string) =>
      validateAnnouncement(valid({ type: "update", audience, primaryAction: { type: "storeByPlatform", target, altTarget } }), "publish", NOW);
    expect(err("android", "", "https://play.google.com/store/apps/details?id=x")).toEqual({});
    expect(err("ios", "https://apps.apple.com/app/x", "")).toEqual({});
    expect(Object.keys(err("all", "https://apps.apple.com/app/x", ""))).toEqual(["primaryAltTarget"]);
    const saved = toInput({ ...emptyForm(), type: "update", audience: "android", primaryAction: { type: "storeByPlatform", target: "https://apps.apple.com/app/x", altTarget: "https://play.google.com/store/apps/details?id=x" } });
    expect(saved.primaryAction).toEqual({ type: "storeByPlatform", target: "", altTarget: "https://play.google.com/store/apps/details?id=x" });

    renderAt("/content/announcements/new");
    fireEvent.change(typeSelect(), { target: { value: "update" } });
    const play = screen.getByLabelText("Primary Play Store URL");
    const appStore = screen.getByLabelText("Primary App Store URL");
    expect(play.getAttribute("placeholder")).toBe("https://play.google.com/store/apps/details?id=...");
    expect(appStore.getAttribute("placeholder")).toBe("https://apps.apple.com/app/...");
    expect(screen.getByText("Play Store URL (Android)")).toBeTruthy();
    expect(screen.getByText("App Store URL (iOS)")).toBeTruthy();
    // Play Store first, then App Store.
    expect(play.compareDocumentPosition(appStore) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "Target Audience" }), { target: { value: "android" } });
    expect(screen.queryByLabelText("Primary App Store URL")).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: "Target Audience" }), { target: { value: "ios" } });
    expect(screen.queryByLabelText("Primary Play Store URL")).toBeNull();
  });

  it("website links must be https", async () => {
    renderAt("/content/announcements/new");
    fireEvent.click(screen.getByRole("button", { name: "Fill with sample" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Primary Button Action" }), { target: { value: "website" } });
    fireEvent.change(screen.getByLabelText("Primary Website URL"), { target: { value: "http://gogetfitonline.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText("Enter a full https:// website address")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("warns, without blocking, when both buttons open the same screen", () => {
    const twin = valid({ type: "feature", buttonLayout: "two", secondaryText: "Later", primaryAction: { type: "appScreen", target: "results" }, secondaryAction: { type: "appScreen", target: "results" } });
    expect(warningsFor(twin)[0]).toMatch(/same thing/);
    expect(validateAnnouncement(twin, "publish", NOW)).toEqual({});
    expect(warningsFor({ ...twin, secondaryAction: { type: "appScreen", target: "g21d" } })).toEqual([]);
  });

  it("create: a coach profile destination saves the chosen coach", async () => {
    const router = renderAt("/content/announcements/new");
    fireEvent.click(screen.getByRole("button", { name: "Fill with sample" }));
    fireEvent.change(typeSelect(), { target: { value: "feature" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Primary destination screen" }), { target: { value: "coachProfile" } });
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText("Choose the coach")).toBeTruthy();
    const coach = screen.getByRole("combobox", { name: "Primary coach" });
    await waitFor(() => expect(coach.querySelectorAll("option").length).toBe(3));
    fireEvent.change(coach, { target: { value: "coach_2" } });
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Confirm Publish" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/content/announcements"));
    const mine = allMemoryAnnouncements().find((a) => a.name === "New Year Special Offer 2027" && a.id !== "ann_offer_newyear")!;
    expect(mine.type).toBe("feature");
    expect(mine.primaryAction).toEqual({ type: "appScreen", target: "coachProfile", targetId: "coach_2" });
  });

  it("create: a Talks video saves as the talks destination with its id; a new destination drops it", async () => {
    renderAt("/content/announcements/new");
    fireEvent.change(typeSelect(), { target: { value: "feature" } });
    const dest = screen.getByRole("combobox", { name: "Primary destination screen" });
    fireEvent.change(dest, { target: { value: "talkVideo" } });
    fireEvent.click(await screen.findByRole("radio", { name: "Morning Mobility" }));
    expect(screen.getByRole("radio", { name: "Morning Mobility" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.change(dest, { target: { value: "coachProfile" } });
    fireEvent.change(dest, { target: { value: "talkVideo" } });
    expect((await screen.findByRole("radio", { name: "Morning Mobility" })).getAttribute("aria-checked")).toBe("false");
  });

  it("edit: a saved destination loads selected and can be changed", async () => {
    renderAt("/content/announcements/ann_feature_challenges/edit");
    await screen.findByDisplayValue("Join the December Step Challenge");
    const dest = screen.getByRole("combobox", { name: "Primary destination screen" }) as HTMLSelectElement;
    expect(dest.value).toBe("g21d");
    fireEvent.change(dest, { target: { value: "results" } });
    expect(dest.value).toBe("results");
  });

  it("Plan / Offer Screen offers only All Coaches and Particular Coach", () => {
    renderAt("/content/announcements/new");
    const screenSelect = screen.getByRole("combobox", { name: "Primary plan or offer screen" });
    const values = [...screenSelect.querySelectorAll("option")].map((o) => o.value).filter(Boolean);
    expect(values).toEqual(["allCoaches", "coach"]);
    expect(screen.queryByRole("combobox", { name: "Primary coach" })).toBeNull();
  });

  it("offer screen: All Coaches saves no coach; Particular Coach needs one and saves its id", () => {
    const save = (primaryAction: AnnouncementInput["primaryAction"]) => toInput({ ...emptyForm(), type: "offer", primaryAction }).primaryAction;
    expect(save({ type: "offerScreen", target: "allCoaches", targetId: "stale" })).toEqual({ type: "offerScreen", target: "allCoaches" });
    expect(save({ type: "offerScreen", target: "coach", targetId: "coach_1" })).toEqual({ type: "offerScreen", target: "coach", targetId: "coach_1" });
    const err = (primaryAction: AnnouncementInput["primaryAction"]) => validateAnnouncement(valid({ primaryAction }), "publish", NOW);
    expect(err({ type: "offerScreen", target: "allCoaches" })).toEqual({});
    expect(err({ type: "offerScreen", target: "coach", targetId: "" }).primaryTargetId).toBe("Choose the coach");
    expect(err({ type: "offerScreen", target: "coach", targetId: "coach_2" })).toEqual({});
    // Retired screens are no longer choices.
    expect(err({ type: "offerScreen", target: "allPlans" }).primaryTarget).toBe("Choose the plan or offer screen");
    // Reopening keeps the coach.
    expect(toForm(valid({ primaryAction: { type: "offerScreen", target: "coach", targetId: "coach_2" } })).primaryAction).toEqual({ type: "offerScreen", target: "coach", targetId: "coach_2" });
  });

  it("create: Particular Coach shows Select Coach, blocks publishing without one, and saves the coach; preview names it", async () => {
    const router = renderAt("/content/announcements/new");
    fireEvent.click(screen.getByRole("button", { name: "Fill with sample" }));
    const screenSelect = screen.getByRole("combobox", { name: "Primary plan or offer screen" }) as HTMLSelectElement;
    expect(screenSelect.value).toBe("allCoaches");
    expect(screen.getByTestId("preview-primary-action").textContent).toBe("Grab Offer → Open Offer / Plan Screen: All Coaches");
    fireEvent.change(screenSelect, { target: { value: "coach" } });
    expect(screen.getByText("Select Coach")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText("Choose the coach")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    const coach = screen.getByRole("combobox", { name: "Primary coach" });
    await waitFor(() => expect(coach.querySelectorAll("option").length).toBe(3));
    fireEvent.change(coach, { target: { value: "coach_1" } });
    await waitFor(() => expect(screen.getByTestId("preview-primary-action").textContent).toBe("Grab Offer → Open Offer / Plan Screen: Particular Coach - Asha Rao"));
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Confirm Publish" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/content/announcements"));
    const mine = allMemoryAnnouncements().find((a) => a.name === "New Year Special Offer 2027" && a.id !== "ann_offer_newyear")!;
    expect(mine.primaryAction).toEqual({ type: "offerScreen", target: "coach", targetId: "coach_1" });

    // Edit restores Particular Coach and the coach; All Coaches hides and clears it.
    cleanup();
    renderAt(`/content/announcements/${mine.id}/edit`);
    const reopened = (await screen.findByRole("combobox", { name: "Primary plan or offer screen" })) as HTMLSelectElement;
    expect(reopened.value).toBe("coach");
    const savedCoach = screen.getByRole("combobox", { name: "Primary coach" }) as HTMLSelectElement;
    await waitFor(() => expect(savedCoach.value).toBe("coach_1"));
    fireEvent.change(reopened, { target: { value: "allCoaches" } });
    expect(screen.queryByRole("combobox", { name: "Primary coach" })).toBeNull();
    fireEvent.change(reopened, { target: { value: "coach" } });
    expect((screen.getByRole("combobox", { name: "Primary coach" }) as HTMLSelectElement).value).toBe("");
  });

  it("every sample announcement uses actions its type offers", async () => {
    for (const a of allMemoryAnnouncements()) {
      expect(ACTIONS_BY_TYPE[a.type].primary).toContain(a.primaryAction.type);
      if (a.buttonLayout === "two") expect(ACTIONS_BY_TYPE[a.type].secondary).toContain(a.secondaryAction.type);
      if (a.primaryAction.type === "appScreen") expect(APP_DESTINATIONS.map((d) => d.value)).toContain(a.primaryAction.target);
    }
  });
});

describe("schedule date & time picker", () => {
  const field = (label: string) => screen.getByRole("button", { name: label });
  const open = (label: string) => {
    fireEvent.click(field(label));
    return screen.getByRole("dialog", { name: `${label} picker` });
  };
  const header = (panel: HTMLElement) => within(panel).getByTestId("clock-header");
  const headerTime = (panel: HTMLElement) => {
    const [h, m] = within(header(panel)).getAllByRole("button").map((b) => b.textContent);
    const period = within(header(panel)).getAllByRole("radio").find((r) => r.getAttribute("aria-checked") === "true")!.textContent;
    return `${h}:${m} ${period}`;
  };
  const hourBox = (panel: HTMLElement) => within(panel).getByRole("textbox", { name: "Hour" }) as HTMLInputElement;
  const minuteBox = (panel: HTMLElement) => within(panel).getByRole("textbox", { name: "Minute" }) as HTMLInputElement;
  const clockPick = (panel: HTMLElement, name: string) => fireEvent.click(within(panel).getByRole("option", { name }));
  const apply = (panel: HTMLElement) => fireEvent.click(within(panel).getByRole("button", { name: "Apply" }));

  it("shows today, blocks earlier days and moves between months", async () => {
    renderAt("/content/announcements/new");
    expect(field("Start Date & Time").textContent).toContain("Select date");
    const panel = open("Start Date & Time");
    expect(within(panel).getByText("December 2026")).toBeTruthy();
    const today = within(panel).getByRole("gridcell", { name: "Thursday, 24 December 2026" });
    expect(today.getAttribute("aria-current")).toBe("date");
    expect((today as HTMLButtonElement).disabled).toBe(false);
    expect((within(panel).getByRole("gridcell", { name: "Wednesday, 23 December 2026" }) as HTMLButtonElement).disabled).toBe(true);
    expect((within(panel).getByRole("button", { name: "Previous month" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(panel).getByRole("button", { name: "Next month" }));
    expect(within(panel).getByText("January 2027")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Start Date & Time picker" })).toBeNull();
  });

  it("clock: an hour click moves on to minutes; the typed fields follow", async () => {
    renderAt("/content/announcements/new");
    const panel = open("Start Date & Time");
    expect(headerTime(panel)).toBe("12:00 AM");
    expect(within(panel).getByRole("listbox", { name: "Clock hours" })).toBeTruthy();
    clockPick(panel, "9 o'clock");
    // Hour chosen: the face switches to minutes.
    expect(within(panel).getByRole("listbox", { name: "Clock minutes" })).toBeTruthy();
    expect(hourBox(panel).value).toBe("09");
    clockPick(panel, "30 minutes");
    expect(within(panel).getByRole("option", { name: "30 minutes" }).getAttribute("aria-selected")).toBe("true");
    expect(minuteBox(panel).value).toBe("30");
    fireEvent.click(within(panel).getByRole("radio", { name: "PM" }));
    expect(headerTime(panel)).toBe("09:30 PM");
    // Back to hours from the header.
    fireEvent.click(within(panel).getByRole("button", { name: "Select hour on clock" }));
    expect(within(panel).getByRole("option", { name: "9 o'clock" }).getAttribute("aria-selected")).toBe("true");
  });

  it("typed time: updates the clock at once, steps with the arrow keys and rejects bad values", async () => {
    renderAt("/content/announcements/new");
    const panel = open("Start Date & Time");
    fireEvent.focus(hourBox(panel));
    fireEvent.change(hourBox(panel), { target: { value: "7" } });
    expect(within(panel).getByRole("option", { name: "7 o'clock" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.change(minuteBox(panel), { target: { value: "45" } });
    expect(within(panel).getByRole("option", { name: "45 minutes" }).getAttribute("aria-selected")).toBe("true");
    expect(headerTime(panel)).toBe("07:45 AM");
    fireEvent.blur(hourBox(panel));
    expect(hourBox(panel).value).toBe("07");
    fireEvent.keyDown(minuteBox(panel), { key: "ArrowUp" });
    expect(headerTime(panel)).toBe("07:46 AM");
    fireEvent.keyDown(hourBox(panel), { key: "ArrowDown" });
    expect(headerTime(panel)).toBe("06:46 AM");
    // A minute the clock has no mark for still shows in the fields.
    expect(minuteBox(panel).value).toBe("46");

    fireEvent.change(hourBox(panel), { target: { value: "13" } });
    expect(within(panel).getByRole("alert").textContent).toBe("Hour must be 1-12");
    expect((within(panel).getByRole("button", { name: "Apply" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(hourBox(panel), { target: { value: "11" } });
    fireEvent.change(minuteBox(panel), { target: { value: "75" } });
    expect(within(panel).getByRole("alert").textContent).toBe("Minute must be 0-59");
    fireEvent.change(minuteBox(panel), { target: { value: "5" } });
    expect(within(panel).queryByRole("alert")).toBeNull();
    expect(headerTime(panel)).toBe("11:05 AM");
  });

  it("Apply writes the date and time; saved in UTC", async () => {
    renderAt("/content/announcements/new");
    fireEvent.change(screen.getByPlaceholderText("e.g., New Year Special Offer 2027"), { target: { value: "Picker test" } });
    const panel = open("Start Date & Time");
    fireEvent.click(within(panel).getByRole("button", { name: "Next month" }));
    fireEvent.click(within(panel).getByRole("gridcell", { name: "Friday, 1 January 2027" }));
    clockPick(panel, "9 o'clock");
    clockPick(panel, "30 minutes");
    fireEvent.click(within(panel).getByRole("radio", { name: "PM" }));
    // Nothing reaches the field before Apply.
    expect(field("Start Date & Time").textContent).toContain("Select date");
    apply(panel);
    expect(screen.queryByRole("dialog", { name: "Start Date & Time picker" })).toBeNull();
    expect(field("Start Date & Time").textContent).toContain("Fri, 01 Jan 2027");
    expect(field("Start Date & Time").textContent).toContain("09:30 PM");
    fireEvent.click(screen.getByRole("button", { name: "Save as Draft" }));
    // 9:30 PM IST is 4:00 PM UTC.
    await waitFor(async () => expect(allMemoryAnnouncements().find((a) => a.name === "Picker test")?.startsAt).toBe("2027-01-01T16:00:00.000Z"));
  });

  it("Cancel, Escape and clicking outside keep the field as it was", async () => {
    renderAt("/content/announcements/new");
    fireEvent.click(screen.getByRole("button", { name: "Fill with sample" }));
    let panel = open("End Date & Time");
    fireEvent.click(within(panel).getByRole("gridcell", { name: "Sunday, 10 January 2027" }));
    clockPick(panel, "3 o'clock");
    fireEvent.click(within(panel).getByRole("button", { name: "Cancel" }));
    expect(field("End Date & Time").textContent).toContain("Thu, 07 Jan 2027");
    expect(field("End Date & Time").textContent).toContain("11:59 PM");
    // Reopening starts from the saved value, not the cancelled draft.
    panel = open("End Date & Time");
    expect(headerTime(panel)).toBe("11:59 PM");
    fireEvent.click(within(panel).getByRole("gridcell", { name: "Sunday, 10 January 2027" }));
    fireEvent.mouseDown(document.body);
    expect(field("End Date & Time").textContent).toContain("Thu, 07 Jan 2027");
    panel = open("End Date & Time");
    fireEvent.click(within(panel).getByRole("gridcell", { name: "Sunday, 10 January 2027" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(field("End Date & Time").textContent).toContain("Thu, 07 Jan 2027");
    // Clear empties the field.
    panel = open("End Date & Time");
    fireEvent.click(within(panel).getByRole("button", { name: "Clear" }));
    expect(field("End Date & Time").textContent).toContain("Select date");
  });

  it("the end cannot be on a day before the start, and must be after it", async () => {
    renderAt("/content/announcements/new");
    fireEvent.click(screen.getByRole("button", { name: "Fill with sample" }));
    // Sample: 01 Jan 2027 12:00 AM to 07 Jan 2027 11:59 PM IST.
    const end = open("End Date & Time");
    expect(within(end).getByText("January 2027")).toBeTruthy();
    expect((within(end).getByRole("gridcell", { name: "Thursday, 31 December 2026" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(end).getByRole("gridcell", { name: "Friday, 1 January 2027" }));
    fireEvent.change(hourBox(end), { target: { value: "12" } });
    fireEvent.change(minuteBox(end), { target: { value: "00" } });
    fireEvent.click(within(end).getByRole("radio", { name: "AM" }));
    apply(end);
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText("End must be after the start")).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Publish announcement?" })).toBeNull();
  });

  it("edit: loads the saved schedule in its zone and saves it unchanged", async () => {
    const router = renderAt("/content/announcements/ann_update_dec/edit");
    await screen.findByDisplayValue("GoGetFit Just Got Better!");
    expect(field("Start Date & Time").textContent).toContain("Tue, 15 Dec 2026");
    expect(field("Start Date & Time").textContent).toContain("12:00 AM");
    expect(field("End Date & Time").textContent).toContain("Fri, 15 Jan 2027");
    expect(field("End Date & Time").textContent).toContain("11:59 PM");
    const end = open("End Date & Time");
    expect(within(end).getByRole("gridcell", { name: "Friday, 15 January 2027" }).getAttribute("aria-selected")).toBe("true");
    expect(headerTime(end)).toBe("11:59 PM");
    expect([hourBox(end).value, minuteBox(end).value]).toEqual(["11", "59"]);
    apply(end);
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "Publish announcement?" })).getByRole("button", { name: "Confirm Publish" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/content/announcements"));
    const saved = allMemoryAnnouncements().find((a) => a.id === "ann_update_dec")!;
    expect([saved.startsAt, saved.endsAt]).toEqual(["2026-12-14T18:30:00.000Z", "2027-01-15T18:29:00.000Z"]);
  });
});

describe("New Feature: Dismiss Popup primary action", () => {
  const labels = (opts: { label: string }[]) => opts.map((o) => o.label);
  const primary = () => screen.getByRole("combobox", { name: "Primary Button Action" }) as HTMLSelectElement;

  it("is offered, labelled Dismiss Popup, and needs no destination or URL", () => {
    expect(validateAnnouncement(valid({ type: "feature", primaryAction: { type: "dismiss", target: "" } }), "publish", NOW)).toEqual({});
    expect(validateAnnouncement(valid({ type: "feature", primaryAction: { type: "website", target: "https://x.com" } }), "draft", NOW).primaryAction).toMatch(/Open Website is not available/);
    // Maintenance keeps its own wording for the same action.
    expect(labels(primaryActionOptions("maintenance"))).toEqual(["Dismiss / Acknowledge"]);
  });

  it("switching to it clears the destination, and it saves as a plain dismiss", async () => {
    renderAt("/content/announcements/new");
    fireEvent.change(screen.getByPlaceholderText("e.g., New Year Special Offer 2027"), { target: { value: "Dismiss test" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Announcement Type" }), { target: { value: "feature" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Primary destination screen" }), { target: { value: "results" } });
    fireEvent.change(primary(), { target: { value: "dismiss" } });
    expect(screen.queryByRole("combobox", { name: "Primary destination screen" })).toBeNull();
    expect(screen.queryByLabelText("Primary Website URL")).toBeNull();
    // Back to an app screen: the old destination does not come back.
    fireEvent.change(primary(), { target: { value: "appScreen" } });
    expect((screen.getByRole("combobox", { name: "Primary destination screen" }) as HTMLSelectElement).value).toBe("");
    fireEvent.change(primary(), { target: { value: "dismiss" } });
    fireEvent.click(screen.getByRole("button", { name: "Save as Draft" }));
    await waitFor(async () => expect(allMemoryAnnouncements().find((a) => a.name === "Dismiss test")?.primaryAction).toEqual({ type: "dismiss", target: "" }));
  });

  it("edit: a saved Dismiss Popup loads selected", async () => {
    renderAt("/content/announcements/new");
    fireEvent.change(screen.getByPlaceholderText("e.g., New Year Special Offer 2027"), { target: { value: "Reopen test" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Announcement Type" }), { target: { value: "feature" } });
    fireEvent.change(primary(), { target: { value: "dismiss" } });
    fireEvent.click(screen.getByRole("button", { name: "Save as Draft" }));
    let id = "";
    await waitFor(async () => { id = allMemoryAnnouncements().find((a) => a.name === "Reopen test")?.id ?? ""; expect(id).not.toBe(""); });
    cleanup();
    renderAt(`/content/announcements/${id}/edit`);
    await screen.findByDisplayValue("Reopen test");
    expect(primary().value).toBe("dismiss");
    expect(primary().selectedOptions[0].textContent).toBe("Dismiss Popup");
  });
});

describe("analytics page", () => {
  it("opens from the row menu and shows the reach figures", async () => {
    const router = renderAt("/content/announcements");
    await screen.findByText("GoGetFit App Update December");
    fireEvent.click(screen.getByRole("button", { name: "Actions for GoGetFit App Update December" }));
    fireEvent.click(screen.getByRole("button", { name: "Analytics" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/content/announcements/ann_update_dec/analytics"));
    expect(await screen.findByText("Analytics - GoGetFit App Update December")).toBeTruthy();
    const kpi = (label: string) => within(screen.getByTestId(`kpi-${label}`)).getByTestId("kpi-value").textContent;
    const a = allMemoryAnnouncements().find((x) => x.id === "ann_update_dec")!;
    expect(kpi("Impressions")).toBe(a.impressions.toLocaleString("en-IN"));
    expect(kpi("Unique Users Reached")).toBe(a.seen.toLocaleString("en-IN"));
    expect(screen.getByRole("table")).toBeTruthy();
  });

  it("a date range must run forwards; an unknown id shows not found", async () => {
    renderAt("/content/announcements/ann_update_dec/analytics");
    await screen.findByText("Analytics - GoGetFit App Update December");
    fireEvent.change(screen.getByLabelText("From date"), { target: { value: "2026-12-20" } });
    fireEvent.change(screen.getByLabelText("To date"), { target: { value: "2026-12-10" } });
    expect(screen.getByRole("alert").textContent).toMatch(/From must be on or before To/);
    cleanup();
    renderAt("/content/announcements/missing/analytics");
    expect(await screen.findByText("Announcement not found")).toBeTruthy();
  });
});


describe("schedule mode: each member's local time", () => {
  const WINDOW = { startDay: "2026-12-28", endDay: "2026-12-30", startTime: "17:00", endTime: "18:00" };

  it("new announcements default to IST whatever the browser zone; the picker can still change it", async () => {
    expect(adminTimezone()).toBe("Asia/Kolkata");
    expect(emptyForm().timezone).toBe("Asia/Kolkata");
    expect(emptyForm().scheduleMode).toBe("absolute");
    renderAt("/content/announcements/new");
    const zone = screen.getByRole("combobox", { name: "Timezone" }) as HTMLSelectElement;
    expect(zone.value).toBe("Asia/Kolkata");
    fireEvent.change(zone, { target: { value: "America/New_York" } });
    expect(zone.value).toBe("America/New_York");
    fireEvent.click(screen.getByRole("button", { name: "Use Admin Timezone" }));
    expect(zone.value).toBe("Asia/Kolkata");
  });

  it("the envelope matches the server: opens at UTC+14, closes at UTC-12", () => {
    expect(localWindowEnvelope(WINDOW)).toEqual({ startsAt: "2026-12-28T03:00:00.000Z", endsAt: "2026-12-31T06:00:00.000Z" });
    expect(formatLocalWindow(WINDOW)).toBe("05:00 PM – 06:00 PM daily, 28/12/2026 – 30/12/2026");
    expect(formatLocalWindow({ ...WINDOW, endDay: WINDOW.startDay })).toBe("05:00 PM – 06:00 PM on 28/12/2026");
  });

  it("form model: the window is saved with its envelope; absolute keeps no window; round trip", () => {
    const f = { ...emptyForm(), scheduleMode: "localTime" as const, localWindow: { ...WINDOW }, startLocal: "2027-01-01T00:00" };
    const input = toInput(f);
    expect(input.scheduleMode).toBe("localTime");
    expect(input.localWindow).toEqual(WINDOW);
    expect([input.startsAt, input.endsAt]).toEqual(["2026-12-28T03:00:00.000Z", "2026-12-31T06:00:00.000Z"]);
    const back = toForm(input);
    expect(back.localWindow).toEqual(WINDOW);
    expect(back.startLocal).toBe("");
    const abs = toInput({ ...f, scheduleMode: "absolute" });
    expect(abs.localWindow).toBeNull();
    expect(abs.startsAt).toBe("2026-12-31T18:30:00.000Z");
    expect(toInput({ ...emptyForm(), scheduleMode: "localTime" }).localWindow).toBeNull();
  });

  it("validation: same-day windows only, whole windows, a range that runs forwards, not already ended", () => {
    const local = (localWindow: typeof WINDOW) => valid({ scheduleMode: "localTime", localWindow, startsAt: null, endsAt: null });
    expect(validateAnnouncement(local(WINDOW), "publish")).toEqual({});
    expect(validateAnnouncement(local({ ...WINDOW, endTime: "17:00" }), "draft").windowTimes).toMatch(/end time must be after the start time/);
    expect(validateAnnouncement(local({ ...WINDOW, startTime: "23:00", endTime: "01:00" }), "draft").windowTimes).toMatch(/cannot cross midnight/);
    expect(validateAnnouncement(local({ ...WINDOW, endDay: "2026-12-27" }), "draft").windowDays).toMatch(/last day cannot be before/);
    expect(validateAnnouncement(local({ ...WINDOW, endTime: "" }), "draft").windowTimes).toMatch(/or clear the window/);
    expect(validateAnnouncement(valid({ scheduleMode: "localTime", localWindow: null }), "publish").windowDays).toBe("Choose the first and last day");
    expect(validateAnnouncement(valid({ scheduleMode: "localTime", localWindow: null }), "draft")).toEqual({});
    // 22-23 Dec ended everywhere by 24 Dec 06:00 UTC (NOW is 24 Dec 06:00 UTC).
    expect(validateAnnouncement(local({ ...WINDOW, startDay: "2026-12-22", endDay: "2026-12-23" }), "publish").windowDays).toMatch(/already ended everywhere/);
    // No absolute start / end is asked for.
    expect(validateAnnouncement(local(WINDOW), "publish").startsAt).toBeUndefined();
  });

  it("create: choose local time, set the window, publish; list, view and date filter show it", async () => {
    const router = renderAt("/content/announcements/new");
    fireEvent.click(screen.getByRole("button", { name: "Fill with sample" }));
    fireEvent.change(screen.getByPlaceholderText("e.g., New Year Special Offer 2027"), { target: { value: "Evening nudge" } });
    fireEvent.click(screen.getByRole("radio", { name: /Each member's local time/ }));
    expect(screen.queryByRole("button", { name: "Start Date & Time" })).toBeNull();
    fireEvent.change(screen.getByLabelText("First day"), { target: { value: WINDOW.startDay } });
    fireEvent.change(screen.getByLabelText("Last day"), { target: { value: WINDOW.endDay } });
    fireEvent.change(screen.getByLabelText("Start time"), { target: { value: "18:00" } });
    fireEvent.change(screen.getByLabelText("End time"), { target: { value: "17:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText(/windows cannot cross midnight/)).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Publish announcement?" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Start time"), { target: { value: "17:00" } });
    fireEvent.change(screen.getByLabelText("End time"), { target: { value: "18:00" } });
    expect(screen.getByTestId("local-window-summary").textContent).toContain("05:00 PM – 06:00 PM daily, 28/12/2026 – 30/12/2026");

    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    const dialog = await screen.findByRole("dialog", { name: "Publish announcement?" });
    expect(dialog.textContent).toContain("05:00 PM – 06:00 PM daily, 28/12/2026 – 30/12/2026 (each member's local time)");
    expect(dialog.textContent).toContain("showing somewhere in the world");
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm Publish" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/content/announcements"));

    const saved = allMemoryAnnouncements().find((a) => a.name === "Evening nudge")!;
    expect([saved.scheduleMode, saved.localWindow]).toEqual(["localTime", WINDOW]);
    expect([saved.startsAt, saved.endsAt]).toEqual(["2026-12-28T03:00:00.000Z", "2026-12-31T06:00:00.000Z"]);
    expect(saved.status).toBe("scheduled");

    const row = (await screen.findByText("Evening nudge")).closest("tr")!;
    expect(row.textContent).toContain("28/12/2026 – 30/12/2026");
    expect(row.textContent).toContain("05:00 PM – 06:00 PM member's local time");

    fireEvent.click(within(row).getByRole("button", { name: "Actions for Evening nudge" }));
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    expect((await screen.findByRole("dialog")).textContent).toContain("05:00 PM – 06:00 PM daily, 28/12/2026 – 30/12/2026 (each member's local time)");
    fireEvent.keyDown(document, { key: "Escape" });

    // The date filter reads the window's own days.
    fireEvent.change(screen.getByLabelText("Showing on date"), { target: { value: "2026-12-31" } });
    await waitFor(() => expect(screen.queryByText("Evening nudge")).toBeNull());
    fireEvent.change(screen.getByLabelText("Showing on date"), { target: { value: "2026-12-30" } });
    expect(await screen.findByText("Evening nudge")).toBeTruthy();
  });

  it("edit: a saved local window loads selected and saves unchanged", async () => {
    const created = await createLocal();
    const router = renderAt(`/content/announcements/${created.id}/edit`);
    await screen.findByDisplayValue("Local saved");
    expect(screen.getByRole("radio", { name: /Each member's local time/ }).getAttribute("aria-checked")).toBe("true");
    expect((screen.getByLabelText("First day") as HTMLInputElement).value).toBe(WINDOW.startDay);
    expect((screen.getByLabelText("End time") as HTMLInputElement).value).toBe(WINDOW.endTime);
    fireEvent.click(screen.getByRole("button", { name: "Save as Draft" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/content/announcements"));
    const saved = allMemoryAnnouncements().find((a) => a.id === created.id)!;
    expect(saved.localWindow).toEqual(WINDOW);
  });

  const createLocal = async () => {
    const api = await import("../../mock/announcements/memoryApi");
    return api.createAnnouncement(valid({ name: "Local saved", scheduleMode: "localTime", localWindow: WINDOW, ...localWindowEnvelope(WINDOW) }), "draft");
  };
});
