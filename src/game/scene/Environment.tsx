import { useMemo } from 'react'
import * as THREE from 'three'
import type { MapConfig } from '../../shared/types/game'
import { getFieldBounds } from '../core/FieldBounds'
import { Backdrop, Boughs } from './environment/Framing'
import { FarBoards, WildGrass } from './environment/Edges'
import { createEnvAssets } from './environment/assets'
import { Baked } from './environment/Baked'
import { Supporters } from './environment/Supporters'
import { SideCourts } from './environment/SideCourts'
import { B40Fence } from './environment/B40Fence'
import { CafeTables, DrinkShop } from './environment/DrinkShop'
import { BACK, FRONT } from './environment/facades'
import { FoodCart } from './environment/FoodCart'
import { FloodlightRig } from './environment/Floodlight'
import { GEO, MAT } from './environment/materials'
import { Motorbike, type BikeColor } from './environment/Motorbike'
import { ParkingShed } from './environment/ParkingShed'
import { Glass, PlasticStool, PlasticTable } from './environment/PlasticFurniture'
import { createSkyTexture } from './environment/textures'
import { ArecaPalm, BananaPlant, PottedPlant, TropicalTree } from './environment/TropicalTree'
import { TubeHouse } from './environment/TubeHouse'
import { UtilityPole, PowerLines } from './environment/UtilityPole'
import { BannerStand, FlagPole } from './environment/VenueSignage'

const FRONT_Z = -21.0
const BACK_Z = -28.4

const RIGHT_BIKES: Array<{ pos: [number, number, number]; color: BikeColor; rot: number }> = [
  { pos: [22.4, 0, -12.2], color: 'black', rot: 0.26 },
  { pos: [23.75, 0, -12.4], color: 'red', rot: -0.12 },
]

const TOP_WIRE_OFFSETS = [-1.05, -0.35, 0.35, 1.05]
const LOW_WIRE_OFFSETS = [-0.78, 0.78]

/**
 * Map 01 — Saigon street football.
 * A neighbourhood mini-pitch in the late afternoon: artificial turf inside a B40 fence, ringed by
 * Vietnamese tube houses, a banner stand, drink shop, motorbike shed, floodlights,
 * power poles, tropical trees and plastic street furniture. Every object is built
 * from reusable components, kept outside the pitch and merged into a few meshes after mount.
 */
export function Environment({ config }: { config: MapConfig }) {
  const { halfLength, halfWidth } = getFieldBounds(config.pitch)
  // Must match the physics fence collider in GameScene.tsx.
  const fenceHalfL = halfLength + 1.2
  const fenceHalfW = halfWidth + 1.2
  const fenceHeightFar = 2.15
  const fenceHeightNear = 0.25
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

      {/* late afternoon: a warm sun from the camera side and left, and a violet fill that colours the shade */}
      <hemisphereLight args={['#A9B4FF', '#B98A9E', light.ambientIntensity]} />
      <directionalLight
        position={[-14, 17, 14]}
        intensity={light.sunIntensity}
        color={light.sunColor}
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

      <Backdrop />
      <Boughs />

      <Baked>
      <FarBoards z={-fenceHalfW + 0.14} />
      <WildGrass halfLength={halfLength} halfWidth={halfWidth} />

      {/* four floodlight towers around the pitch, unlit until evening */}
      <FloodlightRig position={[-14.2, 0, -11.6]} height={8.6} />
      <FloodlightRig position={[14.2, 0, -11.6]} height={8.6} />
      <FloodlightRig position={[-20, 0, 11.6]} facing={-1} height={8.2} />
      <FloodlightRig position={[20, 0, 11.6]} facing={-1} height={8.2} />

      {/* ── GROUND / YARD ───────────────────────────────────────────── */}
      <mesh geometry={GEO.plane} material={MAT.street} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.08, 0]} scale={[220, 220, 1]} receiveShadow />
      {/* far venue yard (z -18.8 … -10.6) */}
      <mesh geometry={GEO.box} material={MAT.concrete} position={[0, -0.05, -14.7]} scale={[84, 0.1, 8.2]} receiveShadow />
      {/* near sidewalk (z 10.6 … 15.7) + curb + road beyond */}
      <mesh geometry={GEO.box} material={assets.paving} position={[0, -0.05, 13.15]} scale={[84, 0.1, 5.1]} receiveShadow />
      <mesh geometry={GEO.box} material={MAT.concreteLight} position={[0, -0.02, 15.72]} scale={[84, 0.16, 0.26]} receiveShadow />
      {/* side aprons between fence ends and outer walls */}
      {([-1, 1] as const).map((s) => (
        <mesh key={s} geometry={GEO.box} material={MAT.concrete} position={[s * 28.1, -0.05, 0]} scale={[25.0, 0.1, 21.2]} receiveShadow />
      ))}
      {/* drainage strip in front of the house row */}
      <mesh geometry={GEO.box} material={MAT.concreteDark} position={[0, 0.004, -17.5]} scale={[82, 0.012, 0.22]} receiveShadow />

      {/* ── B40 FENCE ───────────────────────────────────────────────── */}
      <SideCourts edge={fenceHalfL} />
      <group position={[0, -0.03, 0]}>
        <B40Fence halfLength={fenceHalfL} halfWidth={fenceHalfW} farHeight={fenceHeightFar} nearHeight={fenceHeightNear} assets={assets} />
      </group>

      {/* ── VENUE STALLS & SIGNAGE ──────────────────────────────────── */}
      <BannerStand position={[0, -12.25]} />

      <DrinkShop position={[8.85, -13.35]} assets={assets} />
      <CafeTables />
      <FoodCart position={[-10.1, 0, -11.9]} />

      <ParkingShed position={[-18.8, -12.55]} assets={assets} />
      <PottedPlant position={[-22.45, 0, -10.25]} scale={0.9} rotation={0.3} />
      <PottedPlant position={[-15.05, 0, -14.8]} scale={0.85} pot="concrete" rotation={-0.4} />

      <FlagPole position={[15.25, 0, -13.85]} flag={assets.flag} height={7.2} />

      {/* motorbikes parked along the right-hand houses */}
      {RIGHT_BIKES.map((bike, i) => (
        <Motorbike key={i} position={bike.pos} color={bike.color} rotation={bike.rot} scale={0.97} />
      ))}

      {/* ── TREES & PLANTS ──────────────────────────────────────────── */}
      <TropicalTree position={[-9, 0, -13.7]} scale={1.12} rotation={0.35} planter />
      <TropicalTree position={[-24.8, 0, -12.2]} scale={0.8} rotation={1.9} planter />
      <TropicalTree position={[23.6, 0, -13.8]} scale={0.82} rotation={-0.7} planter />
      <TropicalTree position={[28.9, 0, -13.2]} scale={0.72} rotation={2.6} planter />

      <ArecaPalm position={[-12.2, 0, -14.4]} height={5.4} />
      <ArecaPalm position={[11.8, 0, -15.3]} height={6.2} />
      <BananaPlant position={[5.6, 0, -13.6]} />
      <BananaPlant position={[-15.6, 0, -15.6]} scale={1.15} />

      {/* far-side accent plants around the shops */}
      <PottedPlant position={[6.02, 0, -12.35]} scale={0.95} rotation={0.2} />
      <PottedPlant position={[17.1, 0, -12.95]} scale={0.9} pot="concrete" rotation={1.1} />
      <PottedPlant position={[13.1, 0, -10.4]} scale={0.85} rotation={-0.4} />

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
      {FRONT.map((house) => <TubeHouse key={house.x} house={house} z={FRONT_Z} />)}
      {BACK.map((house) => <TubeHouse key={house.x} house={house} z={BACK_Z} />)}

      {/* ── NEAR-SIDE SIDEWALK LIFE (foreground, outside pitch) ─────── */}
      <PottedPlant position={[10.35, 0, 11.2]} scale={1.12} rotation={0.25} />
      <PottedPlant position={[9.45, 0, 11.62]} scale={0.8} pot="concrete" rotation={1.3} />
      <PottedPlant position={[-10.35, 0, 11.2]} scale={1.12} pot="concrete" rotation={-0.3} />
      <PottedPlant position={[-9.45, 0, 11.62]} scale={0.8} rotation={0.8} />

      {/* a low pavement café: stools round a table of iced coffee */}
      <PlasticTable position={[-6.3, 0, 11.35]} color="yellow" radius={0.42} height={0.46} />
      <Glass position={[-6.48, 0.49, 11.28]} />
      <Glass position={[-6.14, 0.49, 11.44]} phin />
      <Glass position={[-6.1, 0.49, 11.18]} />
      <PlasticStool position={[-7.12, 0, 11.2]} color="red" scale={1.15} />
      <PlasticStool position={[-5.48, 0, 11.3]} color="green" scale={1.15} />
      <PlasticStool position={[-6.45, 0, 12.1]} color="blue" scale={1.15} />
      <PlasticStool position={[-4.6, 0, 11.75]} color="red" rotation={0.5} />
      </Baked>
      <Supporters />
    </group>
  )
}
