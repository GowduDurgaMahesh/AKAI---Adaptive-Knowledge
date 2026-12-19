const host="https://gowdudurgamahesh.github.io";
const database="https://gogrmssfeppezytujztb.supabase.co";
const publishable="sb_publishable_TxCBzlOAswuxz-Bhr6qPTA_QSGGzkvq";
const model="nvidia/nemotron-3.5-lightning:free";
const headers={"Access-Control-Allow-Origin":host,"Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store","Vary":"Origin"};
const reply=(status:number,message:string)=>Response.json({message},{status,headers});
export async function handle(req:Request,key?:string,send:typeof fetch=fetch){
 if(req.headers.get("origin")!==host)return reply(403,"Invalid origin.");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,"Use POST.");
 const authorization=req.headers.get("authorization")||"";
 if(!/^Bearer [\w.-]+$/.test(authorization))return reply(401,"Sign in again.");
 if(!req.headers.get("content-type")?.startsWith("application/json")||Number(req.headers.get("content-length"))>12000)return reply(400,"Invalid input.");
 const body=await req.json().catch(()=>null);
 if(!body||!["session","plan"].includes(body.action))return reply(400,"Unknown request.");
 const opts={redirect:"error",cache:"no-store"} as const;
 try{
 // The RPC checks auth.sessions, GitHub identity and the active AKAI account.
 const session=await send(database+"/rest/v1/rpc/akai_access",{...opts,method:"POST",headers:{authorization,apikey:publishable,"Content-Type":"application/json"},body:JSON.stringify({cmd:"session",args:{}}),signal:AbortSignal.timeout(8000)});
 if(session.status===401)return reply(401,"Sign in again.");
 if(!session.ok)return reply(503,"Access check unavailable.");
 if((await session.json()).status!=="active")return reply(403,"An active AKAI invitation is required.");
 if(!key||!/^sk-or-[\w-]+$/.test(key))return reply(503,"The coordinator needs a server-side OpenRouter key.");
 if(body.action==="session")return reply(200,"Signed in. Only the public description below will be shared.");
 const goal=body.goal;
 if(typeof goal!=="string"||!goal.trim()||goal.length>1500||body.publicConsent!==true||Object.keys(body).length!==3)return reply(400,"Confirm a public description of up to 1,500 characters.");
 if(/sk-or-|github_pat_|gh[pousr]_|sb_secret_|-----BEGIN|\bBearer\s|\S+@\S+\.\S+/i.test(goal))return reply(400,"Remove credentials and email addresses.");
 const auth={Authorization:"Bearer "+key};
 const check=await send("https://openrouter.ai/api/v1/key",{...opts,headers:auth,signal:AbortSignal.timeout(6000)});
 if(!check.ok)return reply(503,"Could not verify free access. No prompt sent.");
 const data=(await check.json()).data;
 const left=data?.free_model_daily_requests?.remaining;
 if(data?.is_free_tier!==true||!Number.isSafeInteger(left)||left<1)return reply(429,"Free access or daily quota unavailable. No prompt sent.");
 const res=await send("https://openrouter.ai/api/v1/chat/completions",{...opts,method:"POST",headers:{...auth,"Content-Type":"application/json"},signal:AbortSignal.timeout(40000),body:JSON.stringify({
 model,provider:{allow_fallbacks:false,max_price:{prompt:0,completion:0,request:0}},stream:false,max_tokens:4096,reasoning:{enabled:false},
 messages:[{role:"system",content:"You are AKAI, a software planning coordinator. For a public software idea, give a concise, numbered six-part roadmap covering requirements and questions, design, coding, testing, security and deployment. Use plain text, with one numbered heading per section. Use free tools only. Identify assumptions. Do not claim actions were performed."},{role:"user",content:goal}]})});
 if(!res.ok)return reply(res.status===429?429:502,"Free model unavailable. No fallback or automatic retry.");
 const result=await res.json();
 const choice=result.choices?.[0];
 if(result.error || choice?.finish_reason==="error")
   return reply(502,"The free provider returned an error. No automatic retry.");
 if(result.usage?.cost==null)
   return reply(502,"The provider omitted cost information. Answer withheld.");
 if(result.usage.cost!==0)
   return reply(502,"The provider did not report zero cost. Stop and review account activity.");
 if(choice?.finish_reason==="length")
   return reply(502,"Generation hit the output limit before completing the roadmap.");
 const answer=choice?.message?.content;
 if(typeof answer!=="string"||!answer.trim())
   return reply(502,"The model returned no roadmap text.");
 if(choice.finish_reason!=="stop"||answer.includes(key)||answer.length>20000)
   return reply(502,"The response was incomplete or failed the safety checks.");
 return reply(200,answer);
 }catch{return reply(503,"Request could not be confirmed. No automatic retry.");}
}
