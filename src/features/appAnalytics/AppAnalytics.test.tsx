import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AppAnalyticsPage } from "./AppAnalyticsPage";
import { longDate, shortDate, yTicks } from "./chartFormat";
import { getAppAnalytics } from "../../api/appAnalytics";
import { apiRequest } from "../../api/client";
import { addDays, businessToday } from "../ambassadorAnalytics/analytics";
import type { ActiveUsersPoint, AppAnalytics } from "../../types/appAnalytics";

vi.mock("../../api/appAnalytics", () => ({ getAppAnalytics: vi.fn() }));
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  apiRequest: vi.fn(),
}));
const api = vi.mocked(getAppAnalytics);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const TODAY = "2026-12-23";
const series = (size: number, at: (i: number) => number): ActiveUsersPoint[] =>
  Array.from({ length: size }, (_, i) => ({ date: addDays(TODAY, i - (size - 1)), activeUsers: at(i) }));

/** A response shaped as GET /admin/app-analytics returns it (see the backend's app-analytics integration test). */
const RESPONSE: AppAnalytics = {
  timezone: "Asia/Kolkata",
  today: TODAY,
  dau: 412,
  wau: 1873,
  mau: 5240,
  registeredUsers: 25131,
  platform: { android: 3920, ios: 1402 },
  series: {
    dau: [{ date: TODAY, activeUsers: 412 }],
    wau: series(7, (i) => (i === 6 ? 1873 : 1700 + i * 25)),
    mau: series(30, (i) => (i === 29 ? 5240 : 4800 + i * 15)),
  },
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <AppAnalyticsPage />
    </MemoryRouter>,
  );
const chart = () => screen.findByTestId("active-users-chart");
const kpi = (label: string) => within(screen.getByTestId(`kpi-${label}`)).getByTestId("kpi-value").textContent;
const pick = (name: "DAU" | "WAU" | "MAU") => fireEvent.click(within(screen.getByRole("radiogroup", { name: "Active users metric" })).getByRole("radio", { name }));

describe("App Analytics API", () => {
  it("reads GET /admin/app-analytics through the portal's authenticated client", async () => {
    const { getAppAnalytics: real } = await vi.importActual<typeof import("../../api/appAnalytics")>("../../api/appAnalytics");
    vi.mocked(apiRequest).mockResolvedValueOnce(RESPONSE);
    expect(await real()).toBe(RESPONSE);
    expect(apiRequest).toHaveBeenCalledWith("/admin/app-analytics");
  });
});

describe("App Analytics page", () => {
  it("loads once from the API and shows its figures - with no sample-data badge", async () => {
    api.mockResolvedValue(RESPONSE);
    renderPage();
    expect(screen.getByLabelText("Loading active users")).toBeTruthy();
    expect(screen.getByLabelText("Loading active users trend")).toBeTruthy();
    await screen.findByTestId("kpi-Daily Active Users");
    expect(kpi("Daily Active Users")).toBe("412");
    expect(kpi("Weekly Active Users")).toBe("1,873");
    expect(kpi("Monthly Active Users")).toBe("5,240");
    expect(kpi("Total Registered Users")).toBe("25,131");
    expect(screen.queryByText("Sample data")).toBeNull();
    expect(document.body.textContent).not.toMatch(/sample/i);
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("the KPI cards equal the last point of each series", async () => {
    api.mockResolvedValue(RESPONSE);
    renderPage();
    await chart();
    for (const [label, metric] of [
      ["Daily Active Users", "dau"],
      ["Weekly Active Users", "wau"],
      ["Monthly Active Users", "mau"],
    ] as const) {
      expect(kpi(label)).toBe(RESPONSE.series[metric].at(-1)!.activeUsers.toLocaleString("en-IN"));
    }
  });

  it("MAU by default with 30 points; DAU 1, WAU 7 - switched without another request", async () => {
    api.mockResolvedValue(RESPONSE);
    renderPage();
    expect((await chart()).getAttribute("data-points")).toBe("30");
    expect(screen.getByTestId("active-users-chart").getAttribute("data-metric")).toBe("mau");

    pick("DAU");
    await waitFor(() => expect(screen.getByTestId("active-users-chart").getAttribute("data-metric")).toBe("dau"));
    expect(screen.getByTestId("active-users-chart").getAttribute("data-points")).toBe("1");

    pick("WAU");
    await waitFor(() => expect(screen.getByTestId("active-users-chart").getAttribute("data-metric")).toBe("wau"));
    expect(screen.getByTestId("active-users-chart").getAttribute("data-points")).toBe("7");
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("the donut shows the real MAU and the API's Android / iOS counts", async () => {
    api.mockResolvedValue(RESPONSE);
    renderPage();
    await chart();
    expect(screen.getByText("Android").parentElement!.textContent).toContain("3,920");
    expect(screen.getByText("iOS").parentElement!.textContent).toContain("1,402");
    expect(screen.getAllByText("MAU").some((el) => el.previousElementSibling?.textContent === "5,240")).toBe(true);
  });

  it("no activity yet: zeros and an empty chart, never invented figures", async () => {
    api.mockResolvedValue({
      ...RESPONSE,
      dau: 0,
      wau: 0,
      mau: 0,
      platform: { android: 0, ios: 0 },
      series: { dau: series(1, () => 0), wau: series(7, () => 0), mau: series(30, () => 0) },
    });
    renderPage();
    expect(await screen.findByText("No activity yet")).toBeTruthy();
    expect(screen.queryByTestId("active-users-chart")).toBeNull();
    expect(kpi("Monthly Active Users")).toBe("0");
    expect(kpi("Total Registered Users")).toBe("25,131");
    expect(screen.getByText("No platform activity recorded in the last 30 days.")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/share activity|0% \/ 0%/);
  });

  it("a failed load shows the error with Retry - no figures at all - and Retry asks again", async () => {
    api.mockRejectedValueOnce(new Error("Network down")).mockResolvedValueOnce(RESPONSE);
    renderPage();
    expect((await screen.findAllByText("Network down")).length).toBeGreaterThan(0);
    expect(screen.queryByTestId("kpi-Monthly Active Users")).toBeNull();
    expect(screen.queryByTestId("active-users-chart")).toBeNull();
    expect(document.body.textContent).not.toMatch(/5,240|sample/i);
    expect(screen.getByText("Platform split unavailable.")).toBeTruthy();
    expect(screen.queryByLabelText("Loading active users")).toBeNull();

    fireEvent.click(screen.getAllByRole("button", { name: "Retry" })[0]);
    expect((await chart()).getAttribute("data-points")).toBe("30");
    expect(kpi("Monthly Active Users")).toBe("5,240");
    expect(api).toHaveBeenCalledTimes(2);
  });
});

describe("chart scale", () => {
  it("uses four round steps above the highest point", () => {
    expect(yTicks(6419)).toEqual([0, 2000, 4000, 6000, 8000]);
    expect(yTicks(3425)).toEqual([0, 1000, 2000, 3000, 4000]);
    expect(yTicks(1153)).toEqual([0, 400, 800, 1200, 1600]);
    expect(yTicks(0)).toEqual([0, 1, 2, 3, 4]);
  });
});

describe("IST dates", () => {
  it("today is the IST business day, and labels never shift with the browser's timezone", () => {
    expect(businessToday(new Date("2026-12-22T19:00:00Z"))).toBe("2026-12-23");
    expect(businessToday(new Date("2026-12-22T18:00:00Z"))).toBe("2026-12-22");
    expect(shortDate("2026-12-23")).toBe("Dec 23");
    expect(longDate("2026-12-23")).toBe("Wed, 23 Dec 2026");
  });
});
