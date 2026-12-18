import { bridge } from "./bridge.mjs";
import { verifyRouting } from "./routing.mjs";
import { execFileSync } from "node:child_process";
import {
  writeFileSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import pg from "pg";
const base = mkdtempSync(join(tmpdir(), "akai-db-"));
const data = join(base, "data");
const run = (exe, ...args) =>
  execFileSync(join(process.env.PGBIN || "", exe), args, { encoding: "utf8" });
const password = crypto.randomUUID() + crypto.randomUUID();
const port = 20000 + Math.floor(Math.random() * 30000);
const client = (database) =>
  new pg.Client({
    host: "127.0.0.1",
    user: "postgres",
    database,
    port,
    password,
  });
const migrations = readdirSync("supabase/migrations")
  .filter((n) => n.endsWith(".sql"))
  .sort();
assert.equal(migrations.length, 16);
let started = false,
  active = data;
function stop() {
  run("pg_ctl", "-D", active, "-m", "fast", "-w", "stop");
  started = false;
}
function start(path) {
  active = path;
  run(
    "pg_ctl",
    "-D",
    active,
    "-l",
    join(base, "log"),
    "-o",
    "-c listen_addresses=127.0.0.1 -c unix_socket_directories='' -p " + port,
    "-w",
    "start",
  );
  started = true;
}
try {
  writeFileSync(join(base, "pw"), password + "\n", { mode: 0o600 });
  run(
    "initdb",
    "-D",
    data,
    "-U",
    "postgres",
    "-A",
    "scram-sha-256",
    "--pwfile=" + join(base, "pw"),
    "--no-locale",
    "-E",
    "UTF8",
  );
  start(data);
  const root = client("postgres");
  await root.connect();
  console.log((await root.query("show server_version")).rows);
  await root.query("create role anon; create role authenticated");
  for (const database of ["first_build", "second_build"]) {
    await root.query("create database " + database);
    const db = client(database);
    await db.connect();
    const query = (sql, args) => db.query(sql, args);
    const one = async (sql, args) =>
      Object.values((await query(sql, args)).rows[0])[0];
    const rejects = (sql, code) => assert.rejects(query(sql), { code });
    try {
      await query(readFileSync("tests/db/fixture.sql", "utf8"));
      for (const name of migrations) {
        const sql = readFileSync("supabase/migrations/" + name, "utf8");
        if (name === migrations[4]) {
          await query("begin");
          await query(sql);
          await rejects("select 1/0", "22012");
          await query("rollback");
          assert.equal(await one("select to_regclass('akai.releases')"), null);
          assert.equal(await one("select count(*) from storage.buckets"), "0");
        }
        await query("begin");
        await query(sql);
        await query("commit");
      }
      console.log(database, "migrations + rollback passed");
      await checks({ one, query, rejects, database });
    } finally {
      await db.end();
    }
  }
  await root.end();
  if (process.env.AKAI_RESTORE === "1") {
    const { rehearse } = await import("./recovery.mjs");
    await rehearse({ client, base, data, start, stop });
  }
} finally {
  if (started) run("pg_ctl", "-D", active, "-m", "immediate", "-w", "stop");
  rmSync(base, { recursive: true, force: true });
}
async function checks({ one, query, rejects, database }) {
  const count = (table) => one("select count(id)::int from akai." + table);
  const tableNames = (
    await query(
      "select relname from pg_class where relnamespace='akai'::regnamespace and relkind='r' and relrowsecurity",
    )
  ).rows.map((x) => x.relname);
  const spec = readFileSync("documentation/05_BACKEND_SCHEMA.md", "utf8");
  const names = [...spec.matchAll(/[GP] • (\w+)/g)].map((m) => m[1]);
  assert.equal(names.length, 28);
  assert.deepEqual(tableNames.sort(), names.sort());
  assert.equal(
    await one("select count(*)::int from pg_tables where schemaname='akai'"),
    28,
  );
  let serial = 100;
  const account = async (role) => {
    const uid = crypto.randomUUID();
    await query("insert into auth.users values($1)", [uid]);
    const sub = String(++serial);
    await query("insert into auth.identities values($1,'github',$2)", [
      uid,
      sub,
    ]);
    await query("insert into auth.sessions values($1,$1)", [uid]);
    if (sub === "101") {
      await rejects(
        "select akai.bootstrap_owner('" + uid + "','999')",
        "P0001",
      );
      return {
        uid,
        id: await one("select akai.bootstrap_owner($1,$2)", [uid, sub]),
      };
    }
    const id = await one(
      "insert into akai.accounts(auth_user_id,github_subject,display_name,role,state) values($1,$2,'Test',$3,'active') returning id",
      [uid, sub, role],
    );
    return { id, uid };
  };
  const owner = await account("owner"),
    editor = await account("collaborator"),
    viewer = await account("collaborator");
  await assert.rejects(account("owner"), { code: "23505" });
  await rejects(
    "update akai.accounts set state='suspended' where role='owner'",
    "P0001",
  );
  const create = (key, title) =>
    "select akai.create_project('" +
    owner.id +
    "','" +
    key +
    "','" +
    title +
    "','Test','{}','manual')";
  const a = await one(create("req1", "A")),
    b = await one(create("req2", "B"));
  assert.equal(await one(create("req1", "A")), a);
  await rejects(create("req1", "Changed"), "P0001");
  assert.equal(await count("projects"), 2);
  await rejects("delete from akai.audit_events", "P0001");
  for (const [person, role] of [
    [editor, "editor"],
    [viewer, "viewer"],
  ]) {
    await query(
      "insert into akai.memberships(project_id,account_id,role,state,granted_by) values($1,$2,$3,'active',$4)",
      [a, person.id, role, owner.id],
    );
  }
  if (process.env.AKAI_STOCK === "1")
    await (
      await import("./stock.mjs")
    ).stock({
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
    });
  const task = await one(
    "insert into akai.tasks(project_id,actor_id,goal,constraints,mode,state,stage,checkpoint) values($1,$2,'Goal','{}','manual','queued','intake','{}') returning id",
    [a, editor.id],
  );
  assert.equal(
    await one("update akai.tasks set stage='research' returning version"),
    2,
  );
  await rejects(
    "insert into akai.messages(project_id,task_id,sender,body,kind) values('" +
      b +
      "','" +
      task +
      "','assistant','example','question')",
    "23503",
  );
  await query(
    "insert into storage.objects values ('akai-private','private-example'),('other','control')",
  );
  await query("set role anon");
  await rejects("select id from akai.projects", "42501");
  await query("reset role");
  for (const [person, projects, tasks] of [
    [owner, 2, 1],
    [editor, 1, 1],
    [viewer, 1, 0],
  ]) {
    await query("select set_config('request.jwt.claim.sub',$1,false)", [
      person.uid,
    ]);
    await query("set role authenticated");
    assert.equal(await count("projects"), projects);
    assert.equal(await count("tasks"), tasks);
    assert.equal(
      await one("select name from storage.objects order by name desc limit 1"),
      "control",
    );
    await rejects(
      "insert into storage.objects values ('akai-private','new')",
      "42501",
    );
    await rejects("select * from akai.secrets", "42501");
    await rejects("update akai.tasks set stage='changed'", "42501");
    await rejects(create("req3", "forbidden"), "42501");
    await query("reset role");
  }
  await login(editor.uid);
  assert.deepEqual(
    (await one("select public.akai_activity($1)", [a])).items.map((x) => x.id),
    [task],
  );
  await query("reset role");
  await query(
    "update akai.memberships set state='revoked',revoked_at=now() where account_id=$1",
    [editor.id],
  );
  await query("select set_config('request.jwt.claim.sub',$1,false)", [
    editor.uid,
  ]);
  await query("set role authenticated");
  assert.equal(await count("tasks"), 0);
  assert.equal(await count("projects"), 0);
  await query("reset role");
  const revision = await one(
    "insert into akai.revisions(project_id,task_id,manifest_hash,snapshot) values($1,$2,'manifest','{}') returning id",
    [a, task],
  );
  await rejects(
    "update akai.projects set current_revision_id='" +
      revision +
      "' where id='" +
      b +
      "'",
    "23503",
  );
  const operation = await one(
    "insert into akai.operations(project_id,actor_ref,dedup_key,request_hash,kind,state,payload,attempts,due_at,result) values($1,'test','a','hash','design','queued','{}',0,now(),'{}') returning id",
    [a],
  );
  const design =
    "insert into akai.runs(project_id,task_id,revision_id,workspace,attempt,state,operation_id,details) values('" +
    a +
    "','" +
    task +
    "','" +
    revision +
    "',2,1,'queued','" +
    operation +
    "','{}')";
  await rejects(design, "P0001");
  for (const kind of [
    "prd",
    "trd",
    "app_flow",
    "ui_ux_brief",
    "backend_schema",
    "implementation_plan",
  ]) {
    const document = await one(
      "insert into akai.document_versions(project_id,kind,body,sha256) values($1,$2,'test','fixture') returning id",
      [a, kind],
    );
    await query(
      "insert into akai.revision_docs(project_id,kind,document_id,revision_id) values($1,$2,$3,$4)",
      [a, kind, document, revision],
    );
  }
  await rejects(design, "P0001");
  await rejects(
    "update akai.document_versions set body='replacement'",
    "P0001",
  );
  console.log(database, "six-document gate and immutable content passed");
  const window = await one(
    "insert into akai.quota_windows(bucket,window_start,window_end,unit,ceiling,reserved,used) values('test',now(),now()+interval '1 hour','requests',1,0,0) returning id",
  );
  const second = client(database);
  await second.connect();
  try {
    const results = await Promise.all([
      query("select akai.reserve_units($1,1) ok", [window]),
      second.query("select akai.reserve_units($1,1) ok", [window]),
    ]);
    assert.deepEqual(results.map((r) => r.rows[0].ok).sort(), [false, true]);
  } finally {
    await second.end();
  }
  console.log(
    database,
    "28 tables + RLS, owner, replay, audit, revision counter, FK isolation, membership, storage, revocation and concurrent quota checks passed",
  );
  await verifyRouting({ query, one, owner, viewer, a, b, login, database });
  if (process.env.AKAI_BRIDGE === "1") {
    const site = client(database);
    await site.connect();
    try {
      await site.query("set role anon");
      const single = async (sql, args) =>
        sql.includes("public.akai_site(") || sql.includes("public.akai_client(")
          ? Object.values((await site.query(sql, args)).rows[0])[0]
          : one(sql, args);
      await bridge({ query, one: single, owner, login, a, b, viewer, editor });
    } finally {
      await site.end();
    }
  }
  await login(owner.uid);
  const feed = () => one("select public.akai_activity($1)", [a]);
  const activity = await feed();
  assert.ok(activity.items.length > 0);
  for (const x of activity.items)
    assert.deepEqual(Object.keys(x).sort(), [
      "actor",
      "id",
      "kind",
      "outcome",
      "stamp",
    ]);
  await login(viewer.uid);
  assert.equal((await feed()).error, 404);
  await login(editor.uid);
  assert.equal((await feed()).error, 404);
  await query("reset role");
  console.log(
    database,
    "redacted activity, owner, editor and denied viewer passed",
  );
  const invitee = crypto.randomUUID();
  await query("insert into auth.users values($1)", [invitee]);
  await query("insert into auth.identities values($1,'github','905')", [
    invitee,
  ]);
  await query("insert into auth.sessions values($1,$1)", [invitee]);
  async function login(id) {
    await query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await query("set role authenticated");
  }
  const rpc = (cmd, args = {}) =>
    one("select public.akai_access($1,$2)", [cmd, args]);
  const issue = async () => {
    await login(owner.uid);
    const result = await rpc("invite", {
      project: a,
      subject: "905",
      role: "editor",
      hours: 24,
    });
    assert.equal(result.status, "issued");
    return { token: result.token };
  };
  await query("set role anon");
  await rejects("select public.akai_access('session')", "42501");
  await login(owner.uid);
  await rejects("select akai.bootstrap_owner(auth.uid(),'905')", "42501");
  const newProject = { name: "First", goal: "Demo", key: "test-key" };
  assert.equal(
    (await rpc("create", newProject)).id,
    (await rpc("create", newProject)).id,
  );
  const expired = await issue();
  await query("reset role");
  await query(
    "update akai.invitations set created_at=now()-interval '2 days',expires_at=now()-interval '1 day'",
  );
  await login(invitee);
  assert.equal((await rpc("accept", expired)).status, "invalid");
  const cancelled = await issue();
  const list = () => rpc("members", { project: a });
  const pending = (await list()).items.find((x) => x.subject === "905");
  assert.equal(
    (await rpc("cancel", { project: a, id: pending.id })).status,
    "revoked",
  );
  await login(invitee);
  assert.equal((await rpc("accept", cancelled)).status, "invalid");
  const declined = await issue();
  await login(invitee);
  assert.equal((await rpc("decline", declined)).status, "declined");
  assert.equal((await rpc("accept", declined)).status, "invalid");
  const invite = await issue();
  await login(viewer.uid);
  assert.equal((await rpc("accept", invite)).status, "wrong_account");
  await login(invitee);
  assert.equal((await rpc("session")).status, "denied");
  assert.equal((await rpc("inspect", invite)).project, "A");
  const parallel = client(database);
  await parallel.connect();
  try {
    await parallel.query(
      "select set_config('request.jwt.claim.sub',$1,false)",
      [invitee],
    );
    await parallel.query("set role authenticated");
    const both = await Promise.all([
      rpc("accept", invite),
      parallel
        .query("select public.akai_access('accept',$1) r", [invite])
        .then((r) => r.rows[0].r),
    ]);
    assert.deepEqual(both.map((r) => r.status).sort(), ["accepted", "invalid"]);
  } finally {
    await parallel.end();
  }
  assert.deepEqual(
    (await rpc("session")).projects.map((x) => x.id),
    [a],
  );
  assert.equal((await rpc("accept", invite)).status, "invalid");
  assert.equal((await rpc("members", { project: a })).status, "denied");
  assert.equal((await rpc("create", newProject)).status, "denied");
  await login(owner.uid);
  if (process.env.AKAI_INCIDENT === "1") {
    assert.ok((await rpc("session")).projects.length);
    await query("reset role");
    await query(readFileSync("ops/pause.sql", "utf8"));
    await login(owner.uid);
    await rejects("select public.akai_access('session','{}')", "42501");
    assert.equal(await one("select count(id) from akai.projects"), "0");
    assert.equal(await one("select count(*) from akai.document_versions"), "0");
    assert.equal(
      await one(
        "select count(*) from pg_policies where schemaname='akai' and policyname='studio_incident_pause'",
      ),
      "15",
    );
    await query("reset role");
    await query("set role anon");
    await rejects("select public.akai_client('x','x','{}')", "42501");
    await query("reset role");
    assert.equal(
      await one(
        "select has_function_privilege('anon','public.akai_site(text,text,text)','execute')",
      ),
      true,
    );
    await query(readFileSync("ops/resume.sql", "utf8"));
    await login(owner.uid);
    assert.ok((await rpc("session")).projects.length);
    console.log(
      database,
      "incident pause, owner and external denial, separate site grant and recovery passed",
    );
  }
  const person = (await list()).items.find((x) => x.subject === "905");
  assert.equal(
    (await rpc("revoke", { project: a, id: person.id })).status,
    "revoked",
  );
  await login(invitee);
  assert.equal((await rpc("session")).projects.length, 0);
  await query("reset role");
  await query("delete from auth.sessions where user_id=$1", [invitee]);
  await login(invitee);
  assert.equal((await rpc("session")).status, "denied");
  await query("reset role");
  console.log(
    database,
    "invite expiry, cancellation, decline, wrong identity, concurrent use, replay, roles, revocation and session end passed",
  );
}
