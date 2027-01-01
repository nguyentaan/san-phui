import * as THREE from 'three'
import { BODY } from './PlayerRig'
import { CYCLE_LOCOMOTION, GAITS, ONE_SHOT_LOCOMOTION, type CycleLocomotionClip } from './LocomotionConfig'

const SOLE_Z = 0.045
const SOLE_POINTS = [
  [0, -BODY.field.sole, SOLE_Z],
  [0, -BODY.field.sole, SOLE_Z - 0.13],
  [0, -BODY.field.sole, SOLE_Z + 0.125],
] as const
/** Rest-space vector from knee to the shoe sole reference point. */
const SOLE_LOCAL = new THREE.Vector3(0, -BODY.field.sole, SOLE_Z)
const PLANT_ENTER = 0.022
const PLANT_EXIT = 0.048
const MAX_REACH_MARGIN = 0.001
/** Never sink the whole body more than this in one frame; an unreachable lock accepts a little slide instead of a pop. */
const MAX_PELVIS_DROP = 0.04
/**
 * Largest horizontal root travel a normal gameplay frame can produce (sprint 9.2 m/s, tackle slide
 * 10 m/s) plus a margin for separation pushes. A bigger single-update move is a teleport (pass
 * reception handoff, Q switch, restart placement), so world-space plant locks from the old spot
 * must be dropped instead of dragging the legs back toward it.
 */
const TELEPORT_SPEED = 11
const TELEPORT_MARGIN = 0.08
/** Farther than this from the rig root, a remembered plant lock cannot belong to a planted foot. */
const MAX_LOCK_DISTANCE = 0.85

type FootSide = 'left' | 'right'

const IK_CLIPS = new Set<string>([...CYCLE_LOCOMOTION, ...ONE_SHOT_LOCOMOTION])
const FOOT_SIDES = ['left', 'right'] as const

/**
 * Runtime plant-foot lock + analytic two-bone leg IK for the existing semi-chibi rig.
 * It runs after AnimationMixer.update: when a clip places a shoe on the turf it remembers
 * that world-space contact point and rotates Thigh/Shin so the planted shoe stays put while
 * gameplay root motion moves the body. When the clip lifts the shoe, the lock releases and
 * the authored swing takes over. Ankle/toe articulation remains render-only.
 */
export class FootPlantIK {
  readonly root: THREE.Object3D
  private readonly hips: THREE.Bone
  private readonly bones: Record<FootSide, { thigh: THREE.Bone; shin: THREE.Bone; ankle: THREE.Bone; toe: THREE.Bone }>
  private readonly locks: Record<FootSide, THREE.Vector3 | null> = { left: null, right: null }
  private readonly planted: Record<FootSide, boolean> = { left: false, right: false }
  private readonly l1 = BODY.field.knee
  private readonly l2 = SOLE_LOCAL.length()
  private clip = ''
  private pelvisDropBudget = 0
  private readonly rootWorld = new THREE.Vector3()
  private readonly lastRoot = new THREE.Vector3()
  private hasLastRoot = false
  private rootX = 0
  private rootZ = 0

  // Scratch objects reused every frame (no per-frame allocations).
  private readonly sole = new THREE.Vector3()
  private readonly p = new THREE.Vector3()
  private readonly hip = new THREE.Vector3()
  private readonly knee = new THREE.Vector3()
  private readonly target = new THREE.Vector3()
  private readonly dir = new THREE.Vector3()
  private readonly pole = new THREE.Vector3()
  private readonly a = new THREE.Vector3()
  private readonly b = new THREE.Vector3()
  private readonly q1 = new THREE.Quaternion()
  private readonly q2 = new THREE.Quaternion()
  private readonly q3 = new THREE.Quaternion()
  private readonly rootQ = new THREE.Quaternion()
  private readonly footForward = new THREE.Vector3()
  private readonly footRight = new THREE.Vector3()
  private readonly footUp = new THREE.Vector3(0, 1, 0)
  private readonly footBasis = new THREE.Matrix4()
  private readonly vNoAlloc = new THREE.Vector3()

  constructor(root: THREE.Object3D) {
    this.root = root
    const get = (name: string) => {
      const bone = root.getObjectByName(name)
      if (!(bone instanceof THREE.Bone)) throw new Error(`FootPlantIK: missing bone ${name}`)
      return bone
    }
    this.hips = get('Hips')
    this.bones = {
      left: { thigh: get('LeftThigh'), shin: get('LeftShin'), ankle: get('LeftAnkle'), toe: get('LeftToe') },
      right: { thigh: get('RightThigh'), shin: get('RightShin'), ankle: get('RightAnkle'), toe: get('RightToe') },
    }
  }

  reset() {
    this.locks.left = this.locks.right = null
    this.planted.left = this.planted.right = false
    this.clip = ''
    for (const side of FOOT_SIDES) {
      this.bones[side].ankle.quaternion.identity()
      this.bones[side].toe.quaternion.identity()
    }
  }

  release() { this.reset() }

  isLocked(side: FootSide) { return this.locks[side] !== null }

  lockTarget(side: FootSide): THREE.Vector3 | null { return this.locks[side] }

  /** Call after AnimationMixer.update and before scene rendering. */
  update(clip: string, dt: number, active = true, clipTime = 0, lockAllowed = true) {
    if (!(dt > 0)) return
    if (!active) {
      this.reset()
      return
    }
    // Read the root from this frame's transforms, not the previous render's cached world matrices.
    this.root.getWorldPosition(this.rootWorld)
    this.rootX = this.rootWorld.x
    this.rootZ = this.rootWorld.z
    if (!this.hasLastRoot) {
      // A freshly built controller (handoff, Q switch, model rebuild) can still see a stale parent
      // transform on its first update; only start plant locks from the next, coherent frame.
      this.lastRoot.copy(this.rootWorld)
      this.hasLastRoot = true
      return
    }
    const moved = Math.hypot(this.rootWorld.x - this.lastRoot.x, this.rootWorld.z - this.lastRoot.z)
    const maxStep = TELEPORT_SPEED * dt + TELEPORT_MARGIN
    this.lastRoot.copy(this.rootWorld)
    // A teleport moved the rig: drop world-space locks recorded at the old position.
    if (moved > maxStep) this.reset()
    if (!IK_CLIPS.has(clip) || !lockAllowed) {
      this.reset()
      return
    }
    const clipChanged = clip !== this.clip
    // A new one-shot clip starts with no inherited foot lock; cyclic changes keep the planted foot.
    if (clipChanged && !(clip in GAITS)) {
      this.locks.left = this.locks.right = null
      this.planted.left = this.planted.right = false
    }
    this.clip = clip
    this.root.updateMatrixWorld(true)
    this.root.getWorldQuaternion(this.rootQ)
    // Ground height is the character root's own y; PlayerModel roots sit on the pitch.
    const groundY = this.rootWorld.y
    const gait = GAITS[clip as CycleLocomotionClip]
    const phase = gait ? ((clipTime % gait.duration) + gait.duration) % gait.duration / gait.duration : 0
    // Shared by both legs for this frame so double support cannot double the 4 cm pelvis cap.
    this.pelvisDropBudget = MAX_PELVIS_DROP
    for (const side of FOOT_SIDES) {
      if (gait) {
        // Exact FootPlant..FootLift windows from the authored marker schedule.
        const p = side === 'left' ? phase : (phase + 0.5) % 1
        this.updateLeg(side, groundY, p < gait.duty)
      } else {
        this.updateLeg(side, groundY, undefined)
      }
    }
    // Keep the cached transforms coherent for any caller that inspects the rig immediately.
    this.root.updateMatrixWorld(true)
  }

  private worldSole(side: FootSide, out: THREE.Vector3) {
    const shin = this.bones[side].shin
    return out.copy(SOLE_LOCAL).applyMatrix4(shin.matrixWorld)
  }

  private localGroundClearance(side: FootSide, groundY: number) {
    const shin = this.bones[side].shin
    let minY = Infinity
    for (const point of SOLE_POINTS) {
      this.p.set(point[0], point[1], point[2]).applyMatrix4(shin.matrixWorld)
      if (this.p.y < minY) minY = this.p.y
    }
    return minY - groundY
  }

  private updateLeg(side: FootSide, groundY: number, scheduledPlanted?: boolean) {
    const clearance = this.localGroundClearance(side, groundY)
    // Cyclic gaits use the marker schedule exactly; one-shot clips fall back to a clearance window.
    const planted = scheduledPlanted === undefined
      ? (this.planted[side] ? clearance <= PLANT_EXIT : clearance <= PLANT_ENTER)
      : scheduledPlanted
    this.planted[side] = planted
    if (!planted) {
      this.locks[side] = null
      this.bones[side].ankle.rotation.x = 0
      this.bones[side].toe.rotation.x = 0
      return
    }
    let lock = this.locks[side]
    if (lock) {
      // A lock farther than a step from the rig is stale (teleport or large shove): re-anchor it at
      // the current sole instead of stretching the leg toward the old spot.
      const dx = lock.x - this.rootX, dz = lock.z - this.rootZ
      if (dx * dx + dz * dz > MAX_LOCK_DISTANCE * MAX_LOCK_DISTANCE) {
        this.locks[side] = null
        lock = null
      }
    }
    if (!lock) {
      this.worldSole(side, this.sole)
      lock = this.sole.clone()
      this.locks[side] = lock
    }
    this.solve(side, lock)
    const { shin, ankle, toe } = this.bones[side]
    shin.getWorldQuaternion(this.q1)
    this.footForward.set(0, 0, 1).applyQuaternion(this.q1)
    this.footForward.y = 0
    if (this.footForward.lengthSq() < 1e-8) {
      this.footForward.set(0, 0, 1).applyQuaternion(this.rootQ)
      this.footForward.y = 0
    }
    if (this.footForward.lengthSq() < 1e-8) this.footForward.set(0, 0, 1)
    this.footForward.normalize()
    this.footRight.crossVectors(this.footUp, this.footForward).normalize()
    this.footUp.crossVectors(this.footForward, this.footRight).normalize()
    this.footBasis.makeBasis(this.footRight, this.footUp, this.footForward)
    this.q2.setFromRotationMatrix(this.footBasis)
    ankle.quaternion.copy(this.q1.invert().multiply(this.q2))
    const twistX = 2 * Math.atan2(ankle.quaternion.x, ankle.quaternion.w)
    toe.rotation.x = planted ? THREE.MathUtils.clamp(twistX * 0.22, -0.12, 0.12) : 0
  }

  private solve(side: FootSide, targetWorld: THREE.Vector3) {
    const { thigh, shin } = this.bones[side]
    // Current knee (thigh origin) and target in world space.
    thigh.getWorldPosition(this.hip)
    this.target.copy(targetWorld)
    this.dir.subVectors(this.target, this.hip)
    let rawDistance = this.dir.length()
    const minReach = Math.abs(this.l1 - this.l2) + 0.01
    const maxReach = this.l1 + this.l2 - MAX_REACH_MARGIN
    // If the authored pelvis is a few centimetres too high for the locked foot, let the pelvis
    // sink instead of stretching or dragging the planted shoe. Mixer.update resets it next frame.
    if (rawDistance > maxReach) {
      const drop = Math.min(rawDistance - maxReach, this.pelvisDropBudget)
      this.pelvisDropBudget -= drop
      this.hips.position.y -= drop
      this.hips.updateMatrixWorld(true)
      thigh.getWorldPosition(this.hip)
      this.dir.subVectors(this.target, this.hip)
      rawDistance = this.dir.length()
    }
    const distance = THREE.MathUtils.clamp(rawDistance, minReach, maxReach)
    if (rawDistance < 1e-6) return
    this.dir.multiplyScalar(1 / rawDistance)
    // Pole direction: character-forward projected perpendicular to the hip->foot line.
    this.pole.set(0, 0, 1).applyQuaternion(this.rootQ)
    this.pole.addScaledVector(this.dir, -this.pole.dot(this.dir))
    if (this.pole.lengthSq() < 1e-6) this.pole.set(0, 1, 0)
    else this.pole.normalize()
    const a = (this.l1 * this.l1 - this.l2 * this.l2 + distance * distance) / (2 * distance)
    const h = Math.sqrt(Math.max(0, this.l1 * this.l1 - a * a))
    // Desired knee position in world space.
    this.knee.copy(this.hip).addScaledVector(this.dir, a).addScaledVector(this.pole, h)

    // --- Thigh: rotate its local -Y axis to point at the desired knee ---
    thigh.getWorldQuaternion(this.q1)
    this.a.set(0, -1, 0).applyQuaternion(this.q1)
    this.b.subVectors(this.knee, this.hip).normalize()
    this.q2.setFromUnitVectors(this.a, this.b)
    const newThighWorld = this.q3.copy(this.q2).multiply(this.q1)
    const parent = thigh.parent
    if (parent) parent.getWorldQuaternion(this.q2)
    else this.q2.identity()
    thigh.quaternion.copy(this.q2.invert().multiply(newThighWorld))
    thigh.updateMatrixWorld(true)

    // --- Shin: rotate the sole reference vector from the updated knee onto the lock target ---
    shin.getWorldQuaternion(this.q1)
    this.a.copy(SOLE_LOCAL).applyQuaternion(this.q1).normalize()
    shin.getWorldPosition(this.vNoAlloc)
    this.b.subVectors(this.target, this.vNoAlloc)
    if (this.b.lengthSq() < 1e-8) return
    this.b.normalize()
    this.q2.setFromUnitVectors(this.a, this.b)
    const newShinWorld = this.q3.copy(this.q2).multiply(this.q1)
    thigh.getWorldQuaternion(this.q2)
    shin.quaternion.copy(this.q2.invert().multiply(newShinWorld))
    shin.updateMatrixWorld(true)
  }
}
