import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import * as THREE from 'three'
import type { PlayerTeam } from './PlayerModel'
import { celMap, toon } from '../../scene/toon'
import { fineInk } from '../../scene/outline'
import { EXPRESSIONS, FACE, RECT, mapTo, paintAtlas } from './PlayerArt'
import { PLAYER_POSE_CONFIG } from '../../core/AssetConfig'

const kits = { home: { jersey: '#DF2428', trim: '#FFD359', digit: '#FFFFFF', boots: '#2B2A33' }, away: { jersey: '#1266CD', trim: '#F3F2EA', digit: '#FFFFFF', boots: '#2B2A33' }, goalkeeper: { jersey: '#F5BE19', trim: '#24272C', digit: '#1B1D26', boots: '#1B1D26' } }
const SHORTS = '#1D2029', WHITE = '#F6EEE1'
const skins = ['#F6C08F', '#E29E6C', '#C9835A', '#FFD0A2']
const hairs = ['#171719', '#30231D', '#231E1B', '#38271E']
const eyes = ['#5B3018', '#3E2416', '#6B4022', '#2F2A45']

type Hair = 'buzz' | 'quiff' | 'fringe' | 'sidepart' | 'curtain'
/**
 * Five simple everyday cuts from the product-owner references: a uniform buzz, a textured
 * quiff/crop brushed up, a short forward fringe, a neat side part and curtained hair with
 * parted bangs framing the forehead. All keep faded sides.
 */
const styles: Hair[] = ['buzz', 'quiff', 'fringe', 'sidepart', 'curtain']
const slot: Record<number, number> = { 1: 0, 4: 1, 7: 2, 9: 3, 10: 4 }
function lookOf(team: PlayerTeam, number: number) {
  // Spread every cut, skin, hair colour and eye colour across both squads, including the keeper.
  const seed = (slot[number] ?? number) + (team === 'away' ? 1 : team === 'goalkeeper' ? 2 : 0)
  return { hair: styles[seed % styles.length], skin: skins[seed % skins.length], color: hairs[seed % hairs.length], eye: eyes[seed % eyes.length] }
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
 * Skeleton sizes in metres. Visual proportions are independent of the physical joints. Every player — goalkeeper included — uses the same field skeleton,
 * head, face and short-hair system, so a keeper differs only by kit and gloves. `hand` and `sole` are measured down from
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
const SKULL = [[-1, 0, 0.66, 0.56], [-0.94, 0.32, 0.77, 0.36], [-0.82, 0.57, 0.84, 0.06], [-0.65, 0.73, 0.89, -0.22], [-0.45, 0.84, 0.93, -0.52],
  [-0.2, 0.95, 0.95, -0.8], [0.1, 1, 0.95, -0.98], [0.4, 0.97, 0.91, -1], [0.7, 0.8, 0.76, -0.85], [0.9, 0.5, 0.47, -0.56], [1, 0, 0, -0.06]]

/** A head surface, from a point on the unit sphere: a skull that tapers along the jaw to a softly squared chin. */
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

interface Part { at?: number[]; scale?: number[]; turn?: number[] | THREE.Quaternion; rect?: number[]; ink?: boolean; bare?: (v: THREE.Vector3) => boolean; paint?: (v: THREE.Vector3, color: THREE.Color) => void; blend?: { joint: THREE.Bone; weight: (v: THREE.Vector3) => number }; blendExtra?: { joint: THREE.Bone; weight: (v: THREE.Vector3) => number }; blendThird?: { joint: THREE.Bone; weight: (v: THREE.Vector3) => number } }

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
  function add(joint: THREE.Bone, geometry: THREE.BufferGeometry, color: string, { at = [0, 0, 0], scale = [1, 1, 1], turn: rotation = [0, 0, 0], rect, ink: line = true, bare, paint, blend, blendExtra, blendThird }: Part = {}) {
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
      const vertex = corner.fromBufferAttribute(position, i)
      const second = blend ? THREE.MathUtils.clamp(blend.weight(vertex), 0, 1) : 0
      const third = blendExtra ? THREE.MathUtils.clamp(blendExtra.weight(vertex), 0, 1) : 0
      const fourth = blendThird ? THREE.MathUtils.clamp(blendThird.weight(vertex), 0, 1) : 0
      const total = Math.max(1, second + third + fourth)
      index[i * 4] = bones.indexOf(joint)
      index[i * 4 + 1] = blend ? bones.indexOf(blend.joint) : 0
      index[i * 4 + 2] = blendExtra ? bones.indexOf(blendExtra.joint) : 0
      index[i * 4 + 3] = blendThird ? bones.indexOf(blendThird.joint) : 0
      weight[i * 4] = 1 - (second + third + fourth) / total
      weight[i * 4 + 1] = second / total
      weight[i * 4 + 2] = third / total
      weight[i * 4 + 3] = fourth / total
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
  add(hips, lathe([[0, -0.11], [0.1, -0.085], [0.142, 0], [0.128, 0.06]], 12), SHORTS, { scale: [1, 1, 0.78] })
  const spine = bone(hips, 'Spine', 0, size.spine)
  // Torso: square shoulders, a slim waist and a loose hem.
  const profile = size.torso.map(([radius, height]) => [radius * (height > 0.1 && height < 0.38 ? 1.06 : 1), height]), DEPTH = 0.83
  const bottom = profile[0][1], tall = profile[profile.length - 1][1] - bottom
  // The number and badge are painted on the shirt's own surface, so no patch edge can show.
  const jersey = lathe(profile, 14)
  const uv = jersey.getAttribute('uv'), position = jersey.getAttribute('position')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, SHIRT_U[Math.floor(i / profile.length)] / 256, (position.getY(i) - bottom) / tall)
  // Two texels in from the cell's edges, or the neighbouring face bleeds into the front seam.
  const [x, y, width, height] = RECT.torso
  add(spine, jersey, '#FFFFFF', {
    scale: [1, 1, DEPTH], rect: [x + 2, y + 2, width - 4, height - 4],
    blend: { joint: hips, weight: v => 1 - THREE.MathUtils.smoothstep(v.y, -0.075, 0.06) },
  })
  if (number === 10) add(hips, lathe([[profile[1][0] + 0.004, profile[1][1]], [profile[1][0], profile[1][1] + 0.028]], 14), trim, { at: [0, size.spine, 0], scale: [1.01, 1, DEPTH * 1.01], ink: false })
  // A real neck, in the shade of the jaw. Its upper rings blend onto the Head bone so tilting or
  // turning the head drags the neck smoothly under the jaw instead of opening a seam at the collar.
  const collar = profile[profile.length - 2][1]
  const head = bone(spine, 'Head', 0, size.head)
  add(spine, lathe([
    [0.064, collar - 0.04], [0.05, collar + 0.02], [0.049, collar + 0.07],
    [0.056, size.head + 0.012], [0.05, size.head + 0.055],
  ], 10), shade, {
    at: [0, 0, -0.004], bare: v => v.y < collar + 0.012,
    blend: { joint: head, weight: v => THREE.MathUtils.smoothstep(v.y, collar + 0.02, size.head + 0.04) },
  })
  add(spine, lathe([[0.084, collar - 0.008], [0.064, collar + 0.022]], 12), trim, { scale: [1, 1, 0.85] })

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
    const style = look.hair
    const tint = new THREE.Color(look.color).lerp(new THREE.Color('#8A7761'), 0.26)
    const faded = new THREE.Color(look.color).lerp(new THREE.Color(look.skin), 0.4)
    // One smooth, continuous hair surface (dense grid) sculpted per cut: no separate lumps or seams.
    const W = 30, H = 12
    const hairline = {
      buzz: { front: 0.6, side: 0.16, nape: -0.56 },
      quiff: { front: 0.55, side: 0.17, nape: -0.52 },
      fringe: { front: 0.44, side: 0.17, nape: -0.52 },
      sidepart: { front: 0.59, side: 0.16, nape: -0.52 },
      curtain: { front: 0.6, side: 0.05, nape: -0.68 },
    }[style]
    add(turner, shape(new THREE.SphereGeometry(1, W, H, 0, Math.PI * 2, 0, Math.PI / 2), (v, i) => {
      const row = Math.floor(i / (W + 1)) / H
      const angle = Math.atan2(v.z, v.x), ahead = Math.sin(angle), across = Math.abs(Math.cos(angle))
      // Angle away from the centre of the forehead (0 = middle of the brow, π = nape).
      const fromFront = Math.abs(angle - Math.PI / 2)
      // A fringe dips lower over the middle of the forehead and rises toward the temples.
      const front = style === 'fringe' ? hairline.front + 0.17 * across * across : hairline.front
      // Curtained hair opens at a centre/side part, dips over the brows and lengthens over the ears and nape.
      const curtainLine = fromFront < 0.62
        ? THREE.MathUtils.lerp(hairline.front, 0.3, THREE.MathUtils.smoothstep(fromFront, 0.1, 0.62))
        : THREE.MathUtils.lerp(0.3, hairline.side, THREE.MathUtils.smoothstep(fromFront, 0.62, 1.5))
      const line = style === 'curtain'
        ? (ahead >= 0 ? curtainLine : hairline.side + (hairline.nape - hairline.side) * THREE.MathUtils.smoothstep(-ahead, 0, 0.85))
        : ahead >= 0
          ? hairline.side + (front - hairline.side) * THREE.MathUtils.smoothstep(ahead, 0, 0.85)
          : hairline.side + (hairline.nape - hairline.side) * THREE.MathUtils.smoothstep(-ahead, 0, 0.85)
      const theta = row * Math.acos(line)
      v.set(Math.cos(angle) * Math.sin(theta), Math.cos(theta), Math.sin(angle) * Math.sin(theta))
      const crown = Math.max(0, 1 - row * row), up = v.y, nearEdge = THREE.MathUtils.smoothstep(row, 0.55, 1)
      let volume = 1.03, dx = 0, dy = 0, dz = 0
      if (style === 'buzz') {
        volume += 0.008 * crown
      } else if (style === 'quiff') {
        // Brushed up and forward: a rounded roll swells over the front-top and slopes back softly.
        // `ahead` fades to 0 at the crown pole so the top stays smooth with no pinch or dent.
        const a = ahead * (1 - THREE.MathUtils.smoothstep(up, 0.88, 1))
        const lift = THREE.MathUtils.smoothstep(a, -0.05, 0.62) * (1 - 0.4 * THREE.MathUtils.smoothstep(a, 0.68, 1))
          * THREE.MathUtils.smoothstep(up, 0.15, 0.92)
        volume += 0.085 * lift
        dy += 0.032 * lift
        dz += 0.02 * lift
        dx -= 0.006 * lift * a
      } else if (style === 'fringe') {
        // A short fringe that falls forward over the forehead, swept a little to one side.
        const lip = THREE.MathUtils.smoothstep(ahead, 0.4, 0.95) * nearEdge
        volume += 0.022 * crown + 0.018 * lip
        dz += 0.02 * lip
        dy -= 0.008 * lip
        dx += 0.012 * lip * (1 - across)
      } else if (style === 'sidepart') {
        // A neat side part: the top rolls up and across, the part side lies flatter.
        const roll = THREE.MathUtils.smoothstep(up, 0.25, 0.92) * THREE.MathUtils.smoothstep(row, 0.0, 0.8)
        volume += 0.045 * roll * (0.65 + 0.35 * Math.cos(angle))
        dy += 0.016 * roll
        dx -= 0.014 * roll
        dz += 0.008 * roll * Math.max(0, ahead)
      } else {
        // Curtained hair: parted bangs frame the brow and flare out to the temples, fuller top and back.
        const bang = THREE.MathUtils.smoothstep(fromFront, 0.18, 0.68) * (1 - THREE.MathUtils.smoothstep(fromFront, 1.05, 1.5)) * nearEdge
        const top = THREE.MathUtils.smoothstep(up, 0.45, 0.95) * (1 - THREE.MathUtils.smoothstep(up, 0.92, 1))
        volume += 0.045 * crown + 0.05 * bang + 0.03 * top
        dx += Math.sign(Math.cos(angle)) * 0.02 * bang
        dz += 0.014 * bang * Math.max(0, ahead)
        dy -= 0.012 * bang
      }
      headShape(v, volume)
      v.x += dx; v.y += dy; v.z += dz
    }), look.color, { paint: (v, color) => {
      // Faded sides and nape: the short hair blends gently into the skin just above the hairline.
      const low = 1 - THREE.MathUtils.smoothstep(v.y, HEAD_CENTER.y - 0.03, HEAD_CENTER.y + HEAD.y * 0.34)
      const side = THREE.MathUtils.smoothstep(Math.abs(v.x), HEAD.x * 0.38, HEAD.x * 0.86)
      color.lerp(faded, THREE.MathUtils.clamp(low * side * 1.1, 0, 1) * (style === 'buzz' ? 0.95 : 0.82))
      // Soft sheen band over the crown and a darker undertone toward the hairline.
      if (v.y > HEAD_CENTER.y + HEAD.y * 0.74) color.lerp(tint, 0.3)
      // Painted strand grooves that follow each cut's sweep (soft vertex-colour detail, no extra geometry).
      const sweep = style === 'quiff' ? 2.2 : style === 'fringe' ? -1.4 : style === 'curtain' ? 0.9 : -2.6
      const yaw = Math.atan2(v.x, v.z) + sweep * (v.y - HEAD_CENTER.y) / HEAD.y
       const stripe = Math.round(yaw / (Math.PI * 2 / W))
       const height = (v.y - HEAD_CENTER.y) / HEAD.y
       if (style !== 'buzz' && height > 0.3 && height < 0.82 && (stripe & 1) === 0) color.multiplyScalar(0.93)
       // Sparse soft strand glints follow the selected cut; deterministic vertex colour only, no added geometry.
       if (style !== 'buzz' && height > 0.42 && height < 0.82 &&
         Math.sin(stripe * 0.73 + height * 15 + style.length) > 0.94) color.lerp(tint, 0.08)
      // A narrow dark part groove for the side part, running from the hairline back over the crown.
      const part = Math.atan2(v.x + 0.045, v.z)
      if (style === 'sidepart' && Math.abs(part + 0.42) < 0.12 && v.y > HEAD_CENTER.y + HEAD.y * 0.55) color.multiplyScalar(0.55)
      // Curtained hair: a soft centre parting line down the middle of the forehead fringe.
      if (style === 'curtain' && Math.abs(v.x) < 0.022 && v.z > 0.02 && height > 0.3) color.multiplyScalar(0.62)
    } })
  }

  const calf = size.sole - 0.06
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'Left' : 'Right'
    // The clavicle occupies the old arm origin; the arm is a zero-offset child, preserving every
    // downstream rest-world anchor (forearm, wrist, keeper glove and contact proxies).
    const clavicle = bone(spine, `${side}Clavicle`, s * size.shoulder[0], size.shoulder[1])
    const arm = bone(clavicle, `${side}Arm`, 0, 0)
    const elbow = size.elbow
    // This sibling branch only deforms upper-arm vertices; the forearm/proxy chain remains under Arm.
    const armTwist = bone(arm, `${side}ArmTwist`, 0, -elbow * 0.45)
    // The sleeve rises into the torso's shoulder slope and closes at the collar line, with its top weighted to
    // the spine so raising the arm lets the shoulder flow out of the shirt instead of opening a gap.
    const sleeve = shape(lathe([[0.066, -0.168], [0.065, -0.09], [0.069, -0.04], [0.066, 0.004], [0.05, 0.042], [0, 0.07]]), v => {
      const rise = THREE.MathUtils.smoothstep(v.y, -0.075, 0.045)
      v.y -= s * v.x * 0.42
      v.x -= s * 0.062 * rise
    })
    add(arm, sleeve, shirt, {
      at: [-s * 0.008, 0, 0], bare: v => v.y > -0.088 && s * v.x < 0.03,
      blend: { joint: clavicle, weight: v => 0.55 * THREE.MathUtils.smoothstep(v.y, -0.12, 0.04) },
      blendExtra: { joint: spine, weight: v => 0.35 * THREE.MathUtils.smoothstep(v.y, -0.08, 0.04) },
    })
    // The home #10 cream armband is an intentional kit accent present in the v0.53 baseline.
    if (number === 10 && s < 0) add(arm, lathe([[0.069, -0.125], [0.069, -0.085]]), WHITE, { ink: false })
    add(arm, lathe([[0.068, -0.176], [0.068, -0.158]], 8), trim)
    const forearm = bone(arm, `${side}Forearm`, 0, -elbow)
    const wrist = size.hand - 0.04
    // Hands ride their own wrist joint (child of the forearm) so keeper gloves can flex and cradle.
    const hand = bone(forearm, `${side}Wrist`, 0, -wrist)
    // Twist about the forearm axis (Y) first, then flex (X): a raised glove rolls like a real wrist.
    hand.rotation.order = 'YXZ'
    // A single skin surface crosses the elbow; shared rings bend instead of exposing two tube ends.
    add(arm, lathe([
      [0.028, -elbow - wrist], [0.046, -elbow - wrist * 0.4], [0.039, -elbow - 0.045],
      [0.04, -elbow], [0.046, -elbow + 0.05],
      [0.051, -0.21], [0.052, -0.18], [0.052, -0.14],
    ], 8), look.skin, {
      bare: v => v.y > -0.155 || v.y < -elbow - wrist + 0.012,
      blend: { joint: forearm, weight: v => 1 - THREE.MathUtils.smoothstep(v.y, -elbow - 0.045, -elbow + 0.05) },
      blendExtra: { joint: armTwist, weight: v => PLAYER_POSE_CONFIG.upperArmTwist.weight
        * THREE.MathUtils.smoothstep(-v.y, elbow * 0.25, elbow * 0.46)
        * (1 - THREE.MathUtils.smoothstep(-v.y, elbow * 0.62, elbow * 0.82)) },
    })
    if (keeper) {
      // The padded cuff stays on the forearm; the glove itself hangs on the wrist bone so it can flex.
      // Rounded anime glove: buried finger roots and continuous curved digits avoid detached knuckles.
      const gloveF = KEEPER_GLOVE.y, glove = gloveF + wrist, gz = KEEPER_GLOVE.z
      const coral = gloveStyle === 'mint' ? '#71D9C2' : '#FF896C'
      const navy = gloveStyle === 'mint' ? '#23485F' : '#354688', latex = '#FFF1CF'
      // Original unbranded colour blocking: latex palm, fabric gussets and padded coral backhand.
      const glovePaint = (v: THREE.Vector3, color: THREE.Color, centreZ: number) => {
        color.set(v.z > centreZ + 0.006 ? latex : v.z < centreZ - 0.008 ? coral : navy)
      }
      add(forearm, tube(0.036, 0.041, 0.075, 8), navy, {
        at: [0, gloveF + 0.0775, 0.004],
        paint: (v, color) => { if (v.y < gloveF + 0.057) color.set(coral) },
      })
      // Soft wrist joint seated on the pivot: keeps the cuff and glove sealed while the wrist flexes.
      add(hand, ball(7, 4), navy, { at: [0, 0.014, 0.004], scale: [0.034, 0.036, 0.032], ink: false })
      add(hand, shape(ball(10, 6), v => {
        v.x = Math.sign(v.x) * Math.abs(v.x) ** 0.7
        v.y = Math.sign(v.y) * Math.abs(v.y) ** 0.7
        v.x *= 1 - 0.45 * Math.max(0, v.y)
      }), latex, {
        at: [0, glove + 0.01, gz], scale: [0.062, 0.058, 0.034],
        paint: (v, color) => glovePaint(v, color, gz),
      })
      // Two simple protective ribs, following the padded backhand rather than a brand motif.
      for (const y of [glove - 0.009, glove + 0.008]) {
        add(hand, shape(new THREE.PlaneGeometry(0.074, 0.006, 2, 1).rotateY(Math.PI), v => {
          v.y += y
          const py = (v.y - glove - 0.01) / 0.058
          const px = v.x / (0.062 * (1 - 0.45 * Math.max(0, py)))
          v.z = gz - 0.034 * Math.sqrt(Math.max(0, 1 - Math.abs(px) ** (2 / 0.7) - Math.abs(py) ** (2 / 0.7))) - 0.002
        }), navy, { ink: false })
      }
      // Index to pinky, mirrored on the thumb side; the middle finger is longest.
      for (const [i, length] of [0.098, 0.11, 0.102, 0.079].entries()) {
        const x = s * (0.042 - i * 0.028), rootY = glove - 0.018 + (i === 3 ? 0.008 : 0)
        add(hand, shape(ball(7, 5), v => {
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
        add(hand, shape(new THREE.PlaneGeometry(0.023, 0.005, 2, 1).rotateY(Math.PI), v => {
          v.y += rootY - length * 0.5
          const t = (rootY - v.y) / length
          const radius = i === 3 ? 0.014 : 0.016
          v.z = gz + 0.016 * t * t - 0.02 * Math.sqrt(1 - (v.x / radius) ** 2) - 0.002
          v.x += x + s * (1.5 - i) * 0.003 * t
        }), navy, { ink: false })
      }
      add(hand, shape(ball(7, 5), v => {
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
      const y = -size.hand + wrist
      // Relaxed human hand hanging by the thigh: a rounded palm facing the body, four continuous gently
      // curled fingers rooted inside it (index to the front, +Z) and a soft opposed thumb angled forward.
      add(hand, shape(ball(8, 6), v => {
        v.x = Math.sign(v.x) * Math.abs(v.x) ** 0.85
        v.y = Math.sign(v.y) * Math.abs(v.y) ** 0.85
        v.z *= 1 - 0.22 * Math.max(0, v.y)
      }), look.skin, { at: [0, y + 0.014, 0.004], scale: [0.021, 0.044, 0.037], bare: v => v.y > y + 0.018 })
      for (const [i, length] of [0.063, 0.071, 0.066, 0.052].entries()) {
        const z = 0.028 - i * 0.019, rootY = y - 0.004 - (i === 3 ? -0.006 : Math.abs(i - 1.5) * 0.004)
        add(hand, shape(ball(6, 4), v => {
          const along = 0.017 * (1 - v.y) + (v.y < 0 ? length - 0.034 : 0)
          const t = along / length
          const radius = i === 3 ? 0.0078 : 0.0088
          v.set(v.x * radius - s * 0.014 * t * t, rootY - along,
            z + v.z * radius * 0.94 + (0.028 - z) * 0.14 * t)
        }), look.skin, { bare: v => v.y > rootY - 0.026 })
      }
      add(hand, shape(ball(6, 4), v => {
        const t = (1 - v.y) / 2
        v.set(v.x * 0.0112 - s * (0.003 + 0.012 * t), y + 0.024 - 0.052 * t,
          0.032 + 0.018 * t + v.z * 0.0112 + 0.006 * t * t)
      }), look.skin, { bare: v => v.y > y - 0.004 })
    }
    const thigh = bone(hips, `${side}Thigh`, s * size.hip, -0.03)
    const knee = size.knee, hem = -knee * 0.58
    add(thigh, lathe([[0.095, hem], [0.1, -knee * 0.3], [0.078, 0.01], [0, 0.045]], 10), SHORTS)
    const shin = bone(thigh, `${side}Shin`, 0, -knee)
    const ankle = bone(shin, `${side}Ankle`, 0, -calf)
    const toe = bone(ankle, `${side}Toe`, 0, 0, 0.105)
    // One skin surface crosses the knee and tucks into the sock cuff; the blended rings bend with the shin.
    add(thigh, lathe([
      [0.049, -knee - 0.085], [0.065, -knee - 0.052], [0.052, -knee],
      [0.058, -knee + 0.045], [0.062, -knee * 0.82], [0.078, hem + 0.015],
    ], 8), look.skin, {
      bare: v => v.y < -knee - 0.065 || v.y > hem,
      blend: { joint: shin, weight: v => 1 - THREE.MathUtils.smoothstep(v.y, -knee - 0.04, -knee + 0.045) },
    })
    // The sock stays below the knee blend zone, so it never pokes through the bent knee skin.
    add(shin, lathe([[0.035, -calf], [0.046, -calf * 0.68], [0.064, -calf * 0.34], [0.058, -0.12], [0.051, -0.062]], 8), shirt, { at: [0, 0, -0.004] })
    add(shin, lathe([[0.066, -0.125], [0.064, -0.07]], 8), trim, { at: [0, 0, -0.004] })
    // Slim boots on a clear pale sole that rests exactly on the ground.
    add(ankle, ball(8, 5), kit.boots, {
      at: [0, -size.sole + calf + 0.062, 0.038], scale: [0.06, 0.05, 0.12],
      blend: { joint: toe, weight: v => THREE.MathUtils.smoothstep(v.z, 0.055, 0.125) },
    })
    add(shin, lathe([[0.037, -0.03], [0.04, 0.045]]), kit.boots, { at: [0, -calf, -0.004] })
    add(ankle, tube(1, 0.9, 1, 10), WHITE, { at: [0, -size.sole + calf + 0.014, 0.04], scale: [0.061, 0.026, 0.126] })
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
