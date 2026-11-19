import { createElement } from "react";

/**
 * One accent leads, the rest sit in neutral steps. The first series of any chart
 * is the one that matters and carries the brand orange. Hues after the four
 * neutrals are only reached by charts that must tell many series apart.
 */
export const CHART_SERIES = [
  "#ff6a00",
  "#b8b0a4",
  "#6f6a62",
  "#3d3a36",
  "#7aa7e0",
  "#4cc38a",
  "#e5a83b",
  "#e5484d",
];

export const CHART_GRID = "rgba(255, 255, 255, 0.08)";
export const CHART_AXIS_TEXT = "#8f897e";

export const tooltipStyle = {
  background: "#1c1c1c",
  border: "1px solid rgba(255, 255, 255, 0.1)",
  borderRadius: 8,
  color: "#fff",
  fontSize: 12,
  padding: "8px 12px",
  boxShadow: "0 16px 48px rgba(0,0,0,0.5)",
  fontVariantNumeric: "tabular-nums",
};

/** Legend labels read in secondary text; only the marker carries the series color. */
export const legendFormatter = (value: string) => createElement("span", { style: { color: "#b8b0a4" } }, value);

export const tooltipLabelStyle = { color: "#b8b0a4", marginBottom: 4 };
