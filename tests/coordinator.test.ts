import { it, expect } from "vitest";
import { brief } from "@akai/contracts";
import { parseAnalysis, present } from "../apps/api/src/coordinator";
const data = {
  goal: "Track inventory",
  limits: "Free",
  facts: "Shop",
  answers: "Shared stock",
  sources: [],
};
const sample = {
  summary: "Inventory",
  assumptions: ["Browser"],
  questions: [],
  alternatives: ["A", "B"].map((name) => ({
    name,
    tradeoff: "check quotas",
    source: null,
  })),
  feasibility: "Check access",
  roadmap: ["Scope", "Test"],
};
const read = (output: string, version = 1) =>
  present({
    version: 1,
    data,
    history: [
      {
        id: "1",
        version,
        message: "Plan",
        state: "complete",
        reason: "ok",
        created_at: "",
        output,
      },
    ],
  });
it("starts a preliminary draft from the confirmed brief", () =>
  expect(read(JSON.stringify(sample)).draft).toContain(data.goal));
it("keeps questions open", () =>
  expect(
    read(JSON.stringify({ ...sample, questions: ["Shared?"] })).draft,
  ).toBeNull());
it("rejects unknown tool fields", () =>
  expect(
    parseAnalysis(JSON.stringify({ ...sample, tool: "run" }), 0),
  ).toBeNull());
it("requires two different alternatives", () =>
  expect(
    parseAnalysis(
      JSON.stringify({
        ...sample,
        alternatives: Array(2).fill(sample.alternatives[0]),
      }),
      0,
    ),
  ).toBeNull());
it("rejects invented evidence indexes", () =>
  expect(
    parseAnalysis(
      JSON.stringify({
        ...sample,
        alternatives: [
          sample.alternatives[0],
          { ...sample.alternatives[1], source: 0 },
        ],
      }),
      0,
    ),
  ).toBeNull());
it("does not draft from stale results", () =>
  expect(read(JSON.stringify(sample), 2).draft).toBeNull());
it("discards malformed text", () =>
  expect(read("bad").history[0].analysis).toBeNull());
it("rejects future dates and unsafe links", () => {
  const valid = (url: string, date: string) =>
    brief.safeParse({ ...data, sources: [{ url, date, claim: "Example" }] })
      .success;
  expect(valid("https://example.org", "2999-01-01")).toBe(false);
  expect(valid("javascript:alert(1)", "2025-01-01")).toBe(false);
});

it("holds an inventory draft if the model overlooks shared access", () => {
  const s = present({
    version: 1,
    data: { ...data, answers: "" },
    history: [
      {
        id: "1",
        version: 1,
        message: "Plan",
        state: "complete",
        reason: "ok",
        created_at: "",
        output: JSON.stringify(sample),
      },
    ],
  });
  expect(s.draft).toBeNull();
  expect(s.history[0].analysis?.questions.length).toBe(1);
});
