import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { Box3, Vector3 } from 'three'
registerHooks({resolve(id,ctx,next) {
  return next(id.startsWith('.') && !id.endsWith('.ts') && ctx.parentURL?.endsWith('.ts') ? id+'.ts' : id,ctx)
}})
const {DEFAULT_MAP_ID, getMapConfig, listMapConfigs, resolveMapId} = await import('./src/game/maps/MapRegistry.ts')
const {SAIGON_STREET_ID, STREET_BUILDINGS} = await import('./src/game/maps/configurations/saigonStreet.ts')
assert.equal(listMapConfigs().length, 2)
assert.equal(resolveMapId('', null), DEFAULT_MAP_ID)
assert.equal(resolveMapId('', SAIGON_STREET_ID), SAIGON_STREET_ID)
assert.equal(resolveMapId('?map=saigon-night', SAIGON_STREET_ID), DEFAULT_MAP_ID)
assert.equal(resolveMapId('?map=invalid', SAIGON_STREET_ID), SAIGON_STREET_ID)
assert.equal(resolveMapId('?map=__proto__', 'invalid'), DEFAULT_MAP_ID)
assert.throws(() => getMapConfig('__proto__'))
for (const time of ['day','night']) {
  const a = getMapConfig(DEFAULT_MAP_ID,time), b=getMapConfig(SAIGON_STREET_ID,time)
  assert.deepEqual(a.pitch,b.pitch)
  assert.deepEqual(a.spawnPoints,b.spawnPoints)
  assert.deepEqual(a.lighting,b.lighting)
  assert.equal(b.id,SAIGON_STREET_ID)
}
const {streetLoop}=await import('./src/game/scene/environment/neighbourhoodLayout.ts')
const {getFieldBounds}=await import('./src/game/core/FieldBounds.ts')
const pitch=getMapConfig(SAIGON_STREET_ID).pitch
const {halfLength,halfWidth}=getFieldBounds(pitch)
const {roads}=streetLoop(true,halfLength+Math.max(1.2,pitch.goalDepth+.85),halfWidth+1.2)
const fenceZ = -(getMapConfig(SAIGON_STREET_ID).pitch.width/2 + 1.2)
let tris=0, bytes=0
const bounds=[]
for (const entry of STREET_BUILDINGS) {
  const data = readFileSync(new URL('./public/maps/saigon-street/'+entry.file, import.meta.url))
  const glb = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
  let meshCount=0, modelTris=0
  glb.scene.traverse(obj => {
    if (!obj.isMesh) return
    meshCount++
    assert.ok(obj.geometry.getAttribute('color'))
    assert.ok(obj.geometry.getAttribute('normal'))
    assert.ok(!obj.material.map)
    modelTris += obj.geometry.index.count / 3
  })
  assert.equal(meshCount,1)
  assert.ok(modelTris<=3500)
  assert.equal(glb.parser.json.extensionsRequired,undefined)
  const box = new Box3().setFromObject(glb.scene)
  box.min.multiplyScalar(entry.scale).add(new Vector3(entry.x,0,entry.z))
  box.max.multiplyScalar(entry.scale).add(new Vector3(entry.x,0,entry.z))
  assert.ok(Math.abs(box.min.y)<.001)
  assert.ok(box.max.z < fenceZ-2,'Building stays outside pitch and spectators')
  for(const r of roads)assert.ok(!(box.min.x<r.x+r.w/2&&box.max.x>r.x-r.w/2&&box.min.z<r.z+r.d/2&&box.max.z>r.z-r.d/2),'Actual GLB footprint is clear of the connected road')
  for (const other of bounds) assert.equal(other.intersectsBox(box),false,'Non-overlapping shop footprints')
  bounds.push(box)
  tris+=modelTris;bytes+=data.byteLength
  console.log(entry.file,modelTris,'triangles',data.byteLength,'bytes')
}
assert.ok(tris<=11000)
assert.ok(bytes<=650000)
console.log('Street map checks passed:',tris,'triangles,',bytes,'bytes across four GLBs')
