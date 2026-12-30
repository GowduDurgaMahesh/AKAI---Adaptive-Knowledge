// Run from a trusted folder outside any repository. No third-party packages.
import {execFileSync} from "node:child_process"
import {writeFile} from "node:fs/promises"
import {pathToFileURL} from "node:url"

function check(condition){if(!condition)throw Error("Invalid request or provider response")}
const label=s=>typeof s==="string"&&/^[\p{L}\p{N} _+.#()-]{1,48}$/u.test(s)&&s.trim()&&!/^(gh[pousr]_|github_pat_|figd_|sb[p_]|AKIA|ASIA|Bearer )/i.test(s)
export async function snapshot([provider,...args],env,request,run){
  const [id,name]=args
  check(args.length===(["Cloudflare","AWS"].includes(provider)?2:1))
  async function get(url,key){
    const token=env[key]
    check(typeof token==="string"&&/^\S+$/.test(token))
    const headers=key==="FIGMA_TOKEN"?{"X-Figma-Token":token}:{Authorization:"Bearer "+token}
    const response=await request(url,{headers,method:"GET",redirect:"error",signal:AbortSignal.timeout(15000)})
    check(response.ok)
    const chunks=[]
    let size=0
    for await(const chunk of response.body){
      size+=chunk.length
      check(size<=4000000)
      chunks.push(chunk)
    }
    return JSON.parse(Buffer.concat(chunks).toString())
  }
  let values
  if(provider==="GitHub"){
    check(/^[\w-]+\/[\w.-]+$/.test(id)&&!id.includes("..")&&!id.endsWith("/."))
    const repo=await get("https://api.github.com/repos/"+id,"GITHUB_TOKEN")
    check(repo.private===false&&repo.full_name?.toLowerCase()===id.toLowerCase())
    values=[repo.language??"Unknown",repo.archived===true?"Archived":"Active"]
  }else if(provider==="Figma"){
    check(/^[a-zA-Z0-9_-]{5,100}$/.test(id))
    const file=await get("https://api.figma.com/v1/files/"+id+"?depth=2","FIGMA_TOKEN")
    values=[...new Set(file.document.children.flatMap(page=>page.children||[])
      .filter(n=>n.type==="FRAME"&&label(n.name)).map(n=>n.name))].slice(0,8)
  }else if(provider==="Supabase"){
    check(/^[a-z0-9]{20}$/.test(id))
    const project=await get("https://api.supabase.com/v1/projects/"+id,"SUPABASE_ACCESS_TOKEN")
    check((project.ref??project.id)===id)
    values=[project.region,project.status]
  }else if(provider==="Cloudflare"){
    check(/^[a-f0-9]{32}$/.test(id)&&/^[a-z0-9-]{1,63}$/.test(name))
    const pages=await get("https://api.cloudflare.com/client/v4/accounts/"+id+"/pages/projects/"+name,"CLOUDFLARE_API_TOKEN")
    check(pages.success===true&&pages.result.name===name)
    const latest=pages.result.latest_deployment
    values=latest?[latest.environment,latest.latest_stage.status]:["None","No deployment"]
  }else if(provider==="AWS"){
    check(/^[a-z]{2}(-[a-z]+)+-\d+$/.test(id)&&/^[A-Za-z][A-Za-z0-9-]{0,127}$/.test(name))
    const types=JSON.parse(run("aws",["cloudformation","list-stack-resources","--region",id,"--stack-name",name,
      "--query","StackResourceSummaries[].ResourceType","--output","json","--no-cli-pager"],
      {timeout:20000,stdio:["ignore","pipe","pipe"],encoding:"utf8",shell:false}))
    check(Array.isArray(types))
    values=[...new Set(types.filter(v=>/^AWS::\w+::\w+$/.test(v)))].slice(0,8)
  }else throw Error("Unknown provider")
  check(values.length&&values.every(v=>provider==="AWS"||label(v)))
  check(!values.some(v=>["GITHUB_TOKEN","FIGMA_TOKEN","SUPABASE_ACCESS_TOKEN","CLOUDFLARE_API_TOKEN"].some(k=>env[k]&&v.includes(env[k]))))
  return {format:"akai-reference-1",provider,values}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const result=await snapshot(process.argv.slice(2),process.env,fetch,execFileSync)
    const file="AKAI-"+result.provider+"-"+Date.now()+".json"
    await writeFile(file,JSON.stringify(result,null,2),{mode:0o600,flag:"wx"})
    console.log("Review before importing:",file)
  }catch{
    console.error("No snapshot available. Check provider, target, read access, response size and output folder. Never paste credentials into AKAI.")
    process.exitCode=1
  }
}
