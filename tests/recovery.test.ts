import { expect, it, afterEach } from "vitest";
import { draftFor, retainDrafts, warnOnExit } from "../apps/web/src/drafts";
import { safeReturn } from "../apps/web/src/access";
afterEach(() => retainDrafts("", []));
it("keeps a document edit in memory only while the same user can edit", () => {
  retainDrafts("one", ["alpha", "beta"]);
  draftFor("alpha").doc = { base: null, index: 1, body: "in progress" };
  retainDrafts("one", ["alpha"]);
  expect(draftFor("alpha").doc?.body).toBe("in progress");
  expect(draftFor("beta").doc).toBeUndefined();
  retainDrafts("one", []);
  expect(draftFor("alpha").doc).toBeUndefined();
});
it("drops drafts on account change even for the same project", () => {
  retainDrafts("one", ["alpha"]);
  draftFor("alpha").doc = { base: null, index: 0, body: "draft" };
  retainDrafts("two", ["alpha"]);
  expect(draftFor("alpha").doc).toBeUndefined();
});
it("warns about tab closure only while an edit is at risk", () => {
  let warning = false;
  const event = {
    preventDefault() {
      warning = true;
    },
  } as BeforeUnloadEvent;
  warnOnExit(event);
  expect(warning).toBe(false);
  draftFor("example").doc = { base: null, index: 1, body: "Edited" };
  warnOnExit(event);
  expect(warning).toBe(true);
});
it("accepts activity as an internal return destination", () => {
  expect(safeReturn("/activity")).toBe("/activity");
  expect(safeReturn("/activity?token=private")).toBe("/projects");
});
