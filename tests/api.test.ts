import {expect,it} from 'vitest'
import api from '../apps/api/src/index'
import { health,failure } from '@akai/contracts'
import {eligible} from '@akai/core'
const path='/api/v1/health'
it('reports only local health',async()=>{
 const r=await api.request(path,{}, {COST_MODE:'zero-only'})
 expect(r.status).toBe(200)
 expect(health.parse(await r.json()).mode).toBe('zero-only')
})
for (const mode of [undefined,'paid','']) it('blocks mode '+mode,async()=>{
 const r=await api.request(path,{}, {COST_MODE:mode})
 expect(r.status).toBe(503)
 expect(failure.parse(await r.json()).code).toBe('COST_MODE_BLOCKED')
})
it('does not expose projects',async()=>{
 const r=await api.request('/api/v1/projects')
 expect(r.status).toBe(404)
 expect(failure.parse(await r.json()).code).toBe('NOT_FOUND')
})
it('requires proof for dispatch',()=>{
 const proof={free:true,hardStop:true,privacy:true,capacity:1}
 expect(eligible('zero-only',proof)).toBe(true)
 for(const patch of [{free:false},{hardStop:false},{privacy:false},{capacity:0},{capacity:NaN}]){
  expect(eligible('zero-only',{...proof,...patch})).toBe(false)
 }
 expect(eligible('paid',proof)).toBe(false)
 expect(eligible('zero-only')).toBe(false)
})
