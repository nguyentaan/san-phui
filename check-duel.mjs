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
const {touchBall}=await import('./src/game/systems/BallControlSystem.ts')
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
  Object.assign(g,{action:'kick',playerFacing:Math.PI/2,actionTime:0.26,shotPower:power,shotAim:aim,ballActionConsumed:false})
  touchBall(ball,1,-1,b.radius,line,p.goalWidth)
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
