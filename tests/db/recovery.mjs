import { expectedTables } from "./schema-contract.mjs";
import assert from "node:assert/strict";
import {
  createHash,
  randomBytes,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { execFileSync } from "node:child_process";
import { writeFileSync, readFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

// Only the disposable cluster created by verify.mjs. Never accepts an external DSN or a user archive.
export async function rehearse({ client, base, data, start, stop }) {
  const snapshot = async () => {
    const results = [];
    for (const database of ["first_build", "second_build"]) {
      const db = client(database);
      await db.connect();
      try {
        const { rows } = await db.query(
          "select schemaname,tablename,rowsecurity from pg_tables where schemaname in ('akai','auth','storage') order by 1,2",
        );
        assert.equal(
          rows.filter((t) => t.schemaname === "akai" && t.rowsecurity).length,
          expectedTables.length,
        );
        const hashes = [];
        for (const { schemaname, tablename } of rows) {
          assert.match(schemaname + tablename, /^[a-z_0-9]+$/);
          const records = await db.query(
            "select to_jsonb(t)::text as line from " +
              schemaname +
              "." +
              tablename +
              ' t order by to_jsonb(t)::text collate "C"',
          );
          hashes.push(
            createHash("sha256")
              .update(JSON.stringify(records.rows))
              .digest("hex"),
          );
        }
        const mem = await db.query(
          "select sha256 from akai.document_versions where kind='memory' and sha256=akai.fingerprint(body) order by 1",
        );
        assert.ok(mem.rowCount >= 2);
        const privileges = await db.query(
          "select has_table_privilege('anon','akai.document_versions','SELECT') as anon,has_table_privilege('authenticated','akai.document_versions','SELECT') as direct",
        );
        assert.deepEqual(privileges.rows, [{ anon: false, direct: true }]);
        await db.query("set role authenticated");
        assert.equal(
          (await db.query("select count(*) as n from akai.document_versions"))
            .rows[0].n,
          "0",
        );
        await db.query("reset role");
        results.push({ database, rows, hashes, memory: mem.rows });
      } finally {
        await db.end();
      }
    }
    return results;
  };
  const before = await snapshot();
  stop();
  const archive = join(base, "cluster.enc"),
    recovered = join(base, "recovered");
  const secret = randomBytes(32),
    iv = randomBytes(12);
  const seal = createCipheriv("aes-256-gcm", secret, iv);
  const tar = execFileSync("tar", ["-C", data, "-czf", "-", "."], {
    maxBuffer: 128 * 1024 * 1024,
  });
  writeFileSync(
    archive,
    Buffer.concat([seal.update(tar), seal.final(), seal.getAuthTag()]),
    { mode: 0o600 },
  );
  tar.fill(0);
  const open = (bytes) => {
    const box = createDecipheriv("aes-256-gcm", secret, iv);
    box.setAuthTag(bytes.subarray(-16));
    return Buffer.concat([box.update(bytes.subarray(0, -16)), box.final()]);
  };
  const broken = readFileSync(archive);
  broken[0] ^= 1;
  assert.throws(() => open(broken));
  mkdirSync(recovered, { mode: 0o700 });
  const raw = open(readFileSync(archive));
  execFileSync("tar", ["-C", recovered, "-xzf", "-"], { input: raw });
  raw.fill(0);
  secret.fill(0);
  start(recovered);
  try {
    const after = await snapshot();
    assert.deepEqual(after, before);
    const evidence = {
      scope: "Disposable PostgreSQL only. No production data or keys retained.",
      coldRestore: true,
      tamperRejected: true,
      unassignedDocumentReadDenied: true,
      databases: after.map((d) => ({
        database: d.database,
        tablesCompared: d.hashes.length,
        rlsTables: expectedTables.length,
        verifiedMemoryRows: d.memory.length,
        matched: true,
      })),
    };
    writeFileSync(
      join(process.env.EVIDENCE_DIR, "Recovery.json"),
      JSON.stringify(evidence, null, 2),
    );
    console.log(
      "Encrypted cold restore, tamper rejection, table comparison and memory verification passed",
    );
  } finally {
    stop();
    rmSync(archive, { force: true });
  }
}
