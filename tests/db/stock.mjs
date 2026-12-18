import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
export async function stock({
  database,
  query,
  one,
  login,
  owner,
  editor,
  viewer,
  a,
  b,
  client,
  rejects,
}) {
  await query(readFileSync("examples/shared-stock/preview.sql", "utf8"));
  await query("insert into stock_preview.enabled values($1),($2)", [a, b]);
  const call = (args) => one("select public.akai_stock($1,$2,$3,$4,$5)", args);
  const read = (pid = a) => call([pid, null, null, null, null]);
  const put = (n, v, op = crypto.randomUUID()) => [a, "USB-64", n, v, op];
  await query("set role anon");
  await rejects("select public.akai_stock(null)", "42501");
  await query("reset role");
  await login(owner.uid);
  const first = put(4, 0);
  assert.equal((await call(first)).replay, false);
  assert.equal((await call(first)).replay, true);
  assert.equal((await call(put(5, 0, first[4]))).status, "mismatch");
  assert.equal((await call(put(100000, 1))).status, "invalid");
  await query("reset role");
  await login(viewer.uid);
  assert.equal((await read()).editable, false);
  assert.equal((await call(put(2, 1))).status, "denied");
  await rejects("select * from stock_preview.items", "42501");
  await query("reset role");
  await login(editor.uid);
  assert.equal((await read()).items[0].quantity, 4);
  assert.equal((await read(b)).status, "denied");
  const peer = client(database);
  await peer.connect();
  try {
    await peer.query("select set_config('request.jwt.claim.sub',$1,false)", [
      owner.uid,
    ]);
    await peer.query("set role authenticated");
    const [x, y] = await Promise.all([
      call(put(6, 1)),
      peer.query("select public.akai_stock($1,$2,$3,$4,$5) as r", put(7, 1)),
    ]);
    assert.deepEqual([x.status, y.rows[0].r.status].sort(), [
      "conflict",
      "saved",
    ]);
    const result = await read();
    assert.equal(result.items[0].version, 2);
    assert.equal(result.items[0].quantity, x.status === "saved" ? 6 : 7);
  } finally {
    await peer.end();
  }
  await query("reset role");
  await query("begin");
  await query("delete from auth.sessions where user_id=$1", [editor.uid]);
  await login(editor.uid);
  assert.equal((await read()).status, "denied");
  await query("rollback");
  await query("reset role");
  await query(readFileSync("ops/pause.sql", "utf8"));
  await login(owner.uid);
  assert.equal((await read()).status, "paused");
  await query("reset role");
  await query(readFileSync("ops/resume.sql", "utf8"));
  await login(owner.uid);
  assert.equal((await read()).items[0].version, 2);
  await query("reset role");
  assert.equal(await one("select count(*) from stock_preview.receipts"), "2");
  if (process.env.EVIDENCE_DIR)
    writeFileSync(
      join(process.env.EVIDENCE_DIR, database + "-stock.json"),
      JSON.stringify(
        {
          database,
          roles: ["owner", "editor", "viewer"],
          scope: "local PostgreSQL with fixture identities",
          twoWriters: ["saved", "conflict"],
          receiptCount: 2,
          replaySafe: true,
          invalidQuantityBlocked: true,
          unassignedProjectBlocked: true,
          endedSessionBlocked: true,
          incidentPause: true,
        },
        null,
        2,
      ),
    );
  console.log(
    database,
    "shared stock permissions, replay, race, session loss and incident pause passed",
  );
}
