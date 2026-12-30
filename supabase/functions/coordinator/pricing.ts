export const model="nvidia/nemotron-3.5-lightning:free";
const url="https://openrouter.ai/api/v1/models";
const lifetime=15000;
const idPattern=/^[a-z0-9][a-z0-9._-]{0,79}\/[a-z0-9][a-z0-9._-]{0,119}:free$/i;
const zero=(value:unknown)=>value===0||(typeof value==="string"&&/^0(?:\.0+)?$/.test(value));
type Row={id:string,pricing?:Record<string,unknown>,architecture?:{input_modalities?:string[],output_modalities?:string[]}};
function reason(row:Row){
 const price=row.pricing;
 if(!price||typeof price!=="object"||!["prompt","completion"].every(k=>Object.hasOwn(price,k)))
   return "Missing price evidence";
 if(!Object.values(price).every(zero))return "Nonzero or unrecognized price";
 const a=row.architecture;
 if(!Array.isArray(a?.input_modalities)||!a.input_modalities.includes("text")||
    !Array.isArray(a.output_modalities)||!a.output_modalities.includes("text"))return "Text support unverified";
 return "";
}
class MetadataError extends Error {}
async function metadata(path:string,send:typeof fetch,label:string){
 // Revalidate only public metadata. Never retry inference or override an explicit price.
 for(let attempt=0;;attempt++){
   const start=Date.now();
   try{
     const target=attempt?path+"?refresh="+start:path;
     const response=await send(target,{cache:"no-store",redirect:"error",headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(4500)});
     if(!response.ok){
       if(response.status<500||attempt)throw new MetadataError(label+" returned HTTP "+response.status);
       continue;
     }
     const age=Number(response.headers.get("age")??0);
     const stamp=response.headers.get("date");
     const until=Math.min(start-age*1000,stamp?Date.parse(stamp):start)+lifetime;
     if(!Number.isFinite(until)||age<0||until<=Date.now()+1500||
        (stamp!==null&&Date.parse(stamp)>Date.now()+5000)){
       if(!attempt)continue;
       throw new MetadataError(label+" timestamp is stale or invalid");
     }
     const data=(await response.json())?.data;
     if(!data)throw new MetadataError(label+" response missing data");
     return {data,until};
   }catch(e){
     if(e instanceof MetadataError)throw e;
     if(attempt)throw new MetadataError(label+(e instanceof SyntaxError?" returned invalid JSON":" connection failed or timed out"));
   }
 }
}
export const issue=(e:unknown)=>e instanceof MetadataError?e.message:"Model check unavailable";
type Scope="planning"|"design"|"coding";
type Endpoint={tag?:string,model_id:string,pricing:Row["pricing"],context_length?:number,max_completion_tokens?:number,max_prompt_tokens?:number,supported_parameters?:string[],uptime_last_30m?:number,status?:number};
async function inspect(id:string,scope:Scope,send:typeof fetch){
 const {data,until}=await metadata(url+"/"+id+"/endpoints",send,"Endpoint listing");
 const list:Endpoint[]=data?.endpoints;
 if(!Array.isArray(list)||!list.length||list.some(e=>e?.model_id!==id||reason({id,pricing:e.pricing,architecture:data.architecture})))
   throw new MetadataError("Endpoint pricing unverified");
 const input=scope==="coding"?8192:12288;
 const limits=list.map(e=>e.context_length);
 const context=limits.every(n=>Number.isSafeInteger(n)&&Number(n)>0)?Math.min(...limits.map(Number)):0;
 if(list.some(e=>e.status!=null&&e.status!==0||e.uptime_last_30m===0||
   (e.context_length!=null&&!(e.context_length>=input+4096))||
   (e.max_prompt_tokens!=null&&!(e.max_prompt_tokens>=input))||
   (e.max_completion_tokens!=null&&!(e.max_completion_tokens>=4096))))
   throw new MetadataError("Endpoint unavailable or below workspace limits");
 if(!context&&id!==model)throw new MetadataError("Context capacity unknown");
 const support=(p:string)=>list.every(e=>Array.isArray(e.supported_parameters)&&e.supported_parameters.includes(p));
 const structured=support("structured_outputs")||support("response_format");
 const uptime=list.every(e=>typeof e.uptime_last_30m==="number"&&e.uptime_last_30m>=0&&e.uptime_last_30m<=100)
   ?Math.min(...list.map(e=>e.uptime_last_30m!)):null;
 const fit=scope==="design"?structured:scope==="coding"?support("stop"):context>=65536;
 const feature=scope==="design"?"structured output":scope==="coding"?"stop sequences":"long context";
 let score=(fit?4:0)+(uptime!==null&&uptime>=99?2:0)+(support("max_tokens")?1:0);
 const why=[fit?feature:"text support",context?context+" context":"unknown context",uptime===null?"uptime unreported":uptime+"% uptime (30 min)"];
 // One observed failure affects only planning ties, never an accuracy estimate.
 if(scope==="planning"&&id===model){
   why.push("20 Dec sample: failed single-copy reservation check");
   score-=0.5;
 }
 if(id==="google/gemma-4-26b-a4b-it:free"){
   why.push("20 Dec sample: rate limited");
   score-=0.25;
 }
 const providers=[...new Set(list.map(e=>e.tag).filter((tag):tag is string=>
   typeof tag==="string"&&/^[a-z0-9][a-z0-9._-]{0,70}(?:\/[a-z0-9][a-z0-9._-]{0,70})?$/.test(tag)))].sort();
 return {id,score,why:why.join(" · "),until,providers};
}
export async function discover(send:typeof fetch,scope:Scope="planning",selected=model,compare=false){
 const {data:rows,until:catalogUntil}=await metadata(url,send,"OpenRouter catalog");
 if(!Array.isArray(rows)||!rows.length||rows.length>20000)throw new MetadataError("Invalid OpenRouter catalog");
 const map=new Map<string,string>(),priority=new Map<string,number>();
 for(const row of rows){
   if(typeof row?.id!=="string"||!idPattern.test(row.id)||row.id.startsWith("openrouter/"))continue;
   if(row.id==="liquid/lfm-3-1.7b:free"){
     map.set(row.id,"Model paused after an unconfirmed response. Choose another model");
     continue;
   }
   const params=Array.isArray(row.supported_parameters)?row.supported_parameters:[];
   const match=scope==="design"?params.includes("structured_outputs")||params.includes("response_format"):
     scope==="coding"?params.includes("stop"):row.context_length>=65536;
   priority.set(row.id,(match?2:0)+Number(params.includes("max_tokens")));
   map.set(row.id,map.has(row.id)?"Duplicate model ID":reason(row));
 }
 const candidates=[...map].filter(([,error])=>!error).map(([id])=>id).sort();
 // Only direct :free model IDs from the current catalog are ever interpolated.
 // https://openrouter.ai/docs/guides/routing/model-variants/free
 const shortlist=compare?[...new Set([selected,model,"z-ai/glm-5.3:free",...[...candidates].sort((a,b)=>priority.get(b)!-priority.get(a)!)])].filter(id=>map.get(id)==="").slice(0,6):
   map.get(selected)===""?[selected]:[];
 const results=await Promise.allSettled(shortlist.map(id=>inspect(id,scope,send)));
 const ranked=[];
 let blocked=map.get(selected)??"Selected model absent from free catalog";
 for(const [i,result] of results.entries()){
   if(result.status==="fulfilled")ranked.push(result.value);
   else if(shortlist[i]===selected)blocked=issue(result.reason);
 }
 ranked.sort((a,b)=>b.score-a.score||Number(b.id===model)-Number(a.id===model)||a.id.localeCompare(b.id));
 const until=Math.min(catalogUntil,...ranked.map(r=>r.until));
 return {model:selected,candidates,blocked,source:url,until,ranked,checkedCount:shortlist.length};
}
export type Guard=(action:"status"|"reserve"|"release"|"suspend",ticket:string,remaining:number)=>Promise<string>;
export function guardFor(database:string,secret:string|undefined,send:typeof fetch):Guard{
 return async(action,ticket,remaining)=>{
   if(!secret)throw Error("Guard unavailable");
   const res=await send(database+"/rest/v1/rpc/akai_price_guard",{
     method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(4000),
     headers:{apikey:secret,Authorization:"Bearer "+secret,"Content-Type":"application/json"},
     body:JSON.stringify({action,ticket,remaining})
   });
   if(!res.ok)throw Error("Guard unavailable");
   return await res.json();
 };
}
