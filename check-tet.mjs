import assert from 'node:assert/strict'
import { isTetTheme, TET_DINH_MUI_START, TET_DINH_MUI_END } from './src/shared/utils/tetTheme.ts'
import { createTetGeometry } from './src/game/scene/environment/tetGeometry.ts'

assert.equal(isTetTheme('', TET_DINH_MUI_START - 1), false)
assert.equal(isTetTheme('', TET_DINH_MUI_START), true)
assert.equal(isTetTheme('', TET_DINH_MUI_END - 1), true)
assert.equal(isTetTheme('', TET_DINH_MUI_END), false)
assert.equal(isTetTheme('?tet=0', TET_DINH_MUI_START), false)
assert.equal(isTetTheme('?tet=1', TET_DINH_MUI_END), true)
assert.equal(isTetTheme('?tet=false', TET_DINH_MUI_START), false)
assert.equal(isTetTheme('?tet=true', TET_DINH_MUI_END), true)
const fences = { length: 21.95, width: 11.8 }
for (const street of [false, true]) {
const g = createTetGeometry(fences.length, fences.width, street)
try {
  assert.equal(g.index, null)
  assert.equal(g.getAttribute('position').count % 3, 0)
  assert.equal(g.getAttribute('color').count, g.getAttribute('position').count)
  const pos = g.getAttribute('position')
  const triangles = pos.count / 3
  assert.ok(triangles < 13000, `Seasonal triangles exceed budget: ${triangles}`)
  // Everything added is behind the far fence, separate from physics and playable lines.
  for(let i=0;i<pos.count;i++) {
    assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)))
    assert.ok(pos.getZ(i) < -fences.width, `Seasonal decoration crosses fence at vertex ${i}`)
    assert.ok(pos.getY(i) >= -0.001)
  }
  console.log(`Tết: date window/toggles, ${triangles} triangles in one batch, all geometry outside the pitch — passed`)
} finally {g.dispose()}
}
