import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
export async function release({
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
  portfolio = false,
  drop,
}) {
  const { default: site } = await import("../../apps/api/site-dist/site.js");
  const previous = globalThis.fetch;
  const path = base + "/deploy",
    memory = base + "/memory";
  const siteEnv = {
    SITE_PROOF: "8".repeat(64),
    SITE_VISIBILITY: "public",
    COST_MODE: "zero-only",
    SUPABASE_URL: env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: "fixture",
  };
  let origin,
    broken = false;
  const server = createServer(async (req, res) => {
    try {
      const response = await site.fetch(new Request(origin + req.url), siteEnv);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(
        broken && req.url === "/app.js"
          ? "unavailable"
          : Buffer.from(await response.arrayBuffer()),
      );
    } catch {
      res.writeHead(503);
      res.end();
    }
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  origin = "http://127.0.0.1:" + server.address().port;
  siteEnv.SITE_ORIGIN = origin;
  env.SITE_PROOF = siteEnv.SITE_PROOF;
  const settings = {
    origin,
    project: a,
    visibility: "public",
    zero: true,
    isolated: true,
    expires: "2099-01-01T00:00:00.000Z",
  };
  env.RELEASE_SETTINGS = JSON.stringify(settings);
  globalThis.fetch = async (url, init) => {
    if (url === env.SUPABASE_URL + "/rest/v1/rpc/akai_client") {
      const { proof, cmd, args } = JSON.parse(init.body);
      return Response.json(
        await one("select public.akai_client($1,$2,$3)", [proof, cmd, args]),
      );
    }
    if (url === env.SUPABASE_URL + "/rest/v1/rpc/akai_site") {
      const { origin, visibility, proof } = JSON.parse(init.body);
      return Response.json(
        await one("select public.akai_site($1,$2,$3)", [
          proof,
          origin,
          visibility,
        ]),
      );
    }
    return previous(url, init);
  };
  const post = (body, status = 200) => send(path, body, undefined, status);
  const prepare = () =>
    post({
      action: "prepare",
      origin,
      visibility: "public",
      cleanup: true,
      artifact: fixed.id,
    });
  const decide = (p, decision = "approve", status = 200) =>
    post(
      {
        action: "decide",
        approval: p.id,
        hash: p.hash,
        decision,
        reason: decision === "deny" ? "Cancelled in fixture" : "",
      },
      status,
    );
  const act = (action, release, status = 200) =>
    post({ action, release }, status);
  const read = () => site.fetch(new Request(origin), siteEnv);
  async function check(id, label) {
    const ticket = {
      release: id,
      origin,
      visibility: "public",
      revision: fixed.revision,
      sha256: fixed.sha256,
    };
    const t = join(dir, label + ".ticket"),
      z = t + ".zip",
      r = t + ".receipt";
    writeFileSync(t, JSON.stringify(ticket));
    writeFileSync(z, bytes);
    await promisify(execFile)(
      "python",
      ["runner/live.py", t, z, origin, key, r],
      { timeout: 70000 },
    );
    return JSON.parse(readFileSync(r));
  }
  try {
    const pending = await prepare();
    if (portfolio) {
      assert.equal((await decide(pending, "deny")).state, "denied");
      assert.equal((await read()).status, 404);
      const request = await prepare();
      drop("decide");
      await decide(request, "approve", 503);
      const queued = await decide(request);
      assert.ok(queued.replay);
      drop("activate");
      await act("activate", queued.id, 503);
      assert.ok((await act("activate", queued.id)).replay);
      const report = await check(queued.id, "portfolio");
      assert.ok(
        (await post({ action: "verify", release: queued.id, report })).verified,
      );
      const doc = await send(memory);
      assert.ok(doc.body.includes("Portfolio links") && doc.checked);
      assert.equal((await send(path)).releases.length, 1);
      writeFileSync(
        join(process.env.EVIDENCE_DIR, "Portfolio_release.json"),
        JSON.stringify(
          {
            revision: fixed.revision,
            release: queued.id,
            sha256: fixed.sha256,
            report,
            denial: "site offline",
            lostResponses: ["decide", "activate"],
            publications: 1,
            scope: "Disposable loopback site",
          },
          null,
          2,
        ),
      );
      writeFileSync(
        join(process.env.EVIDENCE_DIR, "Portfolio_memory.md"),
        doc.body,
      );
      return;
    }
    const { default: app } = await import("../../apps/api/dist/worker.js");
    env.CLIENT_KEY_PEPPER = "7".repeat(64);
    const { key: token } = await send(base + "/access", {
      action: "issueKey",
      workspace: 6,
      days: 1,
      limit: 10,
      scopes: ["submit", "status", "knowledge"],
      connection: null,
    });
    async function client(path, body, status = 200) {
      const resp = await app.request(
        "/api/v1/external/" + a + "/" + path,
        {
          method: body ? "POST" : "GET",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
            "Idempotency-Key": "release-check-11",
          },
          body: body && JSON.stringify(body),
        },
        env,
      );
      assert.equal(resp.status, status);
      return resp.json();
    }
    const track = await client(
      "tasks",
      {
        goal: "Review deployment status",
        privacy: "private",
        workspace: 6,
        approved: [],
      },
      202,
    );
    assert.equal((await client("tasks/" + track.id)).approval, "pending");
    await client("knowledge", undefined, 404);
    assert.equal((await prepare()).id, pending.id);
    assert.equal((await read()).status, 404);
    await login(viewer.uid);
    await decide(pending, "approve", 404);
    await login(owner.uid);
    assert.equal((await decide(pending, "deny")).state, "denied");
    await decide(pending, "approve", 409);
    assert.equal((await read()).status, 404);
    const moved = await prepare();
    env.RELEASE_SETTINGS = JSON.stringify({
      ...settings,
      origin: "https://changed.invalid",
    });
    assert.equal((await decide(moved)).state, "expired");
    env.RELEASE_SETTINGS = JSON.stringify(settings);
    const first = await prepare(),
      queued = await decide(first);
    assert.equal((await decide(first)).id, queued.id);
    assert.equal((await read()).status, 404);
    const live = await act("activate", queued.id);
    assert.equal(live.state, "verifying");
    assert.equal((await act("activate", live.id)).replay, true);
    assert.equal((await read()).headers.get("X-AKAI-Release"), live.id);
    await act("cleanup", live.id, 409);
    const report = await check(live.id, "live");
    assert.equal(
      (await post({ action: "verify", release: live.id, report })).verified,
      true,
    );
    const doc = await send(memory);
    assert.equal((await client("knowledge")).body, doc.body);
    console.log(
      "Phase 11 external pending approval and verified memory read passed",
    );
    assert.ok(doc.checked && doc.body.includes(fixed.sha256));
    assert.equal((await act("cleanup", live.id)).removed, 1);
    assert.equal((await act("cleanup", live.id)).removed, 1);
    assert.equal((await send(path)).passages, 0);
    assert.equal((await send(memory)).sha256, doc.sha256);
    const second = await decide(await prepare());
    await act("activate", second.id);
    await post({ action: "verify", release: second.id, report }, 400);
    broken = true;
    const bad = await check(second.id, "broken");
    broken = false;
    const failure = await post({
      action: "verify",
      release: second.id,
      report: bad,
    });
    assert.equal(failure.state, "failed");
    assert.equal(failure.restored, live.id);
    const third = await decide(await prepare());
    await act("activate", third.id);
    assert.equal((await act("revert", third.id)).restored, live.id);
    const restored = await check(live.id, "restored");
    assert.equal(
      JSON.parse(Buffer.from(restored.payload, "base64")).passed,
      true,
    );
    assert.equal((await read()).headers.get("X-AKAI-Release"), live.id);
    if (process.env.EVIDENCE_DIR) {
      writeFileSync(
        join(process.env.EVIDENCE_DIR, "PROJECT_KNOWLEDGE.md"),
        doc.body,
      );
      writeFileSync(
        join(process.env.EVIDENCE_DIR, "Local_release.json"),
        JSON.stringify(
          {
            scope:
              "Disposable loopback site, simulated authentication, real database and Chromium. Site removed after verification.",
            release: live.id,
            failed: second.id,
            rollback: third.id,
            restored: live.id,
            artifact: fixed.sha256,
            memory: doc.sha256,
            report,
            bad,
            restoredReceipt: restored,
          },
          null,
          2,
        ),
      );
    }
    console.log(
      "W6 denial, target expiry, replay, live journey, verified memory, cleanup, failure fallback and controlled rollback passed",
    );
  } finally {
    globalThis.fetch = previous;
    server.close();
    delete env.RELEASE_SETTINGS;
    delete env.SITE_PROOF;
  }
}
