/// <reference types="node" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { resolveApiBaseUrl, resolveApiConfig, resolveMediaBaseUrl } from "./config";

const root = resolve(__dirname, "../..");

describe("resolveApiBaseUrl", () => {
  it("falls back to same-origin /api when unset or blank", () => {
    expect(resolveApiBaseUrl(undefined)).toBe("/api");
    expect(resolveApiBaseUrl("   ")).toBe("/api");
  });

  it("appends the backend /api prefix to a bare server origin", () => {
    expect(resolveApiBaseUrl("http://localhost:3000")).toBe("http://localhost:3000/api");
    expect(resolveApiBaseUrl("http://13.233.157.200:3000/")).toBe("http://13.233.157.200:3000/api");
  });

  it("keeps a URL or path that already names its API path", () => {
    expect(resolveApiBaseUrl("http://localhost:3000/api/")).toBe("http://localhost:3000/api");
    expect(resolveApiBaseUrl("/api")).toBe("/api");
  });
});

describe("resolveMediaBaseUrl", () => {
  it("prefers an explicit VITE_MEDIA_BASE_URL", () => {
    expect(resolveMediaBaseUrl("https://cdn.example.com/", "http://localhost:3000/api")).toBe("https://cdn.example.com");
  });

  it("uses the API server's origin when the API URL is absolute", () => {
    expect(resolveMediaBaseUrl(undefined, "http://13.233.157.200:3000/api")).toBe("http://13.233.157.200:3000");
  });

  it("stays on the portal's own origin when the API is proxied same-origin", () => {
    expect(resolveMediaBaseUrl(undefined, "/api")).toBe("");
  });
});

describe("environment selection", () => {
  // The values Vite reads from .env (read from the file itself: tests pin VITE_* to same-origin).
  const fileEnv = Object.fromEntries(
    readFileSync(resolve(root, ".env"), "utf8")
      .split("\n")
      .filter((line) => line.trim() && !line.trim().startsWith("#"))
      .map((line) => [line.slice(0, line.indexOf("=")).trim(), line.slice(line.indexOf("=") + 1).trim()]),
  );

  it("the build targets the production backend", () => {
    expect(resolveApiConfig(fileEnv)).toEqual({
      apiBaseUrl: "https://rcapi.gogetfitonline.com/api",
      mediaBaseUrl: "https://rcapi.gogetfitonline.com",
    });
  });

  it("the committed .env defines only the public VITE_API_BASE_URL", () => {
    expect(Object.keys(fileEnv)).toEqual(["VITE_API_BASE_URL"]);
  });
});
