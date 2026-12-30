import {snapshot} from "./akai-connect.mjs"
import assert from "node:assert/strict"
const ref="x".repeat(20)
const env={GITHUB_TOKEN:"secret1",FIGMA_TOKEN:"secret2",SUPABASE_ACCESS_TOKEN:"secret3",CLOUDFLARE_API_TOKEN:"secret4"}
for(const [args,host,token,body,expected] of [
  [["GitHub","demo/ui"],"api.github.com","secret1",{private:false,full_name:"demo/ui",language:"C++",archived:false},["C++","Active"]],
  [["Figma","abcde"],"api.figma.com","secret2",{document:{children:[{children:[{type:"FRAME",name:"Cart"},{type:"TEXT",name:"Private"}]}]}},["Cart"]],
  [["Supabase",ref],"api.supabase.com","secret3",{ref,region:"ap-south-1",status:"ACTIVE_HEALTHY"},["ap-south-1","ACTIVE_HEALTHY"]],
  [["Cloudflare","a".repeat(32),"demo"],"api.cloudflare.com","secret4",{success:true,result:{name:"demo",latest_deployment:{environment:"preview",latest_stage:{status:"success"}}}},["preview","success"]]
]){
  const result=await snapshot(args,env,(url,options)=>{
    assert.equal(new URL(url).origin,"https://"+host)
    assert.equal(options.method,"GET")
    assert.equal(options.redirect,"error")
    assert.deepEqual(options.headers,args[0]==="Figma"?{"X-Figma-Token":token}:{Authorization:"Bearer "+token})
    return Response.json({...body,secret:token})
  })
  assert.deepEqual(result,{format:"akai-reference-1",provider:args[0],values:expected})
  await assert.rejects(snapshot(args,env,()=>new Response(null,{status:403})))
  await assert.rejects(snapshot(args,{},()=>Response.json(body)))
  await assert.rejects(snapshot(args,env,()=>new Response("x".repeat(4000001))))
}
let calls=0
for(const args of [["GitHub","demo/.."],["Supabase","../x"],["Figma","abcde?x"],["AWS","us-east-1","--help"],["Cloudflare","a".repeat(32),"../test"]]){
  const count=()=>calls++
  await assert.rejects(snapshot(args,env,count,count))
}
assert.equal(calls,0)
for(const [language,priv] of [["secret1",false],["JS",true]]){
  await assert.rejects(snapshot(["GitHub","demo/ui"],env,()=>Response.json({private:priv,language,full_name:"demo/ui"})))
}
const aws=await snapshot(["AWS","us-east-1","Demo"],{},null,(cmd,args,opt)=>{
  assert.equal(cmd,"aws")
  assert.equal(opt.shell,false)
  assert.equal(args[1],"list-stack-resources")
  return '["AWS::S3::Bucket","AWS::S3::Bucket","Private"]'
})
assert.deepEqual(aws.values,["AWS::S3::Bucket"])
console.log("Five fictional providers, request restrictions and snapshot filtering passed")
