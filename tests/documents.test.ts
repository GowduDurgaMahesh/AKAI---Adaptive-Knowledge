import { expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import { specs, type Snapshot } from "@akai/contracts";
import { chunks, generate, inspect } from "../apps/api/src/documents";
const sample: Snapshot = {
  version: 1,
  data: {
    goal: "Track shared inventory for a small shop",
    limits: "No paid plans. Support phones.",
    facts: "Two staff members edit stock.",
    answers: "Shared stock with an owner and an editor.",
    sources: [],
  },
  history: [
    {
      id: "sample",
      version: 1,
      created_at: "",
      message: "Plan inventory",
      state: "complete",
      reason: "ok",
      analysis: {
        summary: "Stock",
        questions: [],
        assumptions: [],
        alternatives: [],
        feasibility: "Confirm free database capacity before hosting.",
        roadmap: ["List items", "Track changes", "Test concurrent updates"],
      },
    },
  ],
  draft: "Sample",
};
const files = generate(sample, "Stockroom")!;
it("orders six drafts with checks and dependencies", () => {
  expect(files.length).toBe(6);
  inspect(files).forEach((x, i) => {
    expect(x.issues).toEqual([]);
    expect(x.depends).toEqual(specs.slice(0, i).map((s) => s.kind));
    if (process.env.EXAMPLE_DIR)
      writeFileSync(process.env.EXAMPLE_DIR + "/" + specs[i].name, x.body);
  });
});
it("rejects absent research", () =>
  expect(generate({ ...sample, draft: null }, "x")).toBeNull());
it("blocks open decisions", () =>
  expect(
    generate(
      {
        ...sample,
        history: [
          {
            ...sample.history[0],
            analysis: {
              ...sample.history[0].analysis!,
              questions: ["Shared?"],
            },
          },
        ],
      },
      "x",
    ),
  ).toBeNull());
it("blocks missing checks in all six files", () =>
  expect(
    inspect(files.map((x) => x.split("## Acceptance check")[0])).every(
      (x) => x.issues.length === 1,
    ),
  ).toBe(true));
it("blocks duplicate headings and empty placeholders", () => {
  const s = files.slice();
  s[0] += "\n## Target user\nAnother audience";
  s[1] = s[1].replace(
    /## Stack and versions\n.*/,
    "## Stack and versions\nTODO later",
  );
  expect(
    inspect(s)
      .slice(0, 2)
      .map((x) => x.issues.length),
  ).toEqual([1, 1]);
});
it("retains Unicode text across passage boundaries", () => {
  const text = "📦 stock movement ".repeat(350).trim();
  expect(chunks(text).join("")).toBe(text);
  expect(chunks(text).every((x) => Array.from(x).length <= 900)).toBe(true);
});
