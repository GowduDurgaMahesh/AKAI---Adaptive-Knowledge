import assert from "node:assert/strict";
export async function verifyRouting({
  query,
  one,
  owner,
  viewer,
  a,
  b,
  login,
  database,
}) {
  const proof = crypto.randomUUID();
  await query(
    "select akai.install_worker_verifier(encode(sha256(convert_to($1,'UTF8')),'hex'))",
    [proof],
  );
  await login(owner.uid);
  const rpc = (cmd, args = {}, pass = proof) =>
    one("select public.akai_routing($1,$2,$3)", [pass, cmd, args]);
  assert.equal((await rpc("routes", {}, "wrong")).error, 403);
  const save = async (provider, slot, workspace = null) => {
    const id = crypto.randomUUID();
    const r = await rpc("save", {
      route: id,
      provider,
      slot,
      workspace,
      priority: 1,
      privacy: "private",
      model: "test",
      cipher: "1234",
      nonce: crypto.randomUUID().replaceAll("-", ""),
    });
    assert.equal(r.id, id);
    return id;
  };
  const primary = await save("groq", "primary");
  const override = await save("nvidia", "workspace", 1);
  const routes = (await rpc("routes")).routes;
  assert.deepEqual(
    routes.map((x) => x.id),
    [override, primary],
  );
  assert(!JSON.stringify(routes).includes("cipher"));
  await login(viewer.uid);
  assert.equal((await rpc("brief", { project: a })).error, 404);
  assert.equal((await rpc("disable", { route: primary })).error, 403);
  await login(owner.uid);
  const args = {
    project: a,
    key: "test-key-01",
    goal: "test",
    mode: "manual",
    approved: [primary, override],
    workspace: 1,
    privacy: "private",
  };
  const job = await rpc("submit", args);
  assert.equal((await rpc("submit", args)).replay, true);
  assert.equal((await rpc("submit", { ...args, goal: "changed" })).error, 409);
  const ref = (j) => ({ task: j.id, operation: j.operation });
  const candidates = [
    { id: override, limit: 1 },
    { id: primary, limit: 1 },
  ];
  const claim = (j, list = candidates) =>
    rpc("claim", { ...ref(j), candidates: list });
  assert.equal((await claim(job)).id, override);
  assert.equal((await claim(job)).error, 409);
  assert.equal((await rpc("finish", { ...ref(job), output: "done" })).ok, true);
  assert.equal(
    (await rpc("finish", { ...ref(job), output: "done" })).error,
    409,
  );
  assert.equal((await rpc("status", { task: job.id })).output, "done");
  const backup = await rpc("submit", { ...args, key: "test-key-02" });
  assert.equal((await claim(backup)).id, primary);
  await rpc("unknown", ref(backup));
  const status = await rpc("status", { task: backup.id });
  assert.equal(status.checkpoint.reason, "uncertain");
  assert.equal(
    (
      await rpc("resume", {
        task: backup.id,
        key: "test-key-03",
        version: status.version,
      })
    ).error,
    409,
  );
  assert.equal(
    (await rpc("resolve", { ...ref(backup), evidence: "Recorded by owner" }))
      .ok,
    true,
  );
  const limited = await rpc("submit", { ...args, key: "test-key-04" });
  assert.equal((await claim(limited)).pause, "quota");
  const pause = await rpc("status", { task: limited.id });
  const again = await rpc("resume", {
    task: limited.id,
    key: "test-key-05",
    version: pause.version,
  });
  assert.equal(
    (await claim(again, [{ id: override, limit: 2 }])).pause,
    "quota",
  );
  const noConsent = await rpc("submit", {
    ...args,
    key: "test-key-06",
    approved: [],
  });
  assert.equal((await claim(noConsent)).pause, "no_eligible_route");
  const later = await rpc("submit", {
    ...args,
    key: "test-key-07",
    workspace: 2,
    project: b,
  });
  assert.equal((await claim(later)).pause, "documents_required");
  await login(viewer.uid);
  assert.equal((await rpc("status", { task: job.id })).error, 404);
  await query("reset role");
  assert.equal(
    await one(
      "select sum(used+reserved)::int from akai.quota_windows where bucket like 'account:%'",
    ),
    2,
  );
  console.log(
    database,
    "routing, idempotency, consent, quota fallback, timeout recovery, document gate and role checks passed",
  );
}
