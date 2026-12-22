import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { Avatar } from "./Avatar";

afterEach(cleanup);

describe("Avatar", () => {
  it("shows the picture when there is one", () => {
    const { container } = render(<Avatar name="Asha Rao" src="https://cdn.example/a.jpg" size="xs" />);
    const img = container.querySelector("img")!;
    expect(img.getAttribute("src")).toBe("https://cdn.example/a.jpg");
    expect(img.getAttribute("alt")).toBe("Asha Rao");
    expect(container.textContent).toBe("");
  });

  it("shows initials without a picture", () => {
    const { container } = render(<Avatar name="Asha Rao" size="xs" />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toBe("AR");
  });

  it("falls back to initials when the picture fails to load, and retries a new picture", () => {
    const { container, rerender } = render(<Avatar name="Asha Rao" src="https://cdn.example/broken.jpg" />);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toBe("AR");

    rerender(<Avatar name="Asha Rao" src="https://cdn.example/new.jpg" />);
    expect(container.querySelector("img")!.getAttribute("src")).toBe("https://cdn.example/new.jpg");
  });

  it("keeps its size class whether it shows a picture or initials", () => {
    const withPicture = render(<Avatar name="A" src="x.jpg" size="lg" />).container.firstElementChild!.className;
    cleanup();
    const withInitials = render(<Avatar name="A" size="lg" />).container.firstElementChild!.className;
    expect(withPicture).toBe(withInitials);
  });
});
