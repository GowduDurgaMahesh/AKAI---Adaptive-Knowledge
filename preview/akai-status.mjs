// Node 20+. Set AKAI_REVISION_KEY privately. No command-line secrets.
import {createInterface} from "node:readline"
import {pathToFileURL} from "node:url"
export async function status(key,send=fetch){
  const failed={status:"unavailable"}
  if(!/^akai_r_[0-9a-f]{64}$/.test(key))return failed
  try{
    const response=await send("https://gogrmssfeppezytujztb.supabase.co/rest/v1/rpc/akai_revision_status",{
      method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000),
      headers:{apikey:"sb_publishable_TxCBzlOAswuxz-Bhr6qPTA_QSGGzkvq","Content-Type":"application/json"},
      body:JSON.stringify({token:key})
    })
    if(!response.ok)return failed
    const {status,revision,remaining}=await response.json()
    if(status==="denied")return {status}
    return status==="ok"&&Number.isSafeInteger(revision)&&revision>0&&Number.isInteger(remaining)&&remaining>=0&&remaining<20?{status,revision,remaining}:failed
  }catch{return failed}
}
export function server(read){
  let ready=false,started=false
  const tool={name:"akai_revision_status",description:"Check one saved revision. Consumes one check.",inputSchema:{type:"object",properties:{},additionalProperties:false}}
  return async msg=>{
    const {id,method,params={}}=msg??{}
    const error=(code,message)=>({jsonrpc:"2.0",id:id??null,error:{code,message}})
    if(msg?.jsonrpc!=="2.0"||typeof method!=="string")return error(-32600,"Invalid request")
    if(id===undefined){if(started&&method==="notifications/initialized")ready=true;return}
    let result
    if(method==="initialize"){
      started=true
      result={protocolVersion:"2025-06-18",capabilities:{tools:{}},serverInfo:{name:"akai-status",version:"1.0.0"}}
    }else if(method==="ping")result={}
    else if(!ready)return error(-32600,"Initialize first")
    else if(method==="tools/list")result={tools:[tool]}
    else if(method==="tools/call"){
      const args=params?.arguments===undefined?{}:params.arguments
      if(params?.name!==tool.name||!args||typeof args!=="object"||Array.isArray(args)||Object.keys(args).length)return error(-32602,"Expected status tool with no arguments")
      const value=await read()
      result={content:[{type:"text",text:JSON.stringify(value)}],isError:value.status!=="ok"}
    }else return error(-32601,"Unknown method")
    return {jsonrpc:"2.0",id,result}
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const read=()=>status(process.env.AKAI_REVISION_KEY)
  if(process.argv[2]==="--mcp"){
    const reply=server(read)
    for await(const line of createInterface({input:process.stdin})){
      try{
        const output=await reply(JSON.parse(line))
        if(output)console.log(JSON.stringify(output))
      }catch{console.log(JSON.stringify({jsonrpc:"2.0",id:null,error:{code:-32700,message:"Parse error"}}))}
    }
  }else{
    const value=await read()
    console.log(JSON.stringify(value))
    if(value.status!=="ok")process.exitCode=1
  }
}
