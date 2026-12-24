import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Dropdown } from "./Dropdown";
import { placeMenu } from "./placeMenu";

const VIEW = { width: 1280, height: 800 };
const MENU = { width: 180, height: 240 };
const at = (top: number, left = 1000) => ({ top, bottom: top + 32, left, right: left + 32 });

describe("placeMenu", () => {
  it("opens below when the menu fits below (first / middle rows)", () => {
    expect(placeMenu(at(100), MENU, VIEW)).toEqual({ top: 138, left: 852, side: "below" });
    expect(placeMenu(at(400), MENU, VIEW).side).toBe("below");
  });

  it("opens above when there is no room below (last row, bottom of the viewport)", () => {
    const p = placeMenu(at(700), MENU, VIEW);
    expect(p).toEqual({ top: 700 - 6 - 240, left: 852, side: "above" });
  });

  it("near the top with little room either way: the roomier side, scrolling", () => {
    const short = { width: 1280, height: 300 };
    const p = placeMenu(at(40), { width: 180, height: 400 }, short);
    expect(p.side).toBe("below");
    expect(p.maxHeight).toBe(300 - 72 - 6 - 8);
    expect(p.top + p.maxHeight!).toBeLessThanOrEqual(300 - 8);
    // Trigger low in a short window: above, capped to the room above.
    const q = placeMenu(at(220), { width: 180, height: 400 }, short);
    expect(q).toEqual({ top: 8, left: 852, side: "above", maxHeight: 206 });
  });

  it("stays inside the viewport horizontally", () => {
    expect(placeMenu(at(100, 20), MENU, VIEW).left).toBe(8); // right-aligned would go off the left edge
    expect(placeMenu(at(100, 1250), MENU, VIEW, "left").left).toBe(1280 - 180 - 8);
    expect(placeMenu(at(100, 300), MENU, VIEW, "left").left).toBe(300);
  });
});

describe("Dropdown", () => {
  let rect = at(100);
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ ...rect, width: 32, height: 32, x: rect.left, y: rect.top, toJSON: () => ({}) }) as DOMRect);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(MENU.width);
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(MENU.height);
    Object.assign(window, { innerWidth: VIEW.width, innerHeight: VIEW.height });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const items = ["View", "Edit", "Preview", "Duplicate", "Pause", "Publish", "Delete"];
  const renderInTable = (onPick = vi.fn()) => {
    render(
      <div data-testid="clip" style={{ overflow: "hidden", height: 40 }}>
        <table>
          <tbody>
            <tr>
              <td>
                <Dropdown trigger={<button>More</button>} items={items.map((label) => ({ label, onClick: () => onPick(label), danger: label === "Delete" }))} />
              </td>
            </tr>
          </tbody>
        </table>
      </div>,
    );
    return onPick;
  };
  const menu = () => screen.getByText("View").parentElement as HTMLElement;

  it("renders on document.body, outside the clipping table, with every action clickable", () => {
    const onPick = renderInTable();
    fireEvent.click(screen.getByText("More"));
    expect(screen.getByTestId("clip").contains(menu())).toBe(false);
    expect(menu().parentElement).toBe(document.body);
    expect(menu().getAttribute("data-side")).toBe("below");
    expect(menu().style.top).toBe("138px");
    for (const label of items) expect(screen.getByRole("button", { name: label })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onPick).toHaveBeenCalledWith("Delete");
    expect(screen.queryByText("View")).toBeNull();
  });

  it("opens upward from a row at the bottom of the viewport", () => {
    rect = at(720);
    renderInTable();
    fireEvent.click(screen.getByText("More"));
    expect(menu().getAttribute("data-side")).toBe("above");
    expect(menu().style.top).toBe(`${720 - 6 - 240}px`);
    rect = at(100);
  });

  it("follows its trigger when the table scrolls or the window resizes", () => {
    renderInTable();
    fireEvent.click(screen.getByText("More"));
    rect = at(650);
    act(() => {
      screen.getByTestId("clip").dispatchEvent(new Event("scroll"));
    });
    expect(menu().getAttribute("data-side")).toBe("above");
    rect = at(200);
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(menu().getAttribute("data-side")).toBe("below");
    expect(menu().style.top).toBe("238px");
    rect = at(100);
  });

  it("closes when its trigger scrolls out of the viewport", () => {
    renderInTable();
    fireEvent.click(screen.getByText("More"));
    rect = at(-60);
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(screen.queryByText("View")).toBeNull();
    rect = at(100);
  });

  it("scrolls when taller than the viewport, without dropping actions", () => {
    Object.assign(window, { innerHeight: 200 });
    rect = at(60);
    renderInTable();
    fireEvent.click(screen.getByText("More"));
    expect(menu().style.maxHeight).toBe(`${200 - 92 - 6 - 8}px`);
    expect(screen.getAllByRole("button").length).toBe(items.length + 1);
    rect = at(100);
  });

  it("closes on an outside click or Escape, not on a click inside the menu", () => {
    renderInTable();
    fireEvent.click(screen.getByText("More"));
    fireEvent.mouseDown(menu());
    expect(screen.getByText("View")).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByText("View")).toBeNull();
    fireEvent.click(screen.getByText("More"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText("View")).toBeNull();
  });
});
