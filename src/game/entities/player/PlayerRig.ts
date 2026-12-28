import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import * as THREE from 'three'
import type { PlayerTeam } from './PlayerModel'
const sphere = new THREE.SphereGeometry(1, 16, 12)
// Face parts, hair locks and joints are a few pixels wide in play.
const tiny = new THREE.SphereGeometry(1, 8, 6)
const box = new THREE.BoxGeometry(1, 1, 1)
const cylinder = new THREE.CylinderGeometry(1, 0.9, 1, 12)
const plane = new THREE.PlaneGeometry(1, 1)
const material = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.8 })
const black = material('#18202B')
const white = material('#F6EEE1'), iris = material('#503321'), pupil = material('#121518')
const kits = { home: { jersey: '#DF2428', trim: '#FFD359' }, away: { jersey: '#1266CD', trim: '#F3F2EA' }, goalkeeper: { jersey: '#F5BE19', trim: '#24272C' } }
const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })

const built = new Map<string, THREE.Group>()

/** One build per team, number and colour. Each caller gets a clone that shares its geometry, materials and textures, so never change or dispose those. */
export function buildPlayer(team: PlayerTeam, number: number, jerseyColor?: string) {
  const key = `${team} ${number} ${jerseyColor}`
  let model = built.get(key)
  if (!model) built.set(key, model = build(team, number, jerseyColor))
  return model.clone()
}

/** Rigid-segment Bone rig: mesh pieces follow named joints, no external GLB dependency. */
function build(team: PlayerTeam, number: number, jerseyColor?: string) {
  const root = new THREE.Group()
  root.name = 'FootballPlayer'
  const kit = kits[team]
  const hairColor = ['#191619', '#35251d', '#261b19', '#1c2630'][number % 4]
  const hairstyle = material(hairColor)
  const complexion = material(['#edaf7a', '#d79465', '#ffc48b'][number % 3])
  const jersey = material(jerseyColor ?? kit.jersey), trim = material(kit.trim)
  const texture = new THREE.CanvasTexture(Object.assign(document.createElement('canvas'), { width: 128, height: 128 }))
  const ctx = texture.image.getContext('2d') as CanvasRenderingContext2D
  ctx.fillStyle = team === 'goalkeeper' ? '#171B23' : '#FFFFFF'
  ctx.font = 'bold 100px Arial'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(number), 64, 67)
  texture.colorSpace = THREE.SRGBColorSpace
  const digits = new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.8 })
  function mesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, pos: number[], scale: number[]) {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(pos[0], pos[1], pos[2])
    m.scale.set(scale[0], scale[1], scale[2])
    m.castShadow = true
    parent.add(m)
    return m
  }
  function bone(parent: THREE.Object3D, name: string, x: number, y: number, z = 0) {
    const b = new THREE.Bone()
    b.name = name
    b.position.set(x, y, z)
    parent.add(b)
    return b
  }
  const hips = bone(root, 'Hips', 0, 0.65)
  mesh(hips, sphere, black, [0, 0, 0], [0.23, 0.15, 0.145])
  const spine = bone(hips, 'Spine', 0, 0.12)
  mesh(spine, cylinder, jersey, [0, 0.15, 0], [0.23, 0.35, 0.145])
  mesh(spine, sphere, jersey, [0, 0.296, 0], [0.245, 0.056, 0.145])
  mesh(spine, cylinder, trim, [0, 0.349, 0], [0.098, 0.03, 0.088])
  mesh(spine, cylinder, complexion, [0, 0.365, 0], [0.07, 0.075, 0.07])
  // Number faces outward on the back; small shorts number on the front.
  for (const sign of [-1, 1]) {
    mesh(spine, box, trim, [sign * 0.194, 0.12, 0.055], [0.028, 0.27, 0.06])
  }
  if (number === 10) mesh(spine, cylinder, trim, [0, 0.024, 0], [0.208, 0.019, 0.134])
  const back = mesh(spine, plane, digits, [0, 0.16, -0.15], [0.24, 0.27, 1])
  back.rotation.y = Math.PI

  const crest = document.createElement('canvas')
  crest.width = 96
  crest.height = 64
  const flag = crest.getContext('2d')!
  flag.fillStyle = '#e52229'
  flag.fillRect(0, 0, 96, 64)
  flag.fillStyle = flag.strokeStyle = '#ffdc45'
  flag.lineWidth = 5
  flag.strokeRect(0, 0, 96, 64)
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 10 : 25
    flag.lineTo(48 + r * Math.sin(i * Math.PI / 5), 32 - r * Math.cos(i * Math.PI / 5))
  }
  flag.fill()
  const emblem = new THREE.CanvasTexture(crest)
  emblem.colorSpace = THREE.SRGBColorSpace
  const badge = new THREE.MeshStandardMaterial({ map: emblem })
  mesh(spine, plane, badge, [-0.112, 0.23, 0.126], [0.083, 0.055, 1]).rotation.y = -0.35
  const head = bone(spine, 'Head', 0, 0.57)
  mesh(head, sphere, complexion, [0, 0, 0], [0.25, 0.28, 0.235])
  mesh(head, sphere, hairstyle, [0, 0.12, -0.035], [0.26, 0.22, 0.235])
  for (const s of [-1, 1]) {
    mesh(head, tiny, complexion, [s * 0.247, -0.015, 0], [0.045, 0.073, 0.04])
    mesh(head, tiny, white, [s * 0.097, 0.005, 0.212], [0.065, 0.075, 0.025])
    mesh(head, tiny, iris, [s * 0.094, 0.002, 0.235], [0.04, 0.051, 0.013])
    mesh(head, tiny, pupil, [s * 0.094, 0.004, 0.246], [0.023, 0.033, 0.008])
    mesh(head, tiny, white, [s * 0.094 - 0.009, 0.025, 0.252], [0.009, 0.012, 0.005])
    const brow = mesh(head, tiny, hairstyle, [s * 0.1, 0.103, 0.218], [0.072, 0.019, 0.018])
    brow.rotation.z = s * 0.25
  }
  mesh(head, tiny, complexion, [0, -0.06, 0.234], [0.038, 0.034, 0.04])
  mesh(head, tiny, material('#9A4937'), [0, -0.134, 0.204], [0.06, 0.012, 0.012])
  // Swept, overlapping locks rather than a spherical helmet.
  for (let i = 0; i < 9; i++) {
    const lock = mesh(head, tiny, hairstyle, [Math.sin(i * 2.4) * 0.19, 0.19 + (i % 3) * 0.025, 0.11 + Math.cos(i * 2.4) * 0.1], [0.09, 0.16, 0.075])
    lock.rotation.z = (number % 2 ? 1 : -1) * (-0.6 + i * 0.08)
    lock.rotation.x = number % 3 === 1 ? -0.8 : -0.4
  }
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'Left' : 'Right'
    const arm = bone(spine, `${side}Arm`, s * 0.255, 0.27)
    mesh(arm, sphere, jersey, [0, 0, 0], [0.088, 0.077, 0.085])
    mesh(arm, cylinder, jersey, [0, -0.075, 0], [0.088, 0.17, 0.085])
    mesh(arm, cylinder, trim, [0, -0.16, 0], [0.089, 0.025, 0.086])
    mesh(arm, cylinder, complexion, [0, -0.205, 0], [0.062, 0.09, 0.065])
    if (number === 10 && s === -1) mesh(arm, cylinder, trim, [0, -0.105, 0], [0.09, 0.05, 0.087])
    const forearm = bone(arm, `${side}Forearm`, 0, -0.24)
    mesh(forearm, tiny, complexion, [0, 0, 0], [0.062, 0.062, 0.062])
    mesh(forearm, cylinder, complexion, [0, -0.085, 0], [0.058, 0.17, 0.06])
    mesh(forearm, sphere, team === 'goalkeeper' ? white : complexion, [0, -0.205, 0.015], [0.07, 0.085, 0.06])
    if (team === 'goalkeeper') {
      mesh(forearm, cylinder, black, [0, -0.15, 0], [0.075, 0.055, 0.07])
      for (let f = 0; f < 3; f++) mesh(forearm, box, black, [(f - 1) * 0.028, -0.232, 0.066], [0.009, 0.055, 0.008])
    }
    const thigh = bone(hips, `${side}Thigh`, s * 0.125, -0.03)
    mesh(thigh, cylinder, black, [0, -0.08, 0], [0.108, 0.2, 0.108])
    if (s < 0) mesh(thigh, plane, digits, [0, -0.095, 0.109], [0.095, 0.11, 1])
    mesh(thigh, cylinder, complexion, [0, -0.205, 0], [0.075, 0.08, 0.075])
    const shin = bone(thigh, `${side}Shin`, 0, -0.25)
    mesh(shin, tiny, complexion, [0, 0, 0], [0.075, 0.068, 0.075])
    mesh(shin, cylinder, jersey, [0, -0.12, 0], [0.073, 0.24, 0.075])
    for (const y of [-0.025, -0.05]) mesh(shin, cylinder, trim, [0, y, 0], [0.075, 0.014, 0.077])
    mesh(shin, sphere, team === 'goalkeeper' ? black : white, [0, -0.275, 0.046], [0.09, 0.065, 0.15])
    mesh(shin, box, black, [0, -0.313, 0.04], [0.17, 0.025, 0.25])
    for (const z of [0.02, 0.06, 0.1]) mesh(shin, box, jersey, [0, -0.216, z], [0.11, 0.009, 0.012])
    for (const x of [-0.055, 0.055]) for (const z of [-0.035, 0.12]) mesh(shin, cylinder, trim, [x, -0.337, z], [0.018, 0.025, 0.018])
  }
  // Bake solid pieces in joint-local space to keep one opaque draw per joint.
  root.traverse(joint => {
    if (!(joint instanceof THREE.Bone)) return
    const pieces = joint.children.flatMap(child => {
      if (!(child instanceof THREE.Mesh) || child.material.map) return []
      child.updateMatrix()
      const part = child.geometry.clone().applyMatrix4(child.matrix)
      const colors = new Float32Array(part.attributes.position.count * 3)
      for (let i = 0; i < colors.length; i += 3) child.material.color.toArray(colors, i)
      part.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      return [{ child, part }]
    })
    if (!pieces.length) return
    const batch = mergeGeometries(pieces.map(piece => piece.part))
    for (const { child, part } of pieces) {
      joint.remove(child)
      part.dispose()
    }
    mesh(joint, batch, cloth, [0, 0, 0], [1, 1, 1])
  })
  return root
}

