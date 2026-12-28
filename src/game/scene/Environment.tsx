import { useMemo } from 'react'
import * as THREE from 'three'
import type { MapConfig } from '../../shared/types/game'
import { getFieldBounds } from '../core/FieldBounds'
import { createEnvAssets } from './environment/assets'
import { Supporters } from './environment/Supporters'
import { SideCourts } from './environment/SideCourts'
import { B40Fence } from './environment/B40Fence'
import { DrinkShop } from './environment/DrinkShop'
import { FloodlightRig } from './environment/Floodlight'
import { GEO, MAT } from './environment/materials'
import { Motorbike, type BikeColor } from './environment/Motorbike'
import { ParkingShed } from './environment/ParkingShed'
import { Parasol, PlasticChair, PlasticStool, PlasticTable, TrashBin } from './environment/PlasticFurniture'
import { createSkyTexture } from './environment/textures'
import { PottedPlant, TropicalTree } from './environment/TropicalTree'
import { TubeHouse, type TubeHouseProps } from './environment/TubeHouse'
import { UtilityPole, PowerLines } from './environment/UtilityPole'
import { BannerStand, FlagPole } from './environment/VenueSignage'

type HouseSpec = Omit<TubeHouseProps, 'position'> & { x: number; y?: number; z?: number }

function House({ spec, defaultZ }: { spec: HouseSpec; defaultZ: number }) {
  const { x, y = 0, z = defaultZ, ...props } = spec
  return <TubeHouse position={[x, y, z]} {...props} />
}

/** Front row of tube houses facing the pitch. Front façade sits at z = -18.4. */
const FRONT_Z = -21.0
const BACK_Z = -28.4

const RIGHT_BIKES: Array<{ pos: [number, number, number]; color: BikeColor; rot: number }> = [
  { pos: [22.4, 0, -12.2], color: 'black', rot: 0.26 },
  { pos: [23.75, 0, -12.4], color: 'red', rot: -0.12 },
]

const TOP_WIRE_OFFSETS = [-1.05, -0.35, 0.35, 1.05]
const LOW_WIRE_OFFSETS = [-0.78, 0.78]

/**
 * Map 01 — Saigon Night Football.
 * A neighbourhood mini-pitch at night: artificial turf inside a B40 fence, ringed by
 * Vietnamese tube houses, a banner stand, drink shop, motorbike shed, floodlights,
 * power poles, tropical trees and plastic street furniture. Every object is real
 * low-poly 3D geometry built from reusable components and kept outside the pitch.
 */
export function Environment({ config }: { config: MapConfig }) {
  const { halfLength, halfWidth } = getFieldBounds(config.pitch)
  // Must match the physics fence collider in GameScene.tsx.
  const fenceHalfL = halfLength + 1.2
  const fenceHalfW = halfWidth + 1.2
  const fenceHeightFar = 2.15
  const fenceHeightNear = 1.12
  const light = config.lighting

  const assets = useMemo(() => createEnvAssets(), [])
  const skyMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: createSkyTexture(),
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  )

  const frontHouses: HouseSpec[] = [
    // outer edges (lite detail, far left / right of the frame)
    { x: -38.2, width: 5.6, floors: 3, wall: MAT.wallYellow, seed: 21, variant: 1, detail: 'lite', tank: MAT.tankBlue, side: 1 },
    // main row, left → right
    { x: -32.9, width: 5.2, floors: 3, wall: MAT.wallPeach, seed: 12, variant: 2, tank: MAT.tankSteel, awning: MAT.awningMetal, groundDoor: 'wood' },
    { x: -27.3, width: 5.6, floors: 3, wall: MAT.wallYellow, seed: 3, variant: 1, tank: MAT.tankBlue, balcony: true, awning: assets.awningGreen },
    { x: -21.7, width: 5.4, floors: 2, wall: MAT.wallCream, seed: 8, variant: 0, roof: 'corrugated', roofSheet: assets.corrugatedGreen, tank: null },
    { x: -16.3, width: 5.2, floors: 3, wall: MAT.wallPeach, seed: 5, variant: 1, tank: MAT.tankBlue, balcony: true, awning: assets.awningCoral, groundDoor: 'wood' },
    { x: -11.0, width: 5.2, floors: 4, wall: MAT.wallCream, seed: 9, variant: 2, tank: MAT.tankSteel, balcony: true, awning: MAT.awningMetal, signMaterial: assets.hairSign, signAspect: 3.69 },
    { x: -5.75, width: 5.2, floors: 3, wall: MAT.wallPeach, seed: 2, variant: 0, tank: MAT.tankBlue, shopfront: true, awning: assets.awningGreen, signMaterial: assets.shopSign, signAspect: 3.69 },
    { x: -0.45, width: 5.2, floors: 4, wall: MAT.wallYellow, seed: 6, variant: 2, tank: MAT.tankBlue, balcony: true },
    { x: 4.95, width: 5.2, floors: 3, wall: MAT.wallLavender, seed: 4, variant: 1, tank: MAT.tankBlue, awning: assets.awningBlue, signMaterial: assets.teaSign, signAspect: 3.69 },
    { x: 10.15, width: 5.0, floors: 4, wall: MAT.wallCream, seed: 7, variant: 0, tank: MAT.tankSteel, balcony: true },
    { x: 15.45, width: 5.2, floors: 3, wall: MAT.wallYellow, seed: 11, variant: 2, roof: 'corrugated', roofSheet: assets.corrugatedGray, tank: null, awning: assets.awningCoral, signMaterial: assets.phoSign, signAspect: 4.92, groundDoor: 'wood' },
    { x: 20.75, width: 5.2, floors: 3, wall: MAT.wallMint, seed: 14, variant: 1, tank: MAT.tankBlue, balcony: true, awning: MAT.awningMetal, signMaterial: assets.shopSign2, signAspect: 3.69 },
    { x: 26.1, width: 5.2, floors: 2, wall: MAT.wallBlue, seed: 16, variant: 0, tank: MAT.tankSteel, awning: MAT.awningMetal },
    { x: 31.6, width: 5.4, floors: 4, wall: MAT.wallPeach, seed: 18, variant: 2, tank: MAT.tankBlue, balcony: true },
    { x: 37.1, width: 5.6, floors: 3, wall: MAT.wallYellow, seed: 22, variant: 0, detail: 'lite', tank: MAT.tankSteel, side: -1 },
  ]

  const backHouses: HouseSpec[] = [
    { x: -29.5, width: 11.5, depth: 5.6, floors: 5, wall: MAT.wallBlue, seed: 31, variant: 0, detail: 'lite', tank: MAT.tankSteel },
    { x: -17.0, width: 11.5, depth: 5.6, floors: 5, wall: MAT.wallLavender, seed: 32, variant: 1, detail: 'lite', tank: MAT.tankBlue },
    { x: -4.2, width: 12.0, depth: 5.6, floors: 5, wall: MAT.wallBackdrop, seed: 33, variant: 2, detail: 'lite', tank: MAT.tankSteel },
    { x: 8.7, width: 12.0, depth: 5.6, floors: 5, wall: MAT.wallBlue, seed: 34, variant: 0, detail: 'lite', tank: MAT.tankBlue },
    { x: 21.5, width: 11.5, depth: 5.6, floors: 5, wall: MAT.wallLavender, seed: 35, variant: 1, detail: 'lite', tank: MAT.tankSteel },
    { x: 33.8, width: 11.5, depth: 5.6, floors: 5, wall: MAT.wallBackdrop, seed: 36, variant: 2, detail: 'lite', tank: MAT.tankBlue },
  ]

  // Power pole anchor points (left near parking bay, right near the row of houses)
  const poleA = { x: -23.6, z: -10.5, h: 9.8 }
  const poleB = { x: 22.9, z: -10.6, h: 9.8 }
  const topWireY = poleA.h - 0.35 + 0.22
  const lowWireY = poleA.h - 1.05 + 0.19

  return (
    <group name="environment">
      {/* ── ATMOSPHERE ──────────────────────────────────────────────── */}
      <color attach="background" args={[light.background]} />
      <fog attach="fog" args={[light.fogColor, light.fogNear, light.fogFar]} />
      <mesh geometry={GEO.sphere} material={skyMaterial} scale={[160, 160, 160]} renderOrder={-10} frustumCulled={false} />

      {/* cool night base + soft moon fill */}
      <ambientLight intensity={light.ambientIntensity * 0.83} color="#9bb9f5" />
      <hemisphereLight args={['#7E9AD0', '#3B4438', 0.55]} />
      <directionalLight
        position={[8, 20, 12]}
        intensity={0.52}
        color="#C6D8FF"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.035}
        shadow-camera-left={-26}
        shadow-camera-right={26}
        shadow-camera-top={24}
        shadow-camera-bottom={-24}
        shadow-camera-near={1}
        shadow-camera-far={70}
      />

      {/* four floodlight towers around the pitch */}
      <FloodlightRig position={[-14.2, 0, -11.6]} aim={[-4.5, 0, 2.0]} color={light.floodlightColor} intensity={light.floodlightIntensity} facing={1} height={8.6} />
      <FloodlightRig position={[14.2, 0, -11.6]} aim={[4.5, 0, 2.0]} color={light.floodlightColor} intensity={light.floodlightIntensity * 0.94} facing={1} height={8.6} />
      <FloodlightRig position={[-16.6, 0, 11.6]} aim={[-3.5, 0, -2.0]} color={light.floodlightColor} intensity={light.floodlightIntensity * 0.72} facing={-1} height={8.2} />
      <FloodlightRig position={[16.6, 0, 11.6]} aim={[3.5, 0, -2.0]} color={light.floodlightColor} intensity={light.floodlightIntensity * 0.72} facing={-1} height={8.2} />

      {/* ── GROUND / YARD ───────────────────────────────────────────── */}
      <mesh geometry={GEO.plane} material={MAT.street} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.08, 0]} scale={[220, 220, 1]} receiveShadow />
      {/* far venue yard (z -18.8 … -10.6) */}
      <mesh geometry={GEO.box} material={MAT.concrete} position={[0, -0.05, -14.7]} scale={[84, 0.1, 8.2]} receiveShadow />
      {/* near sidewalk (z 10.6 … 15.7) + curb + road beyond */}
      <mesh geometry={GEO.box} material={MAT.concreteLight} position={[0, -0.05, 13.15]} scale={[84, 0.1, 5.1]} receiveShadow />
      <mesh geometry={GEO.box} material={MAT.concreteLight} position={[0, -0.02, 15.72]} scale={[84, 0.16, 0.26]} receiveShadow />
      {/* side aprons between fence ends and outer walls */}
      {([-1, 1] as const).map((s) => (
        <mesh key={s} geometry={GEO.box} material={MAT.concrete} position={[s * 28.1, -0.05, 0]} scale={[25.0, 0.1, 21.2]} receiveShadow />
      ))}
      {/* drainage strip in front of the house row */}
      <mesh geometry={GEO.box} material={MAT.concreteDark} position={[0, 0.004, -17.5]} scale={[82, 0.012, 0.22]} receiveShadow />

      {/* ── B40 FENCE ───────────────────────────────────────────────── */}
      <SideCourts edge={fenceHalfL} />
      <Supporters />
      <group position={[0, -0.03, 0]}>
        <B40Fence halfLength={fenceHalfL} halfWidth={fenceHalfW} farHeight={fenceHeightFar} nearHeight={fenceHeightNear} assets={assets} />
      </group>

      {/* ── VENUE STALLS & SIGNAGE ──────────────────────────────────── */}
      <BannerStand position={[0, -12.25]} assets={assets} />
      <pointLight position={[0, 2.35, -11.85]} color="#FFDCA8" intensity={9} distance={7.5} decay={2} />

      <DrinkShop position={[8.85, -13.35]} assets={assets} />
      <Parasol position={[12.15, 0, -12.3]} canopy={assets.parasol} rotation={0.4} />

      {/* cafe tables and plastic chairs in front of the drink shop */}
      <PlasticTable position={[8.95, 0, -11.02]} color="red" rotation={0.04} width={0.92} depth={0.64} />
      <PlasticChair position={[8.95, 0, -11.66]} color="blue" rotation={0.03} />
      <PlasticChair position={[8.95, 0, -10.36]} color="red" rotation={Math.PI} />
      <PlasticTable position={[10.55, 0, -11.05]} color="blue" rotation={-0.03} width={0.92} depth={0.64} />
      <PlasticChair position={[10.55, 0, -11.69]} color="red" rotation={-0.02} />
      <PlasticChair position={[10.55, 0, -10.4]} color="blue" rotation={Math.PI} />
      <PlasticTable position={[12.55, 0, -10.95]} color="red" rotation={0.05} width={0.9} depth={0.62} />
      <PlasticChair position={[12.55, 0, -11.58]} color="blue" rotation={0.02} />
      <PlasticChair position={[13.25, 0, -10.95]} color="red" rotation={-Math.PI / 2} />

      <ParkingShed position={[-18.8, -12.55]} assets={assets} />
      <PottedPlant position={[-22.45, 0, -10.25]} scale={0.9} rotation={0.3} />
      <PottedPlant position={[-15.05, 0, -14.8]} scale={0.85} pot="concrete" rotation={-0.4} />

      <FlagPole position={[15.6, 0, -13.85]} flag={assets.flag} height={7.2} />

      {/* motorbikes parked along the right-hand houses */}
      {RIGHT_BIKES.map((bike, i) => (
        <Motorbike key={i} position={bike.pos} color={bike.color} rotation={bike.rot} scale={0.97} />
      ))}

      {/* ── TREES & PLANTS ──────────────────────────────────────────── */}
      <TropicalTree position={[-8.13, 0, -13.7]} scale={1.12} rotation={0.35} planter />
      <TropicalTree position={[-24.8, 0, -12.2]} scale={0.8} rotation={1.9} planter />
      <TropicalTree position={[19.5, 0, -13.8]} scale={0.82} rotation={-0.7} planter />
      <TropicalTree position={[28.9, 0, -13.2]} scale={0.72} rotation={2.6} planter />

      {/* far-side accent plants around the shops */}
      <PottedPlant position={[6.02, 0, -12.35]} scale={0.95} rotation={0.2} />
      <PottedPlant position={[17.1, 0, -12.95]} scale={0.9} pot="concrete" rotation={1.1} />
      <PottedPlant position={[13.1, 0, -10.4]} scale={0.85} rotation={-0.4} />
      <PottedPlant position={[-13.2, 0, -10.4]} scale={0.85} pot="concrete" rotation={0.7} />

      {/* ── UTILITY POLES + OVERHEAD WIRES ──────────────────────────── */}
      <UtilityPole position={[poleA.x, 0, poleA.z]} height={poleA.h} />
      <UtilityPole position={[poleB.x, 0, poleB.z]} height={poleB.h} />

      {/* high-voltage bundle running left → right across the sky */}
      <PowerLines from={[-43, topWireY - 0.1, -11.3]} to={[poleA.x, topWireY, poleA.z]} offsets={TOP_WIRE_OFFSETS} axis="x" sag={0.55} />
      <PowerLines from={[poleA.x, topWireY, poleA.z]} to={[poleB.x, topWireY, poleB.z]} offsets={TOP_WIRE_OFFSETS} axis="x" sag={1.08} />
      <PowerLines from={[poleB.x, topWireY, poleB.z]} to={[43, topWireY - 0.12, -11.4]} offsets={TOP_WIRE_OFFSETS} axis="x" sag={0.6} />
      {/* lower telecom bundle */}
      <PowerLines from={[-43, lowWireY - 0.12, -11.25]} to={[poleA.x, lowWireY, poleA.z]} offsets={LOW_WIRE_OFFSETS} axis="x" sag={0.7} />
      <PowerLines from={[poleA.x, lowWireY, poleA.z]} to={[poleB.x, lowWireY, poleB.z]} offsets={LOW_WIRE_OFFSETS} axis="x" sag={1.38} />
      <PowerLines from={[poleB.x, lowWireY, poleB.z]} to={[43, lowWireY - 0.1, -11.35]} offsets={LOW_WIRE_OFFSETS} axis="x" sag={0.75} />
      {/* service drops to the houses */}
      <PowerLines from={[poleA.x, lowWireY, poleA.z]} to={[-15.4, 7.5, -18.3]} offsets={[0]} axis="x" sag={0.4} segments={12} />
      <PowerLines from={[poleB.x, lowWireY, poleB.z]} to={[20.4, 7.8, -18.3]} offsets={[0]} axis="x" sag={0.5} segments={12} />

      {/* ── NEIGHBOURHOOD TUBE HOUSES ───────────────────────────────── */}
      {frontHouses.map((house) => (
        <House key={`front-${house.x}`} spec={house} defaultZ={FRONT_Z} />
      ))}
      {backHouses.map((house) => (
        <House key={`back-${house.x}`} spec={house} defaultZ={BACK_Z} />
      ))}

      {/* ── NEAR-SIDE SIDEWALK LIFE (foreground, outside pitch) ─────── */}
      <PottedPlant position={[10.35, 0, 11.2]} scale={1.12} rotation={0.25} />
      <PottedPlant position={[9.45, 0, 11.62]} scale={0.8} pot="concrete" rotation={1.3} />
      <PottedPlant position={[-10.35, 0, 11.2]} scale={1.12} pot="concrete" rotation={-0.3} />
      <PottedPlant position={[-9.45, 0, 11.62]} scale={0.8} rotation={0.8} />
      <TrashBin position={[-8.55, 0, 11.05]} rotation={0.25} />

      <PlasticTable position={[-6.3, 0, 11.38]} color="blue" rotation={0.08} width={0.95} depth={0.66} />
      <PlasticChair position={[-7.08, 0, 11.15]} color="red" rotation={0.62} />
      <PlasticChair position={[-5.52, 0, 11.12]} color="red" rotation={-0.58} />
      <PlasticStool position={[-6.4, 0, 12.1]} color="blue" rotation={0.3} />
      <PlasticChair position={[-4.35, 0, 11.25]} color="red" rotation={-0.18} />
    </group>
  )
}
