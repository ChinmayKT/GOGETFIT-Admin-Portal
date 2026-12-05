import {
  BarChart as RBarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { CHART_SERIES, CHART_GRID, CHART_AXIS_TEXT, tooltipStyle, tooltipLabelStyle, legendFormatter } from "./chartTheme";
import { formatCompactNumber } from "../../utils/format";

interface Series {
  key: string;
  label: string;
}

interface BarChartProps {
  data: Record<string, string | number>[];
  xKey: string;
  series: Series[];
  height?: number;
  /** Formats values in the tooltip (e.g. full currency). Defaults to the raw number. */
  formatValue?: (value: number) => string;
  /** Formats Y-axis ticks. Defaults to compact numbers. */
  formatAxisValue?: (value: number) => string;
}

export function BarChart({ data, xKey, series, height = 280, formatValue, formatAxisValue }: BarChartProps) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <RBarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -12 }} barGap={4}>
        <CartesianGrid stroke={CHART_GRID} vertical={false} />
        <XAxis dataKey={xKey} stroke={CHART_AXIS_TEXT} tick={{ fontSize: 11, fill: CHART_AXIS_TEXT }} axisLine={false} tickLine={false} />
        <YAxis
          stroke={CHART_AXIS_TEXT}
          tick={{ fontSize: 11, fill: CHART_AXIS_TEXT }}
          axisLine={false}
          tickLine={false}
          width={48}
          tickFormatter={(v: number) => (formatAxisValue ? formatAxisValue(v) : formatCompactNumber(v))}
        />
        <Tooltip
          contentStyle={tooltipStyle}
          labelStyle={tooltipLabelStyle}
          cursor={{ fill: "rgba(255,255,255,0.04)" }}
          {...(formatValue ? { formatter: (value: unknown) => formatValue(Number(value)) } : {})}
        />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12, color: CHART_AXIS_TEXT }} iconType="circle" iconSize={8} formatter={legendFormatter} />}
        {series.map((s, i) => (
          <Bar key={s.key} dataKey={s.key} name={s.label} fill={CHART_SERIES[i % CHART_SERIES.length]} radius={[4, 4, 0, 0]} maxBarSize={28} />
        ))}
      </RBarChart>
    </ResponsiveContainer>
  );
}
