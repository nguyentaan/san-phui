import * as THREE from 'three'
import { toon } from '../toon'

/** A round ball with a few soft bumps, so some of them read as one painted leaf crown. */
function createClump(detail: number) {
  const geometry = new THREE.IcosahedronGeometry(1, detail)
  const p = geometry.attributes.position
  const n = geometry.attributes.normal
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    // A function of the position only, so corners shared by two faces stay together.
    const bump = 1 + 0.06 * Math.sin(v.x * 5 + v.y * 2) * Math.sin(v.y * 4 - v.z * 4)
    p.setXYZ(i, v.x * bump, v.y * bump, v.z * bump)
    // Normals of the plain ball keep the edges of the toon tones round.
    n.setXYZ(i, v.x, v.y, v.z)
  }
  return geometry
}

/** Shared geometries. Every prop scales these unit shapes instead of allocating new geometry. */
export const GEO = {
  plane: new THREE.PlaneGeometry(1, 1),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  cylLow: new THREE.CylinderGeometry(1, 1, 1, 6),
  taper: new THREE.CylinderGeometry(0.72, 1, 1, 8),
  pot: new THREE.CylinderGeometry(1, 0.72, 1, 8),
  cone: new THREE.ConeGeometry(1, 1, 12, 1, true),
  coneLow: new THREE.ConeGeometry(1, 1, 8, 1),
  sphere: new THREE.SphereGeometry(1, 12, 10),
  ico: new THREE.IcosahedronGeometry(1, 1),
  clump: createClump(1),
  crown: createClump(3),
} as const

function std(color: string, extra: THREE.MeshToonMaterialParameters = {}) {
  return toon({ color, ...extra })
}

/** Reusable materials shared across all reused environment props. */
export const MAT = {
  // Ground & structure
  concrete: std('#C9B99C'),
  concreteLight: std('#DCCBA8'),
  concreteDark: std('#A0917C'),
  courtyard: std('#CDBB98'),
  street: std('#8D8388'),
  steel: std('#9DA7AD'),
  steelDark: std('#4B565E'),
  roofDark: std('#596066'),
  bannerBack: std('#17327D'),
  wood: std('#7C5A3C'),
  woodLight: std('#B08A55'),
  poleBrown: std('#8B7B68'),
  warmYellowBand: std('#D9AF45'),
  wire: new THREE.LineBasicMaterial({ color: '#0D131D' }),
  lampFrame: std('#3B444B'),
  lampWhite: std('#F3EFE2'),
  warmBulb: toon({ color: '#FFE7B0', emissive: '#FFB655', emissiveIntensity: 0.3 }),

  // Tube-house walls (warm Vietnamese plaster tones)
  wallYellow: std('#F6BE4F'),
  wallCream: std('#F7E3B5'),
  wallPeach: std('#F4A67C'),
  wallMint: std('#9FD8BC'),
  wallLavender: std('#C9B4E3'),
  wallBlue: std('#94C6DC'),
  wallBackdrop: std('#B9B3D6'),

  // Openings & fittings
  trim: std('#EFE7D6'),
  trimDark: std('#7C6A58'),
  windowLit: toon({ color: '#F2C879', emissive: '#FFC24F', emissiveIntensity: 0.12 }),
  windowWarm: toon({ color: '#E9A468', emissive: '#FF9F3C', emissiveIntensity: 0.1 }),
  windowDim: std('#5E8FA8'),
  doorDark: std('#3C4C4C'),
  doorWood: std('#7E5B3E'),
  shutter: std('#8B9499'),
  ac: std('#D5D9DA'),
  tankBlue: std('#8FB6C9'),
  tankSteel: std('#C4CCD1'),
  awningMetal: std('#5B8C86'),
  shopGlow: toon({ color: '#F7D59A', emissive: '#FFB04A', emissiveIntensity: 0.2 }),
  shopDark: std('#2C2622'),

  // Coming from reference
  foliageDark: std('#2E7D46'),
  foliage: std('#4FA63F'),
  foliageLight: std('#93C94A'),
  trunk: std('#7B5636'),
  stem: std('#4F7D3C'),
  soil: std('#3E3227'),
  potTerracotta: std('#B86A4A'),
  planter: std('#9C978C'),

  // Plastic chairs/tables/stools
  plasticRed: std('#D9433C'),
  plasticBlue: std('#2C6BD1'),
  plasticYellow: std('#F2C14E'),
  plasticGreen: std('#3F9B63'),
  binGreen: std('#2F8B57'),
  binDark: std('#1F2A2C'),
  benchWood: std('#B07C4C'),

  // Motorbikes
  bikeRed: std('#C7433B'),
  bikeBlue: std('#2E6CC4'),
  bikeWhite: std('#E5E2DA'),
  bikeTeal: std('#3D6E68'),
  bikeBlack: std('#2A2E33'),
  tire: std('#1B1D20'),
  seat: std('#2B2320'),
  chrome: std('#B9C0C5'),
  coneOrange: std('#E86A2B'),
  coneWhite: std('#F2EDE2'),
  headlight: toon({ color: '#FFF6DC', emissive: '#FFE29A', emissiveIntensity: 0.15 }),
  plate: std('#EFEAD9'),

  // People (simple Stylized spectators)
  skinA: std('#E5B98E'),
  skinB: std('#CF9A6A'),
  hair: std('#201E20'),
  shirtRed: std('#D94B45'),
  shirtBlue: std('#3B76C8'),
  shirtYellow: std('#E8C05A'),
  pants: std('#3B4650'),
} as const

export type PlasticColor = 'red' | 'blue' | 'yellow' | 'green'

export const PLASTIC_MATS: Record<PlasticColor, THREE.MeshToonMaterial> = {
  red: MAT.plasticRed,
  blue: MAT.plasticBlue,
  yellow: MAT.plasticYellow,
  green: MAT.plasticGreen,
}
