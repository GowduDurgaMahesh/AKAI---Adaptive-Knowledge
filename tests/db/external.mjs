import { client } from "../../examples/AKAI_Client.mjs";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
export async function external({
  app,
  env,
  a,
  b,
  editor,
  query,
  one,
  owner,
  login,
  send,
  request,
}) {
  const previous = globalThis.fetch,
    path = "projects/" + a + "/access",
    base = "external/" + a + "/tasks";
  const admin = (body, status = 200) => send(path, body, "settings-01", status);
  const privileged = async (sql, args) => {
    await query("reset role");
    try {
      return await one(sql, args);
    } finally {
      await login(owner.uid);
    }
  };
  env.CLIENT_KEY_PEPPER = "7".repeat(64);
  env.INTEGRATION_TARGETS = JSON.stringify([
    {
      project: a,
      kind: "rest",
      url: "https://gateway.invalid/health",
      zero: true,
      expires: "2099-01-01T00:00:00Z",
    },
  ]);
  let drop = false;
  globalThis.fetch = async (url, init) => {
    if (url === "https://gateway.invalid/health")
      return Response.json({ ok: true });
    if (url === env.SUPABASE_URL + "/rest/v1/rpc/akai_client") {
      assert.equal(init.headers.Authorization, undefined);
      assert.ok(!init.body.includes("akai_c_"));
      const { cmd, args, proof } = JSON.parse(init.body);
      const result = await one("select public.akai_client($1,$2,$3)", [
        proof,
        cmd,
        args,
      ]).catch((e) => {
        console.error(e.message);
        throw e;
      });
      if (cmd === "submit" && drop) {
        drop = false;
        await admin({ action: "disconnect", kind: "rest" });
      }
      return Response.json(result);
    }
    return previous(url, init);
  };
  async function api(key, url, body, status = 200, id = "external-01") {
    const r = await app.request(
      "/api/v1/" + url,
      {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
          "Idempotency-Key": id,
        },
        body: body && JSON.stringify(body),
      },
      env,
    );
    const value = await r.json();
    assert.equal(r.status, status, url + " " + JSON.stringify(value));
    assert.ok(!JSON.stringify(value).includes("test-credential"));
    return value;
  }
  try {
    await login(editor.uid);
    await admin(undefined, 403);
    await login(owner.uid);
    const master = await admin({ action: "rotateMaster" });
    await admin({ action: "checkMaster", key: master.key });
    await api(master.key, base, request, 401);
    await privileged(
      "update auth.sessions set created_at=now()-interval '6 minutes' where user_id=$1 returning id",
      [owner.uid],
    );
    await admin({ action: "rotateMaster" }, 403);
    await privileged(
      "update auth.sessions set created_at=now() where user_id=$1 returning id",
      [owner.uid],
    );
    await admin({ action: "revokeMaster" });
    await admin({ action: "checkMaster", key: master.key }, 403);
    const issue = {
      action: "issueKey",
      workspace: 1,
      scopes: ["submit", "resume", "status", "knowledge"],
      limit: 20,
      days: 1,
      connection: null,
    };
    const first = await admin(issue);
    assert.ok(!JSON.stringify(await admin()).includes(first.key));
    await api(first.key, "external/" + b + "/tasks", request, 401);
    await api(first.key, base, { ...request, workspace: 2 }, 403);
    await api(
      first.key,
      "projects/" + a + "/deploy",
      { action: "decide" },
      403,
    );
    await api(first.key, path, issue, 403);
    const saved = env.FREE_ROUTES;
    env.FREE_ROUTES = "[]";
    const example = (action, task, requestId) =>
      client({
        origin: "https://akai.invalid",
        project: a,
        key: first.key,
        action,
        task,
        goal: request.goal,
        route: request.approved[0],
        requestId,
        send: (url, opts) => app.request(url, opts, env),
      });
    const submitted = await example("submit", undefined, "external-01");
    const status = base + "/" + submitted.id;
    const before = await example("status", submitted.id);
    assert.equal(before.state, "paused");
    await api(first.key, base, { ...request, goal: "Changed" }, 409);
    assert.equal((await api(first.key, base, request, 202)).id, submitted.id);
    env.FREE_ROUTES = saved.replace('"limit":3', '"limit":4');
    await privileged(
      "update akai.quota_windows set ceiling=4 where bucket='account:openrouter' returning id",
    );
    const resumed = await example("resume", submitted.id, "external-02");
    assert.equal(resumed.id, submitted.id);
    const after = await api(first.key, status);
    assert.equal(after.state, "complete");
    assert.equal(after.output, "fixture only");
    const other = await admin({ ...issue, scopes: ["status"], limit: 1 });
    await api(other.key, base, request, 403);
    await api(other.key, status, undefined, 404);
    await api(other.key, "external/" + a + "/knowledge", undefined, 403);
    await privileged(
      "update akai.client_keys set expires_at=now()-interval '1 minute' where id=$1 returning id",
      [other.id],
    );
    await api(other.key, status, undefined, 401);
    const limited = await admin({ ...issue, limit: 1 });
    const single = await api(
      limited.key,
      base,
      { ...request, approved: [] },
      202,
    );
    await api(limited.key, base + "/" + single.id, undefined, 429);
    await admin({ action: "revokeKey", id: first.id });
    await api(first.key, status, undefined, 401);
    const binding = (await admin()).options.find(
      (x) => x.kind === "rest",
    ).binding;
    const connect = { action: "connect", kind: "rest", binding, consent: true };
    await admin(connect);
    const connection = (await admin()).links.find((x) => x.kind === "rest").id;
    const bound = await admin({ ...issue, connection });
    drop = true;
    await api(bound.key, base, request, 401);
    assert.equal(
      await privileged("select state from akai.tasks where client_id=$1", [
        bound.id,
      ]),
      "cancelled",
    );
    await admin(connect);
    await api(bound.key, base, request, 401);
    if (process.env.EVIDENCE_DIR)
      writeFileSync(
        join(process.env.EVIDENCE_DIR, "Client_journey.json"),
        JSON.stringify(
          {
            environment:
              "Disposable PostgreSQL and built API with mock identity, REST and AI provider",
            project: a,
            task: after.id,
            initial: before.state,
            resumed: after.state,
            revokedHTTP: 401,
            disconnectedQueuedTask: "cancelled",
            used: (await admin()).keys.find((k) => k.id === first.id).calls,
          },
          null,
          2,
        ),
      );
    console.log(
      "Phase 11 scoped submission, status, replay, resume, denial, quota, expiry, fresh master session and disconnect during queue passed",
    );
  } finally {
    globalThis.fetch = previous;
  }
}
