import { it, expect } from "vitest";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { generateSource } from "../apps/api/src/generator";
import { archive, type Layout } from "@akai/contracts";
it("emits the reviewed variants for the isolated runner", async () => {
  const l: Layout = {
    brand: "Stockroom",
    inventory: true,
    labels: ["Inventory", "Item details", "Edit item"],
    accent: "teal",
    notes: ["", "", ""],
  };
  for (const accent of ["indigo", "teal"] as const) {
    const b = await generateSource(
      { ...l, accent },
      "a7a70000-a7a7-4720-8888-000000000009",
    );
    expect(b.files["app.js"]).toContain("r[2]<=99999");
    if (process.env.OUT9)
      writeFileSync(join(process.env.OUT9, accent + ".zip"), archive(b.files));
  }
});

import { sharedScope, verifyReport } from "../apps/api/src/quality";
import { ticket9, report9, runnerChecks } from "@akai/contracts";
import { execFileSync } from "node:child_process";
const id = "a7a70000-a7a7-4720-8888-000000000009";
const data = {
  ticket: {
    project: id,
    revision: id,
    artifact: id,
    nonce: id,
    sha256: "a".repeat(64),
    commit: null,
    suite: "records-1",
  },
  checks: Object.fromEntries(runnerChecks.map((x) => [x, "passed"])),
};
it("rejects unsigned evidence", async () => {
  await expect(
    verifyReport(
      { payload: btoa("{}"), signature: btoa("x".repeat(64)) },
      btoa("y".repeat(32)),
    ),
  ).rejects.toThrow();
});
it("disallows report logs and omitted checks", () => {
  expect(report9.safeParse(data).success).toBe(true);
  expect(report9.safeParse({ ...data, log: "private" }).success).toBe(false);
  expect(report9.safeParse({ ...data, checks: {} }).success).toBe(false);
  expect(ticket9.safeParse({ ...data.ticket, sha256: "missing" }).success).toBe(
    false,
  );
});
it("detects unsupported shared or sensitive use", () => {
  for (const s of [
    "Shared stock",
    "multi-user role",
    "patient notes",
    "cloud sync",
    "payments with passwords",
  ])
    expect(sharedScope(s)).toBe(true);
  expect(sharedScope("Single user stock list")).toBe(false);
});
it("keeps extra code and unknown executable templates outside the browser", async () => {
  if (!process.env.AKAI_QUALITY) return;
  const { files } = await generateSource(
    {
      brand: "Fixture",
      labels: ["List", "Detail", "Edit"],
      inventory: false,
      accent: "indigo",
      notes: ["", "", ""],
    },
    id,
  );
  const run = (f: Record<string, string>) =>
    execFileSync(
      "python",
      [
        "-B",
        "-c",
        "from runner.quality import inspect;import sys;inspect(sys.stdin.buffer.read(),sys.argv[1])",
        id,
      ],
      { input: archive(f), stdio: ["pipe", "pipe", "pipe"] },
    );
  expect(() => run(files)).not.toThrow();
  expect(() => run({ ...files, "extras/extra.txt": "sample" })).toThrow();
  expect(() =>
    run({ ...files, "app.js": files["app.js"] + "\n// mutation" }),
  ).toThrow();
  expect(() =>
    run({ ...files, "index.html": files["index.html"] + " " }),
  ).toThrow();
});
