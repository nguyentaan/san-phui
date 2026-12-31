import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import * as THREE from 'three'
import type { PlayerTeam } from './PlayerModel'
import { celMap, toon } from '../../scene/toon'
import { fineInk } from '../../scene/outline'
import { EXPRESSIONS, FACE, RECT, mapTo, paintAtlas } from './PlayerArt'

const kits = { home: { jersey: '#DF2428', trim: '#FFD359', digit: '#FFFFFF', boots: '#2B2A33' }, away: { jersey: '#1266CD', trim: '#F3F2EA', digit: '#FFFFFF', boots: '#2B2A33' }, goalkeeper: { jersey: '#F5BE19', trim: '#24272C', digit: '#1B1D26', boots: '#1B1D26' } }
const SHORTS = '#1D2029', WHITE = '#F6EEE1'
const skins = ['#F6C08F', '#E29E6C', '#C9835A', '#FFD0A2']
const hairs = ['#1F1A26', '#43271B', '#2B1E1C', '#5E3320']
const eyes = ['#5B3018', '#3E2416', '#6B4022', '#2F2A45']

type Hair = 'spiky' | 'bowl' | 'swept' | 'band' | 'mane' | 'curly' | 'topknot' | 'wolf' | 'cap'
/** Hairstyle, skin and hair colour. Fixed by team and number, so a player always looks the same. */
const looks: Record<PlayerTeam, Partial<Record<number, [Hair, number, number]>>> = {
  home: { 10: ['spiky', 0, 0], 4: ['bowl', 1, 2], 7: ['swept', 3, 1], 9: ['band', 2, 0] },
  away: { 10: ['topknot', 1, 0], 4: ['curly', 2, 2], 7: ['mane', 0, 3], 9: ['wolf', 1, 0] },
  goalkeeper: { 1: ['cap', 1, 0] },
}
const styles: Hair[] = ['spiky', 'bowl', 'swept', 'band', 'curly', 'topknot', 'mane', 'wolf']
function lookOf(team: PlayerTeam, number: number) {
  const [hair, skin, color] = looks[team][number] ?? [styles[number % styles.length], number % skins.length, number % hairs.length] as const
  return { hair, skin: skins[skin], color: hairs[color], eye: eyes[(number + skin) % eyes.length] }
}

/** Texel column of each of the shirt's 15 seams, front to back to front: most go to the back number and the chest. */
const SHIRT_U = [0, 32, 36, 40, 44, 48, 88, 128, 168, 208, 212, 216, 220, 224, 256]
const BOUNDS = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.7)
const built = new Map<string, THREE.Group>()
export type KeeperGloveStyle = 'coral' | 'mint'

/**
 * One build per team, number and colour. Each caller gets a clone with its own bones that shares geometry, materials
 * and textures, so never change or dispose those. Only the clone's skeleton is its own.
 */
export function buildPlayer(team: PlayerTeam, number: number, jerseyColor?: string, gloveStyle: KeeperGloveStyle = 'coral') {
  const key = `${team} ${number} ${jerseyColor} ${gloveStyle}`
  let model = built.get(key)
  if (!model) built.set(key, model = build(team, number, jerseyColor, gloveStyle))
  const copy = clone(model) as THREE.Group
  const [body, line] = copy.children.filter(child => child instanceof THREE.SkinnedMesh)
  // One skeleton for both meshes, so the bones are uploaded once.
  line.bind(body.skeleton, line.bindMatrix)
  return copy
}

/** Frees a clone's bone textures when it leaves the scene. Three.js makes them again if it is shown again. */
export function disposeSkeletons(root: THREE.Object3D) {
  root.traverse(o => { if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose() })
}

/**
 * Skeleton sizes in metres, about five heads tall. Every player — goalkeeper included — uses the same field skeleton,
 * head, face and hair system, so a keeper differs only by kit, gloves and cap. `hand` and `sole` are measured down from
 * the elbow and the knee. `torso` is the shirt's [radius, height] profile from the hem up.
 */
export const BODY = {
  field: {
    hips: 0.86, spine: 0.08, head: 0.48, shoulder: [0.218, 0.35], elbow: 0.27, hand: 0.255, hip: 0.098, knee: 0.4, sole: 0.43,
    torso: [[0, -0.08], [0.178, -0.078], [0.158, 0.03], [0.148, 0.09], [0.18, 0.21], [0.208, 0.31], [0.19, 0.375], [0.078, 0.42], [0, 0.425]],
  },
}

/** Centre of the goalkeeper's palm in the forearm bone's space, shared by the glove mesh and its collider proxy. */
export const KEEPER_GLOVE = { y: -(BODY.field.hand + 0.007), z: 0.015 }

export const HEAD = new THREE.Vector3(0.155, 0.185, 0.165), HEAD_CENTER = new THREE.Vector3(0, 0.175, 0.01)
/** Rows of the head from chin to crown: [height, half width, front, back], all on the unit sphere's scale. */
const SKULL = [[-1, 0, 0.66, 0.56], [-0.94, 0.2, 0.77, 0.36], [-0.82, 0.43, 0.84, 0.06], [-0.65, 0.66, 0.89, -0.22], [-0.45, 0.84, 0.93, -0.52],
  [-0.2, 0.95, 0.95, -0.8], [0.1, 1, 0.95, -0.98], [0.4, 0.97, 0.91, -1], [0.7, 0.8, 0.76, -0.85], [0.9, 0.5, 0.47, -0.56], [1, 0, 0, -0.06]]

/** A head surface, from a point on the unit sphere: a skull that tapers along the jaw to a pointed chin. */
export function headShape(v: THREE.Vector3, size = 1) {
  const y = THREE.MathUtils.clamp(v.y, -1, 1), angle = Math.atan2(v.x, v.z)
  let i = 1
  while (i < SKULL.length - 1 && SKULL[i][0] < y) i++
  const low = SKULL[i - 1], high = SKULL[i], t = (y - low[0]) / (high[0] - low[0])
  const [width, front, back] = [1, 2, 3].map(k => THREE.MathUtils.lerp(low[k], high[k], t))
  const middle = (front + back) / 2, depth = (front - back) / 2, forward = Math.cos(angle)
  // A slightly squared ring: a flatter face and a clear cheek plane.
  return v.set(Math.sin(angle) * width, y, middle + depth * Math.sign(forward) * Math.abs(forward) ** 0.85).multiply(HEAD).multiplyScalar(size).add(HEAD_CENTER)
}

/** Lights the face as one smooth form, so the toon bands never cut across the eyes. */
function faceNormals(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal')
  const v = new THREE.Vector3(), soft = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    soft.fromBufferAttribute(position, i).sub(HEAD_CENTER).divide(HEAD)
    soft.set(soft.x * 0.7, soft.y * 0.35, soft.z + 0.45).normalize()
    v.fromBufferAttribute(normal, i).lerp(soft, 0.75).normalize()
    normal.setXYZ(i, v.x, v.y, v.z)
  }
  return geometry
}

/** A head with its ring of vertices kept round where the jaw turns. */
export function headGeometry(width = 18, height = 13, size = 1) {
  return faceNormals(shape(new THREE.SphereGeometry(1, width, height), v => headShape(v, size)))
}

/** The patch a painted face is projected onto, straight from the front: see `FACE` in PlayerArt.ts. */
export function facePatch(width = 9, height = 8, size = 1.022) {
  const patch = faceNormals(shape(new THREE.SphereGeometry(1, width, height, Math.PI / 2 - 1.3, 2.6, 0.6, Math.PI - 0.6), v => headShape(v, size)))
  const position = patch.getAttribute('position'), uv = patch.getAttribute('uv'), grown = size / 1.022
  const clamp = (n: number) => THREE.MathUtils.clamp(n, 0.004, 0.996)
  // The eyes wrap a little further round the head than a straight projection would put them, so they show from the side.
  const wrap = (x: number) => Math.sign(x) * Math.abs(x) * (1 - 0.14 * Math.max(0, 1 - Math.abs(x) * 3))
  for (let i = 0; i < uv.count; i++) uv.setXY(i, clamp(0.5 + wrap((position.getX(i) - HEAD_CENTER.x) / grown / FACE.width)), clamp(((position.getY(i) - HEAD_CENTER.y) / grown - FACE.bottom) / FACE.height))
  return patch
}

/** Rewrites every vertex of a unit-sphere geometry and recomputes its normals. */
function shape(geometry: THREE.BufferGeometry, edit: (v: THREE.Vector3, i: number) => void) {
  const position = geometry.getAttribute('position'), v = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    edit(v.fromBufferAttribute(position, i), i)
    position.setXYZ(i, v.x, v.y, v.z)
  }
  geometry.computeVertexNormals()
  return geometry
}

const ball = (w = 8, h = 6) => new THREE.SphereGeometry(1, w, h)
/** A limb or a garment from [radius, height] pairs, bottom first. */
const lathe = (profile: number[][], sides = 8, from = 0, arc = Math.PI * 2) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides, from, arc)
const tube = (top: number, bottom: number, height: number, sides = 8) => new THREE.CylinderGeometry(top, bottom, height, sides)

/** The band of light across the crown, the anime sheen: its lower and upper edge in the jagged height below. */
const SHEEN = [0.122, 0.148]
const sheenHeight = (v: THREE.Vector3) => v.y - HEAD_CENTER.y - 0.012 * Math.sin(Math.atan2(v.x, v.z) * 11)

/**
 * A curved, pointed blade of hair from `root` through `bend` to `tip`, with a ridge facing `out`. Every face is flat
 * and has one colour, so the cel bands and the band of light stay sharp.
 */
function shard(root: THREE.Vector3, bend: THREE.Vector3, tip: THREE.Vector3, out: THREE.Vector3, width: number, thick: number, paint: (along: number) => THREE.Color, light?: THREE.Color) {
  const curve = new THREE.QuadraticBezierCurve3(root, bend, tip)
  const sections = [[0, 0.9], [0.26, 1], [0.52, 0.74], [0.77, 0.38], [1, 0]].map(([t, w]) => {
    const centre = curve.getPoint(t), along = curve.getTangent(t)
    const side = new THREE.Vector3().crossVectors(along, out).normalize(), up = new THREE.Vector3().crossVectors(side, along).normalize()
    return { t, centre, ring: [[1, 0], [0, 1], [-1, 0], [0, -0.45]].map(([x, y]) => centre.clone().addScaledVector(side, x * width * w).addScaledVector(up, y * thick * w)) }
  })
  const points: number[] = [], colors: number[] = []
  const middle = new THREE.Vector3(), normal = new THREE.Vector3(), edge = new THREE.Vector3(), core = new THREE.Vector3()
  function triangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color) {
    for (const p of [a, b, c]) {
      points.push(p.x, p.y, p.z)
      colors.push(color.r, color.g, color.b)
    }
  }
  function face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, centre: THREE.Vector3, along: number) {
    middle.copy(a).add(b).add(c).divideScalar(3)
    normal.subVectors(b, a).cross(edge.subVectors(c, a))
    if (normal.dot(core.subVectors(middle, centre)) < 0) [b, c] = [c, b]
    const color = paint(along), corners = [a, b, c]
    // Each face is cut along the edges of the band of light, so the band stays clean however coarse the shard is.
    const heights = corners.map(sheenHeight)
    // Only a face that the band crosses needs cutting.
    if (!light || middle.z <= -0.08 || Math.max(...heights) <= SHEEN[0] || Math.min(...heights) >= SHEEN[1]) return triangle(a, b, c, color)
    for (const [low, high, tint] of [[-9, SHEEN[0], color], [SHEEN[0], SHEEN[1], light], [SHEEN[1], 9, color]] as const) {
      let piece = corners.map((p, i) => ({ p, h: heights[i] }))
      for (const [limit, sign] of [[low, 1], [high, -1]]) {
        piece = piece.flatMap((from, i) => {
          const to = piece[(i + 1) % piece.length], inside = (from.h - limit) * sign >= 0
          const out = inside ? [from] : []
          if (inside !== (to.h - limit) * sign >= 0) out.push({ p: from.p.clone().lerp(to.p, (limit - from.h) / (to.h - from.h)), h: limit })
          return out
        })
      }
      for (let i = 2; i < piece.length; i++) triangle(piece[0].p, piece[i - 1].p, piece[i].p, tint)
    }
  }
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1], b = sections[i], centre = a.centre.clone().lerp(b.centre, 0.5)
    for (let k = 0; k < 4; k++) {
      const n = (k + 1) % 4
      face(a.ring[k], a.ring[n], b.ring[k], centre, (a.t + b.t) / 2)
      if (i < sections.length - 1) face(a.ring[n], b.ring[n], b.ring[k], centre, (a.t + b.t) / 2)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(points.length / 3 * 2, 2))
  geometry.setIndex([...Array(points.length / 3).keys()])
  geometry.computeVertexNormals()
  return geometry
}

/** Normals averaged over shared positions, so the ink line does not split at hard edges and seams. */
export function smoothNormals(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal')
  const sums = new Map<string, THREE.Vector3>(), v = new THREE.Vector3()
  const keys = Array.from({ length: position.count }, (_, i) => {
    const key = v.fromBufferAttribute(position, i).toArray().map(n => Math.round(n * 1000)).join()
    let sum = sums.get(key)
    if (!sum) sums.set(key, sum = new THREE.Vector3())
    sum.add(v.fromBufferAttribute(normal, i))
    return key
  })
  const smooth = new Float32Array(position.count * 3)
  keys.forEach((key, i) => v.copy(sums.get(key)!).normalize().toArray(smooth, i * 3))
  return new THREE.BufferAttribute(smooth, 3)
}

interface Part { at?: number[]; scale?: number[]; turn?: number[] | THREE.Quaternion; rect?: number[]; ink?: boolean; bare?: (v: THREE.Vector3) => boolean; paint?: (v: THREE.Vector3, color: THREE.Color) => void; blend?: { joint: THREE.Bone; weight: (v: THREE.Vector3) => number } }

/** One skinned mesh plus ink; soft joint transitions share weights between neighbouring bones. */
function build(team: PlayerTeam, number: number, jerseyColor: string | undefined, gloveStyle: KeeperGloveStyle) {
  const root = new THREE.Group()
  root.name = 'FootballPlayer'
  const kit = kits[team], shirt = jerseyColor ?? kit.jersey, trim = kit.trim
  const look = lookOf(team, number), keeper = team === 'goalkeeper'
  const bones: THREE.Bone[] = []
  function bone(parent: THREE.Object3D, name: string, x: number, y: number, z = 0) {
    const b = new THREE.Bone()
    b.name = name
    b.position.set(x, y, z)
    parent.add(b)
    bones.push(b)
    return b
  }
  const parts: THREE.BufferGeometry[] = [], lines: number[][] = []
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion()
  /** Places a part in its bone's space and bakes it, at rest, into the shared mesh. The geometry is used up. */
  function add(joint: THREE.Bone, geometry: THREE.BufferGeometry, color: string, { at = [0, 0, 0], scale = [1, 1, 1], turn: rotation = [0, 0, 0], rect, ink: line = true, bare, paint, blend }: Part = {}) {
    if (rotation instanceof THREE.Quaternion) turn.copy(rotation)
    else turn.setFromEuler(new THREE.Euler().fromArray([rotation[0], rotation[1], rotation[2]]))
    geometry.applyMatrix4(matrix.compose(new THREE.Vector3().fromArray(at), turn, new THREE.Vector3().fromArray(scale)))
    const position = geometry.getAttribute('position'), count = position.count
    // A shard of hair arrives already painted, face by face.
    if (!geometry.getAttribute('color')) {
      const colors = new Float32Array(count * 3), v = new THREE.Vector3(), tint = new THREE.Color()
      for (let i = 0; i < count; i++) {
        tint.set(color)
        paint?.(v.fromBufferAttribute(position, i), tint)
        tint.toArray(colors, i * 3)
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    }
    const uv = geometry.getAttribute('uv') as THREE.BufferAttribute
    if (rect) mapTo(uv, rect)
    else for (let i = 0; i < count; i++) mapTo(uv, [RECT.white[0] + 32, RECT.white[1] + 24, 0, 0])
    // `bare` names, by the middle of a triangle, where a part meets another and a line would show as a seam.
    const corners = line ? Array.from(geometry.index!.array) : [], middle = new THREE.Vector3(), corner = new THREE.Vector3()
    const drawn = !bare ? corners : corners.filter((_, i) => {
      middle.set(0, 0, 0)
      for (let k = i - i % 3; k < i - i % 3 + 3; k++) middle.addScaledVector(corner.fromBufferAttribute(position, corners[k]), 1 / 3)
      return !bare(middle)
    })
    joint.updateWorldMatrix(true, false)
    const index = new Uint16Array(count * 4), weight = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      const second = blend ? THREE.MathUtils.clamp(blend.weight(corner.fromBufferAttribute(position, i)), 0, 1) : 0
      index[i * 4] = bones.indexOf(joint)
      index[i * 4 + 1] = blend ? bones.indexOf(blend.joint) : 0
      weight[i * 4] = 1 - second
      weight[i * 4 + 1] = second
    }
    geometry.applyMatrix4(joint.matrixWorld)
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4))
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4))
    parts.push(geometry)
    lines.push(drawn)
  }

  const size = BODY.field
  const shade = `#${new THREE.Color(look.skin).lerp(new THREE.Color('#8A2F55'), 0.18).getHexString()}`
  const hips = bone(root, 'Hips', 0, size.hips)
  add(hips, lathe([[0, -0.11], [0.1, -0.085], [0.142, 0], [0.128, 0.06]], 12), SHORTS, { scale: [1, 1, 0.68] })
  const spine = bone(hips, 'Spine', 0, size.spine)
  // Torso: square shoulders, a slim waist and a loose hem.
  const profile = size.torso, DEPTH = 0.74
  const bottom = profile[0][1], tall = profile[profile.length - 1][1] - bottom
  // The number and badge are painted on the shirt's own surface, so no patch edge can show.
  const jersey = lathe(profile, 14)
  const uv = jersey.getAttribute('uv'), position = jersey.getAttribute('position')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, SHIRT_U[Math.floor(i / profile.length)] / 256, (position.getY(i) - bottom) / tall)
  // Two texels in from the cell's edges, or the neighbouring face bleeds into the front seam.
  const [x, y, width, height] = RECT.torso
  add(spine, jersey, '#FFFFFF', { scale: [1, 1, DEPTH], rect: [x + 2, y + 2, width - 4, height - 4] })
  // The hem and waist ride on the hips, so a lean or a twist never lets the shorts through.
  const skin = jersey.getAttribute('skinIndex')
  for (let i = 0; i < skin.count; i++) if (i % profile.length < 3) skin.setX(i, bones.indexOf(hips))
  if (number === 10) add(hips, lathe([[profile[1][0] + 0.004, profile[1][1]], [profile[1][0], profile[1][1] + 0.028]], 14), trim, { at: [0, size.spine, 0], scale: [1.01, 1, DEPTH * 1.01], ink: false })
  // A real neck, in the shade of the jaw.
  const collar = profile[profile.length - 2][1]
  add(spine, lathe([[0.066, collar - 0.04], [0.05, collar + 0.02], [0.048, size.head + 0.05]], 10), shade, { at: [0, 0, -0.004] })
  add(spine, lathe([[0.084, collar - 0.008], [0.064, collar + 0.022]], 12), trim, { scale: [1, 1, 0.85] })

  const head = bone(spine, 'Head', 0, size.head)
  // Everything on the head hangs from `Look`, which turns towards the camera for show. See Face.ts.
  const turner = bone(head, 'Look', 0, 0)
  add(turner, headGeometry(), look.skin)
  for (const s of [-1, 1]) add(turner, ball(6, 5), look.skin, { at: [s * 0.153, 0.155, -0.012], scale: [0.02, 0.042, 0.026], turn: [-0.15, 0, -s * 0.18] })
  // A small sharp nose, which the ink line draws in profile.
  add(turner, new THREE.ConeGeometry(1, 1, 4), look.skin, { at: [0, 0.122, 0.17], scale: [0.015, 0.042, 0.022], turn: [1.95, 0, 0] })
  // One face patch per expression, each on its own bone. Only one bone has a size at a time.
  EXPRESSIONS.forEach((_, i) => {
    const face = bone(turner, `Face${i}`, 0, 0)
    add(face, facePatch(), '#FFFFFF', { rect: RECT.face(i), ink: false })
  })
  hairdo()

  function hairdo() {
    const first = parts.length
    const color = keeper ? '#1B1D26' : look.color
    const base = new THREE.Color(color), shine = base.clone().lerp(new THREE.Color('#8078AE'), color === hairs[1] || color === hairs[3] ? 0.1 : 0.24)
    if (color === hairs[1] || color === hairs[3]) shine.lerp(new THREE.Color('#D89A62'), 0.35)
    const style = look.hair
    const sheen = (v: THREE.Vector3) => sheenHeight(v) > SHEEN[0] && sheenHeight(v) < SHEEN[1] && v.z > -0.08
    /** Skull cap: below the hairline it sinks inside the head. */
    const [front, side, back] = style === 'bowl' ? [0.58, -0.05, -0.75] : style === 'band' || style === 'topknot' ? [0.66, 0.2, -0.62] : [0.62, 0.08, -0.72]
    add(turner, shape(new THREE.SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI / 2), (v, i) => {
      // The rows of the cap run down to the hairline, so its edge is a clean line. The last row tucks into the skull.
      const row = Math.floor(i / 19) / 7, angle = Math.atan2(v.z, v.x), ahead = Math.sin(angle)
      // Behind the ears it sweeps down to the nape and ends in points, not in a straight cut.
      const points = i % 2 ? 0.1 : -0.05
      const line = ahead > 0 ? side + (front - side) * Math.min(1, ahead * 1.6) : side + (back - side) * Math.sin(Math.min(1, -ahead * 1.15) * Math.PI / 2) + points * Math.min(1, -ahead * 3)
      const theta = row * Math.acos(line)
      v.set(Math.cos(angle) * Math.sin(theta), Math.cos(theta), Math.sin(angle) * Math.sin(theta))
      headShape(v, row === 1 ? 0.99 : 1.07)
    }), color)

    const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).add(HEAD_CENTER)
    interface Lock { bend?: number[]; lift?: number; dye?: string; tips?: string; thick?: number }
    /**
     * A shard rooted on the skull at (yaw from the face, pitch from the level), ending at `to`, measured from the middle
     * of the head. It bows out from the skull by `lift`, or passes through `bend`.
     */
    function lock(yaw: number, pitch: number, to: number[], width: number, { bend, lift = 0.05, dye, tips, thick = width * 0.45 }: Lock = {}) {
      const rootAt = headShape(new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)), 1.02)
      const tip = at(to[0], to[1], to[2])
      const middle = rootAt.clone().lerp(tip, 0.5)
      const out = middle.clone().sub(HEAD_CENTER).normalize()
      const through = bend ? at(bend[0], bend[1], bend[2]) : middle.addScaledVector(out, lift)
      const own = dye ? new THREE.Color(dye) : base
      const light = dye ? own.clone().lerp(new THREE.Color('#FFFFFF'), 0.3) : shine
      const end = tips ? new THREE.Color(tips) : null
      add(turner, shard(rootAt, through, tip, out, width, thick, along => end && along > 0.55 ? end : own, light), color)
    }
    const RED = '#C92E3C', SILVER = '#9FC4F2', AMBER = '#B8702C', TEAL = '#2E8F96'
    if (style === 'spiky') {
      // Red 10: swept spikes with a crimson slash through the fringe.
      lock(0, 1.2, [0.07, 0.33, 0.04], 0.082)
      lock(-0.85, 1.0, [-0.23, 0.27, 0.0], 0.076)
      lock(0.95, 0.95, [0.27, 0.19, -0.03], 0.074)
      lock(-2.0, 0.8, [-0.23, 0.12, -0.18], 0.095)
      lock(2.0, 0.75, [0.23, 0.07, -0.19], 0.095)
      lock(3.14, 0.9, [0.01, 0.17, -0.27], 0.11)
      lock(3.14, 0.1, [0.02, -0.11, -0.22], 0.095)
      lock(-0.55, 0.98, [-0.115, 0.04, 0.188], 0.07, { lift: 0.07 })
      lock(-0.05, 1.05, [0.02, 0.0, 0.195], 0.046, { lift: 0.075 })
      lock(0.3, 1.1, [0.085, 0.035, 0.195], 0.036, { lift: 0.09, dye: RED })
      lock(0.75, 0.9, [0.17, 0.02, 0.125], 0.065)
      for (const s of [-1, 1]) lock(s * 1.4, 0.55, [s * 0.175, -0.09, 0.02], 0.042, { lift: 0.025 })
    } else if (style === 'topknot') {
      // Blue 10: a high knot with a flowing tail, long curtains and a silver streak.
      add(turner, ball(9, 7), color, { at: [0, 0.368, -0.09], scale: [0.08, 0.068, 0.078] })
      add(turner, tube(0.05, 0.058, 0.035, 10), trim, { at: [0, 0.335, -0.105], turn: [-0.5, 0, 0] })
      lock(3.14, 0.95, [0, -0.2, -0.32], 0.095, { bend: [0, 0.33, -0.36] })
      lock(3.14, 0.95, [0.1, -0.07, -0.37], 0.06, { bend: [0.08, 0.28, -0.33], dye: SILVER })
      lock(-0.25, 1.15, [-0.175, -0.035, 0.11], 0.078, { lift: 0.085 })
      lock(0.25, 1.15, [0.18, -0.015, 0.105], 0.078, { lift: 0.085 })
      lock(-0.05, 1.1, [-0.02, 0.0, 0.192], 0.028, { lift: 0.07 })
      for (const s of [-1, 1]) lock(s * 1.4, 0.55, [s * 0.172, -0.18, 0.02], 0.03, { lift: 0.035 })
      lock(3.14, 0.2, [0, -0.11, -0.2], 0.1)
    } else if (style === 'bowl') {
      // A round bowl with a heavy fringe down to the brows.
      for (const [yaw, x, y, z, w] of [[-0.75, -0.16, 0.01, 0.12, 0.072], [-0.25, -0.065, 0.028, 0.195, 0.08], [0.25, 0.04, 0.04, 0.197, 0.08], [0.75, 0.155, 0.02, 0.125, 0.072]])
        lock(yaw, 1.05, [x, y, z], w, { lift: 0.07 })
      for (const s of [-1, 1]) {
        lock(s * 1.45, 0.85, [s * 0.188, -0.05, 0.0], 0.085)
        lock(s * 2.3, 0.75, [s * 0.165, -0.085, -0.14], 0.1)
      }
      lock(3.14, 0.7, [0, -0.105, -0.205], 0.12)
    } else if (style === 'swept') {
      // Everything thrown to one side.
      lock(-0.85, 0.95, [0.04, 0.052, 0.2], 0.075, { lift: 0.075 })
      lock(-0.6, 1.15, [0.17, 0.03, 0.16], 0.092, { lift: 0.1 })
      lock(-0.45, 1.35, [0.25, 0.13, 0.02], 0.095, { lift: 0.09, dye: AMBER })
      lock(3.14, 1.35, [0.2, 0.16, -0.18], 0.095, { lift: 0.06 })
      lock(-1.4, 0.7, [-0.175, -0.035, 0.02], 0.058)
      lock(1.45, 0.55, [0.185, -0.07, 0.0], 0.055)
      lock(-2.3, 0.75, [-0.14, -0.05, -0.2], 0.085)
      lock(2.5, 0.55, [0.17, -0.05, -0.2], 0.09)
      lock(3.14, 0.35, [0.02, -0.11, -0.21], 0.095)
    } else if (style === 'band' || style === 'mane') {
      add(turner, shape(new THREE.SphereGeometry(1, 18, 1, 0, Math.PI * 2, 0.86, 0.19), v => headShape(v, 1.095)), trim, { ink: false })
      add(turner, ball(6, 4), trim, { at: [0, 0.255, -0.175], scale: [0.03, 0.028, 0.028] })
      for (const s of [-1, 1]) add(turner, shard(at(s * 0.015, 0.075, -0.18), at(s * 0.07, 0.05, -0.25), at(s * 0.085, -0.07, -0.255), new THREE.Vector3(0, 0, -1), 0.022, 0.006, () => new THREE.Color(trim)), trim)
      if (style === 'band') {
        // Red 9: a short crop standing up out of the band.
        for (const [yaw, pitch, x, y, z] of [[0, 1.1, 0.02, 0.24, 0.14], [-0.8, 1.1, -0.13, 0.23, 0.07], [0.85, 1.1, 0.15, 0.22, 0.05], [-2.3, 1.1, -0.13, 0.21, -0.15], [2.3, 1.1, 0.13, 0.21, -0.15]]) lock(yaw, pitch, [x, y, z], 0.085, { lift: 0.02 })
        lock(0.1, 0.85, [0.045, 0.035, 0.195], 0.03, { lift: 0.04 })
      } else {
        // Blue 7: a smooth bob to the shoulders, held back by the band.
        lock(-0.35, 1.2, [-0.165, -0.01, 0.135], 0.07, { lift: 0.085 })
        lock(0.35, 1.2, [0.17, -0.02, 0.13], 0.07, { lift: 0.085 })
        for (const s of [-1, 1]) {
          lock(s * 1.55, 0.6, [s * 0.19, -0.19, -0.02], 0.082, { lift: 0.055 })
          lock(s * 2.45, 0.55, [s * 0.13, -0.21, -0.17], 0.11, { lift: 0.06 })
        }
      }
    } else if (style === 'curly') {
      // A crown of round curls (slightly larger and fewer so the hand/joint budget holds).
      for (let i = 0; i < 21; i++) {
        const y = 1 - (i + 0.5) / 21 * 0.95, around = i * 2.4, r = Math.sqrt(1 - y * y)
        const v = new THREE.Vector3(Math.sin(around) * r, y, Math.cos(around) * r)
        if (v.z > 0.3 && v.y < 0.66) continue
        add(turner, ball(6, 4), color, { at: headShape(v, 1.14).toArray(), scale: [0.064, 0.062, 0.064], paint: (p, c) => { if (sheen(p)) c.copy(shine) } })
      }
      for (const [x, y] of [[-0.085, 0.092], [0, 0.11], [0.085, 0.09]]) add(turner, ball(6, 4), color, { at: [x, 0.175 + y, 0.155], scale: [0.05, 0.043, 0.04] })
    } else if (style === 'wolf') {
      // Blue 9: a shaggy cut with a crossed fringe and teal tips.
      lock(-0.6, 1.05, [0.065, 0.005, 0.195], 0.07, { lift: 0.075, tips: TEAL })
      lock(0.55, 1.05, [-0.06, 0.045, 0.2], 0.062, { lift: 0.085 })
      lock(0.75, 0.95, [0.175, -0.03, 0.11], 0.062)
      lock(-0.85, 0.95, [-0.175, -0.015, 0.105], 0.062)
      for (const s of [-1, 1]) {
        lock(s * 1.6, 0.8, [s * 0.235, -0.02, -0.07], 0.08, { tips: TEAL })
        lock(s * 2.3, 0.45, [s * 0.18, -0.13, -0.17], 0.09, { tips: TEAL })
      }
      lock(3.14, 1.15, [0.03, 0.22, -0.25], 0.1)
      lock(3.14, 0.3, [0, -0.15, -0.21], 0.11, { tips: TEAL })
    } else {
      // The keeper's cap, peak to the front, over shaggy hair.
      add(turner, shape(new THREE.SphereGeometry(1, 18, 6, 0, Math.PI * 2, 0, 1.08), v => headShape(v, 1.13)), kit.jersey, { paint: (v, c) => { if (v.y - HEAD_CENTER.y < 0.115) c.set(SHORTS) } })
      add(turner, ball(11, 5), kit.jersey, { at: [0, 0.272, 0.185], scale: [0.105, 0.013, 0.105], turn: [0.16, 0, 0] })
      for (const s of [-1, 1]) {
        lock(s * 1.4, 0.5, [s * 0.175, -0.09, 0.02], 0.045, { lift: 0.03 })
        lock(s * 2.3, 0.35, [s * 0.165, -0.11, -0.14], 0.09)
      }
      lock(3.14, 0.3, [0, -0.13, -0.21], 0.1)
      lock(0.5, 0.75, [0.1, 0.045, 0.19], 0.035, { lift: 0.04 })
    }
    // Bend the normals towards the skull's, so the toon bands run across the hair instead of round each facet.
    const centre = head.getWorldPosition(new THREE.Vector3()).add(HEAD_CENTER), v = new THREE.Vector3(), out = new THREE.Vector3()
    for (const part of parts.slice(first)) {
      const position = part.getAttribute('position'), normal = part.getAttribute('normal')
      for (let i = 0; i < position.count; i++) {
        out.fromBufferAttribute(position, i).sub(centre).normalize()
        v.fromBufferAttribute(normal, i).lerp(out, 0.5).normalize()
        normal.setXYZ(i, v.x, v.y, v.z)
      }
    }
  }

  const calf = size.sole - 0.06
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'Left' : 'Right'
    const arm = bone(spine, `${side}Arm`, s * size.shoulder[0], size.shoulder[1])
    const elbow = size.elbow
    // The sleeve rises into the torso's shoulder slope and closes at the collar line, with its top weighted to
    // the spine so raising the arm lets the shoulder flow out of the shirt instead of opening a gap.
    const sleeve = shape(lathe([[0.066, -0.168], [0.065, -0.09], [0.069, -0.04], [0.066, 0.004], [0.05, 0.042], [0, 0.07]]), v => {
      const rise = THREE.MathUtils.smoothstep(v.y, -0.075, 0.045)
      v.y -= s * v.x * 0.42
      v.x -= s * 0.062 * rise
    })
    add(arm, sleeve, shirt, {
      at: [-s * 0.008, 0, 0], bare: v => v.y > -0.088 && s * v.x < 0.03,
      blend: { joint: spine, weight: v => THREE.MathUtils.smoothstep(v.y, -0.1, 0.022) },
    })
    if (number === 10 && s < 0) add(arm, lathe([[0.069, -0.125], [0.069, -0.085]]), WHITE, { ink: false })
    add(arm, lathe([[0.068, -0.176], [0.068, -0.158]], 8), trim)
    const forearm = bone(arm, `${side}Forearm`, 0, -elbow)
    const wrist = size.hand - 0.04
    // A single skin surface crosses the elbow; shared rings bend instead of exposing two tube ends.
    add(arm, lathe([
      [0.024, -elbow - wrist], [0.033, -elbow - wrist * 0.62], [0.042, -elbow - 0.065],
      [0.037, -elbow], [0.041, -elbow + 0.045], [0.044, -0.17], [0.044, -0.14],
    ], 8), look.skin, {
      bare: v => v.y > -0.17 || v.y < -elbow - wrist + 0.014,
      blend: { joint: forearm, weight: v => 1 - THREE.MathUtils.smoothstep(v.y, -elbow - 0.065, -elbow + 0.045) },
    })
    if (keeper) {
      // The keeper kit's glove rides the same field forearm; all offsets are relative to the shared hand centre.
      // Rounded anime glove: buried finger roots and continuous curved digits avoid detached knuckles.
      const glove = KEEPER_GLOVE.y, gz = KEEPER_GLOVE.z
      const coral = gloveStyle === 'mint' ? '#71D9C2' : '#FF896C'
      const navy = gloveStyle === 'mint' ? '#23485F' : '#354688', latex = '#FFF1CF'
      // Original unbranded colour blocking: latex palm, fabric gussets and padded coral backhand.
      const glovePaint = (v: THREE.Vector3, color: THREE.Color, centreZ: number) => {
        color.set(v.z > centreZ + 0.006 ? latex : v.z < centreZ - 0.008 ? coral : navy)
      }
      add(forearm, tube(0.036, 0.041, 0.075, 8), navy, {
        at: [0, glove + 0.0775, 0.004],
        paint: (v, color) => { if (v.y < glove + 0.057) color.set(coral) },
      })
      add(forearm, shape(ball(10, 6), v => {
        v.x = Math.sign(v.x) * Math.abs(v.x) ** 0.7
        v.y = Math.sign(v.y) * Math.abs(v.y) ** 0.7
        v.x *= 1 - 0.45 * Math.max(0, v.y)
      }), latex, {
        at: [0, glove + 0.01, gz], scale: [0.062, 0.058, 0.034],
        paint: (v, color) => glovePaint(v, color, gz),
      })
      // Two simple protective ribs, following the padded backhand rather than a brand motif.
      for (const y of [glove - 0.009, glove + 0.008]) {
        add(forearm, shape(new THREE.PlaneGeometry(0.074, 0.006, 2, 1).rotateY(Math.PI), v => {
          v.y += y
          const py = (v.y - glove - 0.01) / 0.058
          const px = v.x / (0.062 * (1 - 0.45 * Math.max(0, py)))
          v.z = gz - 0.034 * Math.sqrt(Math.max(0, 1 - Math.abs(px) ** (2 / 0.7) - Math.abs(py) ** (2 / 0.7))) - 0.002
        }), navy, { ink: false })
      }
      // Index to pinky, mirrored on the thumb side; the middle finger is longest.
      for (const [i, length] of [0.098, 0.11, 0.102, 0.079].entries()) {
        const x = s * (0.042 - i * 0.028), rootY = glove - 0.018 + (i === 3 ? 0.008 : 0)
        add(forearm, shape(ball(7, 5), v => {
          const along = 0.016 * (1 - v.y) + (v.y < 0 ? length - 0.032 : 0)
          const t = along / length
          v.set(x + v.x * (i === 3 ? 0.014 : 0.016) + s * (1.5 - i) * 0.003 * t,
            rootY - along, gz + v.z * 0.02 + 0.016 * t * t)
        }), latex, {
          bare: v => v.y > rootY - 0.025,
          paint: (v, color) => {
            const t = (rootY - v.y) / length
            glovePaint(v, color, gz + 0.016 * t * t)
          },
        })
        add(forearm, shape(new THREE.PlaneGeometry(0.023, 0.005, 2, 1).rotateY(Math.PI), v => {
          v.y += rootY - length * 0.5
          const t = (rootY - v.y) / length
          const radius = i === 3 ? 0.014 : 0.016
          v.z = gz + 0.016 * t * t - 0.02 * Math.sqrt(1 - (v.x / radius) ** 2) - 0.002
          v.x += x + s * (1.5 - i) * 0.003 * t
        }), navy, { ink: false })
      }
      add(forearm, shape(ball(7, 5), v => {
        const t = (1 - v.y) / 2
        v.set(s * (0.037 + 0.044 * t) + v.x * 0.023,
          glove + 0.022 - 0.076 * t, gz + 0.012 + v.z * 0.023 + 0.018 * t * t)
      }), latex, {
        bare: v => v.y > glove - 0.008,
        paint: (v, color) => {
          const t = (glove + 0.022 - v.y) / 0.076
          glovePaint(v, color, gz + 0.012 + 0.018 * t * t)
        },
      })
    } else {
      // Strapping on two players: a wristband.
      if (s > 0 && number === (team === 'home' ? 7 : 9)) add(forearm, lathe([[0.031, -wrist], [0.038, -wrist + 0.06]]), WHITE)
      const y = -size.hand
      // Relaxed human hand hanging by the thigh: a rounded palm facing the body, four continuous gently
      // curled fingers rooted inside it (index to the front, +Z) and a soft opposed thumb angled forward.
      add(forearm, shape(ball(8, 6), v => {
        v.x = Math.sign(v.x) * Math.abs(v.x) ** 0.85
        v.y = Math.sign(v.y) * Math.abs(v.y) ** 0.85
        v.z *= 1 - 0.22 * Math.max(0, v.y)
      }), look.skin, { at: [0, y + 0.014, 0.004], scale: [0.021, 0.044, 0.037], bare: v => v.y > y + 0.018 })
      for (const [i, length] of [0.063, 0.071, 0.066, 0.052].entries()) {
        const z = 0.028 - i * 0.019, rootY = y - 0.004 - (i === 3 ? -0.006 : Math.abs(i - 1.5) * 0.004)
        add(forearm, shape(ball(6, 4), v => {
          const along = 0.017 * (1 - v.y) + (v.y < 0 ? length - 0.034 : 0)
          const t = along / length
          const radius = i === 3 ? 0.0078 : 0.0088
          v.set(v.x * radius - s * 0.014 * t * t, rootY - along,
            z + v.z * radius * 0.94 + (0.028 - z) * 0.14 * t)
        }), look.skin, { bare: v => v.y > rootY - 0.026 })
      }
      add(forearm, shape(ball(6, 4), v => {
        const t = (1 - v.y) / 2
        v.set(v.x * 0.0112 - s * (0.003 + 0.012 * t), y + 0.024 - 0.052 * t,
          0.032 + 0.018 * t + v.z * 0.0112 + 0.006 * t * t)
      }), look.skin, { bare: v => v.y > y - 0.004 })
    }
    const thigh = bone(hips, `${side}Thigh`, s * size.hip, -0.03)
    const knee = size.knee, hem = -knee * 0.74
    add(thigh, lathe([[0.112, hem], [0.092, -knee * 0.3], [0.07, 0.01], [0, 0.045]], 10), SHORTS)
    const shin = bone(thigh, `${side}Shin`, 0, -knee)
    add(thigh, lathe([
      [0.046, -knee - 0.08], [0.061, -knee - 0.052], [0.048, -knee],
      [0.054, -knee + 0.045], [0.07, hem + 0.015],
    ], 8), look.skin, {
      bare: v => v.y < -knee - 0.058 || v.y > hem,
      blend: { joint: shin, weight: v => 1 - THREE.MathUtils.smoothstep(v.y, -knee - 0.04, -knee + 0.045) },
    })
    // The sock stays below the knee blend zone, so it never pokes through the bent knee skin.
    add(shin, lathe([[0.033, -calf], [0.041, -calf * 0.68], [0.06, -calf * 0.34], [0.056, -0.12], [0.05, -0.062]], 8), shirt, { at: [0, 0, -0.004] })
    add(shin, lathe([[0.061, -0.125], [0.059, -0.07]], 8), trim, { at: [0, 0, -0.004] })
    // Slim boots on a clear pale sole that rests exactly on the ground.
    add(shin, ball(10, 7), kit.boots, { at: [0, -size.sole + 0.062, 0.038], scale: [0.06, 0.05, 0.12] })
    add(shin, lathe([[0.037, -0.03], [0.04, 0.045]]), kit.boots, { at: [0, -calf, -0.004] })
    add(shin, tube(1, 0.9, 1, 10), WHITE, { at: [0, -size.sole + 0.014, 0.04], scale: [0.061, 0.026, 0.126] })
  }

  const geometry = mergeGeometries(parts)
  geometry.boundingSphere = BOUNDS.clone()
  // The line shares the body's vertices but has smooth normals, and leaves out the flat decals.
  const outline = new THREE.BufferGeometry()
  for (const name of ['position', 'skinIndex', 'skinWeight']) outline.setAttribute(name, geometry.getAttribute(name))
  const smooth = parts.map(smoothNormals)
  const normals = new Float32Array(geometry.getAttribute('position').count * 3), indices: number[] = []
  let offset = 0
  parts.forEach((part, i) => {
    normals.set(smooth[i].array as Float32Array, offset * 3)
    for (const index of lines[i]) indices.push(index + offset)
    offset += part.getAttribute('position').count
    part.dispose()
  })
  outline.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  outline.setIndex(indices)
  outline.boundingSphere = BOUNDS.clone()

  const map = paintAtlas({ number, shirt, digit: kit.digit, skin: look.skin, eye: look.eye })
  root.updateMatrixWorld(true)
  const skeleton = new THREE.Skeleton(bones)
  for (const [mesh, shadow] of [[new THREE.SkinnedMesh(geometry, toon({ map, vertexColors: true, gradientMap: celMap })), true], [new THREE.SkinnedMesh(outline, fineInk), false]] as const) {
    mesh.castShadow = shadow
    // Fixed and generous, so a dive or a slide never culls a player away.
    mesh.boundingSphere = BOUNDS.clone()
    root.add(mesh)
    mesh.bind(skeleton)
  }
  // A small head on long legs, about five heads tall. Scaled only after binding.
  root.getObjectByName('Look')!.scale.setScalar(0.93)
  // Hidden only after binding: the rest pose needs every face at full size.
  EXPRESSIONS.forEach((_, i) => root.getObjectByName(`Face${i}`)!.scale.setScalar(i ? 0 : 1))
  return root
}
