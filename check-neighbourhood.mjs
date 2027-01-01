import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
registerHooks({resolve(id,ctx,next) {
  return next(id.startsWith('.') && !id.endsWith('.ts') && ctx.parentURL?.endsWith('.ts') ? id+'.ts' : id,ctx)
}})
const {neighbourhoodBlocks,streetLoop,retainFrontHouse,retainBackHouse}=await import('./src/game/scene/environment/neighbourhoodLayout.ts')
const {FRONT,BACK}=await import('./src/game/scene/environment/facades.ts')
const {STREET_BUILDINGS}=await import('./src/game/maps/configurations/saigonStreet.ts')
const {DEFAULT_PITCH}=await import('./src/game/core/GameConfig.ts')
const {getFieldBounds}=await import('./src/game/core/FieldBounds.ts')
const {halfLength,halfWidth}=getFieldBounds(DEFAULT_PITCH)
const edge=halfLength+Math.max(1.2,DEFAULT_PITCH.goalDepth+.85), halfW=halfWidth+1.2
const box=b=> {
  const rotated=Math.abs(Math.sin(b.turn))>.5
  return [b.x-(rotated?b.d:b.w)/2,b.x+(rotated?b.d:b.w)/2,b.z-(rotated?b.w:b.d)/2,b.z+(rotated?b.w:b.d)/2]
}
function rayHits([x,z],[dx,dz],[minX,maxX,minZ,maxZ]) {
  const slabs=[[x,dx,minX,maxX],[z,dz,minZ,maxZ]]
  let near=0,far=125
  for(const [o,d,min,max] of slabs){
    if(Math.abs(d)<1e-9){if(o<min||o>max)return false;continue}
    const t1=(min-o)/d,t2=(max-o)/d
    near=Math.max(near,Math.min(t1,t2));far=Math.min(far,Math.max(t1,t2))
  }
  return near<=far
}
for(const street of [false,true]){
  const b=neighbourhoodBlocks(street,edge,halfW), bounds=b.map(box)
  assert.deepEqual(b,neighbourhoodBlocks(street,edge,halfW))
  assert.ok(b.length*12<=1200)
  const loop=streetLoop(street,edge,halfW), roads=loop.roads.map(r=>[r.x-r.w/2,r.x+r.w/2,r.z-r.d/2,r.z+r.d/2])
  const overlaps=(a,b)=>a[0]<b[1]-.001&&a[1]>b[0]+.001&&a[2]<b[3]-.001&&a[3]>b[2]+.001
  // Every road continues into two perpendicular cross streets, without intersecting one building.
  for(const [i,r] of roads.entries()){
    assert.ok(roads.filter((other,j)=>i!==j&& ((Math.abs(r[2]-other[3])<.001||Math.abs(r[3]-other[2])<.001)&&Math.min(r[1],other[1])>Math.max(r[0],other[0]))).length===2, 'closed road loop')
    for(const block of bounds)assert.ok(!overlaps(r,block),'Road clear of new buildings')
    for(const [houses,z] of [[FRONT.filter(h=>retainFrontHouse(street,h.x)),-21],[BACK.filter(h=>retainBackHouse(street,h.x)),-28.4]])
      for(const h of houses)assert.ok(!overlaps(r,[h.x-h.width/2,h.x+h.width/2,z-(h.depth??5.2)/2,z+(h.depth??5.2)/2]),'Road clear of legacy row')
    if(street)for(const h of STREET_BUILDINGS)assert.ok(!overlaps(r,[h.x-2.9*h.scale,h.x+2.9*h.scale,h.z-3.2*h.scale,h.z+3.2*h.scale]),'Road clear of shop envelope')
  }
  if(street){
    const driveway=[-loop.x-loop.r-3.6,-loop.x-loop.r,loop.far+6.4,loop.far+9.6]
    for(const block of bounds)assert.ok(!overlaps(driveway,block),'Parking access clear of houses')
  }
  for(const [l,r,n,f] of bounds){
    assert.ok(l>edge||r< -edge||n>halfW||f< -halfW,'scenery outside walls')
    assert.ok(!(l<17&&r>-17&&n<22&&f> -3),'clear broadcast camera volume')
  }
  for(const x of [-16.5,0,16.5])for(const z of [-10,0,20]){
    for(let degree=0;degree<360;degree++){
      const a=degree*Math.PI/180
      assert.ok(bounds.some(v=>rayHits([x,z],[Math.cos(a),Math.sin(a)],v)),`Open ground horizon ${street} ${x} ${z} ${degree}`)
    }
  }
  console.log(street?'Market':'Garden',b.length,'buildings;',b.length*12,'triangles; 3,240 rays have scenery; closed road loop clear of buildings')
}
