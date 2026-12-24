/** Gap between trigger and menu, and the margin kept from the viewport's edges. */
const GAP = 6;
const EDGE = 8;

export interface MenuPlacement {
  top: number;
  left: number;
  /** Set when the menu is taller than the room on either side: it scrolls. */
  maxHeight?: number;
  side: "below" | "above";
}

/**
 * Where a menu of [menu] size goes next to [trigger], inside [viewport]:
 * below when it fits, else above when it fits, else on the roomier side with
 * a max height (the menu scrolls). Horizontally it lines up with the
 * trigger's right (or left) edge and is kept inside the viewport.
 */
export function placeMenu(
  trigger: Pick<DOMRect, "top" | "bottom" | "left" | "right">,
  menu: { width: number; height: number },
  viewport: { width: number; height: number },
  align: "left" | "right" = "right",
): MenuPlacement {
  const below = viewport.height - trigger.bottom - GAP - EDGE;
  const above = trigger.top - GAP - EDGE;
  const side = menu.height <= below || below >= above ? "below" : "above";
  const room = Math.max(0, side === "below" ? below : above);
  const height = Math.min(menu.height, room);
  const top = side === "below" ? trigger.bottom + GAP : trigger.top - GAP - height;
  const wanted = align === "right" ? trigger.right - menu.width : trigger.left;
  const left = Math.max(EDGE, Math.min(wanted, viewport.width - menu.width - EDGE));
  return { top, left, side, ...(menu.height > room ? { maxHeight: room } : {}) };
}
