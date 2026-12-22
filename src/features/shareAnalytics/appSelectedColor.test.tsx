import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Percent, Share2 } from "lucide-react";
import { KpiCard } from "./components";
import { APP_SELECTED_COLOR, CONTENT_TYPE_COLOR, DESTINATION_COLOR, FUNNEL_COLOR, OTHERS_COLOR, PLATFORM_COLOR, USER_TYPE_COLOR } from "./palette";
import styles from "./ShareAnalytics.module.css";

afterEach(cleanup);

/** App Selected is the primary KPI: its green is its own. */
describe("App Selected colour", () => {
  it("is the App Selected funnel series, and no other series is green", () => {
    expect(FUNNEL_COLOR.shared).toBe(APP_SELECTED_COLOR);
    const others = [
      FUNNEL_COLOR.clicks,
      FUNNEL_COLOR.opened,
      FUNNEL_COLOR.cancelled,
      OTHERS_COLOR,
      ...Object.values(CONTENT_TYPE_COLOR),
      ...Object.values(DESTINATION_COLOR),
      ...Object.values(PLATFORM_COLOR),
      ...Object.values(USER_TYPE_COLOR),
    ].map((c) => c.toLowerCase());
    // The greens the palette used before App Selected took green.
    for (const green of [APP_SELECTED_COLOR, "#4cc38a", "#199e70", "#008300"]) expect(others).not.toContain(green.toLowerCase());
  });

  it("marks only the primary KPI card", () => {
    render(
      <>
        <KpiCard icon={<Share2 />} label="App Selected" primary value="12" info="" />
        <KpiCard icon={<Percent />} label="Cancelled" value="3" info="" />
      </>,
    );
    expect(screen.getByTestId("kpi-App Selected").className).toContain(styles.kpiPrimary);
    expect(screen.getByTestId("kpi-Cancelled").className).not.toContain(styles.kpiPrimary);
  });
});
