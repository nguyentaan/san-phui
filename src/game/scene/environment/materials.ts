import * as THREE from 'three'
import { toon } from '../toon'

/** Shared geometries. Every prop scales these unit shapes instead of allocating new geometry. */
export const GEO = {
  plane: new THREE.PlaneGeometry(1, 1),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  cylLow: new THREE.CylinderGeometry(1, 1, 1, 6),
  taper: new THREE.CylinderGeometry(0.72, 1, 1, 8),
  pot: new THREE.CylinderGeometry(1, 0.72, 1, 8),
  coneLow: new THREE.ConeGeometry(1, 1, 8, 1),
  sphere: new THREE.SphereGeometry(1, 10, 7),
  ico: new THREE.IcosahedronGeometry(1, 1),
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
  lampLit: toon({ color: '#FFF8DE', emissive: '#FFE7AC', emissiveIntensity: 1.15 }),
  warmBulb: toon({ color: '#FFE7B0', emissive: '#FFB655', emissiveIntensity: 0.3 }),

  // Walls of the stalls; the houses are painted (facades.ts)
  wallCream: std('#F3DFAC'),
  wallYellow: std('#F2BC4A'),

  // Fittings
  trim: std('#EFE7D6'),
  trimDark: std('#7C6A58'),
  tankBlue: std('#8FB6C9'),
  tankSteel: std('#C4CCD1'),
  cartBody: std('#6FA89A'),
  coffee: std('#6B3F2A'),

  // Trees & pots
  trunk: std('#7B5636'),
  stem: std('#4F7D3C'),
  soil: std('#3E3227'),
  potTerracotta: std('#B86A4A'),
  planter: std('#9C978C'),

  // Plastic chairs/tables/stools
  plasticRed: std('#D08474'),
  plasticBlue: std('#7FA2C6'),
  plasticYellow: std('#E8C474'),
  plasticGreen: std('#86B291'),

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
} as const

export type PlasticColor = 'red' | 'blue' | 'yellow' | 'green'

export const PLASTIC_MATS: Record<PlasticColor, THREE.MeshToonMaterial> = {
  red: MAT.plasticRed,
  blue: MAT.plasticBlue,
  yellow: MAT.plasticYellow,
  green: MAT.plasticGreen,
}
