// Read-only catalog checks. A listing does not prove free account eligibility.
import {pathToFileURL} from "node:url"

export async function probe(name,env,request=fetch){
  const groq=name==="groq"
  if(!groq&&name!=="cloudflare")throw Error("Choose groq or cloudflare")
  const token=groq?env.GROQ_API_KEY:env.CLOUDFLARE_API_TOKEN
  if(typeof token!=="string"||!/^\S+$/.test(token))return "Missing local credential"
  const account=env.CLOUDFLARE_ACCOUNT_ID
  if(!groq&&(typeof account!=="string"||!/^[0-9a-f]{32}$/.test(account)))return "Invalid account ID"
  const url=groq?"https://api.groq.com/openai/v1/models":
    "https://api.cloudflare.com/client/v4/accounts/"+account+"/ai/models/search?search=gpt-oss&include_deprecated=false"
  try{
    const response=await request(url,{method:"GET",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000),
      headers:{Authorization:"Bearer "+token}})
    if(response.status===401||response.status===403)return "Access denied"
    if(response.status===429)return "Rate limited"
    if(!response.ok)return "Catalog unavailable"
    let size=0
    const chunks=[]
    for await(const part of response.body){
      size+=part.length
      if(size>2000000)return "Catalog too large"
      chunks.push(part)
    }
    const json=JSON.parse(Buffer.concat(chunks).toString())
    const rows=groq?json.data:json.success===true&&json.result
    if(!Array.isArray(rows))return "Invalid catalog"
    const available=["openai/gpt-oss-120b","openai/gpt-oss-20b"].filter(id=>rows.some(r=>
      groq?r?.id===id&&r.active!==false:r?.name==="@cf/"+id))
    return available.length?"Listed · "+available.join(", "):"No matching model listed"
  }catch{return "Catalog unavailable"}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv.length!==3||!["groq","cloudflare"].includes(process.argv[2])){
    console.error("Usage: node akai-providers.mjs groq | cloudflare")
    process.exitCode=1
  }else{
    const result=await probe(process.argv[2],process.env)
    console.log(result)
    console.log("Free quota unverified. Inference disabled. No prompt sent.")
    if(!result.startsWith("Listed"))process.exitCode=1
  }
}
