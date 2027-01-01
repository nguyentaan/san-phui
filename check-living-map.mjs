import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
registerHooks({resolve(id,ctx,next) {
  return next(id.startsWith('.')&&!id.endsWith('.ts')&&ctx.parentURL?.endsWith('.ts')?id+'.ts':id,ctx)
}})
const {trafficRoute,sampleTraffic}=await import('./src/game/scene/environment/trafficMotion.ts')
const {streetLoop}=await import('./src/game/scene/environment/neighbourhoodLayout.ts')
const {DEFAULT_PITCH}=await import('./src/game/core/GameConfig.ts')
const {getFieldBounds}=await import('./src/game/core/FieldBounds.ts')
const {halfLength,halfWidth}=getFieldBounds(DEFAULT_PITCH)
const edge=halfLength+Math.max(1.2,DEFAULT_PITCH.goalDepth+.85),halfW=halfWidth+1.2
const initial=()=>({x:0,z:0,yaw:0,lean:0,stopped:false})
for(const street of [false,true]) {
  const roads=streetLoop(street,edge,halfW).roads
  const routes=[trafficRoute(street,edge,halfW),trafficRoute(street,edge,halfW,true)]
  const offsets=routes.map((r,i)=>r.duration*(i===0?.27:.32)),p=[initial(),initial()]
  const withinRoad=(x,z)=>roads.some(r=>Math.abs(x-r.x)<=r.w/2+.002&&Math.abs(z-r.z)<=r.d/2+.002)
  let separation=Infinity,stopSamples=0,maxSpeed=0
  for(let i=0;i<routes.length;i++){
    let prev
    for(let t=0;t<=routes[i].duration+.05;t+=.05){
      const pose=sampleTraffic(routes[i],t,p[i])
      if(pose.stopped) stopSamples++
      for(const lx of [-.38,.38])for(const lz of [-.83,.83]){
        const x=pose.x+Math.cos(pose.yaw)*lx+Math.sin(pose.yaw)*lz
        const z=pose.z+Math.cos(pose.yaw)*lz-Math.sin(pose.yaw)*lx
        assert.ok(withinRoad(x,z),`Bike envelope left road ${street} ${i} ${t}`)
        assert.ok(Math.abs(x)>edge||Math.abs(z)>halfW)
      }
      if(prev){ const v=Math.hypot(pose.x-prev.x,pose.z-prev.z)/.05;maxSpeed=Math.max(maxSpeed,v);assert.ok(v<4.1,'No teleport at route joins') }
      prev={...pose}
    }
  }
  for(let t=0;t<=300;t+=.05){
    for(let i=0;i<2;i++)sampleTraffic(routes[i],t+offsets[i],p[i])
    separation=Math.min(separation,Math.hypot(p[0].x-p[1].x,p[0].z-p[1].z))
  }
  assert.ok(stopSamples>=40,'Both scooters yield at a crosswalk')
  assert.ok(separation>1.5,'Opposite lanes remain separated')
  console.log(street?'Market':'Garden','road envelopes clear; seconds per lap',routes.map(r=>r.duration.toFixed(1)),'separation',separation.toFixed(2),'max m/s',maxSpeed.toFixed(2),'stop samples',stopSamples)
}
