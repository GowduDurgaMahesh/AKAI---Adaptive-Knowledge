// The original Studio spec covers 28 tables. The hosted preview adds two private tables.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

export const migrations = readdirSync("supabase/migrations")
  .filter((name) => name.endsWith(".sql"))
  .sort();
assert.equal(migrations.length, 18);
assert.deepEqual(migrations.slice(-2), [
  "20261220001700_project_memory.sql",
  "20261220001800_revision_status.sql",
]);
const spec = readFileSync("documentation/05_BACKEND_SCHEMA.md", "utf8");
const studio = [...spec.matchAll(/[GP] • (\w+)/g)].map((m) => m[1]);
assert.equal(studio.length, 28);
export const expectedTables = [...studio, "project_memory", "revision_grants"].sort();
assert.equal(new Set(expectedTables).size, 30);
