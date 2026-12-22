import { useId } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART_AXIS_TEXT, CHART_GRID, tooltipLabelStyle, tooltipStyle } from "../../components/charts/chartTheme";
import { formatCompactNumber } from "../../utils/format";
import { fmtNumber } from "../shareAnalytics/analytics";
import type { ActiveMetric, ActiveUsersPoint } from "../../types/appAnalytics";
import { longDate, shortDate, yTicks } from "./chartFormat";

const ORANGE = "#ff6a00";
const WINDOW_NOTE: Record<ActiveMetric, string> = {
  dau: "Today",
  wau: "7-day window ending this date",
  mau: "30-day window ending this date",
};

/**
 * Active Users Trend. DAU is one point (today), drawn as a single dot. WAU and
 * MAU are rolling distinct-user counts, one per day, drawn as a smooth orange
 * line over a faint orange fill. The x axis drops labels rather than
 * crowding them on narrow screens.
 */
export function ActiveUsersChart({ metric, points, height = 300 }: { metric: ActiveMetric; points: ActiveUsersPoint[]; height?: number }) {
  const gradient = `active-${useId().replace(/:/g, "")}`;
  const single = points.length === 1;
  const data = points.map((p) => ({ date: p.date, label: shortDate(p.date), value: p.activeUsers }));
  const ticks = yTicks(Math.max(...points.map((p) => p.activeUsers), 0));

  return (
    <div data-testid="active-users-chart" data-points={points.length} data-metric={metric} style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 16, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={ORANGE} stopOpacity={0.26} />
              <stop offset="100%" stopColor={ORANGE} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={CHART_GRID} vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: CHART_AXIS_TEXT, fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: CHART_GRID }}
            interval="preserveStartEnd"
            minTickGap={28}
            padding={single ? { left: 40, right: 40 } : { left: 8, right: 8 }}
          />
          <YAxis
            tick={{ fill: CHART_AXIS_TEXT, fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={44}
            allowDecimals={false}
            domain={[0, ticks[ticks.length - 1]]}
            ticks={ticks}
            tickFormatter={(v: number) => formatCompactNumber(v)}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            labelStyle={tooltipLabelStyle}
            cursor={{ stroke: CHART_GRID }}
            labelFormatter={(_: unknown, payload) => {
              const date = (payload?.[0]?.payload as { date?: string } | undefined)?.date;
              return date ? `${longDate(date)} · ${WINDOW_NOTE[metric]}` : "";
            }}
            itemStyle={{ color: "#fff", fontWeight: 600 }}
            separator=""
            formatter={(v: unknown) => [`${fmtNumber(Number(v))} active users`, ""]}
          />
          <Area
            type="monotone"
            dataKey="value"
            name="Active users"
            stroke={single ? "none" : ORANGE}
            strokeWidth={2.25}
            fill={single ? "none" : `url(#${gradient})`}
            dot={single ? { r: 6, fill: ORANGE, stroke: "#000", strokeWidth: 2 } : false}
            activeDot={{ r: single ? 7 : 5, fill: ORANGE, stroke: "#000", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
