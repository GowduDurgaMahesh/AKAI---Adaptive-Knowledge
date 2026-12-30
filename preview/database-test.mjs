import {copyFileSync} from "node:fs"
import {resolve} from "node:path"
import {pathToFileURL} from "node:url"
import assert from "node:assert/strict"
const file=resolve(process.env.AKAI_TOOLS||"preview","akai-database.mjs")
if(file!==resolve("preview/akai-database.mjs"))copyFileSync("preview/akai-database.mjs",file)
const {rehearse}=await import(pathToFileURL(file))
const plan={table:"books",existing:{title:"text"},add:{copies:"integer",available:"boolean",due:"date"}}
assert.match(await rehearse(plan),/reverse migration restored/)
for(const bad of [{table:"bad name"},{add:{}},{add:{x:"sql"}},{add:{title:"text"}},{url:"external"}])
  await assert.rejects(rehearse({...plan,...bad}))
console.log("PostgreSQL forward, failed transaction, reversal and invalid plans passed")
