import { GlassCard } from "../ui/GlassCard";
import { cn } from "../../utils/cn";
import styles from "./MetricCard.module.css";

interface MetricCardProps {
  label: string;
  value: string;
  trend?: { value: string; direction: "up" | "down" | "flat" };
  /** What the trend compares to, e.g. "vs last month". Shown on the trend's line. */
  comparison?: string;
}

/** A stat card is a number: its label, the figure, and the change with what it compares to. */
export function MetricCard({ label, value, trend, comparison }: MetricCardProps) {
  const sign = trend?.direction === "up" ? "+" : trend?.direction === "down" ? "−" : "";
  return (
    <GlassCard className={styles.root}>
      <span className={styles.label}>{label}</span>
      <span className={cn("text-numeric", styles.value)}>{value}</span>
      {(trend || comparison) && (
        <p className={styles.comparison}>
          {trend && (
            <span className={styles[trend.direction]}>
              {sign}
              {trend.value}
            </span>
          )}{" "}
          {comparison}
        </p>
      )}
    </GlassCard>
  );
}
