import { registerHooks } from 'node:module'
import R from '@dimforge/rapier3d-compat'
import assert from 'node:assert/strict'
registerHooks({resolve(id,ctx,next) {
  return next(id.startsWith('.') && !id.endsWith('.ts') && ctx.parentURL?.endsWith('.ts') ? id+'.ts' : id,ctx)
},load(url,ctx,next) {
  const module = next(url,ctx)
  if (url.endsWith('/GameRuntime.ts')) return {...module,source:module.source.toString().replace('import.meta.env.DEV','false')}
  return module
}})
const {crossesGoal}=await import('./src/game/systems/Duel.ts')
const {gameRuntime:g}=await import('./src/game/core/GameRuntime.ts')
const {touchBall,shotAngle}=await import('./src/game/systems/BallControlSystem.ts')
const {DEFAULT_PITCH:p}=await import('./src/game/core/GameConfig.ts')
const {getFieldBounds}=await import('./src/game/core/FieldBounds.ts')
const {BALL_CONFIG:b}=await import('./src/game/core/AssetConfig.ts')
// The headless rig needs jersey canvases only for their dimensions.
globalThis.document = { createElement: () => ({ getContext: () => ({
  fillText(){}, fillRect(){}, strokeRect(){}, lineTo(){}, fill(){}
}) }) }
const {createKeeper}=await import('./src/game/entities/player/KeeperRig.ts')
const {KeeperMotion}=await import('./src/game/systems/KeeperMotion.ts')
const rig=createKeeper()
await R.init()
const line=getFieldBounds(p).halfLength
for(const power of [0.05,0.5,1]) for(const aim of [0,-1,1]){
  const motion=new KeeperMotion()
  const world=new R.World({x:0,y:-9.81,z:0})
  world.createCollider(R.ColliderDesc.cuboid(16,0.1,10).setTranslation(0,-0.1,0))
  const k=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(line-1,0,0))
  const keeper=world.createCollider(R.ColliderDesc.capsule(0.49,0.275),k)
  const hands=rig.sides.map(()=>{
    const body=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(line-1,0,0))
    return {body, glove:world.createCollider(R.ColliderDesc.ball(0.125).setRestitution(0.48),body)}
  })
  const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(-2.75,b.radius,0).setLinearDamping(b.linearDamping).setAngularDamping(b.angularDamping).setCcdEnabled(true))
  const collider=world.createCollider(R.ColliderDesc.ball(b.radius).setMass(b.mass).setFriction(b.friction).setRestitution(b.restitution),ball)
  g.playerPosition.set(-3.5,0,0)
  Object.assign(g,{action:'kick',playerFacing:Math.PI/2,actionTime:0.26,shotPower:power,shotAngle:Math.atan2(line+2.75,aim*(p.goalWidth/2-0.45)),ballActionConsumed:false})
  touchBall(ball,1,-1,b.radius)
  let outcome='miss', contact=''
  for(let i=0;i<150;i++){
    const prev=ball.translation()
    g.ballPosition.copy(prev)
    g.ballVelocity.copy(ball.linvel())
    motion.update(g,line-1,p.goalWidth,world.timestep,false)
    rig.pose(motion,line-1)
    k.setNextKinematicTranslation(rig.center)
    k.setNextKinematicRotation(rig.root.quaternion)
    hands.forEach(({body},i)=>body.setNextKinematicTranslation(rig.sides[i].hand))
    world.step()
    world.contactPair(keeper,collider,()=>{contact ||= 'save'})
    hands.forEach(({glove})=>world.contactPair(glove,collider,()=>{contact ||= 'glove'}))
    if(crossesGoal(prev,ball.translation(),p,b.radius)) outcome='goal'
    if(contact && ball.linvel().x <= 0) outcome=contact
    if(outcome!=='miss')break
  }
  console.log(power,aim,outcome)
  // Medium shots graze a glove but still cross the line.
  assert.equal(contact, aim === 0 ? 'save' : power === 1 ? '' : 'glove')
  assert.equal(outcome, aim === 0 ? 'save' : power >= 0.5 ? 'goal' : 'glove')
  world.free()
}
rig.dispose()

// Direction is captured on release, even when facing changes before foot contact.
for(let i=0;i<8;i++){
  const angle=i*Math.PI/4
  const world=new R.World({x:0,y:-9.81,z:0})
  const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,b.radius,0))
  world.createCollider(R.ColliderDesc.ball(b.radius).setMass(b.mass),ball)
  g.playerPosition.set(-0.7*Math.sin(angle),0.66,-0.7*Math.cos(angle))
  g.playerVelocity.set(0,0,0)
  Object.assign(g,{controllingBall:true,action:'kick',actionTime:0.26,shotAngle:shotAngle(angle,0),playerFacing:angle+0.3,ballActionConsumed:false})
  touchBall(ball,1,-1,b.radius)
  const v=ball.linvel()
  assert.ok(v.x*Math.sin(angle)+v.z*Math.cos(angle)>0)
  assert.ok(Math.abs(v.x*Math.cos(angle)-v.z*Math.sin(angle))<0.0001)
  world.free()
}
console.log('8 shot directions passed')

const {updateMovement}=await import('./src/game/systems/MovementSystem.ts')
for(const fps of [20,30,60,120]) for(const mode of ['close','run','sprint']){
  const sprint=mode==='sprint'
  const input=mode==='close'?0.35:1
  const world=new R.World({x:0,y:-9.81,z:0})
  world.createCollider(R.ColliderDesc.cuboid(16,0.1,10).setTranslation(0,-0.1,0))
  const player=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0,0.66,0))
  world.createCollider(R.ColliderDesc.capsule(0.24,0.42),player)
  const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0.75,b.radius,0).setLinearDamping(b.linearDamping).setAngularDamping(b.angularDamping).setCcdEnabled(true))
  world.createCollider(R.ColliderDesc.ball(b.radius).setMass(b.mass).setFriction(b.friction).setRestitution(b.restitution),ball)
  const state={position:{x:0,z:0},velocity:{x:0,z:0},facing:Math.PI/2}
  Object.assign(g,{action:null,controllingBall:false,isSprinting:sprint,ballActionConsumed:false})
  let last=-1,time=0,peak=0,steps=0
  for(const [x,z] of [[1,0],[0,1],[0,-1],[-1,0],[0,0]]){
    for(let i=0;i<fps*0.6;i++){
      const prev={...state.position}
      updateMovement(state,{x:x*input,z:z*input},sprint,1/fps,13.6,8.6,g.controllingBall)
      g.playerPosition.set(state.position.x,0.66,state.position.z)
      g.playerFacing=state.facing
      g.playerVelocity.set((state.position.x-prev.x)*fps,0,(state.position.z-prev.z)*fps)
      player.setNextKinematicTranslation(g.playerPosition)
      time+=1/fps
      last=touchBall(ball,time,last,b.radius,1/fps)
      steps+=60/fps
      while(steps>=1){world.step();steps--}
      const pos=ball.translation()
      peak=Math.max(peak,Math.hypot(pos.x-state.position.x,pos.z-state.position.z))
    }
  }
  const drift=Math.hypot(ball.linvel().x,ball.linvel().z)
  console.log(fps,mode,peak.toFixed(2),drift.toFixed(3))
  assert.ok(peak <= b.touchReach, 'Ball escaped control during turn')
  assert.ok(drift < 0.05, 'Ball kept rolling after release')
  assert.ok(g.controllingBall)
  world.free()
}

const {BroadcastMotion}=await import('./src/game/camera/BroadcastMotion.ts')
const {CAMERA_CONFIG:camera}=await import('./src/game/core/GameConfig.ts')
for(const fps of [20,30,60,120]){
  const motion=new BroadcastMotion()
  const advance=seconds=>{
    for(let i=0;i<Math.round(seconds*fps);i++){
      const before=motion.zoom
      const prev=motion.target.clone()
      motion.update(g,1/fps)
      assert.ok(Math.abs(motion.zoom-before)<=camera.zoomRate/fps+1e-6)
      assert.ok(motion.target.distanceTo(prev)<=camera.maxPanSpeed/fps+1e-6)
    }
  }
  g.strikeKind=null
  g.ballVelocity.set(0,0,0)
  g.ballPosition.set(0,0.17,0)
  g.playerPosition.set(-0.7,0,0)
  g.keeperPosition.set(10,0,0)
  advance(1)
  assert.equal(motion.zoom,1)
  g.keeperPosition.x=2
  advance(1.5)
  assert.ok(motion.zoom>1.09)
  g.keeperPosition.x=3.1
  advance(0.5)
  assert.ok(motion.zoom>1.09)
  g.strikeKind='kick'
  g.strikeId++
  g.controllingBall=false
  g.ballVelocity.x=22
  advance(1)
  assert.ok(motion.zoom<0.84)
  g.keeperPosition.x=12
  g.ballVelocity.x=0
  g.ballPosition.x=-13
  advance(2.5)
  assert.ok(Math.abs(motion.zoom-1)<0.002)
  g.strikeKind='pass'
  g.strikeId++
  g.strikeOrigin.copy(g.ballPosition)
  g.ballVelocity.x=9
  g.ballPosition.x+=2
  advance(0.25)
  assert.ok(Math.abs(motion.zoom-1)<0.002)
  g.ballPosition.x+=3
  advance(0.8)
  assert.ok(Math.abs(motion.zoom-camera.passZoom)<0.005)
  console.log('Camera passed at',fps,'FPS')
}
