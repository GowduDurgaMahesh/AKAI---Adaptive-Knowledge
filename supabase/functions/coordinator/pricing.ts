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
async function metadata(path:string,send:typeof fetch){
 const start=Date.now();
 const response=await send(path,{cache:"no-store",redirect:"error",headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(7000)});
 const age=Number(response.headers.get("age")??0);
 const stamp=response.headers.get("date");
 if(!response.ok||!Number.isFinite(age)||age<0||age>=15||
    (stamp!==null&&!(Math.abs(start-Date.parse(stamp))<lifetime)))throw Error("Catalog unavailable or stale");
 const until=Math.min(start-age*1000,stamp?Date.parse(stamp):start)+lifetime;
 return {data:(await response.json())?.data,until};
}
export async function discover(send:typeof fetch){
 const {data:rows,until:catalogUntil}=await metadata(url,send);
 let until=catalogUntil;
 if(!Array.isArray(rows)||!rows.length||rows.length>20000)throw Error("Invalid catalog");
 const map=new Map<string,string>();
 for(const row of rows){
   if(typeof row?.id!=="string"||!idPattern.test(row.id))continue;
   map.set(row.id,map.has(row.id)?"Duplicate model ID":reason(row));
 }
 const candidates=[...map].filter(([,error])=>!error).map(([id])=>id).sort();
 // OpenRouter's documented :free variant covers the request when the optional
 // request unit is omitted. Confirm every endpoint on the approved route.
 // https://openrouter.ai/docs/guides/routing/model-variants/free
 let blocked=map.get(model)??"Approved model absent";
 if(!blocked){
   const details=await metadata(url+"/"+model+"/endpoints",send);
   until=Math.min(until,details.until);
   const endpoints=details.data?.endpoints;
   if(!Array.isArray(endpoints)||!endpoints.length||
      endpoints.some(e=>e?.model_id!==model||reason({id:model,pricing:e.pricing,architecture:details.data.architecture})))
     blocked="Endpoint pricing unverified";
 }
 return {model,candidates,blocked,source:url,until};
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
