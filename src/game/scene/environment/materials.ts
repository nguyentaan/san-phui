import * as THREE from 'three'

/** Shared low-poly geometries. Every prop scales these unit shapes instead of allocating new geometry. */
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
  icoSharp: new THREE.IcosahedronGeometry(1, 0),
} as const

function std(color: string, roughness = 0.85, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, ...extra })
}

/** Reusable materials shared across all reused environment props. */
export const MAT = {
  // Ground & structure
  concrete: std('#A29E93', 0.95),
  concreteLight: std('#B7B1A3', 0.95),
  concreteDark: std('#7D7B76', 0.95),
  courtyard: std('#A7A294', 0.95),
  street: std('#3C3F49', 0.98),
  steel: std('#9DA7AD', 0.42, { metalness: 0.55 }),
  steelDark: std('#4B565E', 0.5, { metalness: 0.35 }),
  roofDark: std('#596066', 0.9),
  bannerBack: std('#17327D', 0.75),
  wood: std('#7C5A3C', 0.9),
  woodLight: std('#B08A55', 0.85),
  poleBrown: std('#8B7B68', 0.95),
  warmYellowBand: std('#D9AF45', 0.8),
  wire: new THREE.LineBasicMaterial({ color: '#0D131D' }),
  lampFrame: std('#3B444B', 0.5, { metalness: 0.4 }),
  lampWhite: new THREE.MeshStandardMaterial({
    color: '#FFF8E8',
    emissive: '#FFF1D0',
    emissiveIntensity: 3.2,
    roughness: 0.2,
  }),
  warmBulb: new THREE.MeshStandardMaterial({ color: '#FFE0A3', emissive: '#FFB655', emissiveIntensity: 2.4, roughness: 0.3 }),

  // Tube-house walls (warm Vietnamese plaster tones)
  wallYellow: std('#DDB979', 0.92),
  wallCream: std('#E3D5BC', 0.92),
  wallPeach: std('#E0B793', 0.92),
  wallMint: std('#B9CDB9', 0.92),
  wallLavender: std('#C5BED6', 0.92),
  wallBlue: std('#B4C7D2', 0.92),
  wallBackdrop: std('#6F7C9A', 1),

  // Openings & fittings
  trim: std('#EFE7D6', 0.8),
  trimDark: std('#7C6A58', 0.9),
  windowLit: new THREE.MeshStandardMaterial({ color: '#FFD678', emissive: '#FFC24F', emissiveIntensity: 1.35, roughness: 0.4 }),
  windowWarm: new THREE.MeshStandardMaterial({ color: '#FFB85C', emissive: '#FF9F3C', emissiveIntensity: 1.1, roughness: 0.4 }),
  windowDim: std('#4C6274', 0.35, { metalness: 0.15 }),
  doorDark: std('#3C4C4C', 0.8),
  doorWood: std('#7E5B3E', 0.85),
  shutter: std('#8B9499', 0.6, { metalness: 0.3 }),
  ac: std('#D5D9DA', 0.6),
  tankBlue: std('#8FB6C9', 0.55, { metalness: 0.25 }),
  tankSteel: std('#C4CCD1', 0.5, { metalness: 0.3 }),
  awningMetal: std('#5B8C86', 0.7, { metalness: 0.2 }),
  shopGlow: new THREE.MeshStandardMaterial({ color: '#FFD899', emissive: '#FFB04A', emissiveIntensity: 1.5, roughness: 0.5 }),
  shopDark: std('#2C2622', 0.9),

  // Coming from reference
  foliageDark: new THREE.MeshStandardMaterial({ color: '#2F6B34', roughness: 0.95, flatShading: true }),
  foliage: new THREE.MeshStandardMaterial({ color: '#3F8B3F', roughness: 0.95, flatShading: true }),
  foliageLight: new THREE.MeshStandardMaterial({ color: '#5EA84F', roughness: 0.95, flatShading: true }),
  trunk: std('#7B5636', 0.95),
  stem: std('#4F7D3C', 0.9),
  soil: std('#3E3227', 1),
  potTerracotta: std('#B86A4A', 0.9),
  planter: std('#9C978C', 0.95),

  // Plastic chairs/tables/stools
  plasticRed: std('#D9433C', 0.55),
  plasticBlue: std('#2C6BD1', 0.55),
  plasticYellow: std('#F2C14E', 0.55),
  plasticGreen: std('#3F9B63', 0.55),
  binGreen: std('#2F8B57', 0.6),
  binDark: std('#1F2A2C', 0.8),
  benchWood: std('#B07C4C', 0.85),

  // Motorbikes
  bikeRed: std('#C7433B', 0.45, { metalness: 0.2 }),
  bikeBlue: std('#2E6CC4', 0.45, { metalness: 0.2 }),
  bikeWhite: std('#E5E2DA', 0.45, { metalness: 0.15 }),
  bikeTeal: std('#3D6E68', 0.45, { metalness: 0.2 }),
  bikeBlack: std('#2A2E33', 0.5, { metalness: 0.2 }),
  tire: std('#1B1D20', 0.95),
  seat: std('#2B2320', 0.8),
  chrome: std('#B9C0C5', 0.25, { metalness: 0.75 }),
  coneOrange: std('#E86A2B', 0.7),
  coneWhite: std('#F2EDE2', 0.7),
  headlight: new THREE.MeshStandardMaterial({ color: '#FFF6DC', emissive: '#FFE29A', emissiveIntensity: 1.6, roughness: 0.3 }),
  plate: std('#EFEAD9', 0.6),

  // People (simple Stylized spectators)
  skinA: std('#E5B98E', 0.8),
  skinB: std('#CF9A6A', 0.8),
  hair: std('#201E20', 0.9),
  shirtRed: std('#D94B45', 0.8),
  shirtBlue: std('#3B76C8', 0.8),
  shirtYellow: std('#E8C05A', 0.8),
  pants: std('#3B4650', 0.9),
} as const

export type PlasticColor = 'red' | 'blue' | 'yellow' | 'green'

export const PLASTIC_MATS: Record<PlasticColor, THREE.MeshStandardMaterial> = {
  red: MAT.plasticRed,
  blue: MAT.plasticBlue,
  yellow: MAT.plasticYellow,
  green: MAT.plasticGreen,
}
