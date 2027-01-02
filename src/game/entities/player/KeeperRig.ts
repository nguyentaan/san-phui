import type { KeeperMotion } from '../../systems/KeeperMotion'
import { MathUtils, Quaternion, Vector3 } from 'three'
import { BODY, KEEPER_GLOVE, buildPlayer, type KeeperGloveStyle } from './PlayerRig'
import { createFace } from './Face'
import { GAITS } from './LocomotionConfig'
import { PLAYER_ASSET_CONFIG, PLAYER_POSE_CONFIG } from '../../core/AssetConfig'

const scale = PLAYER_ASSET_CONFIG.scale
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
// Contact proxies follow the shared field skeleton: these fractions place the same body parts as the old rig.
const body = BODY.field
const gloveY = KEEPER_GLOVE.y
const gloveZ = KEEPER_GLOVE.z
const forearmY = -body.elbow * (0.07 / 0.24)
const thighY = -body.knee * 0.6
const shinY = -body.sole * (0.09 / 0.35)
const footY = -(body.sole - 0.075)

export function createKeeper(gloveStyle: KeeperGloveStyle = 'coral') {
  const root = buildPlayer('goalkeeper', 1, undefined, gloveStyle)
  root.scale.setScalar(scale)
  const joint = (name: string) => root.getObjectByName(name)!
  const hips = joint('Hips')
  hips.position.y = 0
  const spine = joint('Spine')
  const head = joint('Head')
  const sides = ['Left', 'Right'].map((side, i) => ({
    sign: i ? 1 : -1, clavicle: joint(side + 'Clavicle'), arm: joint(side + 'Arm'), twist: joint(side + 'ArmTwist'), elbow: joint(side + 'Forearm'), wrist: joint(side + 'Wrist'),
    thigh: joint(side + 'Thigh'), knee: joint(side + 'Shin'), ankle: joint(side + 'Ankle'), toe: joint(side + 'Toe'), hand: new Vector3(), pronation: 0, flex: .15,
  }))
  const center = new Vector3()
  const bodyQuaternion = new Quaternion()
  const proxies = sides.flatMap(side => [
    { part: 'glove', radius: 0.125, at: side.hand, joint: side.elbow, y: gloveY, z: gloveZ },
    { part: 'forearm', radius: 0.068, at: new Vector3(), joint: side.elbow, y: forearmY, z: 0 },
    { part: 'leg', radius: 0.095, at: new Vector3(), joint: side.thigh, y: thighY, z: 0 },
    { part: 'leg', radius: 0.085, at: new Vector3(), joint: side.knee, y: shinY, z: 0 },
    { part: 'foot', radius: 0.108, at: new Vector3(), joint: side.knee, y: footY, z: 0.075 },
  ])
  proxies.push({ part: 'chest', radius: 0.225, at: new Vector3(), joint: spine, y: 0.17, z: 0.025 })
  // Cache the physical pose's visual palm anchors and the pre-overlay rotations.
  // No new meshes, allocations or state updates in the per-frame save path.
  const palmBefore = [new Vector3(), new Vector3()]
  const palmAfter = new Vector3()
  const visualJoints = [hips, spine, head, ...sides.flatMap(s => [s.arm, s.elbow, s.wrist])]
  const beforeRotation = visualJoints.map(() => new Quaternion())
  const beforeRoot = new Vector3()
  const ballNow = new Vector3(), ballStep = new Vector3(), relative = new Vector3()
  // The free-hand brace uses a tiny two-link IK solve during the ground phase.
  // Its world anchor is planted once per committed save; all temporary vectors
  // and quaternions are allocated with the rig, not per rendered frame.
  let braceOwner: KeeperMotion | null = null, braceAttempt = -1
  let braceSet = false
  const braceAnchor = new Vector3(), bracePlane = new Vector3(), shoulder = new Vector3(), elbowAt = new Vector3(), palmAt = new Vector3()
  const direction = new Vector3(), bend = new Vector3(), elbowTarget = new Vector3(), target = new Vector3()
  const linkFrom = new Vector3(), linkTo = new Vector3()
  const worldRotation = new Quaternion(), parentRotation = new Quaternion(), turn = new Quaternion()
  function aimJoint(joint: typeof sides[number]['arm'], from: Vector3, to: Vector3, weight: number) {
    if (!joint.parent || from.lengthSq() < 1e-8 || to.lengthSq() < 1e-8) return
    joint.getWorldQuaternion(worldRotation)
    turn.setFromUnitVectors(from.normalize(), to.normalize()).multiply(worldRotation)
    joint.parent.getWorldQuaternion(parentRotation).invert()
    parentRotation.multiply(turn)
    joint.quaternion.slerp(parentRotation, weight)
  }
  function plantFreeHand(m: KeeperMotion, s: typeof sides[number], weight: number, goal: number) {
    if (weight < 0.001) return
    if (braceOwner !== m || braceAttempt !== m.attempts) {
      braceOwner = m; braceAttempt = m.attempts; braceSet = false
    }
    s.arm.getWorldPosition(shoulder)
    s.elbow.getWorldPosition(elbowAt)
    palmAt.set(0, gloveY, gloveZ).applyMatrix4(s.elbow.matrixWorld)
    if (!braceSet) {
      // The free hand plants just in front of the shoulder, on the pitch side.
      // Keep the target at the turf; the solver clamps temporarily if out of reach.
      braceAnchor.set(shoulder.x - goal * 0.24, 0.105 * scale, shoulder.z + goal * s.sign * 0.10)
      // Pick one elbow-bending plane for the support, not a new plane every
      // frame. A nearly straight arm otherwise flips its elbow mid-recovery.
      direction.subVectors(braceAnchor, shoulder).normalize()
      bracePlane.subVectors(elbowAt, shoulder).addScaledVector(direction, -bracePlane.dot(direction))
      if (bracePlane.lengthSq() < 1e-6) bracePlane.set(-goal, 0.3, goal*s.sign*0.4)
      bracePlane.normalize()
      braceSet = true
    }
    const a = shoulder.distanceTo(elbowAt), b = elbowAt.distanceTo(palmAt)
    direction.subVectors(braceAnchor, shoulder)
    const distance = direction.length()
    if (distance < 0.001 || a < 0.001 || b < 0.001) return
    direction.multiplyScalar(1 / distance)
    const d = MathUtils.clamp(distance, Math.abs(a - b) + 0.005, a + b - 0.005)
    target.copy(shoulder).addScaledVector(direction, d)
    const along = (a * a - b * b + d * d) / (2 * d)
    bend.copy(bracePlane)
    bend.addScaledVector(direction, -bend.dot(direction))
    if (bend.lengthSq() < 1e-6) {
      bend.set(-goal, 0, 0)
      bend.addScaledVector(direction, -bend.dot(direction))
      if (bend.lengthSq() < 1e-6) bend.set(0, 0, 1)
    }
    bend.normalize()
    elbowTarget.copy(shoulder).addScaledVector(direction, along).addScaledVector(bend, Math.sqrt(Math.max(0, a * a - along * along)))
    aimJoint(s.arm, linkFrom.subVectors(elbowAt, shoulder), linkTo.subVectors(elbowTarget, shoulder), weight)
    root.updateMatrixWorld(true)
    s.elbow.getWorldPosition(elbowAt)
    palmAt.set(0, gloveY, gloveZ).applyMatrix4(s.elbow.matrixWorld)
    aimJoint(s.elbow, linkFrom.subVectors(palmAt, elbowAt), linkTo.subVectors(target, elbowAt), weight)
    s.wrist.rotation.x = lerp(s.wrist.rotation.x, 0.90, weight)
    root.updateMatrixWorld(true)
  }

  // Render-only boot placement. The knee plane is always forward of the
  // pelvis; the ankle is leveled in world space so a support sole cannot roll
  // through the turf when the hips bank. All vectors/quaternions are reused.
  const hipAt = new Vector3(), kneeAt = new Vector3(), ankleAt = new Vector3()
  const bootTarget = new Vector3(), gaitDirection = new Vector3(), facing = new Vector3()
  const desiredBoot = new Quaternion(), bootParent = new Quaternion()
  const soleHeight = 0.072 * scale
  function placeBoot(s: typeof sides[number], amount: number, toePitch = 0, toeYaw = 0) {
    if (amount < 0.001) return
    s.thigh.getWorldPosition(hipAt)
    s.knee.getWorldPosition(kneeAt)
    s.ankle.getWorldPosition(ankleAt)
    const a = hipAt.distanceTo(kneeAt), b = kneeAt.distanceTo(ankleAt)
    direction.subVectors(bootTarget, hipAt)
    const distance = direction.length()
    if (distance < .001 || a < .001 || b < .001) return
    direction.multiplyScalar(1 / distance)
    const d = MathUtils.clamp(distance, Math.abs(a-b)+.015, a+b-.012)
    target.copy(hipAt).addScaledVector(direction, d)
    const along = (a*a-b*b+d*d)/(2*d)
    bend.copy(facing).addScaledVector(direction, -facing.dot(direction))
    if (bend.lengthSq()<1e-6) return
    bend.normalize()
    elbowTarget.copy(hipAt).addScaledVector(direction, along)
      .addScaledVector(bend, Math.sqrt(Math.max(0,a*a-along*along)))
    aimJoint(s.thigh, linkFrom.subVectors(kneeAt,hipAt), linkTo.subVectors(elbowTarget,hipAt), amount)
    s.knee.updateWorldMatrix(true, false)
    s.ankle.getWorldPosition(ankleAt)
    s.knee.getWorldPosition(kneeAt)
    aimJoint(s.knee, linkFrom.subVectors(ankleAt,kneeAt), linkTo.subVectors(target,kneeAt), amount)
    // Orient the boot separately from the bent knee. The swinging toe may tip
    // up on approach and down on push-off, but the support sole stays flat.
    s.ankle.parent!.getWorldQuaternion(bootParent).invert()
    desiredBoot.setFromAxisAngle(upAxis, root.rotation.y + toeYaw)
    bootParent.multiply(desiredBoot)
    desiredBoot.setFromAxisAngle(xAxis, toePitch)
    bootParent.multiply(desiredBoot)
    s.ankle.quaternion.slerp(bootParent, amount)
    s.toe.rotation.x = toePitch * 0.3 * amount
  }
  const upAxis = new Vector3(0,1,0), xAxis = new Vector3(1,0,0)
  function bootRest(s: typeof sides[number], width: number, depth: number) {
    // Root local X is the keeper's lateral axis, local +Z faces the pitch.
    bootTarget.set(root.position.x + Math.cos(root.rotation.y)*s.sign*width + facing.x*depth,
      soleHeight, root.position.z - Math.sin(root.rotation.y)*s.sign*width + facing.z*depth)
  }
  function footworkPresentation(m: KeeperMotion, goal: number, weight: number) {
    const speed = Math.hypot(m.forward ?? 0, m.lateral ?? 0)
    if (speed < .08 || !Number.isFinite(m.locomotionPhase)) return
    const amount = MathUtils.smoothstep(speed, .08, 1.65)*weight
    if (amount < .001) return
    gaitDirection.set(-goal*m.forward,0,goal*m.lateral).normalize()
    const physicalHeading = root.rotation.y
    // A keeper repositioning away from contact should step IN the direction of
    // travel, like an outfield player, rather than constantly crab-shuffling.
    // A retreat keeps the face on play, and a carried ball keeps its real yaw.
    const localX = gaitDirection.x*Math.cos(physicalHeading)-gaitDirection.z*Math.sin(physicalHeading)
    const localZ = gaitDirection.x*Math.sin(physicalHeading)+gaitDirection.z*Math.cos(physicalHeading)
    const turnToTravel = Math.atan2(localX,Math.abs(localZ)+.12)
    const turn = turnToTravel*amount*MathUtils.smoothstep(speed,.18,2.05)*(1-MathUtils.smoothstep(m.carry ?? 0,.05,.30))
    root.rotation.y += turn
    facing.set(Math.sin(root.rotation.y),0,Math.cos(root.rotation.y))
    const sideways = Math.abs(gaitDirection.x*Math.cos(root.rotation.y)-gaitDirection.z*Math.sin(root.rotation.y))
    const backward = facing.dot(gaitDirection)<-.3
    const gait = backward ? GAITS.backpedal : speed>2.6 ? GAITS.jog : GAITS.walk
    const phaseWave = Math.cos(m.locomotionPhase*Math.PI*2)
    const freeArms = amount*(1-(m.carry ?? 0))*.84
    // Shared outfield walk/jog/backpedal arm swing, with the head checking play.
    // Both palms and the torso's contact anchors were sampled before this.
    spine.rotation.x = lerp(spine.rotation.x,gait.lean,freeArms)
    spine.rotation.y = lerp(spine.rotation.y,-gait.shoulderTwist*phaseWave,freeArms)
    spine.rotation.z = lerp(spine.rotation.z,gait.spineRoll*Math.sin(m.locomotionPhase*Math.PI*2),freeArms)
    head.rotation.y -= turn*.52
    for (const s of sides) {
      s.arm.rotation.x = lerp(s.arm.rotation.x,-s.sign*gait.arm*phaseWave,freeArms)
      s.arm.rotation.z = lerp(s.arm.rotation.z,s.sign*(.20+gait.out),freeArms)
      s.elbow.rotation.x = lerp(s.elbow.rotation.x,-gait.elbow-s.sign*.14*phaseWave,freeArms)
    }
    root.updateMatrixWorld(true)
    // Over the 60% support interval the boot moves backwards relative to the
    // body at its actual travel speed (one gait cycle covers 2pi/7 metres).
    // Over the remainder it lifts and moves forward with a smooth swing.
    const support = .60, travel = 2*Math.PI/7*support
    for (const s of sides) {
      const phase = (m.locomotionPhase + (s.sign===1 ? .5 : 0))%1
      const planted = phase < support
      const swing = planted ? 0 : (phase-support)/(1-support)
      const offset = planted ? travel*(.5-phase/support) :
        travel*(MathUtils.smoothstep(swing,0,1)-.5)
      bootRest(s,.112+.045*sideways,.055)
      bootTarget.addScaledVector(gaitDirection,offset)
      // In a side shuffle the trailing foot closes the stance but never crosses
      // the other leg, including when the keeper pivots to follow the ball.
      const lateral = (bootTarget.x-root.position.x)*Math.cos(root.rotation.y) -
        (bootTarget.z-root.position.z)*Math.sin(root.rotation.y)
      const correction = s.sign*Math.max(0,.075-lateral*s.sign)
      bootTarget.x += Math.cos(root.rotation.y)*correction
      bootTarget.z -= Math.sin(root.rotation.y)*correction
      const lift = planted ? 0 : Math.sin(Math.PI*swing)**2
      bootTarget.y += gait.lift*.85*lift
      placeBoot(s,amount,planted ? 0 : -.18*Math.sin(2*Math.PI*swing))
    }
    root.updateMatrixWorld(true)
  }
  function distributionPresentation(m: KeeperMotion, weight: number) {
    if (!m.delivery || weight < .001) return
    const wind = MathUtils.clamp(m.windup ?? 0,0,1), follow = MathUtils.clamp(m.follow ?? 0,0,1)
    // The ball and release frame stay exactly as before. Only the visible
    // stance and free limbs accentuate the distinct delivery techniques.
    const envelope = Math.max(wind, follow)
    const amount = MathUtils.smoothstep(envelope,0,.45)*weight
    const after = Math.sin(Math.PI*follow)
    const loading = Math.sin(Math.PI*wind)
    const left = sides[0], right = sides[1]
    const kick = m.delivery==='ground'||m.delivery==='punt'
    const low = m.delivery==='ground'||m.delivery==='roll'
    facing.set(Math.sin(root.rotation.y),0,Math.cos(root.rotation.y))
    bootRest(left,.18,low ? .16 : .10)
    placeBoot(left,amount*.82,0,-.16)
    if (!kick) {
      bootRest(right,.19,low ? -.14 : -.10)
      placeBoot(right,amount*.72,.16*loading,.14)
      // The release hand must stay on the physical path until release. Add
      // only a soft free-arm counterweight and torso-free wrist accent.
      left.wrist.rotation.x -= .16*after*weight
      right.wrist.rotation.x += (m.delivery==='overarm' ? -.24 : .16)*after*weight
      right.clavicle.rotation.z += .075*after*weight
    } else {
      // Side-foot pass opens the boot; the punt extends the instep and
      // follows upward. The support foot remains close to the release line.
      right.ankle.rotation.y += (m.delivery==='ground' ? .32 : .06)*envelope*weight
      right.ankle.rotation.x += (m.delivery==='punt' ? .30 : -.12)*(loading+after)*weight
      right.toe.rotation.x -= .18*after*weight
      left.wrist.rotation.z -= .1*after*weight
    }
    root.updateMatrixWorld(true)
  }

  // Latex faces +Z and the fingers extend along -Y in the shared hand rig.
  // Real palms rotate mainly through forearm pronation, not a 180-degree wrist
  // twist. Keep the elbow hinge intact, turn around the long forearm axis and
  // use the wrist only for a moderate cup/extension toward the incoming ball.
  const forearmAxis = new Vector3(), palmNormal = new Vector3(), desiredNormal = new Vector3()
  const wristAt = new Vector3(), incomingNormal = new Vector3(), crossedNormal = new Vector3()
  const palmRotation = new Quaternion(), armCounter = new Quaternion()
  function naturalHands(m: KeeperMotion, goal: number, dt: number) {
    const reach = m.reach ?? 0, carry = m.carry ?? 0
    const locked = !!m.locked
    const delivery = Math.max(m.windup ?? 0,m.follow ?? 0)
    const action = m.selectedAction ?? m.lastSaveAction
    const catching = locked && !!action
    const aimWeight = catching ? MathUtils.smoothstep(reach,0,.48) : 0
    const held = m.outcome==='catch' || carry>.15
    const ball = m.view?.ball, v = m.view?.velocity
    const lead = (m.aim ?? 0)<0 ? -1 : 1
    const step = Math.min(.05,Math.max(0,dt))
    // Bound the visible roll per physics step, including a change of target
    // behind the glove; the projected normal can be singular straight-on.
    for (const s of sides) {
      const previousRoll = s.pronation
      let wantedRoll = 0
      let wantedFlex = MathUtils.clamp(s.wrist.rotation.x,-.44,.48)
      let weight = aimWeight
      const bracing = catching && !held && action?.startsWith('dive') && s.sign===lead &&
        (m.state==='LANDING'||m.state==='RECOVERY')
      if(bracing) weight=Math.max(weight,(m.landBlend ?? 0)*.72,(m.recoverBlend ?? 0)*.55)
      if (catching && weight>.001 && ball) {
        s.wrist.getWorldPosition(wristAt)
        s.elbow.getWorldQuaternion(palmRotation)
        forearmAxis.set(0,1,0).applyQuaternion(palmRotation)
        palmNormal.set(0,0,1).applyQuaternion(palmRotation)
        desiredNormal.set(goal*(m.line-ball.x),ball.y,goal*ball.z).sub(wristAt)
        const distance = desiredNormal.length()
        if(distance>.001)desiredNormal.multiplyScalar(1/distance)
        else desiredNormal.copy(palmNormal)
        // The ball can pass through the contact sphere in one physics step.
        // At short range use the incident direction to stop the palm flipping
        // 180 degrees as its target passes the wrist.
        if(!held && v && Math.hypot(v.x,v.y,v.z)>1){
          incomingNormal.set(goal*v.x,-v.y,-goal*v.z).normalize()
          desiredNormal.lerp(incomingNormal,1-MathUtils.smoothstep(distance,.12,.56)).normalize()
        }
        if(bracing){
          const braceAmount=MathUtils.clamp((m.landBlend ?? 0)*.75+(m.recoverBlend ?? 0)*.6,0,.85)
          desiredNormal.lerp(incomingNormal.set(0,-1,0),braceAmount).normalize()
        }
        const axial = MathUtils.clamp(desiredNormal.dot(forearmAxis),-1,1)
        desiredNormal.addScaledVector(forearmAxis,-axial)
        if(desiredNormal.lengthSq()>.025){
          desiredNormal.normalize()
          const signed = Math.atan2(forearmAxis.dot(crossedNormal.crossVectors(palmNormal,desiredNormal)),palmNormal.dot(desiredNormal))
          // Choose the continuous branch of the axial angle. Without
          // unwrapping, a high catch reverses pronation at the +/-pi seam.
          const continuous = signed+Math.PI*2*Math.round((previousRoll-signed)/(Math.PI*2))
          wantedRoll = MathUtils.clamp(continuous,-3.05,3.05)*weight
        } else wantedRoll = previousRoll*weight
        wantedFlex = lerp(wantedFlex,MathUtils.clamp(-Math.asin(axial),-.78,.78),weight)
      }
      const maxRollStep = (action==='jumpCatch'||action==='standingCatch' ? 11.4 : 7.2)*step
      s.pronation += MathUtils.clamp(wantedRoll-s.pronation,-maxRollStep,maxRollStep)
      // A release has its own wrist follow-through and a fixed held-ball
      // anchor. Let the last pronation settle before the delivery wind-up.
      const roll = s.pronation*(1-MathUtils.smoothstep(delivery,0,.50))
      // Distribute the axial motion between the shoulder and forearm. A
      // humeral turn preserves the elbow centre; its inverse in the child
      // keeps the established catch/hinge path before applying pronation.
      const shoulderRoll = roll*.34
      s.arm.rotateY(shoulderRoll)
      s.elbow.quaternion.premultiply(armCounter.setFromAxisAngle(upAxis,-shoulderRoll))
      s.elbow.rotateY(roll)
      s.twist.rotation.y = MathUtils.clamp(roll*.18,-.45,.45)
      s.flex += MathUtils.clamp(wantedFlex-s.flex,-12*step,12*step)
      s.wrist.rotation.set(MathUtils.clamp(s.flex,-.78,.78),0,
        MathUtils.clamp(s.wrist.rotation.z,-.18,.18),'YXZ')
    }
    root.updateMatrixWorld(true)
  }

  // A goal/result is a free presentation, not a new physics step. Bound
  // world-space angular speed there so a brace IK solution cannot flip a
  // shoulder or elbow when the solver crosses a singularity. Remember only
  // actual committed dive poses during live play; no extra work in idle.
  const resultJoints = [hips, spine, head, ...sides.flatMap(s =>
    [s.clavicle, s.arm, s.elbow, s.wrist, s.thigh, s.knee, s.ankle, s.toe])]
  const resultPrevious = resultJoints.map(() => new Quaternion())
  const resultTarget = resultJoints.map(() => new Quaternion())
  const inverseParent = new Quaternion()
  let remembered = false
  function finishVisualPose(capturePhysics: boolean, activeDive: boolean, dt: number) {
    if (capturePhysics) {
      remembered = activeDive
      if (activeDive) for (let i = 0; i < resultJoints.length; i++) resultJoints[i].getWorldQuaternion(resultPrevious[i])
      return
    }
    if (!remembered) {
      for (let i = 0; i < resultJoints.length; i++) resultJoints[i].getWorldQuaternion(resultPrevious[i])
      remembered = true
      return
    }
    for (let i = 0; i < resultJoints.length; i++) resultJoints[i].getWorldQuaternion(resultTarget[i])
    const maxTurn = Math.max(0.04, Math.min(0.46, 21 * dt))
    // Parent order matters: clamp the desired world orientation, then express
    // it relative to the already-updated parent. This bounds each joint, not
    // merely the local angle that may compound with the torso.
    for (let i = 0; i < resultJoints.length; i++) {
      const j = resultJoints[i], q = resultPrevious[i], desired = resultTarget[i]
      const angle = q.angleTo(desired)
      q.slerp(desired, angle > maxTurn ? maxTurn / angle : 1)
      if (j.parent) {
        j.parent.getWorldQuaternion(inverseParent).invert().multiply(q)
        j.quaternion.copy(inverseParent)
      } else j.quaternion.copy(q)
      j.updateWorldMatrix(true, false)
    }
    root.updateMatrixWorld(true)
  }

  /** capturePhysics=false is reserved for the detached result presentation. */
  function pose(m: KeeperMotion, x: number, capturePhysics = true, cinematic = 0, presentationDt = 1/60) {
    const goal = Math.sign(x)
    root.position.set(x - goal * (m.advance ?? 0), (m.y ?? 0.84) * scale, goal * (m.z ?? 0))
    root.rotation.set(0, -goal * Math.PI / 2 + (m.yaw ?? 0), 0, 'XYZ')

    hips.position.set(0, 0, 0)
    hips.rotation.set(0, 0, 0)
    spine.rotation.set(0, 0, 0)
    head.rotation.set(0, 0, 0)
    for (const s of sides) {
      s.arm.rotation.set(0, 0, 0)
      s.twist.rotation.set(0, 0, 0)
      s.clavicle.rotation.set(0, 0, 0)
      s.elbow.rotation.set(0, 0, 0)
      s.wrist.rotation.set(0, 0, 0)
      s.thigh.rotation.set(0, 0, 0)
      s.knee.rotation.set(0, 0, 0)
      s.ankle.rotation.set(0, 0, 0)
      s.toe.rotation.set(0, 0, 0)
    }

    const state = m.state
    const action = m.selectedAction ?? m.lastSaveAction
    const reach = m.reach ?? 0
    const roll = m.roll ?? 0
    const high = m.high ?? 0
    const aim = m.aim ?? 0
    const carry = m.carry ?? 0
    const scoop = m.scoop ?? 0
    const follow = m.follow ?? 0
    const stride = m.stride ?? 0
    const forward = Math.tanh((m.forward ?? 0) * 0.65)
    const yaw = m.yaw ?? 0
    const ready = m.ready ?? 0
    const progress = m.animationProgress ?? 0
    const prep = m.prepBlend ?? (state === 'PREPARE_SAVE' ? progress : 0)
    const recovery = state === 'RECOVERY' ? progress : 0
    const wind = m.windup ?? 0
    const kick = m.delivery === 'punt' || m.delivery === 'ground'
    const under = m.delivery === 'roll' || m.delivery === 'underarm'
    const dive = action === 'diveLowLeft' || action === 'diveLowRight' || action === 'diveHighLeft' || action === 'diveHighRight'
    const lowCatch = action === 'lowCatch'
    const jumpCatch = action === 'jumpCatch'
    const spread = action === 'spreadBlock'
    const parry = action === 'parry'
    const catchStand = action === 'standingCatch'
    const lead = aim < 0 ? -1 : 1
    const bank = m.bank ?? 0
    const pitch = m.pitch ?? 0
    const breath = m.breath ?? 0
    const arc = m.arc ?? 0
    const landBlend = m.landBlend ?? 0
    const recoverBlend = m.recoverBlend ?? 0
    const anticipate = m.anticipate ?? 0
    const locked = m.locked ?? false
    const fwdVel = m.forward ?? 0
    const latVel = m.lateral ?? 0
    // Sideways footwork: lean and widen into a shuffle instead of gliding stiffly.
    const slide = Math.max(-1, Math.min(1, latVel / 3))

    // Ready stance and shuffle base: bent knees, weight forward, gloves out.
    hips.rotation.z = -roll
    hips.rotation.x = -pitch * 0.08
    hips.rotation.y = bank * 0.06
    const lean = Math.max(0, forward) * 0.1 + Math.max(0, pitch) * 0.06
    spine.rotation.x = 0.11 + 0.10 * ready + 0.17 * prep + lean
    spine.rotation.y = -yaw * 0.12 + bank * 0.05
    spine.rotation.z = -roll * 0.26 - slide * 0.06 - bank * 0.13
    head.rotation.x = -0.05 - 0.10 * ready - 0.08 * prep + high * 0.15
    head.rotation.y = yaw * 0.25 + (locked ? 0 : Math.sin(progress * Math.PI * 2) * 0.04)
    head.rotation.z = roll * 0.55 + slide * 0.05 + bank * 0.05

    const crouch = 0.12 + 0.30 * ready + 0.38 * prep + 0.55 * scoop
    for (const s of sides) {
      const sign = s.sign
      const step = sign * stride
      s.thigh.rotation.x = -crouch * 0.72 + step * (0.25 + 0.25 * ready) + sign * forward * stride * 0.46
      s.thigh.rotation.z = sign * (0.10 + 0.08 * ready + 0.08 * prep)
      s.knee.rotation.x = 0.22 + crouch * 1.18 + Math.max(0, step) * (0.28 + 0.5 * Math.max(0, forward)) - Math.max(0, -step) * 0.08
      s.arm.rotation.x = -0.34 - 0.34 * ready - 0.18 * prep + 0.10 * high - sign * forward * stride * 0.32
      s.arm.rotation.z = sign * (0.34 + 0.22 * ready + 0.18 * prep + 0.04 * Math.sin(progress * Math.PI * 2))
      s.elbow.rotation.x = -0.44 - 0.34 * ready - 0.20 * prep
    }

    // Alternating footwork with planted push, knee lift and counter-swinging arms.
    const fwdAmt = Math.min(1, Math.abs(fwdVel) / 2.1)
    if (fwdAmt > 0.001) {
      const fwdDir = fwdVel < 0 ? -1 : 1
      for (const s of sides) {
        const sign = s.sign
        const step = sign * stride
        // Replace the straight directional swing with a clean forward/back stride.
        s.thigh.rotation.x -= step * (0.25 + 0.25 * ready) + sign * forward * stride * 0.46
        s.knee.rotation.x -= Math.max(0, step) * (0.28 + 0.5 * Math.max(0, forward)) - Math.max(0, -step) * 0.08
        const phase = step * fwdDir
        const swing = Math.max(0, phase) * fwdAmt
        const push = Math.max(0, -phase) * fwdAmt
        s.arm.rotation.x -= sign * stride * fwdDir * 0.44 * fwdAmt
        s.thigh.rotation.x += (0.35 * phase + 0.15 * swing) * fwdAmt
        s.knee.rotation.x += (0.85 * swing + 0.10 * push) * fwdAmt
        s.thigh.rotation.z += sign * 0.04 * push
      }
    }
    // A low side-shuffle: alternating side steps, leading knee lift and weight transfer.
    const latAmt = Math.min(1, Math.abs(latVel) / 2.8)
    if (latAmt > 0.001) {
      const side = latVel < 0 ? -1 : 1
      for (const s of sides) {
        const sign = s.sign
        const leading = sign === side ? 1 : 0
        const phase = sign * stride * side
        const lift = Math.max(0, phase) * latAmt
        const press = Math.max(0, -phase) * latAmt
        s.thigh.rotation.z += sign * ((0.11 + 0.13 * leading) * latAmt + 0.10 * lift)
        s.knee.rotation.x += (0.12 + 0.15 * leading) * latAmt + 1.05 * lift + 0.12 * press
        s.thigh.rotation.x += -0.38 * lift + 0.06 * press
        s.arm.rotation.z += sign * (0.09 * latAmt + 0.06 * lift)
        s.arm.rotation.x += -sign * 0.12 * lift
        s.elbow.rotation.x += -0.10 * lift
      }
    }
    // Wide split-step coil while waiting for a committed save.
    if (prep > 0.001) {
      for (const s of sides) {
        s.thigh.rotation.z += s.sign * 0.10 * prep
        s.knee.rotation.x += 0.10 * prep
        s.arm.rotation.z += s.sign * 0.12 * prep
      }
    }
    if (anticipate > 0.001) {
      spine.rotation.x += 0.10 * anticipate
      head.rotation.x -= 0.06 * anticipate
      for (const s of sides) {
        s.knee.rotation.x += 0.26 * anticipate
        s.thigh.rotation.x -= 0.10 * anticipate
        s.arm.rotation.z += s.sign * 0.10 * anticipate
      }
    }
    // Subtle breathing and ready sway so the set stance never freezes.
    if (breath !== 0 && (state === 'READY' || state === 'TRACKING' || state === 'POSITIONING')) {
      spine.rotation.x += 0.018 * breath
      head.rotation.x -= 0.012 * breath
      for (const s of sides) {
        s.arm.rotation.x += 0.024 * breath
        s.knee.rotation.x += 0.03 * breath
      }
    }

    // Closing down a dribble or reaching low for a gather. The longer field limbs need a deeper
    // fold to bring the gloves to turf level without lifting the boots off it.
    if (scoop > 0.001) {
      const w = Math.min(1, scoop)
      spine.rotation.x = lerp(spine.rotation.x, 1.45, w)
      spine.rotation.z = lerp(spine.rotation.z, 0, w)
      head.rotation.x = lerp(head.rotation.x, -0.28, w)
      for (const s of sides) {
        const sign = s.sign
        s.arm.rotation.x = lerp(s.arm.rotation.x, -1.72, w * 0.92)
        s.arm.rotation.z = lerp(s.arm.rotation.z, sign * 0.20, w * 0.85)
        s.elbow.rotation.x = lerp(s.elbow.rotation.x, -0.08, w * 0.85)
        s.thigh.rotation.x = lerp(s.thigh.rotation.x, -1.08, w * 0.80)
        s.thigh.rotation.z = lerp(s.thigh.rotation.z, sign * 0.28, w * 0.7)
        s.knee.rotation.x = lerp(s.knee.rotation.x, 1.86, w * 0.80)
      }
    }

    // A split-step coil while the keeper waits for the committed push-off.
    if (anticipate > 0.001) {
      for (const s of sides) {
        s.knee.rotation.x += 0.12 * anticipate
        s.arm.rotation.x -= 0.10 * anticipate
      }
    }

    // Reach drives every save pose; at contact reach is 1, so the collider/interception pose is unchanged.
    const w = reach
    const arcPose = arc * w
    const windClamped = Math.min(1, Math.max(0, wind))
    const followClamped = Math.min(1, Math.max(0, follow))
    // Delayed follow-through arc and a bounded-slope wind-up arc for kick deliveries (leg only, so the held-ball
    // hand midpoint and release origin are untouched). Arm deliveries keep the exact baseline wind-up path.
    const windArc = Math.sin(Math.PI * windClamped)
    const kickArc = Math.min(1, Math.min(windClamped, 1 - windClamped) * 2.1)
    const followArc = Math.sin(Math.PI * followClamped)
    const outcome = m.outcome
    const confirmed = outcome === 'catch' || outcome === 'spill' ? 1 : 0
    const caught = outcome === 'catch' ? 1 : 0
    const side = aim < 0 ? -1 : 1
    if (dive && w > 0) {
      // The whole body tilts through the pelvis and spine; the root stays upright.
      // Both arms reach overhead along the tilted torso toward the ball side.
      spine.rotation.x = lerp(spine.rotation.x, -0.10 + 0.22 * (1 - high), w)
      spine.rotation.z = -roll * 0.26 - roll * 0.28 * w
      head.rotation.z = roll * (0.55 + 0.28 * w)
      head.rotation.x = lerp(head.rotation.x, -0.15 - 0.10 * high, w)
      for (const s of sides) {
        const sign = s.sign
        const isLead = sign === lead
        s.arm.rotation.x = lerp(s.arm.rotation.x, isLead ? -2.86 : -2.72, w)
        // Forearm and shoulder pronation are applied after physical sampling, so the glove
        // can turn toward the ball without artificially twisting the wrist.
        s.arm.rotation.z = lerp(s.arm.rotation.z, sign * (0.16 + 0.10 * (isLead ? 1 : 0)), w)
        s.elbow.rotation.x = lerp(s.elbow.rotation.x, isLead ? -0.10 : -0.18, w)
        s.thigh.rotation.x = lerp(s.thigh.rotation.x, isLead ? -0.18 : 0.08, w)
        s.thigh.rotation.z = lerp(s.thigh.rotation.z, -aim * (0.55 + 0.25 * (1 - high)) + sign * 0.05, w)
        s.knee.rotation.x = lerp(s.knee.rotation.x, isLead ? 0.26 : 0.44, w)
      }
    } else if (catchStand && w > 0) {
      spine.rotation.x = lerp(spine.rotation.x, 0.16 + 0.10 * high, w)
      head.rotation.x = lerp(head.rotation.x, -0.10 - 0.08 * high, w)
      for (const s of sides) {
        const sign = s.sign
        s.arm.rotation.x = lerp(s.arm.rotation.x, -(1.78 + 0.60 * high), w)
        s.arm.rotation.z = lerp(s.arm.rotation.z, -sign * (0.42 - 0.12 * high), w)
        s.elbow.rotation.x = lerp(s.elbow.rotation.x, -0.42, w)
        s.thigh.rotation.x = lerp(s.thigh.rotation.x, -0.30, w)
        s.knee.rotation.x = lerp(s.knee.rotation.x, 0.58, w)
      }
    } else if (lowCatch && w > 0) {
      spine.rotation.x = lerp(spine.rotation.x, 1.15, w)
      head.rotation.x = lerp(head.rotation.x, -0.44, w)
      for (const s of sides) {
        const sign = s.sign
        s.arm.rotation.x = lerp(s.arm.rotation.x, -1.35, w)
        s.arm.rotation.z = lerp(s.arm.rotation.z, -sign * 0.18, w)
        s.elbow.rotation.x = lerp(s.elbow.rotation.x, -0.10, w)
        s.thigh.rotation.x = lerp(s.thigh.rotation.x, -0.78, w)
        s.thigh.rotation.z = lerp(s.thigh.rotation.z, sign * 0.25, w)
        s.knee.rotation.x = lerp(s.knee.rotation.x, 1.32, w)
      }
    } else if (jumpCatch && w > 0) {
      spine.rotation.x = lerp(spine.rotation.x, -0.14, w)
      head.rotation.x = lerp(head.rotation.x, -0.20, w)
      for (const s of sides) {
        const sign = s.sign
        s.arm.rotation.x = lerp(s.arm.rotation.x, -2.82, w)
        s.arm.rotation.z = lerp(s.arm.rotation.z, -sign * 0.16, w)
        s.elbow.rotation.x = lerp(s.elbow.rotation.x, -0.12, w)
        s.thigh.rotation.x = lerp(s.thigh.rotation.x, -0.34, w)
        s.knee.rotation.x = lerp(s.knee.rotation.x, 0.62, w)
      }
    } else if (spread && w > 0) {
      spine.rotation.x = lerp(spine.rotation.x, 0.30, w)
      head.rotation.x = lerp(head.rotation.x, 0.02, w)
      for (const s of sides) {
        const sign = s.sign
        s.arm.rotation.x = lerp(s.arm.rotation.x, -0.48, w)
        s.arm.rotation.z = lerp(s.arm.rotation.z, sign * 1.24, w)
        s.elbow.rotation.x = lerp(s.elbow.rotation.x, -0.24, w)
        s.thigh.rotation.x = lerp(s.thigh.rotation.x, -0.55, w)
        s.thigh.rotation.z = lerp(s.thigh.rotation.z, sign * 0.55, w)
        s.knee.rotation.x = lerp(s.knee.rotation.x, 1.00, w)
      }
    } else if (parry && w > 0) {
      const low = 1 - high
      spine.rotation.x = lerp(spine.rotation.x, 0.18 + 0.32 * low, w)
      head.rotation.x = lerp(head.rotation.x, -0.08 - 0.18 * low, w)
      for (const s of sides) {
        const sign = s.sign
        if (sign === lead) {
          s.arm.rotation.x = lerp(s.arm.rotation.x, -(0.95 + 1.72 * high), w)
          s.arm.rotation.z = lerp(s.arm.rotation.z, -sign * (0.62 - 0.16 * high), w)
          s.elbow.rotation.x = lerp(s.elbow.rotation.x, -0.10, w)
        } else {
          s.arm.rotation.x = lerp(s.arm.rotation.x, -1.00 - 0.4 * low, w)
          s.arm.rotation.z = lerp(s.arm.rotation.z, -sign * 0.18, w)
          s.elbow.rotation.x = lerp(s.elbow.rotation.x, -0.72, w)
        }
        s.thigh.rotation.x = lerp(s.thigh.rotation.x, -0.72 * low - 0.28, w)
        s.knee.rotation.x = lerp(s.knee.rotation.x, 1.20 * low + 0.45, w)
      }
    }

    // Pelvis/hip lead, lead-arm whip, off-arm balance and scissor legs through the dive. `arcPose` is 0 at
    // commit and contact, so the interception pose is unchanged while the flight arc reads much stronger.
    if (dive && arcPose > 0.001) {
      spine.rotation.z += -roll * 0.16 * arcPose
      spine.rotation.x += -0.10 * arcPose
      head.rotation.z += roll * 0.10 * arcPose
      head.rotation.x += 0.06 * arcPose
      for (const s of sides) {
        const isLead = s.sign === lead
        s.arm.rotation.x += (isLead ? -0.14 : 0.36) * arcPose
        s.elbow.rotation.x += (isLead ? 0.10 : -0.46) * arcPose
        s.thigh.rotation.x += (isLead ? -0.20 : 0.30) * arcPose
        s.knee.rotation.x += (isLead ? 0.16 : -0.18) * arcPose
        s.thigh.rotation.z += -aim * (isLead ? 0.07 : -0.11) * arcPose
      }
    }
    if (jumpCatch && arcPose > 0.001) {
      // Jump catch: tuck the knees mid-air, arch the chest and throw the off arm for balance.
      spine.rotation.x += -0.10 * arcPose
      head.rotation.x += 0.07 * arcPose
      head.rotation.z -= lead * 0.05 * arcPose
      for (const s of sides) {
        s.thigh.rotation.x += -0.20 * arcPose
        s.knee.rotation.x += 0.30 * arcPose
        s.arm.rotation.x += (s.sign === lead ? -0.10 : 0.20) * arcPose
        s.elbow.rotation.x += (s.sign === lead ? -0.04 : -0.22) * arcPose
      }
    }
    // Cushioned landing: absorb with bent knees, arms and chest before the recovery push.
    // Physics-bearing limb pose stays baseline; the non-collider head sells the side landing and cushioning.
    if (landBlend > 0.001) {
      spine.rotation.x += (0.20 + 0.10 * caught) * landBlend
      head.rotation.x -= (0.12 + (confirmed ? 0.05 : 0)) * landBlend
      if (dive) {
        head.rotation.z -= side * 0.08 * landBlend
        if (caught) {
          // Roll onto the catching side while the dead ball is cradled.
          spine.rotation.z += side * 0.12 * landBlend
          hips.rotation.z += side * 0.06 * landBlend
          head.rotation.z -= side * 0.05 * landBlend
        }
      }
      for (const s of sides) {
        s.knee.rotation.x += (0.28 + 0.17 * caught) * landBlend
        s.thigh.rotation.x -= (0.08 + 0.04 * caught) * landBlend
        s.arm.rotation.x -= (0.22 + 0.14 * caught) * landBlend
        s.elbow.rotation.x -= (0.12 + 0.34 * caught) * landBlend
        // A clean catch is cradled in: gloves draw toward the chest while the ball is dead.
        s.arm.rotation.z -= s.sign * 0.10 * caught * landBlend
      }
    }

    // Loose-ball carry and distribution (baseline collider pose; head settles onto the held ball).
    const gather = carry > 0 ? Math.min(1, carry) : 0
    if (gather > 0.001) {
      spine.rotation.x = lerp(spine.rotation.x, 0.14, gather)
      head.rotation.x = lerp(head.rotation.x, 0.02, gather)
      if (confirmed) head.rotation.x += 0.05 * gather
      for (const s of sides) {
        const sign = s.sign
        s.arm.rotation.x = lerp(s.arm.rotation.x, -1.16, gather)
        s.arm.rotation.z = lerp(s.arm.rotation.z, -sign * 0.06, gather)
        s.elbow.rotation.x = lerp(s.elbow.rotation.x, -1.02, gather)
      }
    }
    // A tuck during recovery brings the knees under the body and pushes back up.
    if (recovery > 0) {
      const tuck = Math.sin(Math.PI * Math.min(1, recovery))
      spine.rotation.x += 0.34 * tuck
      for (const s of sides) {
        const sign = s.sign
        s.thigh.rotation.x -= 0.42 * tuck
        s.thigh.rotation.z += sign * 0.12 * tuck
        s.knee.rotation.x += 0.78 * tuck
        s.arm.rotation.x += 0.32 * tuck
        s.elbow.rotation.x -= 0.26 * tuck
      }
    }
    if (recoverBlend > 0.001) {
      const lastDive = (action ?? '').includes('dive')
      spine.rotation.x += 0.16 * recoverBlend
      head.rotation.x -= 0.10 * recoverBlend
      if (lastDive) {
        // Roll up from the side; a caught ball stays cradled while the chest unwinds.
        head.rotation.z += side * 0.10 * recoverBlend
        if (caught) {
          spine.rotation.z += side * 0.08 * recoverBlend
          hips.rotation.z += side * 0.04 * recoverBlend
          head.rotation.z -= side * 0.04 * recoverBlend
        }
      }
      for (const s of sides) {
        s.arm.rotation.x += (0.24 + 0.12 * caught) * recoverBlend
        s.elbow.rotation.x -= (0.14 + 0.30 * caught) * recoverBlend
        s.thigh.rotation.x -= (0.10 + 0.10 * caught) * recoverBlend
        if (caught) s.arm.rotation.z -= s.sign * 0.08 * recoverBlend
      }
    }
    if (wind > 0 || follow > 0) {
      const right = sides[1], left = sides[0]
      // Exact baseline release/follow-through pose (same throwPhase coefficients). Kick wind-ups use a
      // bounded-slope arc on the kicking leg only; arm wind-ups and both-hand releases stay baseline.
      const throwPhase = Math.max(wind, follow)
      spine.rotation.x += (under ? 0.48 : 0.12) * throwPhase
      spine.rotation.y += (under ? -0.16 : 0.30) * followArc
      head.rotation.x += 0.08 * windArc - 0.10 * followArc
      if (kick) {
        right.thigh.rotation.x += kickArc * 0.72 - throwPhase * 1.15
        right.knee.rotation.x *= 1 - throwPhase
        right.thigh.rotation.x += 0.38 * followArc
        right.knee.rotation.x += 0.28 * followArc
        left.thigh.rotation.x -= 0.12 * followArc
        left.knee.rotation.x += 0.10 * followArc
      } else {
        right.arm.rotation.x += (under ? 0.9 : -1.85) * windArc - 1.55 * throwPhase
        right.elbow.rotation.x += 1.28 * throwPhase
        // Post-release only (followArc is 0 at the release frame): the throwing arm sweeps across.
        right.arm.rotation.x += (under ? 0.55 : 0.65) * followArc
        right.arm.rotation.z += (under ? -0.25 : 0.35) * followArc
        right.elbow.rotation.x += 0.55 * followArc
        left.arm.rotation.x -= (under ? 0.30 : 0.35) * followArc
        left.arm.rotation.z -= left.sign * 0.20 * followArc
      }
    }

    // Wrists: soft, delayed follow-through so the gloves flex, reach, cradle and flick instead of
    // staying welded to the forearms. Positive X is extension, which turns the latex palm forward
    // (toward the ball) once the shoulder and elbow have raised the forearm. Render-only: the glove
    // collider proxies keep their fixed palm anchor, so save physics is unchanged.
    const grip = caught ? 1 : 0
    for (const s of sides) {
      const sign = s.sign, isLead = sign === lead
      let rx = 0.32 + 0.26 * ready + 0.16 * prep
      let rz = sign * 0.08
      // Subtle breathing/waiting sway so the set stance never freezes.
      if (breath !== 0) rx += 0.04 * breath + Math.sin(progress * Math.PI * 2 + sign) * 0.035
      // Reaching and catching: extend the wrist so the palm faces the incoming ball, then cup it.
      // Palm orientation and anatomical wrist limits are applied by naturalHands after sampling.
      if (dive && w > 0) rx = lerp(rx, isLead ? 0.25 : 0.15, w)
      if (catchStand && w > 0) rx = lerp(rx, 1.2 + 0.15 * grip, w)
      if (lowCatch && w > 0) rx = lerp(rx, 1.05 + 0.15 * grip, w)
      if (jumpCatch && w > 0) rx = lerp(rx, 0.25 + 0.1 * grip, w)
      if (spread && w > 0) rx = lerp(rx, 0.75, w)
      if (parry && w > 0) rx = lerp(rx, isLead ? 1.1 : 0.7, w)
      if (dive && arcPose > 0.001) rx += (isLead ? 0.22 : 0.3) * arcPose
      if (jumpCatch && arcPose > 0.001) rx += 0.18 * arcPose
      if (landBlend > 0.001) rx += (0.18 + 0.22 * grip) * landBlend
      if (recovery > 0) rx -= 0.26 * Math.sin(Math.PI * Math.min(1, recovery))
      if (recoverBlend > 0.001) rx += 0.18 * recoverBlend
      if (gather > 0.001) {
        rx = lerp(rx, 0.55, gather)
        rz = lerp(rz, -sign * 0.26, gather)
      }
      if (!kick && (wind > 0 || follow > 0)) {
        // Throwing arm: cocked back in the wind-up, then snaps down through release.
        rx += (under ? 0.3 : 0.45) * windArc * (s === sides[1] ? 1 : 0.4)
        rx -= (s === sides[1] ? 0.95 : 0.3) * followArc
        rz += (s === sides[1] ? (under ? 0.14 : -0.2) : 0.08) * followArc
      }
      s.wrist.rotation.x = Math.max(-0.8, Math.min(1.6, rx))
      // The wrist does not carry axial roll; naturalHands distributes it along the arm.
      s.wrist.rotation.y = 0
      s.wrist.rotation.z = Math.max(-0.35, Math.min(0.35, rz))
    }

    root.updateMatrixWorld(true)
    if (capturePhysics) {
      spine.getWorldQuaternion(bodyQuaternion)
      center.set(0, 0.07, 0.02).applyMatrix4(spine.matrixWorld)
      for (const p of proxies) p.at.set(0, p.y, p.z).applyMatrix4(p.joint.matrixWorld)
    }
    // Small visible shoulder response follows the already-smoothed keeper action values. Apply
    // only after proxy sampling so glove/limb colliders and the held-ball anchor stay unchanged.
    const claviclePose = PLAYER_POSE_CONFIG.clavicle.keeper
    for (const s of sides) {
      s.clavicle.rotation.y = -s.sign * (claviclePose.prepTwist * prep + claviclePose.reachTwist * w + claviclePose.followTwist * follow)
      s.clavicle.rotation.z = s.sign * (claviclePose.readyRoll * ready + claviclePose.prepRoll * prep + claviclePose.reachRoll * w)
    }
    root.updateMatrixWorld(true)

    // A render-only presentation layer on top of the proven contact pose.
    // Extend the arm anticipation across the coil, articulate the trailing
    // push foot, then roll into a brace, tuck one knee and push off that foot.
    // The physical glove/chest/foot proxies above never read these offsets.
    if (!dive || !locked) {
      if (capturePhysics && !locked) {
        // Fade render offsets near the actual ball: a planted visual boot
        // never becomes an additional collision volume.
        const ball = m.view?.ball
        const distance = ball ? Math.hypot(ball.x-(m.line-Math.abs(root.position.x)),
          ball.z-m.z,ball.y-.25) : Infinity
        const clearance = MathUtils.smoothstep(distance,.9,3.3)
        const delivering = m.delivery && (wind>0 || follow>0)
        const deliveryBlend = delivering ? MathUtils.smoothstep(Math.max(wind,follow),0,.45) : 0
        // The visual walk must dissolve into a scoop or a release, not switch
        // abruptly at a state/threshold boundary while one knee is in flight.
        const locomotion = (1-MathUtils.smoothstep(scoop,0,.6))*
          (1-MathUtils.smoothstep(reach,0,.1))*(1-MathUtils.smoothstep(recoverBlend,0,.12))*
          (1-MathUtils.smoothstep(landBlend,0,.12))*(1-deliveryBlend)
        footworkPresentation(m,goal,.85*(carry>.1 ? 1 : clearance)*locomotion)
        if(delivering) distributionPresentation(m,1)
      }
      naturalHands(m, goal, presentationDt)
      finishVisualPose(capturePhysics, false, presentationDt); return
    }
    // As an incoming ball approaches ANY keeper collider (including the next
    // physics step), converge on the real contact pose. This keeps a cinematic
    // anticipation lead away from the ball and not at the moment of a save.
    let clearance = 1
    if (capturePhysics && m.view?.ball && m.view.velocity) {
      const b = m.view.ball, v = m.view.velocity
      ballNow.set(goal * (m.line - b.x), b.y, goal * b.z)
      ballStep.set(-goal * v.x, v.y, goal * v.z).multiplyScalar(1 / 60)
      const denom = Math.max(1e-8, ballStep.lengthSq())
      let near = Infinity
      for (const p of proxies) {
        relative.subVectors(p.at, ballNow)
        const t = MathUtils.clamp(relative.dot(ballStep) / denom, 0, 1)
        relative.addScaledVector(ballStep, -t)
        near = Math.min(near, relative.length() - p.radius * scale)
      }
      clearance = MathUtils.smoothstep(near, 0.24, 0.86)
    }
    const early = (m.diveReachLead ?? 0) * (0.2 + 0.8 * clearance)
    const drive = (m.diveDrive ?? 0) * (0.2 + 0.8 * clearance)
    const u = recovery
    const brace = MathUtils.smoothstep(u, 0, 0.13) * (1 - MathUtils.smoothstep(u, 0.31, 0.66))
    const tuck = MathUtils.smoothstep(u, 0.16, 0.45) * (1 - MathUtils.smoothstep(u, 0.58, 0.85))
    const risePush = MathUtils.smoothstep(u, 0.43, 0.70) * (1 - MathUtils.smoothstep(u, 0.82, 1))
    const landing = landBlend
    // The palm stays planted across the LANDING -> RECOVERY boundary, rather
    // than lifting as one sine envelope ends and the next begins.
    const plantWindow = state === 'LANDING' ? MathUtils.smoothstep(progress, 0.05, 0.82)
      : state === 'RECOVERY' ? 1 - MathUtils.smoothstep(u, 0.27, 0.76) : 0
    if (early + drive + brace + tuck + risePush + landing + plantWindow < 0.0001) { naturalHands(m, goal, presentationDt); finishVisualPose(capturePhysics, true, presentationDt); return }

    for (let i = 0; i < visualJoints.length; i++) beforeRotation[i].copy(visualJoints[i].quaternion)
    beforeRoot.copy(root.position)
    for (let i = 0; i < sides.length; i++) palmBefore[i].set(0, gloveY, gloveZ).applyMatrix4(sides[i].elbow.matrixWorld)

    hips.rotation.z -= aim * (0.66 * early + 0.065 * drive + cinematic * (0.24 * landing + 0.22 * brace))
    spine.rotation.z -= aim * 0.17 * early
    spine.rotation.x += 0.10 * drive + 0.14 * brace + 0.13 * tuck
    head.rotation.z += aim * 0.08 * early
    // Hold the pelvis near the turf while a knee arrives underneath it;
    // stand up only when the support leg begins extending.
    root.position.y -= (0.025 + 0.035 * cinematic) * tuck + cinematic * 0.035 * landing
    for (const s of sides) {
      const leading = s.sign === lead
      const free = !caught && leading
      // Earlier bent-arm anticipation shares the swing over more frames.
      s.arm.rotation.x -= (leading ? 2.55 : 2.30) * early
      // Counter-fold at the elbow while the shoulder starts early; the palm
      // does not take the entire upper-arm swing before the push-off.
      s.elbow.rotation.x += (leading ? 1.25 : 1.12) * early
      // Forearm pronation is handled after this reach envelope.
      // The far leg drives off the toes; the near knee leads toward the ball.
      s.thigh.rotation.x += (leading ? -0.18 : 0.18) * drive
      s.knee.rotation.x += (leading ? 0.32 : -0.40) * drive
      s.ankle.rotation.x += (leading ? -0.12 : 0.36) * drive
      s.toe.rotation.x += (leading ? 0 : -0.24) * drive
      // Shoulder/hip cushioning, one foot stays lower and the other folds in.
      s.thigh.rotation.x -= (leading ? 0.22 : 0.07) * landing
      s.knee.rotation.x += (leading ? 0.24 : 0.09) * landing
      // The lower knee comes underneath; the other leg plants for the rise.
      s.thigh.rotation.x -= (leading ? 0.28 : 0.09) * tuck
      s.knee.rotation.x += (leading ? 0.44 : 0.15) * tuck
      s.thigh.rotation.x += (leading ? 0.08 : 0.18) * risePush
      s.knee.rotation.x -= (leading ? 0.06 : 0.31) * risePush
      s.ankle.rotation.x -= (leading ? 0.11 : 0.22) * risePush

      if (free) {
        // The free arm cushions and braces beside the torso, while a caught
        // ball keeps both gloves cradled. Stronger gestures only in the result
        // (the active-ball version remains close to its physical palm anchor).
        s.arm.rotation.x += (0.20 + 0.85 * cinematic) * landing + (0.42 + 0.90 * cinematic) * brace
        s.arm.rotation.z -= s.sign * (0.10 + 0.18 * cinematic) * brace
        s.elbow.rotation.x -= (0.24 + 0.26 * cinematic) * brace
        s.wrist.rotation.x += 0.28 * brace
      }
    }
    root.updateMatrixWorld(true)
    if (!caught) {
      // Blend a real palm plant into the early recovery. The live-ball version
      // is deliberately small and fades near the ball; the detached result can
      // finish the full brace without introducing a phantom collision.
      const plant = plantWindow * (capturePhysics ? 0.42 * clearance : cinematic)
      const free = sides[lead > 0 ? 1 : 0]
      plantFreeHand(m, free, plant, goal)
    }
    // Bound the distance between the visible and physical reach trajectory.
    // At the interception the advance is zero; catches preserve the cradle.
    // The result presentation is independent, so it may make a fuller brace.
    let maxGap = 0
    for (let i = 0; i < sides.length; i++) {
      palmAfter.set(0, gloveY, gloveZ).applyMatrix4(sides[i].elbow.matrixWorld)
      maxGap = Math.max(maxGap, palmAfter.distanceTo(palmBefore[i]))
    }
    const anticipationCap = 0.35 * (1 - MathUtils.smoothstep(w, 0.67, 1))
    const recoveryCap = caught ? 0.035 : 0.14 * Math.max(landing, brace, tuck)
    const baseCap = m.outcome && m.reach > 0 ? Math.max(0.035, recoveryCap) : Math.max(0.012, anticipationCap, recoveryCap)
    const cap = Math.min(baseCap, 0.025 + 0.325 * clearance) + 1.4 * cinematic
    if (maxGap > cap) {
      // Blend local quaternions back toward the unchanged contact pose.
      const correction = Math.max(0, cap / maxGap * 0.92)
      for (let i = 0; i < visualJoints.length; i++) visualJoints[i].quaternion.slerp(beforeRotation[i], 1 - correction)
      root.position.lerp(beforeRoot, 1 - correction)
      root.updateMatrixWorld(true)
    }
    naturalHands(m, goal, presentationDt)
    finishVisualPose(capturePhysics, true, presentationDt)
  }
  return { root, pose, center, bodyQuaternion, sides, proxies, face: createFace(root) }
}
