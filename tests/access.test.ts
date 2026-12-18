import { it, expect } from "vitest";
import { captureInvite, safeReturn } from "../apps/web/src/access";
const secret = "a".repeat(64);
it("accepts the fragment and original path formats", () => {
  for (const path of ["/invite/" + secret, "/invite/accept#" + secret]) {
    expect(captureInvite(new URL("https://example.org" + path))).toBe(secret);
  }
});
it("rejects malformed or unrelated invitation data", () => {
  for (const path of [
    "/invite/accept#abc",
    "/login#" + secret,
    "/invite/" + secret + "/extra",
  ]) {
    expect(captureInvite(new URL("https://example.org" + path))).toBeNull();
  }
});
it("only restores safe project destinations", () => {
  for (const path of [
    "https://example.org",
    "//example.org",
    "/login",
    "/projects/../admin",
    "/admin/members?redirect=outside",
    null,
  ]) {
    expect(safeReturn(path)).toBe("/projects");
  }
  expect(safeReturn("/projects/new")).toBe("/projects/new");
});
