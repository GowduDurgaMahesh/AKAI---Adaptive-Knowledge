import { it, expect } from "vitest";
import { verifyFile } from "../apps/api/src/figma";
import { layoutSchema, type Layout } from "@akai/contracts";
import { prototype } from "../apps/web/src/prototype";
const l: Layout = {
  brand: "Stockroom",
  labels: ["Inventory", "Item details", "Edit item"],
  inventory: true,
  notes: ["Internal review", "", ""],
  accent: "teal",
};
const ids = "1:1,1:2,1:3,1:4,1:5,1:6";
const url = "https://www.figma.com/design/abc/Sample?node-id=1-1";
function fixture() {
  const nodes = Object.fromEntries(
    ids.split(",").map((id, i) => [
      id,
      {
        document: {
          type: "FRAME",
          name:
            "AKAI rev / " +
            (i < 3 ? "Desktop" : "Phone") +
            " / " +
            ((i % 3) + 1),
          absoluteBoundingBox: { width: i < 3 ? 1040 : 390 },
          children: [
            { type: "TEXT", characters: l.brand },
            { type: "TEXT", characters: l.labels[i % 3] },
          ],
        },
      },
    ]),
  );
  return { nodes, version: "v1" };
}
const verify = (data: unknown, link = url) =>
  verifyFile("abc", "fake", link, ids, "rev", l, async (u) => {
    expect(String(u)).toMatch(
      /^https:\/\/api.figma.com\/v1\/files\/abc\/nodes/,
    );
    return Response.json(data);
  });
it("checks all six frames and returns a canonical link", async () =>
  expect((await verify(fixture())).link).toBe(
    "https://www.figma.com/design/abc?node-id=1-1",
  ));
it("blocks incorrect link destinations", async () => {
  for (const s of [
    url.replace("abc", "other"),
    url.replace("1-1", "1-9"),
    url.replace("www.figma.com", "example.org"),
  ])
    await expect(verify(fixture(), s)).rejects.toThrow();
});
it("blocks flattened text", async () => {
  const s = fixture();
  s.nodes["1:6"].document.children[0].type = "IMAGE";
  await expect(verify(s)).rejects.toThrow();
});
it("blocks locked layers", async () => {
  const s = fixture();
  Object.assign(s.nodes["1:4"].document, { locked: true });
  await expect(verify(s)).rejects.toThrow();
});
it("rejects stale revisions", async () => {
  const s = fixture();
  s.nodes["1:1"].document.name = "old";
  await expect(verify(s)).rejects.toThrow();
});
it("keeps reviewer notes and executable input out of the preview", () => {
  const html = prototype({ ...l, brand: "</script><img>" });
  expect(html).not.toContain("Internal review");
  expect(html).not.toContain("</script><img>");
});
it("rejects duplicate labels and unexpected model fields", () => {
  expect(
    layoutSchema.safeParse({ ...l, labels: ["A", "A", "C"] }).success,
  ).toBe(false);
  expect(layoutSchema.safeParse({ ...l, tool: "run" }).success).toBe(false);
});
