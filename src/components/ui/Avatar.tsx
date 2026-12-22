import { useState } from "react";
import { cn } from "../../utils/cn";
import styles from "./Avatar.module.css";

interface AvatarProps {
  name: string;
  src?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function Avatar({ name, src, size = "md", className }: AvatarProps) {
  // The src that failed to load, if any: its initials show instead. Keyed by
  // src so a new picture gets its own chance.
  const [failed, setFailed] = useState<string | null>(null);
  const showImage = !!src && failed !== src;
  return (
    <span className={cn(styles.root, styles[size], className)}>
      {showImage ? (
        <img src={src} alt={name} loading="lazy" decoding="async" onError={() => setFailed(src)} />
      ) : (
        <span className={styles.initials}>{initials(name)}</span>
      )}
    </span>
  );
}

export function AvatarGroup({ names, max = 4 }: { names: string[]; max?: number }) {
  const shown = names.slice(0, max);
  const overflow = names.length - shown.length;
  return (
    <span className={styles.group}>
      {shown.map((n, i) => (
        <Avatar key={n + i} name={n} size="sm" className={styles.groupItem} />
      ))}
      {overflow > 0 && <span className={cn(styles.root, styles.sm, styles.overflow)}>+{overflow}</span>}
    </span>
  );
}
