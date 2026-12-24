import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "../../utils/cn";
import styles from "./Dropdown.module.css";
import { placeMenu, type MenuPlacement } from "./placeMenu";

interface DropdownItem {
  label: string;
  onClick: () => void;
  danger?: boolean;
  icon?: ReactNode;
}

interface DropdownProps {
  trigger: ReactNode;
  items: DropdownItem[];
  align?: "left" | "right";
}

/**
 * A trigger with a menu of actions. The menu is drawn on document.body at a
 * fixed position next to its trigger, so no table, card or scroll container
 * can clip it; it opens upward when there is no room below, stays inside the
 * viewport, scrolls when taller than the room, and follows its trigger on
 * scroll and resize - closing once the trigger leaves the viewport.
 */
export function Dropdown({ trigger, items, align = "right" }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<MenuPlacement | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const place = useCallback(() => {
    const anchor = ref.current;
    const menu = menuRef.current;
    if (!anchor || !menu) return;
    const rect = anchor.getBoundingClientRect();
    // A trigger scrolled (or resized) out of view takes its menu with it,
    // instead of leaving it floating detached or pinned off-screen.
    if (rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth) {
      setOpen(false);
      return;
    }
    // scrollHeight: the full menu, even while a max height is applied.
    const next = placeMenu(
      rect,
      { width: menu.offsetWidth, height: menu.scrollHeight },
      { width: window.innerWidth, height: window.innerHeight },
      align,
    );
    setPlacement((p) => (p && p.top === next.top && p.left === next.left && p.maxHeight === next.maxHeight && p.side === next.side ? p : next));
  }, [align]);

  // Measured before paint, so the menu never flashes in the wrong place.
  useLayoutEffect(() => {
    // Each opening re-measures here, before paint, so the last opening's spot never shows.
    if (open) place();
  }, [open, place, items.length]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!ref.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    // Capture: a scroll inside any container (the table) moves the trigger too.
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    // Layout can also move the trigger with no scroll or resize (rows loading,
    // images growing): re-measure each frame while open. ponytail: one rect
    // read per frame for the single open menu; setPlacement bails out when
    // nothing moved. A ResizeObserver/IntersectionObserver pair would be the
    // upgrade if many menus could be open at once.
    let frame = requestAnimationFrame(function follow() {
      place();
      frame = requestAnimationFrame(follow);
    });
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, place]);

  const style: CSSProperties = placement
    ? { top: placement.top, left: placement.left, maxHeight: placement.maxHeight }
    : { top: 0, left: 0, visibility: "hidden" };

  return (
    <div className={styles.root} ref={ref}>
      <div onClick={() => setOpen((o) => !o)}>{trigger}</div>
      {open &&
        createPortal(
          <div ref={menuRef} className={cn(styles.menu, placement?.side === "above" && styles.above)} style={style} data-side={placement?.side}>
            {items.map((item, i) => (
              <button
                key={i}
                className={cn(styles.item, item.danger && styles.danger)}
                onClick={() => {
                  item.onClick();
                  setOpen(false);
                }}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
