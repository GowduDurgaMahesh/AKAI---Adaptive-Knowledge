import { connected } from "./connected.mjs";
import { release } from "./release.mjs";
import { zipSync, strToU8 } from "fflate";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { writeFileSync, readFileSync, rmSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const zip = (files) =>
  zipSync(
    Object.fromEntries(
      Object.keys(files)
        .sort()
        .map((key) => [key, strToU8(files[key])]),
    ),
    { level: 0, mtime: new Date(2020, 0, 1) },
  );
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
export async function quality({
  query,
  one,
  owner,
  viewer,
  login,
  send,
  env,
  proof,
  base,
  a,
  bundle,
  changed,
}) {
  const dir = mkdtempSync(join(tmpdir(), "records-check-"));
  const run = (...args) =>
    execFileSync("python", ["runner/quality.py", ...args], {
      encoding: "utf8",
      timeout: 55000,
    });
  const path = base + "/quality";
  const state = (id) => send(path + "?artifact=" + id);
  const start = (artifact, repair) =>
    send(path, { action: "start", artifact, repair });
  const key = join(dir, "key");
  try {
    const files = {
      ...bundle.files,
      "app.js": bundle.files["app.js"].replace("&&r[2]<=99999", ""),
    };
    const legacy = zip(files),
      sha256 = hash(legacy);
    assert.notEqual(sha256, bundle.sha256);
    const { id } = await one("select public.akai_routing($1,$2,$3)", [
      proof,
      "bundle",
      {
        project: a,
        base: bundle.revision,
        files,
        sha256,
        manualOnly: false,
        checks: [],
      },
    ]);
    const before = await state(id);
    assert.equal(before.ready, false);
    await send(path, { action: "start", artifact: id }, undefined, 503);
    env.QUALITY_PUBLIC_KEY = run("keygen", key).trim();
    const evidence = async (ticket, bytes, label) => {
      const t = join(dir, label + ".json"),
        z = t + ".zip",
        r = t + ".report";
      writeFileSync(t, JSON.stringify(ticket));
      writeFileSync(z, bytes);
      run(t, z, key, r);
      const report = JSON.parse(readFileSync(r));
      if (process.env.EVIDENCE_DIR)
        writeFileSync(
          join(process.env.EVIDENCE_DIR, label + ".signed.json"),
          JSON.stringify(report),
        );
      const body = {
        action: "report",
        artifact: ticket.artifact,
        report,
        permissions: "passed",
        assumptions: "passed",
      };
      const tampered = {
        ...report,
        payload: Buffer.from("{}").toString("base64"),
      };
      await send(path, { ...body, report: tampered }, undefined, 400);
      await send(path, body);
      await send(path, body, undefined, 409);
      return state(ticket.artifact);
    };
    const old = await start(id);
    const failed = await evidence(old, legacy, "Before");
    assert.equal(failed.results.unit, "failed", JSON.stringify(failed));
    assert.equal(failed.ready, false);
    const issue = failed.findings.find((x) => x.label === "unit");
    await send(path, { action: "refer", artifact: id, finding: issue.id });
    await send(
      path,
      { action: "start", artifact: id, repair: failed.session },
      undefined,
      409,
    );
    const next = await changed();
    let fixed;
    if (process.env.AKAI_ACCEPTANCE === "1")
      fixed = await connected({
        send,
        env,
        query,
        login,
        owner,
        base,
        a,
        dir,
        next,
      });
    else {
      const now = await send(base + "/design", {
        action: "direct",
        base: next.base,
      });
      await send(base + "/code", { action: "build", base: now.base });
      fixed = (await send(base + "/code")).items[0];
    }
    const ticket = await start(fixed.id, failed.session);
    const bytes = zip(fixed.files);
    const passed = await evidence(ticket, bytes, "After");
    assert.equal(passed.ready, true, JSON.stringify(passed));
    assert.equal(passed.repair, failed.session);
    const history = await state(id);
    assert.equal(
      history.findings.find((x) => x.id === issue.id).state,
      "resolved",
    );
    assert.equal(history.ready, false);
    if (process.env.EVIDENCE_DIR) {
      const out = process.env.EVIDENCE_DIR;
      writeFileSync(
        join(out, "Runner_public_key.txt"),
        env.QUALITY_PUBLIC_KEY + "\n",
      );
      const data = {
        suite: "records-1",
        correction: "Reject stored quantities above the form limit of 99,999",
        before: {
          ticket: old,
          session: failed.session,
          checks: failed.results,
          ready: failed.ready,
        },
        after: {
          ticket,
          session: passed.session,
          repairs: passed.repair,
          checks: passed.results,
          ready: passed.ready,
        },
        scope:
          "Local test project. Owner scope answers are simulated. No publication.",
      };
      writeFileSync(
        join(out, "Quality_evidence.json"),
        JSON.stringify(data, null, 2),
      );
      writeFileSync(join(out, "AKAI_Checked_Stockroom.zip"), bytes);
      writeFileSync(join(out, "Stockroom_before.zip"), legacy);
    }
    await query("reset role");
    const checkGate = async () =>
      one("select akai.quality_ready($1,$2)", [a, fixed.id]);
    const approval = () =>
      query(
        "insert into akai.approvals(project_id,task_id,revision_id,action,payload,action_hash,state,expires_at) select project_id,task_id,id,'publish',jsonb_build_object('artifact',$2::uuid),'fixture','pending',now()+interval '1 hour' from akai.revisions where id=$1",
        [fixed.revision, fixed.id],
      );
    assert.equal(await checkGate(), true);
    await query("begin");
    await approval();
    await query("rollback");
    await query("begin");
    await query(
      "delete from akai.checks where artifact_id=$1 and label='unit'",
      [fixed.id],
    );
    assert.equal(await checkGate(), false);
    await assert.rejects(approval, /Current W4 and W5 evidence required/);
    await query("rollback");
    await query("begin");
    await query("update akai.findings set state='open' where id=$1", [
      issue.id,
    ]);
    assert.equal(await checkGate(), false);
    await assert.rejects(approval, /Current W4 and W5 evidence required/);
    await query("rollback");
    await query("begin");
    await query(
      "update akai.operations set created_at=now()-interval '8 days' where id=$1",
      [passed.session],
    );
    assert.equal(await checkGate(), false);
    await assert.rejects(approval, /Current W4 and W5 evidence required/);
    await query("rollback");
    await login(owner.uid);
    if (process.env.AKAI_RELEASE === "1")
      await release({
        send,
        env,
        one,
        base,
        a,
        fixed,
        bytes,
        dir,
        key,
        query,
        owner,
        login,
        viewer,
      });
    await start(fixed.id);
    assert.equal((await state(fixed.id)).ready, false);
    console.log(
      "W4/W5 signed browser evidence, failure, W3 referral, linked correction, replay protection, missing checks and rerun invalidation passed",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
