import { describe, expect, it, vi } from "vitest";
import { MAX_FETCH_ALL_PAGES, PAGE_SIZE, fetchAllPages } from "./pagination";

/** A fake server: [total] rows served 25 a page, like the backend clamp. */
const server = (total: number) =>
  vi.fn(async (page: number) => {
    const rows = Array.from({ length: Math.max(0, Math.min(PAGE_SIZE, total - (page - 1) * PAGE_SIZE)) }, (_, i) => `r${(page - 1) * PAGE_SIZE + i}`);
    return { rows, total };
  });

describe("fetchAllPages", () => {
  it("walks 25 a page until the server's total is reached, with no duplicates", async () => {
    expect(PAGE_SIZE).toBe(25);
    const fetchPage = server(1000);
    const rows = await fetchAllPages(fetchPage);
    expect(rows).toHaveLength(1000);
    expect(new Set(rows).size).toBe(1000);
    expect(fetchPage).toHaveBeenCalledTimes(40);
    expect(fetchPage.mock.calls.map(([p]) => p)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
  });

  it("asks once for a short list and once for an empty one", async () => {
    const short = server(7);
    expect(await fetchAllPages(short)).toHaveLength(7);
    expect(short).toHaveBeenCalledTimes(1);
    const none = server(0);
    expect(await fetchAllPages(none)).toEqual([]);
    expect(none).toHaveBeenCalledTimes(1);
  });

  it("keeps going after a page shorter than asked for while the total says more remain", async () => {
    // A server that clamps to 10 still gets walked to the end.
    const fetchPage = vi.fn(async (page: number) => ({ rows: page <= 3 ? Array.from({ length: 10 }, (_, i) => page * 100 + i) : [], total: 30 }));
    expect(await fetchAllPages(fetchPage)).toHaveLength(30);
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });

  it("stops on an empty page; refuses to hand back a partial list past the deepest page", async () => {
    const shrinking = vi.fn(async (page: number) => ({ rows: page === 1 ? ["a"] : [], total: 50 }));
    expect(await fetchAllPages(shrinking)).toEqual(["a"]);
    expect(shrinking).toHaveBeenCalledTimes(2);
    const endless = vi.fn(async (page: number) => ({ rows: [page], total: Number.MAX_SAFE_INTEGER }));
    await expect(fetchAllPages(endless)).rejects.toThrow(`Only ${MAX_FETCH_ALL_PAGES} of ${Number.MAX_SAFE_INTEGER} rows could be loaded`);
    expect(endless).toHaveBeenCalledTimes(MAX_FETCH_ALL_PAGES);
  });
});
