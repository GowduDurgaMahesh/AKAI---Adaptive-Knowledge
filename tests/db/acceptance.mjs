import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  rmSync,
  mkdirSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { release } from "./release.mjs";

export async function acceptance({
  send,
  one,
  query,
  login,
  owner,
  viewer,
  env,
  id,
  a,
  local,
}) {
  const out = resolve(process.env.EVIDENCE_DIR);
  const prior = globalThis.fetch;
  const dir = mkdtempSync(join(tmpdir(), "acceptance-"));
  const file = (name, obj) =>
    writeFileSync(join(out, name), JSON.stringify(obj, null, 2));
  let lost = "",
    count = 0,
    summary = "Static portfolio";
  const capacity = async (n) => {
    await query("reset role");
    await query(
      "update akai.quota_windows set ceiling=$1 where bucket='account:openrouter'",
      [n],
    );
    await login(owner.uid);
    env.FREE_ROUTES = JSON.stringify(
      JSON.parse(env.FREE_ROUTES).map((x) => ({ ...x, limit: n })),
    );
  };
  const chat = (briefVersion) => ({
    message: "Compare design options",
    briefVersion,
    approved: [id],
  });
  const config = {
    limits: "Zero cost",
    sources: [],
    answers: "Individual use",
  };
  globalThis.fetch = async (url, init) => {
    if (url === "https://openrouter.ai/api/v1/chat/completions") {
      count++;
      const analysis = {
        summary,
        assumptions: ["Verify audience"],
        questions: [],
        alternatives: [
          { name: "Static", tradeoff: "No account service", source: null },
          { name: "Hosted", tradeoff: "Check quotas", source: null },
        ],
        feasibility: "No paid services",
        roadmap: ["Review the brief", "Verify the build"],
      };
      return Response.json({
        choices: [{ message: { content: JSON.stringify(analysis) } }],
      });
    }
    const res = await prior(url, init);
    if (
      lost &&
      url.endsWith("rpc/akai_routing") &&
      JSON.parse(init.body).cmd === lost
    ) {
      lost = "";
      throw Error("Test lost HTTP response after SQL commit");
    }
    return res;
  };
  try {
    await capacity(10);
    const { id: pid } = await one("select public.akai_access('create',$1)", [
      {
        name: "Studio North",
        goal: "Student portfolio",
        key: "phase13-portfolio",
      },
    ]);
    assert.ok(pid);
    const root = "projects/" + pid,
      dp = root + "/documents",
      design = root + "/design",
      code = root + "/code",
      bp = root + "/brief";
    const draft = await send(bp, {
      briefVersion: (await send(bp)).version,
      data: {
        ...config,
        goal: "Static student portfolio",
        facts: "Audience is classmates",
      },
    });
    const edit = await send(bp, {
      briefVersion: draft.version,
      data: {
        ...config,
        goal: "Static student portfolio",
        facts: "Audience is internship recruiters",
      },
    });
    await send(root + "/chat", chat(edit.version), "portfolio-plan", 202);
    const docs = await send(dp);
    assert.equal(docs.docs.length, 6);
    assert.ok(docs.docs[0].body.includes("internship recruiters"));
    const modify = (base, body) =>
      send(dp, { action: "edit", base, index: 0, body });
    const invalid = await modify(
      docs.base,
      docs.docs[0].body.replace("## Success metrics", "## Removed"),
    );
    await send(dp, { action: "validate", base: invalid.base }, undefined, 409);
    await send(code, { action: "build", base: invalid.base }, undefined, 409);
    const fixedDocs = await modify(invalid.base, docs.docs[0].body);
    const ready = await send(dp, { action: "validate", base: fixedDocs.base });
    assert.equal(ready.ready, true);
    file("Portfolio_docs.json", ready.docs);
    const layout = {
      brand: "Studio North",
      labels: ["Field notes", "Reading room", "About the studio"],
      inventory: false,
      accent: "teal",
      notes: ["PRIVATE NOTE", "", ""],
      portfolio: [
        "Digital projects for everyday places.",
        "A field guide for walkers. The map groups short routes by time and surface so a visitor can pick a walk before leaving home.",
        "A library search prototype. Filters keep the selected subject visible while a reader compares books.",
        "A student design portfolio exploring clear navigation, small screens and public spaces.",
      ],
    };
    const saved = await send(design, {
      action: "save",
      base: ready.base,
      layout,
    });
    const designReview = await send(design, {
      action: "direct",
      base: saved.base,
    });
    const built = await send(code, {
      action: "build",
      base: designReview.base,
    });
    const fixed = (await send(code)).items[0];
    assert.equal(fixed.id, built.id);
    assert.equal(fixed.delivery, null);
    assert.ok(!JSON.stringify(fixed.files).includes("PRIVATE NOTE"));
    const bytes = zipSync(
      Object.fromEntries(
        Object.keys(fixed.files)
          .sort()
          .map((k) => [k, strToU8(fixed.files[k])]),
      ),
      { level: 0, mtime: new Date(2020, 0, 1) },
    );
    assert.equal(
      createHash("sha256").update(bytes).digest("hex"),
      fixed.sha256,
    );
    const q = root + "/quality",
      key = join(dir, "key");
    const run = (...args) =>
      execFileSync("python", ["runner/quality.py", ...args], {
        encoding: "utf8",
        timeout: 60000,
      });
    env.QUALITY_PUBLIC_KEY = run("keygen", key).trim();
    const ticket = await send(q, { action: "start", artifact: fixed.id });
    writeFileSync(join(dir, "ticket"), JSON.stringify(ticket));
    const source = join(out, "AKAI_Portfolio.zip");
    writeFileSync(source, bytes);
    run(join(dir, "ticket"), source, key, join(dir, "report"));
    const report = JSON.parse(readFileSync(join(dir, "report")));
    await send(q, {
      action: "report",
      artifact: fixed.id,
      report,
      permissions: "passed",
      assumptions: "passed",
    });
    const quality = await send(q + "?artifact=" + fixed.id);
    assert.ok(quality.ready, JSON.stringify(quality.results));
    file("Portfolio_checks.json", {
      project: pid,
      revision: fixed.revision,
      documents: ready.docs.map((x) => x.kind),
      checks: quality.results,
      sha256: fixed.sha256,
      report,
      publicKey: env.QUALITY_PUBLIC_KEY,
      automaticWrites: 0,
    });
    file("Portfolio.signed.json", report);
    writeFileSync(
      join(out, "Portfolio_public_key.txt"),
      env.QUALITY_PUBLIC_KEY,
    );
    await release({
      send,
      env,
      one,
      base: root,
      a: pid,
      fixed,
      bytes,
      dir,
      key,
      query,
      owner,
      login,
      viewer,
      portfolio: true,
      drop: (cmd) => {
        lost = cmd;
      },
    });
    assert.equal(lost, "");
    console.log(
      "A corrected brief, six documents, blocked missing section, direct design, manual ZIP, signed checks, lost approval and activation responses, one verified local portfolio passed",
    );
    if (!local) return;
    const branch = JSON.parse(readFileSync(join(out, "Branch.json")));
    const old = "projects/" + a,
      before = await send(old + "/memory");
    assert.ok(
      before.checked &&
        before.body.includes(branch.commit) &&
        before.body.includes(branch.sha256),
    );
    assert.equal((await send(old + "/deploy")).passages, 0);
    const releases = (await send(old + "/deploy")).releases.map((x) => x.id);
    const repo = join(dir, "checkout");
    execFileSync("git", [
      "clone",
      "-q",
      "--branch",
      branch.branch.slice(11),
      join(out, "Stockroom.bundle"),
      repo,
    ]);
    const repoFiles = Object.fromEntries(
      ["README.md", "app.js", "index.html", "styles.css"].map((name) => [
        name,
        strToU8(readFileSync(join(repo, branch.prefix + name), "utf8")),
      ]),
    );
    assert.equal(
      createHash("sha256")
        .update(zipSync(repoFiles, { level: 0, mtime: new Date(2020, 0, 1) }))
        .digest("hex"),
      branch.sha256,
    );
    const brief = await send(old + "/brief");
    const revised = await send(old + "/brief", {
      briefVersion: brief.version,
      data: {
        ...brief.data,
        goal: "Authenticated inventory with shared stock",
        facts: "Two staff edit stock",
        answers: "Separate accounts and role-based permissions",
      },
    });
    assert.equal((await send(old + "/design")).ready, false);
    assert.equal((await send(old + "/code")).ready, false);
    const priorDocs = await send(old + "/documents");
    summary = "Shared stock requires a server and separate permissions";
    await capacity(5);
    const held = await send(
      old + "/chat",
      chat(revised.version),
      "return-check",
      429,
    );
    const task = "tasks/" + held.id;
    const paused = await send(task);
    assert.equal(paused.checkpoint.reason, "quota");
    const calls = count;
    await capacity(10);
    const resume = () =>
      send(task + "/resume", { version: paused.version }, "return-resume", 202);
    const resumed = await resume();
    assert.equal((await resume()).operation, resumed.operation);
    assert.equal(count, calls + 1);
    assert.equal((await send(task)).state, "complete");
    const next = await send(old + "/documents", {
      action: "generate",
      base: priorDocs.base,
    });
    assert.notEqual(next.base, priorDocs.base);
    assert.equal(next.ready, false);
    assert.equal(next.docs.length, 6);
    assert.ok(next.docs.every((x, i) => x.body !== priorDocs.docs[i].body));
    file("Shared_stock_review.json", next.docs);
    assert.equal((await send(old + "/deploy")).eligible.length, 0);
    assert.deepEqual(
      (await send(old + "/deploy")).releases.map((x) => x.id),
      releases,
    );
    assert.equal((await send(old + "/memory")).sha256, before.sha256);
    file("Return.json", {
      project: a,
      oldRevision: branch.revision,
      revision: next.base,
      memory: before.sha256,
      gitCommit: branch.commit,
      cleaned: true,
      repositoryFilesMatched: 4,
      resumeDispatches: count - calls,
      reason: paused.checkpoint.reason,
      newReleaseCount: 0,
      documents: next.docs.map((x, i) => ({
        kind: x.kind,
        changed: x.body !== priorDocs.docs[i].body,
      })),
      reviewRequired: true,
      sharedBackend: "unavailable",
    });
    console.log(
      "C post-cleanup memory and Git match, shared stock correction, quota pause and replay-safe resume, stale release blocked",
    );
  } finally {
    globalThis.fetch = prior;
    rmSync(dir, { recursive: true, force: true });
  }
}
