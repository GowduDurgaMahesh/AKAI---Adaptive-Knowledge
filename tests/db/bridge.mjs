import { acceptance } from "./acceptance.mjs";
import { external } from "./external.mjs";
// Real bundled Worker and real database. Substitute the HTTP transport, identity and AI vendor.
import { quality } from "./quality.mjs";
import assert from "node:assert/strict";
export async function bridge({
  query,
  one,
  owner,
  login,
  a,
  b,
  viewer,
  editor,
}) {
  const { default: app } = await import("../../apps/api/dist/worker.js");
  const original = globalThis.fetch;
  const proof = "1".repeat(64);
  await query(
    "select akai.install_worker_verifier(encode(sha256(convert_to($1,'UTF8')),'hex'))",
    [proof],
  );
  await login(owner.uid);
  let calls = 0,
    shouldFail = false;
  const provider = "openrouter",
    model = "sample/fixture:free";
  const env = {
    SUPABASE_URL: "https://example.invalid",
    SUPABASE_PUBLISHABLE_KEY: "fixture",
    WORKER_PROOF: proof,
    KEY_WRAP_SECRET: "2".repeat(64),
    COST_MODE: "zero-only",
    FREE_ROUTES: JSON.stringify([
      {
        provider,
        model,
        privacy: "private",
        free: true,
        hardStop: true,
        limit: 3,
        expires: "2099-01-01T00:00:00.000Z",
      },
    ]),
  };
  const secret = "test-credential-no-network";
  const response = {
    summary: "Inventory",
    assumptions: ["Small team"],
    questions: [],
    alternatives: [
      { name: "Local", tradeoff: "Single device", source: 0 },
      { name: "Hosted", tradeoff: "Check limits", source: null },
    ],
    feasibility: "Test free capacity",
    roadmap: ["Plan", "Build"],
  };
  globalThis.fetch = async (url, init) => {
    if (url === "https://example.invalid/rest/v1/rpc/akai_routing") {
      const { cmd, args, proof } = JSON.parse(init.body);
      return Response.json(
        await one("select public.akai_routing($1,$2,$3)", [
          proof,
          cmd,
          args,
        ]).catch((e) => {
          console.error(e.message);
          throw e;
        }),
      );
    }
    if(url==="https://openrouter.ai/api/v1/key"){
      assert.equal(init.headers.Authorization,"Bearer "+secret);
      return Response.json({data:{is_free_tier:true,free_model_daily_requests:{remaining:50}}});
    }
    assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
    assert.equal(init.headers.Authorization, "Bearer " + secret);
    calls++;
    if (shouldFail) throw Error("simulated timeout");
    return Response.json({
      choices: [
        {
          message: {
            content: calls === 1 ? JSON.stringify(response) : "fixture only",
          },
        },
      ],
    });
  };
  async function send(path, body, key = "request-01", status = 200) {
    const res = await app.request(
      "/api/v1/" + path,
      {
        method: body ? "POST" : "GET",
        headers: {
          authorization: "Bearer test",
          "Content-Type": "application/json",
          "Idempotency-Key": key,
        },
        body: body && JSON.stringify(body),
      },
      env,
    );
    const data = await res.json();
    assert.equal(res.status, status, JSON.stringify(data));
    assert(!JSON.stringify(data).includes(secret));
    return data;
  }
  try {
    const { id } = await send(
      "providers",
      {
        slot: "gateway",
        workspace: null,
        model,
        provider,
        priority: 0,
        privacy: "private",
        key: secret,
      },
      undefined,
      201,
    );
    const request = {
      goal: "Example",
      privacy: "private",
      approved: [id],
      workspace: 1,
    };
    const path = "projects/" + a + "/tasks";
    const base = "projects/" + a;
    const old = await send(base + "/brief");
    const local = process.env.AKAI_QUALITY === "1";
    const data = {
      goal: local
        ? "Inventory for a single user"
        : "Inventory with shared stock",
      facts: local ? "One local operator" : "Two staff",
      limits: "Zero cost",
      answers: local ? "Single user" : "Shared",
      sources: [
        {
          url: "https://example.org",
          date: "2025-01-02",
          claim: "Local sample",
        },
      ],
    };
    const edit = { briefVersion: old.version, data };
    const saved = await send(base + "/brief", edit);
    assert.deepEqual((await send(base + "/brief")).data, data);
    await send(base + "/brief", edit, undefined, 409);
    const chat = {
      briefVersion: saved.version,
      message: "Plan inventory",
      approved: [id],
    };
    const job = await send(base + "/chat", chat, "request-01", 202);
    const research = await send(base + "/brief");
    assert.equal(research.history[0].analysis.summary, "Inventory");
    assert.ok(
      research.draft.includes(local ? "One local operator" : "Two staff"),
    );
    const dp = base + "/documents",
      kp = base + "/knowledge";
    const first = await send(dp);
    assert.equal(first.docs.length, 6, JSON.stringify(first).slice(0, 300));
    assert.equal(first.ready, false);
    const validate = (base) => send(dp, { action: "validate", base });
    const approved = await validate(first.base);
    assert.equal(approved.ready, true);
    await query("reset role");
    const op = await one(
      "insert into akai.operations(project_id,actor_ref,dedup_key,request_hash,kind,state,payload,attempts,due_at,result) values($1,'test','positive','hash','design','queued','{}',0,now(),'{}') returning id",
      [a],
    );
    await query(
      "insert into akai.runs(project_id,task_id,revision_id,workspace,attempt,state,operation_id,details) values($1,$2,$3,2,1,'queued',$4,'{}')",
      [a, job.id, approved.base, op],
    );
    await login(owner.uid);
    const original = approved.docs[0].body;
    const editDoc = (base, body) =>
      send(dp, { action: "edit", base, index: 0, body });
    const bad = await editDoc(
      approved.base,
      original.replace("## Success metrics", "## Deleted"),
    );
    assert.equal(bad.ready, false);
    assert.match(bad.issues[0], /Success metrics/);
    await send(dp, { action: "validate", base: bad.base }, undefined, 409);
    await send(dp, { action: "validate", base: first.base }, undefined, 409);
    const checkGate = async (key) =>
      (await send(path, { ...request, workspace: 2, approved: [] }, key, 202))
        .reason;
    assert.equal(await checkGate("blocked-docs"), "documents_required");
    const repaired = await editDoc(bad.base, original);
    const ready = await validate(repaired.base);
    assert.equal(ready.ready, true);
    assert.equal(await checkGate("restored-docs"), "no_eligible_route");
    assert.notEqual(
      (await send(dp + "?revision=" + bad.base)).docs[0].body,
      ready.docs[0].body,
    );
    const input = {
      action: "import",
      base: ready.base,
      index: 0,
      origin: "paper.md",
      version: "1",
      text: "Inventory records require quasar access.",
    };
    const added = await send(kp, input);
    assert.equal(added.duplicate, false);
    assert.equal(
      (await send(kp, { ...input, text: input.text.replace(" ", "   ") }))
        .duplicate,
      true,
    );
    assert.equal((await send(kp + "?q=quasar")).items.length, 1);
    assert.equal(
      (await send("projects/" + b + "/knowledge?q=quasar")).items.length,
      0,
    );
    await login(viewer.uid);
    await send(kp, undefined, undefined, 404);
    await login(editor.uid);
    await send(kp, undefined, undefined, 404);
    await login(owner.uid);
    const conflict = {
      base: ready.base,
      action: "dispute",
      source: added.id,
      reason: "Permission conflict",
    };
    await send(kp, conflict);
    assert.equal((await send(dp)).conflicts, 1);
    assert.equal(await checkGate("disputed-docs"), "documents_required");
    await send(kp, {
      ...conflict,
      action: "resolve",
      reason: "Keep permissions in approved version",
    });
    assert.equal((await send(dp)).ready, false);
    const valid = await validate(ready.base);
    assert.equal(valid.ready, true);
    const design = base + "/design";
    const layout = {
      brand: "Stockroom",
      inventory: true,
      labels: ["Inventory", "Item details", "Edit item"],
      accent: "teal",
      notes: ["Change title", "", ""],
    };
    const work = async (key) =>
      (await send(path, { ...request, workspace: 3, approved: [] }, key, 202))
        .reason;
    assert.equal(await work("pre-design"), "design_required");
    const draft = await send(design, {
      action: "save",
      base: valid.base,
      layout,
    });
    assert.equal(draft.design.status, "draft");
    assert.equal(draft.design.layout.notes[0], "Change title");
    await send(design, { action: "direct", base: valid.base }, undefined, 409);
    await send(
      design,
      {
        action: "figma",
        base: draft.base,
        url: "https://www.figma.com/design/sample?node-id=1-2",
        ids: "1:2,1:3,1:4,1:5,1:6,1:7",
        consent: true,
      },
      undefined,
      403,
    );
    const done = await send(design, { action: "direct", base: draft.base });
    assert.equal(done.design.status, "direct");
    assert.equal((await send(dp)).docs.length, 6);
    assert.equal(await work("post-design"), "no_eligible_route");
    const code = base + "/code";
    const build = { action: "build", base: done.base };
    const receipt = await send(code, build);
    assert.equal((await send(code, build)).id, receipt.id);
    const stored = await send(code);
    assert.equal(stored.items.length, 1);
    const bundle = stored.items[0];
    assert.equal(bundle.revision, done.base);
    assert.equal(bundle.sha256.length, 64);
    assert.ok(bundle.files["app.js"].includes("localStorage"));
    const delivery = {
      action: "apply",
      base: done.base,
      artifact: receipt.id,
      repo: "user/sample",
      expected: "a".repeat(40),
      confirm: true,
    };
    await send(code, delivery, undefined, 403);
    const command = (cmd, extra = {}) =>
      one("select public.akai_routing($1,$2,$3)", [
        proof,
        cmd,
        { ...delivery, project: a, ...extra },
      ]);
    const { lease } = await command("reserveDelivery");
    assert.ok(lease);
    assert.equal((await command("reserveDelivery")).error, 409);
    await command("checkDelivery", { lease });
    const result = {
      url: "https://github.com/user/sample/pull/12",
      commit: "b".repeat(40),
      branch: "akai/test",
    };
    await command("finishDelivery", { lease, result });
    assert.deepEqual((await send(code)).items[0].delivery, result);
    assert.deepEqual((await command("reserveDelivery")).prior, result);
    assert.equal(
      (await command("reserveDelivery", { expected: "c".repeat(40) })).error,
      409,
    );
    await login(viewer.uid);
    await send(code, undefined, undefined, 404);
    await login(owner.uid);
    console.log(
      "W3 immutable delivery, manual replay, role checks, concurrent write exclusion and saved receipt passed",
    );
    const changedDesign = async () => {
      const changed = await send(design, {
        action: "save",
        base: done.base,
        layout,
      });
      await send(code, build, undefined, 409);
      assert.equal((await send(code)).ready, false);
      assert.equal(changed.history.length, 3);
      assert.equal(await work("changed-design"), "design_required");
      return changed;
    };
    if (local)
      await quality({
        viewer,
        query,
        one,
        owner,
        login,
        send,
        env,
        proof,
        base,
        a,
        bundle,
        changed: changedDesign,
      });
    else await changedDesign();
    await login(viewer.uid);
    await send(design, undefined, undefined, 404);
    await login(owner.uid);
    console.log(
      "W2 saved screen notes, stale revision, unconfigured Figma, approval, revocation and W3 gate passed",
    );
    console.log(
      "W1 six drafts, edit, gate, repair, comparison, deduplication, project isolation, revoked access and dispute review passed",
    );

    await send(base + "/chat", chat, "request-01", 202);
    await send(
      base + "/chat",
      { ...chat, message: "Changed" },
      "request-01",
      409,
    );
    await send(base + "/brief", {
      ...edit,
      briefVersion: saved.version,
      data: { ...data, facts: "Three staff" },
    });
    const corrected = await send(base + "/brief");
    assert.equal(corrected.draft, null);
    assert.equal(corrected.data.facts, "Three staff");
    await send(base + "/chat", chat, "older-version", 409);
    console.log(
      "W1 brief, correction, conflict, validated analysis, replay and draft invalidation passed",
    );

    assert.equal((await send("tasks/" + job.id)).state, "complete");

    await send(path, { ...request, goal: "Changed" }, "request-01", 409);
    assert.equal(calls, 1);
    shouldFail = true;
    const paused = await send(path, request, "request-02", 202);
    const check = await send("tasks/" + paused.id);
    assert.equal(check.checkpoint.reason, "uncertain");
    await send(
      "tasks/" + paused.id + "/resume",
      { version: check.version },
      "request-03",
      409,
    );
    await send(
      "tasks/" + paused.id + "/resolve",
      { operation: check.operation, evidence: "owner checked test" },
      "request-04",
    );
    assert.equal((await send("tasks/" + paused.id)).state, "cancelled");
    shouldFail = false;
    const allow = env.FREE_ROUTES;
    env.FREE_ROUTES = "[]";
    const held = await send(
      base + "/chat",
      { ...chat, briefVersion: corrected.version },
      "request-05",
      202,
    );
    const before = await send("tasks/" + held.id);
    assert.equal(before.state, "paused");
    env.FREE_ROUTES = allow;
    await send(
      "tasks/" + held.id + "/resume",
      { version: before.version },
      "request-06",
      202,
    );
    assert.equal((await send("tasks/" + held.id)).state, "complete");
    const invalid = await send(base + "/brief");
    assert.equal(invalid.history[0].analysis, null);
    assert.equal(invalid.draft, null);
    console.log(
      "W1 missing route pause and invalid model output after resume passed",
    );
    await send(path, request, "request-07", 429);
    assert.equal(
      (await send("providers")).routes.find((x) => x.id === id).charged,
      3,
    );
    await external({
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
    });
    if (process.env.AKAI_ACCEPTANCE === "1")
      await acceptance({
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
      });
    await send("providers/disable", { route: id });
    assert.equal(calls, 4);
    console.log(
      "Worker + PostgreSQL bridge passed: encrypted key, repeat, conflict, timeout, review, pause, resume, 429, monitoring and disable",
    );
  } finally {
    globalThis.fetch = original;
    await query("reset role");
  }
}
