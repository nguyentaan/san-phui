import { useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { face, mapTo, RECT } from '../../entities/player/PlayerArt'
import { facePatch, HEAD_CENTER, headGeometry, headShape, smoothNormals } from '../../entities/player/PlayerRig'
import { match } from '../../systems/Match'
import { fineInk } from '../outline'
import { useAmbientMotion } from './useAmbientMotion'
import { celMap, toon } from '../toon'

const SKINS = ['#F6C08F', '#E29E6C', '#FFD0A2']
const FEELINGS = ['neutral', 'joy'] as const

interface Person {
  /** Feet on the far side of the fence. */
  x: number
  /** Metres outside the far B40 fence. */
  d: number
  shirt: string
  pants: string
  skin: number
  hair?: 'short' | 'bob' | 'pony' | 'bun' | 'thin'
  hairColor?: string
  hat?: 'nonla' | 'helmet' | 'cap'
  size?: number
  turn?: number
  sit?: boolean
  extra?: 'apron' | 'backpack' | 'glass' | 'vest'
  /** How the left and right arms rest, out from the body; above 2 is a raised hand. */
  arms?: [number, number]
}

/** The neighbours, in pastels: strong red and blue belong to the players. */
const PEOPLE: Person[] = [
  // Grandmother in a nón lá and đồ bộ, on a stool by the fence.
  { x: -6.5, d: 1.05, shirt: '#C7B2DA', pants: '#C7B2DA', skin: 1, hair: 'bun', hairColor: '#C9C4C4', hat: 'nonla', sit: true, size: 0.95, turn: 0.75 },
  { x: -5.65, d: 0.9, shirt: '#F7D27C', pants: '#7E93A8', skin: 0, hair: 'short', size: 0.72, arms: [0.1, 2.4] },
  { x: -4.95, d: 1.0, shirt: '#A8D5C2', pants: '#8A7484', skin: 2, hair: 'pony', size: 0.68, arms: [0.55, 0.55] },
  { x: -3.2, d: 0.95, shirt: '#F4F0E6', pants: '#4E5872', skin: 2, hair: 'pony', extra: 'backpack', size: 0.95, turn: 0.25 },
  { x: -2.35, d: 1.2, shirt: '#EFB4A4', pants: '#6F7F78', skin: 0, hair: 'bob', hat: 'nonla', arms: [0.5, 0] },
  { x: 2.25, d: 1.0, shirt: '#A9C3A0', pants: '#6B5B52', skin: 1, hair: 'short', hat: 'cap', turn: -0.2, arms: [0.35, 0.35] },
  { x: 3.0, d: 0.85, shirt: '#F0C3D4', pants: '#F0C3D4', skin: 0, hair: 'bob', size: 0.66 },
  // Xe ôm driver waiting for a fare.
  { x: 4.55, d: 1.0, shirt: '#8E9A78', pants: '#54545C', skin: 1, hat: 'helmet', extra: 'vest' },
  // Uncle on a stool with a glass of iced tea.
  { x: 5.95, d: 1.05, shirt: '#F1EDE0', pants: '#8C8270', skin: 1, hair: 'thin', hairColor: '#5A5358', sit: true, extra: 'glass', turn: -0.75 },
  // Three at the café tables.
  { x: 8.25, d: 1.35, shirt: '#B9D6E0', pants: '#6A6670', skin: 0, hair: 'short', sit: true, turn: 0.9, extra: 'glass' },
  { x: 9.75, d: 1.35, shirt: '#F6D9A0', pants: '#7A8C74', skin: 2, hair: 'bob', sit: true, turn: -0.8 },
  { x: 11.3, d: 1.3, shirt: '#D9C0DA', pants: '#5E6478', skin: 1, hair: 'short', sit: true, turn: 0.7, extra: 'glass' },
  { x: 13.7, d: 0.95, shirt: '#F2C3A8', pants: '#8B6F7A', skin: 2, hair: 'pony', turn: -0.3, arms: [0, 0.6] },
  { x: 14.45, d: 0.85, shirt: '#BFD9A6', pants: '#6E7F96', skin: 0, hair: 'short', size: 0.7, turn: -0.3, arms: [2.5, 0.2] },
  // The bánh mì seller behind the cart, and a customer on a stool.
  { x: -9.7, d: 2.95, shirt: '#EBC0B0', pants: '#6D5E66', skin: 1, hair: 'bun', hat: 'nonla', extra: 'apron', arms: [0.7, 0.2] },
  { x: -12.35, d: 1.2, shirt: '#BCD3CB', pants: '#7C6E62', skin: 2, hair: 'short', sit: true, turn: 0.8 },
  { x: -14.2, d: 1.0, shirt: '#E9D9A8', pants: '#5D6874', skin: 0, hair: 'short', turn: 0.3, arms: [0, 2.3] },
  { x: -7.75, d: 0.95, shirt: '#CFC3E6', pants: '#70707E', skin: 2, hair: 'bob', size: 0.9 },
]

/** The faces of the crowd: every skin, calm and overjoyed, painted as the players' faces are. */
function paintFaces() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1024, height: 512 })
  const c = canvas.getContext('2d')!
  SKINS.forEach((skin, s) => FEELINGS.forEach((feeling, f) => {
    const [x, y] = RECT.face(s * 2 + f)
    c.setTransform(1, 0, 0, 1, x, y)
    c.save()
    c.beginPath()
    c.rect(0, 0, 256, 256)
    c.clip()
    face(c, feeling, skin, '#3E2416', true)
    c.restore()
  }))
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.fillStyle = '#FFFFFF'
  c.fillRect(RECT.white[0] - 16, RECT.white[1] - 6, RECT.white[2] + 32, RECT.white[3] + 10)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

const ball = (w = 6, h = 4) => new THREE.SphereGeometry(1, w, h)
const tube = (top: number, bottom: number, height: number, sides = 6) => new THREE.CylinderGeometry(top, bottom, height, sides, 1, true)

/** The neighbours stand about four heads tall: the players' head, a little larger. */
const HEAD_SIZE = 1.08

/** All the neighbours in one skinned mesh and its ink line: a few bones each, two draws in all. */
function build(fenceHalfW: number, street: boolean) {
  const root = new THREE.Group()
  root.name = 'supporters'
  const bones: THREE.Bone[] = [], parts: THREE.BufferGeometry[] = [], lines: boolean[] = []
  const bone = (parent: THREE.Object3D, x: number, y: number, z = 0) => {
    const b = new THREE.Bone()
    b.position.set(x, y, z)
    parent.add(b)
    bones.push(b)
    return b
  }
  function add(joint: THREE.Bone, geometry: THREE.BufferGeometry, color: string, at = [0, 0, 0], scale = [1, 1, 1], turn = [0, 0, 0], { rect, line = true }: { rect?: number[]; line?: boolean } = {}) {
    geometry.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3().fromArray(at), new THREE.Quaternion().setFromEuler(new THREE.Euler(turn[0], turn[1], turn[2])), new THREE.Vector3().fromArray(scale),
    ))
    const count = geometry.getAttribute('position').count
    const colors = new Float32Array(count * 3), tint = new THREE.Color(color)
    for (let i = 0; i < count; i++) tint.toArray(colors, i * 3)
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    const uv = geometry.getAttribute('uv') as THREE.BufferAttribute
    if (rect) mapTo(uv, rect)
    else for (let i = 0; i < count; i++) mapTo(uv, [RECT.white[0] + 32, RECT.white[1] + 4, 0, 0])
    joint.updateWorldMatrix(true, false)
    geometry.applyMatrix4(joint.matrixWorld)
    const index = new Uint16Array(count * 4), weight = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      index[i * 4] = bones.indexOf(joint)
      weight[i * 4] = 1
    }
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4))
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4))
    parts.push(geometry)
    lines.push(line)
  }

  const people = PEOPLE.map((original, n) => {
    // The market vendor stands in the pedestrian gap by the phở shop, never the alley.
    const p = street && original.extra === 'apron' ? {...original,x:-3.14,d:17.72-fenceHalfW,turn:-.35} : original
    const size = p.size ?? 1, yaw = p.turn ?? -p.x * 0.025
    const z = -(fenceHalfW + p.d)
    const place = (b: THREE.Bone) => {
      b.rotation.y = yaw
      b.scale.setScalar(size)
      return b
    }
    // What stays on the ground: the contact shadow and the stool.
    const ground = place(bone(root, p.x, 0, z))
    add(ground, new THREE.CircleGeometry(0.33, 8), '#94826F', [0, 0.012, p.sit ? 0.1 : 0], [1, 0.75, 1], [-Math.PI / 2, 0, 0], { line: false })
    const body = place(bone(root, p.x, 0, z))
    // Sitting lowers everything above the hips.
    const drop = p.sit ? 0.31 : 0, hip = 0.7 - drop
    if (p.sit) {
      const stool = n % 2 ? '#7FA8C9' : '#D98E7E'
      add(ground, new THREE.BoxGeometry(), stool, [0, 0.21, -0.06], [0.42, 0.07, 0.4])
      for (const x of [-0.13, 0.13]) add(ground, new THREE.BoxGeometry(), stool, [x * 1.2, 0.09, -0.06], [0.07, 0.19, 0.34])
    }
    for (const s of [-1, 1]) {
      if (p.sit) {
        add(body, tube(0.095, 0.105, 0.3), p.pants, [s * 0.12, hip, 0.14], [1, 1, 1], [Math.PI / 2, 0, 0])
        add(body, tube(0.085, 0.07, 0.3), p.pants, [s * 0.12, hip - 0.12, 0.29], [1, 0.75, 1])
      } else add(body, tube(0.095, 0.064, 0.6), p.pants, [s * 0.11, 0.4, 0])
      add(body, ball(), '#4A3B40', [s * 0.12, 0.075, p.sit ? 0.32 : 0.04], [0.1, 0.075, 0.14])
    }
    add(body, ball(8, 4), p.pants, [0, hip + 0.02, 0], [0.18, 0.11, 0.13])
    const torso = [[0.165, 0], [0.155, 0.12], [0.215, 0.32], [0.19, 0.39], [0.06, 0.43]].map(([r, y]) => new THREE.Vector2(r, y))
    add(body, new THREE.LatheGeometry(torso, 9), p.shirt, [0, hip + 0.04, 0], [1, 1, 0.7])
    if (p.extra === 'apron') add(body, new THREE.BoxGeometry(), '#8FB7AE', [0, hip + 0.04, 0.15], [0.3, 0.46, 0.04])
    if (p.extra === 'backpack') add(body, ball(8, 6), '#7C9A8E', [0, hip + 0.26, -0.19], [0.19, 0.21, 0.13])
    if (p.extra === 'vest') add(body, new THREE.LatheGeometry(torso.slice(0, 4), 9, 0.5, Math.PI * 2 - 1), '#C9A86A', [0, hip + 0.045, 0], [1.05, 1, 0.75], [0, 0, 0], { line: false })

    const skin = SKINS[p.skin], hairColor = p.hairColor ?? (n % 3 ? '#2B2127' : '#4A2E22')
    add(body, tube(0.052, 0.058, 0.1), skin, [0, hip + 0.5, 0], [1, 1, 1], [0, 0, 0], { line: false })
    const head = bone(body, 0, 1.21 - drop)
    /** A place measured from the middle of the head. */
    const at = (x: number, y: number, z: number) => [x, HEAD_CENTER.y + y, HEAD_CENTER.z + z]
    add(head, headGeometry(12, 9, HEAD_SIZE), skin)
    const faces = FEELINGS.map((_, f) => {
      const b = bone(head, 0, 0)
      add(b, facePatch(7, 7, HEAD_SIZE * 1.028), '#FFFFFF', [0, 0, 0], [1, 1, 1], [0, 0, 0], { rect: RECT.face(p.skin * 2 + f), line: false })
      return b
    })
    if (p.hair === 'thin') for (const s of [-1, 1]) add(head, ball(), hairColor, at(s * 0.148, 0.075, -0.05), [0.045, 0.055, 0.085])
    else if (p.hair) {
      // A cap of hair down to a hairline: high on the brow, low at the nape, cut in points.
      const long = p.hair === 'bob'
      const cap = new THREE.SphereGeometry(1, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2), position = cap.getAttribute('position'), v = new THREE.Vector3()
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i)
        const angle = Math.atan2(v.z, v.x), ahead = Math.sin(angle), row = Math.floor(i / 15) / 5
        const line = (ahead > 0 ? 0.05 + 0.55 * Math.min(1, ahead * 1.6) : 0.05 - (long ? 0.95 : 0.7) * Math.min(1, -ahead * 1.5)) + (row > 0.9 ? (i % 2 ? 0.08 : -0.06) : 0)
        const theta = row * Math.acos(line)
        v.set(Math.cos(angle) * Math.sin(theta), Math.cos(theta), Math.sin(angle) * Math.sin(theta))
        headShape(v, (long && row > 0.7 ? 1.18 : 1.09) * HEAD_SIZE)
        position.setXYZ(i, v.x, v.y, v.z)
      }
      cap.computeVertexNormals()
      add(head, cap, hairColor)
      if (p.hair === 'bun') add(head, ball(8, 5), hairColor, at(0, 0.1, -0.2), [0.068, 0.062, 0.062])
      if (p.hair === 'pony') add(head, ball(8, 5), hairColor, at(0, -0.01, -0.21), [0.052, 0.12, 0.058], [0.5, 0, 0])
    }
    if (p.hat === 'nonla') add(head, new THREE.ConeGeometry(0.3, 0.16, 12, 1, true), '#EFD9A0', at(0, 0.215, -0.02), [1, 1, 1], [-0.16, 0, 0])
    if (p.hat === 'helmet') add(head, new THREE.SphereGeometry(1, 12, 5, 0, Math.PI * 2, 0, 1.35), '#E8E2D2', at(0, 0.02, -0.01), [0.195, 0.215, 0.2], [-0.25, 0, 0])
    if (p.hat === 'cap') {
      add(head, new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, 1.2), '#7FA08A', at(0, 0.035, -0.005), [0.185, 0.2, 0.2])
      add(head, ball(8, 4), '#7FA08A', at(0, 0.11, 0.18), [0.095, 0.015, 0.08])
    }

    const arms = [-1, 1].map(s => {
      const arm = bone(body, s * 0.21, 1.09 - drop)
      arm.name = 'npc-'+n+'-arm-'+s
      // Held out a little from the body; someone with a glass holds it up in front.
      const holds = p.extra === 'glass' && s > 0
      add(arm, ball(), p.shirt, [0, 0, 0], [0.085, 0.085, 0.085], [0, 0, 0], { line: false })
      add(arm, tube(0.08, 0.065, 0.2), p.shirt, [s * 0.012, -0.1, 0], [1, 1, 1], [0, 0, s * 0.09])
      const elbow = [s * 0.025, -0.19, 0]
      add(arm, tube(0.052, 0.045, 0.21), skin, holds ? [elbow[0], elbow[1], 0.1] : [s * 0.033, -0.29, 0], [1, 1, 1], holds ? [Math.PI / 2, 0, 0] : [0, 0, s * 0.05])
      const hand = holds ? [elbow[0], elbow[1], 0.23] : [s * 0.038, -0.41, 0]
      add(arm, ball(), skin, hand, [0.066, 0.072, 0.062])
      if (holds) add(arm, new THREE.CylinderGeometry(0.05, 0.04, 0.14, 7), '#D9A25A', [hand[0], hand[1] + 0.09, hand[2]])
      return arm
    })
    return { body, head, arms, faces, sit: !!p.sit, size, yaw, rest: p.arms ?? [0, 0], phase: n * 2.4, lift: 0, holds: p.extra === 'glass', vendor: p.extra === 'apron', clap: !p.sit && n%3!==0 && p.extra!=='apron' && p.extra!=='glass' }
  })

  const geometry = mergeGeometries(parts)
  const outline = new THREE.BufferGeometry()
  for (const name of ['position', 'skinIndex', 'skinWeight']) outline.setAttribute(name, geometry.getAttribute(name))
  const smooth = parts.map(smoothNormals)
  const normals = new Float32Array(geometry.getAttribute('position').count * 3), indices: number[] = []
  let offset = 0
  parts.forEach((part, i) => {
    normals.set(smooth[i].array as Float32Array, offset * 3)
    if (lines[i]) for (const index of part.index!.array) indices.push(index + offset)
    offset += part.getAttribute('position').count
    part.dispose()
  })
  outline.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  outline.setIndex(indices)

  root.updateMatrixWorld(true)
  const skeleton = new THREE.Skeleton(bones)
  for (const mesh of [new THREE.SkinnedMesh(geometry, toon({ map: paintFaces(), vertexColors: true, gradientMap: celMap })), new THREE.SkinnedMesh(outline, fineInk)]) {
    mesh.frustumCulled = false
    root.add(mesh)
    mesh.bind(skeleton)
  }
  // Hidden only after binding: the rest pose needs both faces at full size.
  for (const person of people) person.faces[1].scale.setScalar(0)
  return { root, people }
}

/** The neighbours idle softly, and throw up their arms and hop after either side scores. */
export function Supporters({ fenceHalfW, street = false }: { fenceHalfW: number; street?:boolean }) {
  const [crowd] = useState(() => build(fenceHalfW,street))
  const reduced=useAmbientMotion()
  const people = useRef(crowd.people)
  const time = useRef(0)
  useFrame((_, delta) => {
    const { paused, phase } = match.getState()
    if (paused || reduced.current || match.getState().special) return
    const cheering = phase.kind === 'result' && (phase.result === 'goal' || phase.result === 'away')
    const dt = Math.min(delta, 0.05), t = time.current += dt
    for (const p of people.current) {
      p.lift += ((cheering ? 1 : 0) - p.lift) * (1 - Math.exp(-9 * dt))
      const pulse = Math.sin(t * 9 + p.phase)
      p.body.position.y = p.sit ? 0 : Math.abs(pulse) * 0.16 * p.lift * p.size
      p.body.rotation.z = Math.sin(t * 1.3 + p.phase) * 0.025
      p.head.rotation.y = Math.sin(t * 0.55 + p.phase * 1.7) * 0.28 * (1 - p.lift)
      p.head.rotation.z = Math.sin(t * 1.9 + p.phase) * 0.04
      // The existing crowd shares the same skeleton and two draw calls. Staggered
      // sipping/serving cycles and a clap blend add actions without extra meshes.
      const drinkCycle=(t+p.phase*.87)%10
      const sip=p.holds && drinkCycle<1.65 ? Math.sin(Math.PI*drinkCycle/1.65) : 0
      const serve=p.vendor ? .52+.24*Math.sin(t*1.85+p.phase) : 0
      for(let i=0;i<2;i++){
        const arm=p.arms[i],s=i*2-1
        const rest=p.rest[i]+Math.sin(t*(p.rest[i]>2?5:1.6)+p.phase)*(p.rest[i]>2?.2:.03)
        const up=p.holds&&s>0?1.1:2.55
        // Clap at chest height: both hands alternate inward and apart, rather
        // than all spectators performing the same overhead wave.
        const cheerZ=p.clap?-.54-.40*Math.sin(t*10+p.phase):up+pulse*.25
        const cheerX=p.clap?-1.32:0
        const idleX=p.holds&&s>0?-1.13*Number(sip):p.vendor&&s>0?-serve:0
        arm.rotation.z=s*(rest*(1-p.lift)+cheerZ*p.lift)
        arm.rotation.x=idleX*(1-p.lift)+cheerX*p.lift
      }
      p.faces[0].scale.setScalar(cheering ? 0 : 1)
      p.faces[1].scale.setScalar(cheering ? 1 : 0)
    }
  })
  return <primitive object={crowd.root} />
}
