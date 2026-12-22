/**
 * Building blocks of the Share Analytics screens: KPI cards, panels, the
 * trend and donut charts, insight lists and table helpers. Charts use the
 * portal's chart theme (components/charts/chartTheme.ts).
 */
import { useId, useState, type ReactNode } from "react";
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, LabelList, Legend, Line, Pie, PieChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight, Check, Info, TrendingDown, TrendingUp } from "lucide-react";
import { GlassCard } from "../../components/ui/GlassCard";
import { EmptyState } from "../../components/feedback/EmptyState";
import { CHART_AXIS_TEXT, CHART_GRID, legendFormatter, tooltipLabelStyle, tooltipStyle } from "../../components/charts/chartTheme";
import { formatCompactNumber } from "../../utils/format";
import { cn } from "../../utils/cn";
import { fmtDelta, fmtNumber, fmtPct, type Delta } from "./analytics";
import styles from "./ShareAnalytics.module.css";

// ---------------------------------------------------------------------------
// Info tooltip
// ---------------------------------------------------------------------------

export function InfoTip({ text, label }: { text: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      className={styles.info}
      aria-label={`About ${label}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <Info size={13} />
      {open && (
        <span role="tooltip" className={styles.infoBubble}>
          {text}
        </span>
      )}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Delta pill and KPI card
// ---------------------------------------------------------------------------

/** [inverse]: a rise is bad (e.g. cancellations). */
export function DeltaPill({ delta, inverse }: { delta: Delta; inverse?: boolean }) {
  if (delta.value === null) return <span className={cn(styles.delta, styles.deltaFlat)}>—</span>;
  const up = delta.value > 0.05;
  const down = delta.value < -0.05;
  const good = inverse ? down : up;
  const bad = inverse ? up : down;
  const Icon = delta.value >= 0 ? TrendingUp : TrendingDown;
  return (
    <span className={cn(styles.delta, good ? styles.deltaUp : bad ? styles.deltaDown : styles.deltaFlat)}>
      <Icon size={11} aria-hidden="true" />
      {fmtDelta(delta)}
    </span>
  );
}

interface KpiCardProps {
  icon: ReactNode;
  label: string;
  value: string;
  info: string;
  delta?: Delta;
  inverse?: boolean;
  /** Text after the delta (e.g. "vs previous 30 days" or "55.4% of total"). */
  foot?: string;
  /** A word or name rather than a number. */
  textValue?: boolean;
  /** App Selected, the primary KPI: value and icon in its green. */
  primary?: boolean;
  className?: string;
}

export function KpiCard({ icon, label, value, info, delta, inverse, foot, textValue, primary, className }: KpiCardProps) {
  return (
    <GlassCard padding="sm" className={cn(styles.kpi, primary && styles.kpiPrimary, className)} data-testid={`kpi-${label}`}>
      <span className={styles.kpiIcon} aria-hidden="true">
        {icon}
      </span>
      <div className={styles.kpiText}>
        <span className={styles.kpiLabel}>
          {label}
          <InfoTip text={info} label={label} />
        </span>
        <span className={cn(styles.kpiValue, textValue && styles.kpiValueText)} data-testid="kpi-value">
          {value}
        </span>
        {(delta || foot) && (
          <span className={styles.kpiFoot}>
            {delta && <DeltaPill delta={delta} inverse={inverse} />}
            {foot}
          </span>
        )}
      </div>
    </GlassCard>
  );
}

export function KpiRow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn(styles.kpis, className)}>{children}</div>;
}

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------

interface PanelProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  padding?: "sm" | "md";
}

export function Panel({ title, subtitle, action, footer, children, className, padding = "md" }: PanelProps) {
  const id = useId();
  return (
    <GlassCard padding={padding} className={cn(styles.panel, className)} role="region" aria-labelledby={id}>
      <div className={styles.panelHead}>
        <div>
          <h3 id={id} className={styles.panelTitle}>
            {title}
          </h3>
          {subtitle && <p className={styles.panelSub}>{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className={styles.panelBody}>{children}</div>
      {footer && <div className={styles.panelFoot}>{footer}</div>}
    </GlassCard>
  );
}

export function ViewAll({ onClick, label = "View All" }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" className={styles.linkButton} onClick={onClick}>
      {label} <ArrowRight size={14} />
    </button>
  );
}

export function EmptyPanel({ text = "No share activity matches these filters." }: { text?: string }) {
  return (
    <div className={styles.emptyPanel}>
      <EmptyState title="No data" description={text} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Trend chart (area for the lead series, lines for the rest)
// ---------------------------------------------------------------------------

export interface TrendSeries {
  key: string;
  label: string;
  color: string;
  /** Filled area under the line. */
  area?: boolean;
  dashed?: boolean;
}

interface TrendChartProps {
  data: Record<string, string | number>[];
  series: TrendSeries[];
  height?: number;
  xKey?: string;
  formatValue?: (v: number) => string;
  /** Y axis in percent (e.g. growth). */
  percentAxis?: boolean;
  /** Point labels on the first series. */
  pointLabels?: boolean;
}

export function TrendChart({ data, series, height = 240, xKey = "label", formatValue = fmtNumber, percentAxis, pointLabels }: TrendChartProps) {
  const gid = useId().replace(/:/g, "");
  if (data.length === 0) return <EmptyPanel />;
  const last = data.length - 1;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: pointLabels ? 22 : 8, right: 12, bottom: 0, left: -8 }}>
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`${gid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity={0.32} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid stroke={CHART_GRID} vertical={false} />
        <XAxis dataKey={xKey} stroke={CHART_AXIS_TEXT} tick={{ fontSize: 11, fill: CHART_AXIS_TEXT }} axisLine={false} tickLine={false} minTickGap={18} padding={pointLabels ? { left: 28, right: 28 } : undefined} />
        <YAxis
          stroke={CHART_AXIS_TEXT}
          tick={{ fontSize: 11, fill: CHART_AXIS_TEXT }}
          axisLine={false}
          tickLine={false}
          width={48}
          tickFormatter={(v: number) => (percentAxis ? `${v}%` : formatCompactNumber(v))}
        />
        <Tooltip contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} cursor={{ stroke: CHART_GRID }} formatter={(v: unknown) => formatValue(Number(v))} />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} iconType="circle" iconSize={8} formatter={legendFormatter} itemSorter={null} />}
        {series.map((s, i) =>
          s.area ? (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.label}
              stroke={s.color}
              strokeWidth={2.2}
              fill={`url(#${gid}-${s.key})`}
              isAnimationActive={false}
              dot={(p: { cx?: number; cy?: number; index?: number }) =>
                p.index === last ? <circle key={`d${i}`} cx={p.cx} cy={p.cy} r={4} fill={s.color} /> : <g key={`d${i}-${p.index}`} />
              }
            >
              {pointLabels && i === 0 && <LabelList dataKey={s.key} position="top" fill="#ffffff" fontSize={11} formatter={(v: unknown) => (percentAxis ? `${Number(v) > 0 ? "+" : ""}${Number(v).toFixed(1)}%` : fmtNumber(Number(v)))} />}
            </Area>
          ) : (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.label}
              stroke={s.color}
              strokeWidth={s.dashed ? 1.6 : 2}
              strokeDasharray={s.dashed ? "5 4" : undefined}
              isAnimationActive={false}
              dot={(p: { cx?: number; cy?: number; index?: number }) =>
                p.index === last ? <circle key={`d${i}`} cx={p.cx} cy={p.cy} r={3.5} fill={s.color} /> : <g key={`d${i}-${p.index}`} />
              }
            />
          ),
        )}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function ColumnChart({ data, color, height = 240, format = fmtNumber, name = "App selections" }: { data: { label: string; value: number }[]; color: string; height?: number; format?: (v: number) => string; name?: string }) {
  if (data.length === 0) return <EmptyPanel />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 22, right: 8, bottom: 0, left: -8 }}>
        <CartesianGrid stroke={CHART_GRID} vertical={false} />
        <XAxis dataKey="label" stroke={CHART_AXIS_TEXT} tick={{ fontSize: 11, fill: CHART_AXIS_TEXT }} axisLine={false} tickLine={false} />
        <YAxis stroke={CHART_AXIS_TEXT} tick={{ fontSize: 11, fill: CHART_AXIS_TEXT }} axisLine={false} tickLine={false} width={48} tickFormatter={(v: number) => formatCompactNumber(v)} />
        <Tooltip contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} cursor={{ fill: "rgba(255,255,255,0.04)" }} formatter={(v: unknown) => format(Number(v))} />
        <Bar dataKey="value" name={name} fill={color} radius={[4, 4, 0, 0]} maxBarSize={56} isAnimationActive={false}>
          <LabelList dataKey="value" position="top" fill="#ffffff" fontSize={11} formatter={(v: unknown) => format(Number(v))} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Grouped bars, one group per category. */
export function GroupedBars({ data, series, height = 280 }: { data: Record<string, string | number>[]; series: TrendSeries[]; height?: number }) {
  if (data.length === 0) return <EmptyPanel />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }} barGap={3}>
        <CartesianGrid stroke={CHART_GRID} vertical={false} />
        <XAxis dataKey="label" stroke={CHART_AXIS_TEXT} tick={{ fontSize: 11, fill: CHART_AXIS_TEXT }} axisLine={false} tickLine={false} interval={0} />
        <YAxis stroke={CHART_AXIS_TEXT} tick={{ fontSize: 11, fill: CHART_AXIS_TEXT }} axisLine={false} tickLine={false} width={48} tickFormatter={(v: number) => formatCompactNumber(v)} />
        <Tooltip contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} cursor={{ fill: "rgba(255,255,255,0.04)" }} formatter={(v: unknown) => fmtNumber(Number(v))} />
        <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} iconType="circle" iconSize={8} formatter={legendFormatter} itemSorter={null} />
        {series.map((s) => (
          <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[3, 3, 0, 0]} maxBarSize={18} isAnimationActive={false} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

// ---------------------------------------------------------------------------
// Donut with a value legend
// ---------------------------------------------------------------------------

export interface DonutItem {
  key: string;
  label: string;
  value: number;
  color: string;
  icon?: ReactNode;
}

export function DonutWithLegend({ items, centerValue, centerLabel, format = fmtNumber, primary }: { items: DonutItem[]; centerValue: string; centerLabel: string; format?: (v: number) => string; /** The centre total is App Selected: shown in its green. */ primary?: boolean }) {
  const total = items.reduce((s, i) => s + i.value, 0);
  if (total === 0) return <EmptyPanel />;
  return (
    <div className={styles.donutWrap}>
      <div className={styles.donutChart}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={items} dataKey="value" nameKey="label" innerRadius="70%" outerRadius="98%" paddingAngle={1} stroke="none" startAngle={90} endAngle={-270} isAnimationActive={false}>
              {items.map((i) => (
                <Cell key={i.key} fill={i.color} />
              ))}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: "#fff" }} formatter={(v: unknown, name: unknown) => [`${format(Number(v))} (${fmtPct((Number(v) / total) * 100)})`, String(name)]} />
          </PieChart>
        </ResponsiveContainer>
        <div className={styles.donutCenter}>
          <span className={cn(styles.donutValue, primary && styles.appSelected)}>{centerValue}</span>
          <span className={styles.donutCaption}>{centerLabel}</span>
        </div>
      </div>
      <div className={styles.legend}>
        {items.map((i) => (
          <div key={i.key} className={styles.legendRow}>
            {i.icon ?? <span className={styles.dot} style={{ background: i.color }} />}
            <span>{i.label}</span>
            <span className={styles.legendValue}>{format(i.value)}</span>
            <span className={styles.legendPct}>{fmtPct((i.value / total) * 100)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Insights
// ---------------------------------------------------------------------------

export function InsightList({ items }: { items: ReactNode[] }) {
  if (items.length === 0) return <EmptyPanel text="No insights for these filters." />;
  return (
    <ul className={styles.insightList}>
      {items.map((text, i) => (
        <li key={i} className={styles.insightItem}>
          <Check size={16} aria-hidden="true" />
          <span>{text}</span>
        </li>
      ))}
    </ul>
  );
}

export function InsightStrip({ items }: { items: { icon: ReactNode; text: ReactNode }[] }) {
  return (
    <div className={styles.insightStrip}>
      {items.map((item, i) => (
        <div key={i} className={styles.insightCell}>
          {item.icon}
          <span>{item.text}</span>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-tabs and segmented control
// ---------------------------------------------------------------------------

export function SubTabs<K extends string>({ tabs, active, onChange, label }: { tabs: { key: K; label: string }[]; active: K; onChange: (k: K) => void; label: string }) {
  return (
    <div className={styles.subTabs} role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button key={t.key} type="button" role="tab" aria-selected={active === t.key} className={cn(styles.tab, active === t.key && styles.tabActive)} onClick={() => onChange(t.key)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Segmented<K extends string>({ options, value, onChange, label }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void; label: string }) {
  return (
    <div className={styles.segmented} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.key} type="button" role="radio" aria-checked={value === o.key} className={cn(styles.segment, value === o.key && styles.segmentActive)} onClick={() => onChange(o.key)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function TypeTag({ label, color }: { label: string; color: string }) {
  return (
    <span className={styles.typeTag} style={{ color }}>
      {label}
    </span>
  );
}

/** A labelled bar with value and share of total. */
export function ShareBar({ label, value, total, color, icon }: { label: ReactNode; value: number; total: number; color: string; icon?: ReactNode }) {
  const p = total > 0 ? (value / total) * 100 : 0;
  return (
    <div className={styles.barRow}>
      <span className={styles.cellMain}>
        {icon}
        {label}
      </span>
      <span className={styles.legendValue}>{fmtNumber(value)}</span>
      <span className={styles.legendPct}>{fmtPct(p)}</span>
      <span className={styles.barTrack}>
        <span className={styles.barFill} style={{ width: `${p}%`, background: color, display: "block" }} />
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Horizontal ranking bars (long names read in full above each bar)
// ---------------------------------------------------------------------------

export interface RankItem {
  id: string;
  label: string;
  value: number;
  /** Leading visual: an avatar or a content-type glyph. */
  icon?: ReactNode;
}

export function RankBars({ items, onSelect, unit = "app selections", color = "#ff6a00", format = fmtNumber }: { items: RankItem[]; onSelect?: (id: string) => void; unit?: string; color?: string; format?: (v: number) => string }) {
  if (items.length === 0) return <EmptyPanel />;
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ol className={styles.rankBars}>
      {items.map((item, index) => (
        <li key={item.id}>
          <button type="button" className={styles.rankBar} onClick={() => onSelect?.(item.id)} aria-label={`${index + 1}. ${item.label}, ${format(item.value)} ${unit}`}>
            <span className={styles.rank}>{index + 1}</span>
            <span className={styles.rankBody}>
              <span className={styles.rankHead}>
                <span className={styles.cellMain}>
                  {item.icon}
                  <span className={styles.rankLabel}>{item.label}</span>
                </span>
                <span className={styles.legendValue}>{format(item.value)}</span>
              </span>
              <span className={styles.barTrack}>
                <span className={styles.barFill} style={{ width: `${(item.value / max) * 100}%`, background: color, display: "block" }} />
              </span>
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}
