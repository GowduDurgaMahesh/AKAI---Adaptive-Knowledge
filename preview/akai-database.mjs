// Disposable PostgreSQL rehearsal. Accepts a structured plan, never raw SQL.
import {PGlite} from "@electric-sql/pglite"
import {readFileSync,statSync} from "node:fs"
import {pathToFileURL} from "node:url"
import assert from "node:assert/strict"

function columns(spec){
  assert(spec&&typeof spec==="object"&&!Array.isArray(spec))
  const fields=Object.entries(spec)
  assert(fields.length>0&&fields.length<=24)
  for(const [key,type] of fields){
    assert(/^[a-z][a-z0-9_]{0,39}$/.test(key)&&key!=="id")
    assert(["integer","text","boolean","date"].includes(type))
  }
  return fields.map(([key,type])=>'"'+key+'" '+type)
}
export async function rehearse(plan){
  assert.deepEqual(Object.keys(plan).sort(),["add","existing","table"])
  assert(typeof plan.table==="string"&&/^[a-z][a-z0-9_]{0,39}$/.test(plan.table))
  const table='"'+plan.table+'"',base=columns(plan.existing),added=columns(plan.add)
  const db=new PGlite()
  try{
    await db.exec("CREATE TABLE "+table+" (id integer primary key,"+base.join(",")+"); INSERT INTO "+table+" (id) VALUES (1),(2)")
    const state=async conn=>({
      columns:(await conn.query("SELECT column_name,data_type FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position",[plan.table])).rows,
      records:(await conn.query("SELECT * FROM "+table+" ORDER BY id")).rows
    })
    const before=await state(db)
    async function migrate(tx){
      for(const field of added)await tx.exec("ALTER TABLE "+table+" ADD COLUMN "+field)
    }
    await assert.rejects(db.transaction(async tx=>{
      await migrate(tx)
      await tx.exec("DELETE FROM "+table+" WHERE id=2; INSERT INTO "+table+" (id) VALUES (1)")
    }),e=>e.code==="23505")
    assert.deepEqual(await state(db),before)
    await db.transaction(migrate)
    const deployed=await state(db)
    assert.deepEqual(deployed.columns.map(c=>c.column_name),["id",...Object.keys(plan.existing),...Object.keys(plan.add)])
    assert.deepEqual(deployed.records.map(r=>r.id),[1,2])
    await db.transaction(async tx=>{
      for(const key of Object.keys(plan.add).reverse())await tx.exec("ALTER TABLE "+table+' DROP COLUMN "'+key+'"')
    })
    assert.deepEqual(await state(db),before)
    return "Local PostgreSQL · failed transaction restored · migration verified · reverse migration restored schema and two fictional rows"
  }finally{await db.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    assert(process.argv.length===3&&statSync(process.argv[2]).size<=8192)
    console.log(await rehearse(JSON.parse(readFileSync(process.argv[2],"utf8"))))
  }catch{
    console.error("Rehearsal failed. Check the plan, unique column names and supported types. No remote database was accessed.")
    process.exitCode=1
  }
}
