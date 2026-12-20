// The original Studio spec covers 28 tables. The hosted preview adds three private tables.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

export const migrations = readdirSync("supabase/migrations")
  .filter((name) => name.endsWith(".sql"))
  .sort();
assert.equal(migrations.length, 19);
assert.deepEqual(migrations.slice(-3), [
  "20261220001700_project_memory.sql",
  "20261220001800_revision_status.sql",
  "20261220001900_price_guard.sql",
]);
const spec = readFileSync("documentation/05_BACKEND_SCHEMA.md", "utf8");
const studio = [...spec.matchAll(/[GP] • (\w+)/g)].map((m) => m[1]);
assert.equal(studio.length, 28);
export const expectedTables = [...studio, "project_memory", "revision_grants", "price_guard"].sort();
assert.equal(new Set(expectedTables).size, 31);
