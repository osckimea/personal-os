import { describe, expect, it } from "vitest";
import { isPublicPath, safeRedirectPath } from "@/lib/routes";

describe("safeRedirectPath", () => {
  it("allows same-site relative paths", () => {
    expect(safeRedirectPath("/tasks")).toBe("/tasks");
    expect(safeRedirectPath("/tasks?view=all")).toBe("/tasks?view=all");
  });

  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    "tasks",
    "",
  ])("rejects unsafe target %j", (target) => {
    expect(safeRedirectPath(target)).toBe("/today");
  });

  it("falls back for null/undefined", () => {
    expect(safeRedirectPath(null)).toBe("/today");
    expect(safeRedirectPath(undefined, "/inbox")).toBe("/inbox");
  });
});

describe("isPublicPath", () => {
  it("treats auth routes as public", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/signup")).toBe(true);
    expect(isPublicPath("/auth/confirm")).toBe(true);
  });

  it("protects app routes", () => {
    for (const p of ["/", "/today", "/inbox", "/tasks", "/settings", "/loginx", "/authority"]) {
      expect(isPublicPath(p)).toBe(false);
    }
  });
});
