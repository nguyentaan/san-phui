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
import { BannerStand, FlagPole, VenueBanner } from './environment/VenueSignage'
import { TetDecor } from './environment/TetDecor'
import { Neighbourhood, ConnectedStreets } from './environment/Neighbourhood'
import { retainFrontHouse, retainBackHouse } from './environment/neighbourhoodLayout'
import { LivingScenery } from './environment/LivingScenery'
import { SaigonStreet } from './environment/SaigonStreet'
import { SAIGON_STREET_ID, STREET_BUILDINGS } from '../maps/configurations/saigonStreet'
import { tetTheme } from '../../shared/utils/tetTheme'

const FRONT_Z = -21.0
const BACK_Z = -28.4

const TOP_WIRE_OFFSETS = [-1.05, -0.35, 0.35, 1.05]
const LOW_WIRE_OFFSETS = [-0.78, 0.78]

/**
 * Map 01 — Saigon street football.
 * A neighbourhood mini-pitch after dark: artificial turf inside a B40 fence, ringed by
 * Vietnamese tube houses, a banner stand, drink shop, motorbike shed, floodlights,
 * power poles, tropical trees and plastic street furniture. Every object is built
 * from reusable components, kept outside the pitch and merged into a few meshes after mount.
 */
export function Environment({ config }: { config: MapConfig }) {
  const { halfLength, halfWidth } = getFieldBounds(config.pitch)
  // Must match the physics fence collider in GameScene.tsx.
  const fenceHalfL = halfLength + Math.max(1.2, config.pitch.goalDepth + 0.85)
  const fenceHalfW = halfWidth + 1.2
  const fenceHeightFar = 2.15
  const fenceHeightNear = 0.25
  const light = config.lighting
  const day = light.timeOfDay === 'day'
  const street = config.id === SAIGON_STREET_ID

  // Street props are laid out as distances outside the far fence or beyond its goal ends,
  // so a different pitch size moves the whole neighbourhood with the fence.
  const farZ = (d: number) => -(fenceHalfW + d)
  const nearZ = (d: number) => fenceHalfW + d
  const endX = (dx: number) => fenceHalfL + dx

  const assets = useMemo(() => createEnvAssets(fenceHalfL, fenceHalfW), [fenceHalfL, fenceHalfW])
  const skyMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: createSkyTexture(light.timeOfDay),
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [light.timeOfDay],
  )

  // Power pole anchor points (left near parking bay, right near the row of houses)
  const poleA = { x: -endX(street ? 5.0 : 6.6), z: farZ(0.7), h: 9.8 }
  const poleB = { x: endX(street ? 5.0 : 6.6), z: farZ(0.8), h: 9.8 }
  const topWireY = poleA.h - 0.35 + 0.22
  const lowWireY = poleA.h - 1.05 + 0.19
  const wireLeft = poleA.x - 19.4
  const wireRight = poleB.x + 20.1

  // Layered ground slabs and the near pavement follow the fence footprint.
  const yardNear = -(fenceHalfW + 0.8)
  const yardFar = -18.8
  const yardDepth = yardNear - yardFar
  const yardZ = (yardNear + yardFar) / 2
  const sidewalkNear = fenceHalfW + 0.8
  const sidewalkDepth = 5.1
  const sidewalkZ = sidewalkNear + sidewalkDepth / 2
  const curbZ = sidewalkNear + sidewalkDepth + 0.02
  const apronWidth = 25.0
  const apronX = fenceHalfL + 0.8 + apronWidth / 2
  const apronDepth = 2 * (fenceHalfW + 0.8)

  const towerX = fenceHalfL + 1.5
  const towerZ = fenceHalfW + 1.8

  const rightBikes: Array<{ pos: [number, number, number]; color: BikeColor; rot: number }> = [
    { pos: [endX(street ? 3.5 : 5.3), 0, farZ(2.4)], color: 'black', rot: 0.26 },
  ]

  return (
    <group name="environment">
      {/* ── ATMOSPHERE ──────────────────────────────────────────────── */}
      <color attach="background" args={[light.background]} />
      <fog attach="fog" args={[light.fogColor, light.fogNear, light.fogFar]} />
      <mesh geometry={GEO.sphere} material={skyMaterial} scale={[160, 160, 160]} renderOrder={-10} frustumCulled={false} />

      {/* Warm floodlight key and cool sky fill. Keep one shadow caster for mobile. */}
      <hemisphereLight args={[day ? '#A9B4FF' : '#9BAFEF', day ? '#B98A9E' : '#675B83', light.ambientIntensity]} />
      <directionalLight
        position={[-14, 17, 14]}
        intensity={light.sunIntensity}
        color={light.sunColor}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.035}
        shadow-camera-left={-34}
        shadow-camera-right={34}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
        shadow-camera-near={1}
        shadow-camera-far={90}
      />

      <Backdrop timeOfDay={light.timeOfDay} />
      {!street && <Boughs />}
      <Neighbourhood street={street} day={day} edge={fenceHalfL} halfW={fenceHalfW} />

      <Baked>
      <FarBoards z={-fenceHalfW + 0.14} />
      {!street && <WildGrass halfLength={halfLength} halfWidth={halfWidth} />}
      <ConnectedStreets street={street} edge={fenceHalfL} halfW={fenceHalfW} />

      {/* four illuminated floodlight towers around the pitch */}
      <FloodlightRig lit={!day} position={[-towerX, 0, -towerZ]} height={8.6} />
      <FloodlightRig lit={!day} position={[towerX, 0, -towerZ]} height={8.6} />
      <FloodlightRig lit={!day} position={[-towerX, 0, towerZ]} facing={-1} height={8.2} />
      <FloodlightRig lit={!day} position={[towerX, 0, towerZ]} facing={-1} height={8.2} />

      {/* ── GROUND / YARD ───────────────────────────────────────────── */}
      <mesh geometry={GEO.plane} material={MAT.street} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.08, 0]} scale={[220, 220, 1]} receiveShadow />
      {/* far venue yard (from just outside the fence to the house row) */}
      <mesh geometry={GEO.box} material={MAT.concrete} position={[0, -0.05, yardZ]} scale={[84, 0.1, yardDepth]} receiveShadow />
      {/* near sidewalk + curb + road beyond */}
      <mesh geometry={GEO.box} material={assets.paving} position={[0, -0.05, sidewalkZ]} scale={[84, 0.1, sidewalkDepth]} receiveShadow />
      <mesh geometry={GEO.box} material={MAT.concreteLight} position={[0, -0.02, curbZ]} scale={[84, 0.16, 0.26]} receiveShadow />
      {/* side aprons between fence ends and outer walls */}
      {([-1, 1] as const).map((s) => (
        <mesh key={s} geometry={GEO.box} material={MAT.concrete} position={[s * apronX, -0.05, 0]} scale={[apronWidth, 0.1, apronDepth]} receiveShadow />
      ))}
      {/* drainage strip in front of the house row */}
      <mesh geometry={GEO.box} material={MAT.concreteDark} position={[0, 0.004, -17.5]} scale={[82, 0.012, 0.22]} receiveShadow />

      {/* ── B40 FENCE ───────────────────────────────────────────────── */}
      {!street && <SideCourts edge={fenceHalfL} halfWidth={fenceHalfW} />}
      <group position={[0, -0.03, 0]}>
        <B40Fence halfLength={fenceHalfL} halfWidth={fenceHalfW} farHeight={fenceHeightFar} nearHeight={fenceHeightNear} assets={assets} />
      </group>

      {/* ── VENUE STALLS & SIGNAGE ──────────────────────────────────── */}
      {street ? <VenueBanner street position={[12.5, farZ(2.5)]} width={5.8} height={1.45} bannerY={4.7} /> : <BannerStand position={[0, farZ(2.45)]} />}

      {!street && <DrinkShop position={[8.85, farZ(3.55)]} assets={assets} />}
      {!street && <CafeTables z={farZ(1.2)} />}
      {!street && <FoodCart position={[-10.1, 0, farZ(2.1)]} />}

      {!street && <ParkingShed position={[-18.8, farZ(3.05)]} assets={assets} />}
      <PottedPlant position={[-endX(1.35), 0, farZ(1.4)]} scale={0.9} rotation={0.3} />
      {!tetTheme && <PottedPlant position={[-14.6, 0, farZ(5.0)]} scale={0.85} pot="concrete" rotation={-0.4} />}

      <FlagPole position={[endX(0.45), 0, farZ(4.05)]} height={7.2} />

      {/* motorbikes parked along the right-hand houses */}
      {rightBikes.map((bike, i) => (
        <Motorbike key={i} position={bike.pos} color={bike.color} rotation={bike.rot} scale={0.97} />
      ))}

      {/* ── TREES & PLANTS ──────────────────────────────────────────── */}
      {!street && <TropicalTree position={[-9, 0, farZ(3.9)]} scale={1.12} rotation={0.35} planter />}
      <TropicalTree position={[-endX(4.5), 0, farZ(2.4)]} scale={0.8} rotation={1.9} planter />
      {!street && <TropicalTree position={[endX(5.8), 0, farZ(4.0)]} scale={0.82} rotation={-0.7} planter />}
      <TropicalTree position={[endX(street ? 14.2 : 16.8), 0, farZ(3.4)]} scale={0.72} rotation={2.6} planter />

      <ArecaPalm position={[street ? -20.2 : -12.2, 0, farZ(4.6)]} height={5.4} />
      <ArecaPalm position={[11.8, 0, farZ(5.5)]} height={6.2} />
      {!street && <BananaPlant position={[5.6, 0, farZ(3.8)]} />}
      {!street && <BananaPlant position={[-15.6, 0, farZ(5.8)]} scale={1.15} />}

      {/* far-side accent plants around the shops */}
      {!tetTheme && <PottedPlant position={[6.02, 0, farZ(2.55)]} scale={0.95} rotation={0.2} />}
      {!tetTheme && <PottedPlant position={[17.1, 0, farZ(3.15)]} scale={0.9} pot="concrete" rotation={1.1} />}
      <PottedPlant position={[13.1, 0, farZ(0.6)]} scale={0.85} rotation={-0.4} />

      {/* ── UTILITY POLES + OVERHEAD WIRES ──────────────────────────── */}
      <UtilityPole position={[poleA.x, 0, poleA.z]} height={poleA.h} />
      <UtilityPole position={[poleB.x, 0, poleB.z]} height={poleB.h} />

      {/* high-voltage bundle running left → right across the sky */}
      <PowerLines from={[wireLeft, topWireY - 0.1, poleA.z - 0.8]} to={[poleA.x, topWireY, poleA.z]} offsets={TOP_WIRE_OFFSETS} axis="x" sag={0.55} />
      <PowerLines from={[poleB.x, topWireY, poleB.z]} to={[wireRight, topWireY - 0.12, poleB.z - 0.8]} offsets={TOP_WIRE_OFFSETS} axis="x" sag={0.6} />
      {/* lower telecom bundle */}
      <PowerLines from={[wireLeft, lowWireY - 0.12, poleA.z - 0.75]} to={[poleA.x, lowWireY, poleA.z]} offsets={LOW_WIRE_OFFSETS} axis="x" sag={0.7} />
      <PowerLines from={[poleB.x, lowWireY, poleB.z]} to={[wireRight, lowWireY - 0.1, poleB.z - 0.75]} offsets={LOW_WIRE_OFFSETS} axis="x" sag={0.75} />
      {/* service drops to the houses */}
      <PowerLines from={[poleA.x, lowWireY, poleA.z]} to={[-15.4, 7.5, -18.3]} offsets={[0]} axis="x" sag={0.4} segments={12} />
      <PowerLines from={[poleB.x, lowWireY, poleB.z]} to={[20.4, 7.8, -18.3]} offsets={[0]} axis="x" sag={0.5} segments={12} />

      {/* ── NEIGHBOURHOOD TUBE HOUSES ───────────────────────────────── */}
      {FRONT.filter(house => retainFrontHouse(street,house.x)).map((house) => <TubeHouse key={house.x} house={house} z={FRONT_Z} signOverride={street && house.sign === 'pho' ? 'rice' : street && house.sign === 'repair' ? 'bakery' : undefined} />)}
      {BACK.filter(house => retainBackHouse(street,house.x)).map((house) => <TubeHouse key={house.x} house={house} z={BACK_Z} />)}

      {street && <>
        {STREET_BUILDINGS.map(({ x, z, scale }, index) => [-1, 1].map(side => {
          const y = [2.22, 2.47, 2.19, 2.69][index] * scale
          const front = z + [2.85, 2.95, 2.72, 2.82][index] * scale
          const lx = x + side * 1.30 * scale
          return <group key={`${x}-${side}`} position={[lx,y,front]}>
            <mesh geometry={GEO.cylLow} material={MAT.steelDark} position={[0,-.06,0]} scale={[.09,.12,.09]} />
            <mesh geometry={GEO.sphere} material={day ? MAT.lampWhite : MAT.warmBulb} position={[0,-.19,0]} scale={[.11,.14,.11]} />
          </group>
        }))}
        {/* Narrow asphalt alley and painted drain/curb between spectators and the shop aprons. */}
        <mesh geometry={GEO.box} material={MAT.concreteLight} position={[0, .04, -17.22]} scale={[40, .08, .18]} />
        {Array.from({ length: 5 }, (_, i) => <mesh key={i} geometry={GEO.box} material={MAT.concreteLight} position={[10.6 + i * .31, .024, -15.8]} scale={[.15, .012, 2.1]} />)}
      </>}

      {/* ── NEAR-SIDE SIDEWALK LIFE (foreground, outside pitch) ─────── */}
      <PottedPlant position={[10.35, 0, nearZ(1.4)]} scale={1.12} rotation={0.25} />
      <PottedPlant position={[9.45, 0, nearZ(1.82)]} scale={0.8} pot="concrete" rotation={1.3} />
      <PottedPlant position={[-10.35, 0, nearZ(1.4)]} scale={1.12} pot="concrete" rotation={-0.3} />
      <PottedPlant position={[-9.45, 0, nearZ(1.82)]} scale={0.8} rotation={0.8} />

      {/* a low pavement café: stools round a table of iced coffee */}
      <PlasticTable position={[-6.3, 0, nearZ(1.55)]} color="yellow" radius={0.42} height={0.46} />
      <Glass position={[-6.48, 0.49, nearZ(1.48)]} />
      <Glass position={[-6.14, 0.49, nearZ(1.64)]} phin />
      <Glass position={[-6.1, 0.49, nearZ(1.38)]} />
      <PlasticStool position={[-7.12, 0, nearZ(1.4)]} color="red" scale={1.15} />
      <PlasticStool position={[-5.48, 0, nearZ(1.5)]} color="green" scale={1.15} />
      <PlasticStool position={[-6.45, 0, nearZ(2.3)]} color="blue" scale={1.15} />
      <PlasticStool position={[-4.6, 0, nearZ(1.95)]} color="red" rotation={0.5} />
      </Baked>
      {street && <SaigonStreet />}
      {tetTheme && <TetDecor fenceHalfL={fenceHalfL} fenceHalfW={fenceHalfW} street={street} />}
      <LivingScenery street={street} day={day} edge={fenceHalfL} halfW={fenceHalfW}
        flag={assets.flag} flagPole={[endX(.45),0,farZ(4.05)]} flagHeight={7.2}
        poleA={[poleA.x,0,poleA.z]} poleB={[poleB.x,0,poleB.z]} topY={topWireY} lowY={lowWireY}/>
      <Supporters fenceHalfW={fenceHalfW} street={street} />
    </group>
  )
}
