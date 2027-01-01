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
const {crossesGoal}=await import('./src/game/systems/Match.ts')
const {gameRuntime:g}=await import('./src/game/core/GameRuntime.ts')
const {touchBall,aimAtGoal,passSpeed,bendBall,shootBall}=await import('./src/game/systems/BallControlSystem.ts')
const {DEFAULT_PITCH:p}=await import('./src/game/core/GameConfig.ts')
const {getFieldBounds}=await import('./src/game/core/FieldBounds.ts')
const {BALL_CONFIG:b}=await import('./src/game/core/AssetConfig.ts')
// The headless rig only needs a canvas that accepts drawing calls.
globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) }) }
const {createKeeper}=await import('./src/game/entities/player/KeeperRig.ts')
const {KeeperMotion}=await import('./src/game/systems/KeeperMotion.ts')
const rig=createKeeper()
await R.init()
// Import the headless match harness before any check mutates gameRuntime, so its `fresh` runtime
// snapshot matches the pristine state used by standalone check-balance/check-levels runs.
const {createRig,playMatch,withSeed,DT}=await import('./match-sim.mjs')
const pitchBounds=getFieldBounds(p)
const line=pitchBounds.halfLength
const pitchHalfWidth=pitchBounds.halfWidth
const shotResults={}
for(const power of [0.05,0.65,1]) for(const aim of [0,-1,1]){
  const motion=new KeeperMotion()
  const world=new R.World({x:0,y:-9.81,z:0})
  world.createCollider(R.ColliderDesc.cuboid(line+4,0.1,pitchHalfWidth+2).setTranslation(0,-0.1,0))
  const k=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(line-1,0,0))
  const keeper=world.createCollider(R.ColliderDesc.capsule(0.39,0.265),k)
  const hands=rig.sides.map(()=>{
    const body=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(line-1,0,0))
    return {body, glove:world.createCollider(R.ColliderDesc.ball(0.125).setRestitution(0.48),body)}
  })
  const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(line-16.35,b.radius,0).setLinearDamping(b.linearDamping).setAngularDamping(b.angularDamping).setCcdEnabled(true))
  const collider=world.createCollider(R.ColliderDesc.ball(b.radius).setMass(b.mass).setFriction(b.friction).setRestitution(b.restitution),ball)
  g.playerPosition.set(line-17.1,0,0)
  Object.assign(g,{action:'kick',playerFacing:Math.PI/2,actionTime:0.26,shotPower:power,shotAngle:Math.atan2(line+2.75,aim*(p.goalWidth/2-0.45)),ballActionConsumed:false})
  aimAtGoal(ball.translation(),line,p.goalWidth,aim)
  touchBall(ball,1,-1,b.radius)
  let outcome='miss', contact=''
  for(let i=0;i<150;i++){
    const prev=ball.translation()
    g.ballPosition.copy(prev)
    g.ballVelocity.copy(ball.linvel())
    motion.update(g,line-1,p.goalWidth,world.timestep,false)
    rig.pose(motion,line-1)
    k.setNextKinematicTranslation(rig.center)
    k.setNextKinematicRotation(rig.bodyQuaternion)
    hands.forEach(({body},i)=>body.setNextKinematicTranslation(rig.sides[i].hand))
    world.step()
    world.contactPair(keeper,collider,()=>{contact ||= 'save'})
    hands.forEach(({glove})=>world.contactPair(glove,collider,()=>{contact ||= 'glove'}))
    if(crossesGoal(prev,ball.translation(),p,b.radius)) outcome='goal'
    if(contact && ball.linvel().x <= 0) outcome=contact
    if(outcome!=='miss')break
  }
  console.log(power,aim,outcome)
  shotResults[`${power}:${aim}`]=outcome
  if (power === 1) assert.notEqual(outcome,'goal','A full power shot does not beat the keeper cleanly')
  if (aim === 0 && power === 0.05) assert.ok(contact,'A slow central shot hits the keeper')
  world.free()
}
assert.notEqual(shotResults['0.05:-1'],'goal','Slow placed corner is covered')
assert.notEqual(shotResults['0.05:1'],'goal','Slow placed corner is covered')
const corners65=[shotResults['0.65:-1'],shotResults['0.65:1']]
assert.ok(corners65.includes('goal'),'A hard placed corner can still beat the keeper')
assert.ok(corners65.some(value=>value==='glove'||value==='save'),'The keeper still contests one hard corner')

// Direction is captured on release, even when facing changes before foot contact.
for(let i=0;i<8;i++){
  const angle=i*Math.PI/4
  const world=new R.World({x:0,y:-9.81,z:0})
  const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,b.radius,0))
  world.createCollider(R.ColliderDesc.ball(b.radius).setMass(b.mass),ball)
  g.playerPosition.set(-0.7*Math.sin(angle),0.66,-0.7*Math.cos(angle))
  g.playerVelocity.set(0,0,0)
  Object.assign(g,{controllingBall:true,action:'kick',actionTime:0.26,shotAngle:angle,playerFacing:angle+0.3,ballActionConsumed:false})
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
  world.createCollider(R.ColliderDesc.cuboid(line+4,0.1,pitchHalfWidth+2).setTranslation(0,-0.1,0))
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
      updateMovement(state,{x:x*input,z:z*input},sprint,1/fps,line,pitchHalfWidth,g.controllingBall)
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
  g.ballPosition.z=9
  advance(2)
  assert.ok(Math.abs(motion.target.z-camera.nearFollowLimit)<0.01,'The camera stops short of the near touchline')
  g.ballPosition.z=-9
  advance(2)
  assert.ok(Math.abs(motion.target.z-camera.farFollowLimit)<0.01,'The camera stops short of the far touchline')
  for (const x of [line,-line]) {
    g.ballPosition.x=x
    advance(2)
    assert.ok(Math.abs(motion.target.x-Math.sign(x)*camera.sideFollowLimit)<0.01,'The camera stops short of the goal line')
  }
  g.ballPosition.z=0
  console.log('Camera passed at',fps,'FPS')
}

const {Squad}=await import('./src/game/systems/Squad.ts')
const {match,setMode,resetPlay,score,beginRestart,resumePlay,setControlled,setShot,tick,awayRestartReady,celebrationOver,playStopped,judgeBall,togglePause}=await import('./src/game/systems/Match.ts')
const bounds=getFieldBounds(p)
for(let size=1;size<=5;size++){
  const squad=new Squad(size)
  const keepers=Number(size>=2)
  const red=squad.players.filter(bot=>bot.side===1)
  const blue=squad.players.filter(bot=>bot.side===-1)
  assert.equal(red.length+keepers+1,size)
  assert.equal(blue.length+keepers,size)
  const spawn=squad.players.map(bot=>[bot.x,bot.z])
  const world=new R.World({x:0,y:-9.81,z:0})
  const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(-2.75,b.radius,0))
  world.createCollider(R.ColliderDesc.ball(b.radius).setMass(b.mass),ball)
  Object.assign(g,{action:'pass',actionTime:0.2,controllingBall:true,ballActionConsumed:false,playerFacing:Math.PI/2,strikeKind:null})
  g.playerPosition.set(-3.5,0,0)
  g.playerVelocity.set(0,0,0)
  touchBall(ball,0,-1,b.radius,0,squad)
  if(red.length) {
    const v=ball.linvel()
    assert.ok(red.some(bot=>Math.abs((bot.x+2.75)*v.z-bot.z*v.x)<0.001))
  }
  squad.update(ball,bounds,1/60)
  assert.ok(squad.active)
  squad.reset()
  assert.deepEqual(squad.players.map(bot=>[bot.x,bot.z]),spawn)
  const striker=blue[0]
  striker.x=-line+5.6
  striker.z=0
  ball.setTranslation({x:-line+4.95,y:b.radius,z:0},true)
  ball.setLinvel({x:0,y:0,z:0},true)
  squad.update(ball,bounds,1/60)
  assert.ok(ball.linvel().x<0)
  assert.equal(g.strikeKind,'kick')
  world.free()
  console.log('Squad passed',size)
}
for(const side of [-1,1]){
  const start={x:side*(line-0.2),y:b.radius,z:0}
  const end={...start,x:side*(line+0.4)}
  assert.ok(crossesGoal(start,end,p,b.radius,side))
  assert.ok(!crossesGoal(start,end,p,b.radius,-side))
  setMode(0)
  setMode(5)
  const result=side===1?'goal':'away'
  score(result)
  score(result)
  assert.equal(match.getState().away,Number(side<0))
  assert.equal(match.getState().goals,Number(side>0))
}
console.log('Both goal lines passed')

const {boundaryRestart,canScoreDirect,inArea}=await import('./src/game/systems/Restarts.ts')
const {assistedShot}=await import('./src/game/systems/BallControlSystem.ts')
for(const side of [-1,1]){
  const from={x:2,z:side*bounds.halfWidth}
  assert.equal(boundaryRestart(from,{x:2,z:from.z+side*0.1},bounds,b.radius,1),null)
  const r=boundaryRestart(from,{x:2,z:from.z+side*0.4},bounds,b.radius,-1)
  assert.deepEqual(r,{...from,kind:'line',team:1})
  assert.equal(canScoreDirect(r,1),false)
  const end={x:side*(line+0.5),z:5}
  const corner=boundaryRestart({x:0,z:5},end,bounds,b.radius,-side)
  assert.equal(corner.kind,'corner')
  assert.equal(canScoreDirect(corner,side),true)
  assert.equal(boundaryRestart({x:0,z:5},end,bounds,b.radius,side).kind,'clearance')
  // A centre drop has no last touch yet; boundary restarts still belong to a real team.
  assert.notEqual(boundaryRestart(from,{x:2,z:from.z+side*0.4},bounds,b.radius,0).team,0)
}
const team=new Squad(5)
team.reset()
resetPlay()
const testWorld=new R.World({x:0,y:0,z:0})
const testBall=testWorld.createRigidBody(R.RigidBodyDesc.dynamic())
const kickIn={kind:'line',team:1,x:1,z:bounds.halfWidth}
team.startRestart(kickIn)
for(const p of team.players.filter(p=>p.side<0)) assert.ok(Math.hypot(p.x-1,p.z-kickIn.z)>=5)
team.resume(testBall,kickIn,Math.PI,false)
team.recordTouch(match.getState().number,{x:0,z:4},bounds)
assert.equal(team.violation.kind,'indirect')
team.reset()
resetPlay()
const mate=team.players.find(p=>p.side>0 && p.number===7)
testBall.setTranslation({x:mate.x+0.65,y:b.radius,z:mate.z},true)
testBall.setLinvel({x:0,y:0,z:0},true)
g.playerPosition.set(-3.5,0,0)
g.controllingBall=false
g.strikeKind='pass'
team.update(testBall,bounds,1/60)
assert.equal(match.getState().number,7)
assert.equal(mate.number,10)
assert.ok(team.takeHandoff())
testWorld.free()
const spot={x:0,z:4}
for (const aim of [-1,0,1]) {
  const angle = assistedShot(spot,line,p.goalWidth,aim)
  assert.ok(Math.abs(spot.z + line/Math.tan(angle) - aim*(p.goalWidth/2-0.38)) < 0.001)
}
console.log('Restart, handoff and assist checks passed')

const {kickoffAfter,restartAngle}=await import('./src/game/systems/Restarts.ts')
for(const size of [3,4,5]) for(const result of ['', 'goal', 'away']){
  const squad=new Squad(size)
  const kickoff=kickoffAfter(result)
  assert.equal(kickoff.team,result==='goal'?-1:1)
  assert.equal(kickoff.x,0)
  assert.equal(kickoff.z,0)
  squad.startRestart(kickoff)
  const human=squad.takeHandoff()
  for(const player of [...squad.players,{...human,side:1}]){
    assert.ok(player.x*player.side<0)
    if(player.side!==kickoff.team) assert.ok(Math.hypot(player.x,player.z)>=3)
  }
  const facing=restartAngle(kickoff,{x:0,z:0})
  assert.ok(Math.sin(facing)*kickoff.team<0)
  assert.ok(Math.sin(restartAngle(kickoff,{x:kickoff.team,z:0}))*kickoff.team>0)
  assert.ok(canScoreDirect(kickoff,kickoff.team))
  const world=new R.World({x:0,y:-9.81,z:0})
  const ball=world.createRigidBody(R.RigidBodyDesc.dynamic())
  world.createCollider(R.ColliderDesc.ball(b.radius),ball)
  squad.resume(ball,kickoff,facing,false)
  assert.ok(ball.linvel().x*kickoff.team<0)
  if(size>=3) assert.ok(ball.linvel().z < -3)
  squad.recordTouch(10*kickoff.team,{x:1,z:0},bounds)
  // From 3v3 the taker may not play the ball again.
  assert.equal(squad.violation?.kind,'indirect')
  world.free()
}
console.log('9 kickoff cases passed (3v3+)')

// Keeper throws clear everyone inside the area, so they are not retaken for ever.
for(const size of [2,3,4,5]) for(const team of [1,-1]) for(const kind of ['clearance','keeper']){
  const squad=new Squad(size)
  const spot={kind,team,x:-team*(bounds.halfLength-1.9),z:0}
  const world=new R.World({x:0,y:-9.81,z:0})
  const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(spot.x,0.94,0).setLinearDamping(b.linearDamping))
  world.createCollider(R.ColliderDesc.ball(b.radius).setMass(b.mass),ball)
  g.playerPosition.set(-team*6,0,0)
  squad.startRestart(spot)
  const angle=team<0?squad.awayRestartAngle(spot):Math.PI/2
  if(team<0) assert.ok(squad.players.some(p=>p.side<0 && Math.abs(Math.atan2(p.x-spot.x,p.z)-angle)<1e-9),'Throw must aim at a teammate')
  squad.resume(ball,spot,angle,false)
  // The closest an opponent may stand is 6.25 m. They can run in once the ball is thrown.
  for(let i=0;i<120 && inArea(ball.translation(),team,bounds);i++){
    world.step()
    const at=ball.translation()
    if(Math.abs(at.x-spot.x)>1.2) assert.ok(at.y>1.2,'Throw is low enough to block')
  }
  assert.ok(!inArea(ball.translation(),team,bounds))
  world.free()
}
console.log('Keeper throw checks passed')

// Every phase transition in docs/architecture.md that exists so far.
const phase=()=>match.getState().phase.kind
const throwIn={kind:'line',team:-1,x:0,z:bounds.halfWidth}
const kickoffSpot={kind:'kickoff',team:-1,x:0,z:0}
const at=(x,z)=>({x,y:b.radius,z})
const over=[at(line-0.2,0),at(line+0.4,0)]
const free={untouched:null,lastTeam:1}
setMode(0)
assert.deepEqual(match.getState(),{...match.getInitialState(),size:0,energy:100,matchSerial:match.getState().matchSerial})
// Shooting practice: goals count at one end only, and there are no restarts.
assert.equal(judgeBall(at(0,bounds.halfWidth),at(0,bounds.halfWidth+0.4),p,b.radius),null)
judgeBall(at(0.2-line,0),at(-line-0.4,0),p,b.radius)
assert.equal(phase(),'playing')
score('save')
assert.equal(match.getState().saves,1)
assert.equal(judgeBall(...over,p,b.radius),null)
assert.equal(match.getState().goals,0)
tick(1.6)
assert.ok(!celebrationOver())
tick(0.1)
assert.ok(celebrationOver())
resetPlay()
assert.equal(phase(),'playing')
assert.equal(match.getState().saves,1)
assert.ok(!celebrationOver())

setMode(5)
assert.equal(match.getState().saves,0)
setShot({power:50,aim:1})
setControlled(7)
beginRestart(kickoffSpot)
assert.equal(phase(),'restart')
assert.equal(match.getState().number,10)
assert.equal(match.getState().power,0)
assert.equal(match.getState().aim,1)
score('goal')
assert.equal(match.getState().goals,0)
assert.equal(judgeBall(...over,p,b.radius,free),null)
tick(1.2)
assert.ok(!awayRestartReady())
tick(10)
assert.ok(awayRestartReady())
resumePlay()
assert.equal(phase(),'playing')

const out=judgeBall(at(0,bounds.halfWidth),at(0,bounds.halfWidth+0.4),p,b.radius,free)
assert.deepEqual(out,throwIn)
setControlled(7)
beginRestart(out)
assert.equal(match.getState().number,7)
tick(3.5)
assert.equal(phase(),'restart','A kick-in has no timeout')
assert.equal(match.getState().phase.restart.team,-1)
assert.ok(awayRestartReady(),'Blue restart is ready after its short delay')
tick(100)
assert.equal(phase(),'restart','A dead-ball restart waits indefinitely')
assert.deepEqual([match.getState().phase.restart.kind,match.getState().phase.restart.team],['line',-1])
assert.equal(match.getState().phase.restart.reason,undefined)
assert.equal('seconds' in match.getState(),false,'No restart countdown in match state')
resumePlay()

// A direct kick-in cannot score. It becomes a clearance instead.
assert.equal(judgeBall(...over,p,b.radius,{untouched:{...throwIn,team:1},lastTeam:1}).kind,'clearance')
assert.equal(phase(),'playing')
for(const [result,ball,next] of [['goal',over,-1],['away',[at(0.2-line,0),at(-line-0.4,0)],1]]){
  assert.equal(judgeBall(...ball,p,b.radius,free),null)
  assert.equal(match.getState().phase.result,result)
  beginRestart(throwIn)
  resumePlay()
  assert.equal(phase(),'result')
  assert.equal(resetPlay().team,next)
}
assert.equal(match.getState().goals,1)
assert.equal(match.getState().away,1)
// R restarts play from a restart and keeps the score.
beginRestart(throwIn)
assert.equal(resetPlay().team,1)
assert.equal(phase(),'playing')
assert.equal(match.getState().goals,1)
setMode(5)
assert.equal(match.getState().goals,1)
console.log('Match phase checks passed')

// The clock runs only while the ball is in play. Full time holds until a rematch.
setMode(0)
tick(500)
assert.equal(phase(),'playing')
assert.equal(match.getState().clock,180)
setMode(3)
beginRestart(kickoffSpot)
tick(100)
assert.equal(match.getState().clock,180)
resumePlay()
tick(60.5)
assert.equal(match.getState().clock,120)
score('goal')
tick(2.8)
resetPlay()
assert.equal(match.getState().clock,120)
tick(119)
assert.equal(match.getState().clock,1)
assert.ok(!playStopped())
setShot({power:50,aim:1})
tick(0.5)
assert.equal(phase(),'fullTime')
assert.ok(playStopped())
const {clock,power,goals}=match.getState()
assert.deepEqual({clock,power,goals},{clock:0,power:0,goals:1})
score('away')
beginRestart(throwIn)
resumePlay()
tick(10)
assert.equal(judgeBall(...over,p,b.radius,free),null)
assert.equal(phase(),'fullTime')
assert.equal(match.getState().away,0)
assert.equal(resetPlay().team,1)
assert.deepEqual(match.getState(),{...match.getInitialState(),size:3,matchSerial:match.getState().matchSerial})
tick(179.5)
assert.equal(phase(),'playing')
// Changing mode at full time also starts a fresh match.
tick(1)
setMode(1)
assert.equal(phase(),'playing')
assert.equal(match.getState().clock,180)
console.log('Clock, full time and rematch checks passed')

// Tackles against a moving opponent, in the order the game loop uses.
const {updateTackle}=await import('./src/game/systems/MovementSystem.ts')
const {TACKLE_CONFIG:slide}=await import('./src/game/core/GameConfig.ts')
const {ACTION_DURATION}=await import('./src/game/entities/player/PlayerAnimations.ts')
function tackle({size=1,start,facing,ball:[bx,bz],height=b.radius,seconds=1.2,fps=60}){
  setMode(0)
  setMode(size)
  const squad=new Squad(size)
  squad.active=true
  squad.lastTeam=-1
  const blue=squad.players.find(bot=>bot.side<0)
  Object.assign(blue,{x:bx+0.6,z:bz})
  const world=new R.World({x:0,y:-9.81,z:0})
  world.createCollider(R.ColliderDesc.cuboid(16,0.1,10).setTranslation(0,-0.1,0))
  const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(bx,height,bz).setLinearDamping(b.linearDamping).setAngularDamping(b.angularDamping))
  world.createCollider(R.ColliderDesc.ball(b.radius).setMass(b.mass).setFriction(b.friction).setRestitution(b.restitution),ball)
  const state={position:{x:start[0],z:start[1]},velocity:{x:0,z:0},facing}
  Object.assign(g,{action:'tackle',actionTime:0,ballActionConsumed:false,controllingBall:false,isSprinting:false,strikeKind:null})
  const dt=1/fps
  let last=-1,wonAt=null,upAt=null,blueAt=null,kept=false,steps=0
  for(let t=dt;t<seconds;t+=dt){
    const before={...state.position}
    if(g.action) updateTackle(state,t,g.ballActionConsumed,dt,bounds.halfLength,bounds.halfWidth)
    else updateMovement(state,{x:Math.sin(facing),z:Math.cos(facing)},false,dt,bounds.halfLength,bounds.halfWidth,g.controllingBall)
    if(g.action && (t>=ACTION_DURATION.tackle || (g.ballActionConsumed && t>=slide.followThrough))) {g.action=null;upAt=t}
    g.actionTime=t
    g.playerPosition.set(state.position.x,0.66,state.position.z)
    g.playerVelocity.set((state.position.x-before.x)/dt,0,(state.position.z-before.z)/dt)
    g.playerFacing=state.facing
    last=touchBall(ball,t,last,b.radius,dt,squad)
    if(wonAt===null && g.strikeKind==='tackle') wonAt=t
    // Possession is only promised while opponents are stunned. After that it is a fair challenge.
    if(wonAt!==null && t<wonAt+slide.stun) kept=g.controllingBall
    const v=ball.linvel()
    squad.update(ball,bounds,dt)
    const after=ball.linvel()
    if(wonAt!==null && Math.hypot(after.x-v.x,after.z-v.z)>1) blueAt??=t
    steps+=dt*60
    while(steps>=1-1e-9){world.step();steps--}
  }
  world.free()
  return {wonAt,upAt,blueAt,kept}
}
// Tackles are checked against an average dribble, not a lucky swerve.
const realRandom=Math.random
Math.random=()=>0.5
for(const fps of [30,60,120]) for(const size of [1,5]){
  const ahead={facing:Math.PI/2,ball:[0,0],fps,size}
  // Head-on, from the side, and chasing an opponent who is running away.
  for(const from of [{start:[-0.7,0]},{start:[-1,0]},{start:[-1.4,0]},{start:[-2.4,0]},{start:[-3.2,0]},{start:[-1,-2.2],facing:0},
      {start:[1.4,0.5],facing:-Math.PI/2},{start:[2,0.5],facing:-Math.PI/2}]){
    let announced=0
    const off=(await import('./src/game/core/GameEvents.ts')).onGameEvent(event=>{ announced+=event.kind==='tackle' })
    const won=tackle({...ahead,...from})
    off()
    assert.equal(announced,1,'A won tackle is announced once')
    assert.ok(won.wonAt!==null && won.wonAt<=slide.winUntil,`tackle win time ${won.wonAt} fps ${fps} size ${size} ${JSON.stringify(from)}`)
    assert.ok(won.upAt<slide.followThrough+0.05,`tackle recovery ${won.upAt} won at ${won.wonAt} fps ${fps} size ${size} ${JSON.stringify(from)}`)
    assert.ok(won.kept,'Tackler lost the ball after winning it')
    assert.ok(won.blueAt===null || won.blueAt>=won.wonAt+slide.stun-0.05,'Opponent won it straight back')
  }
  // Out of range, facing away, or too high: no ball, and the full time on the ground.
  for(const miss of [{start:[-7,0]},{start:[3,0.5],facing:-Math.PI/2},{start:[-1.4,0],facing:-Math.PI/2},{start:[-1.4,0],height:2.6}]){
    const missed=tackle({...ahead,...miss})
    assert.equal(missed.wonAt,null)
    assert.ok(missed.upAt>=ACTION_DURATION.tackle)
  }
}
Math.random=realRandom
console.log('Tackle checks passed')

// Events: one per thing that happened, none for commands the match refused.
const {onGameEvent}=await import('./src/game/core/GameEvents.ts')
{
  const heard=[]
  const stop=onGameEvent(event=>heard.push(event.kind+(event.team??'')))
  const expectEvents=(...kinds)=>assert.deepEqual(heard.splice(0),kinds)
  setMode(0)
  setMode(1)
  expectEvents()
  beginRestart({kind:'kickoff',team:1,x:0,z:0})
  expectEvents('whistle')
  score('goal')
  expectEvents()
  resumePlay()
  score('away')
  score('away')
  expectEvents('goal-1')
  beginRestart({kind:'corner',team:1,x:0,z:0})
  expectEvents()
  resetPlay()
  beginRestart({kind:'keeper',team:1,x:0,z:0})
  expectEvents()
  resumePlay()
  tick(1000)
  tick(1000)
  expectEvents('fullTime')
  stop()
  resetPlay()
  score('goal')
  expectEvents()
}
console.log('Game event checks passed')

// The last ten seconds tick once each, and only while the clock runs.
{
  const {startCup}=await import('./src/game/systems/Match.ts')
  const heard=[]
  const stop=onGameEvent(event=>{ if(event.kind==='tick') heard.push(event.left) })
  const run=seconds=>{ for(let t=0;t<seconds;t+=0.25) tick(0.25) }
  const countdown=[10,9,8,7,6,5,4,3,2,1]
  setMode(0)
  setMode(3)
  tick(168)
  assert.equal(match.getState().clock,12)
  run(4.5)
  togglePause(); run(5); togglePause()
  beginRestart(throwIn); run(3); resumePlay()
  assert.deepEqual(heard,[10,9,8])
  run(10)
  assert.equal(phase(),'fullTime')
  assert.deepEqual(heard.splice(0),countdown)
  resetPlay()
  tick(168); run(12)
  assert.deepEqual(heard.splice(0),countdown,'A rematch ticks again')
  // A cup golden goal holds the clock at 0, in silence.
  startCup()
  tick(179.5)
  assert.deepEqual(heard.splice(0),[1])
  run(5)
  assert.deepEqual([phase(),match.getState().clock,heard],['playing',0,[]])
  stop()
  setMode(0)
}
console.log('Last ten seconds checks passed')

// Difficulty: survives new matches, and only changes blue.
const {setDifficulty}=await import('./src/game/systems/Match.ts')
const {DIFFICULTY_CONFIG}=await import('./src/game/core/GameConfig.ts')
const {clearance}=await import('./src/game/systems/Squad.ts')
{
  setMode(0)
  setMode(5)
  assert.equal(match.getState().difficulty,'normal')
  score('goal')
  setDifficulty('hard')
  assert.equal(match.getState().goals,1)
  assert.equal(phase(),'result')
  setMode(4)
  resetPlay()
  assert.equal(match.getState().difficulty,'hard')

  // How far the nearest bot of each side runs towards a loose ball in half a second.
  const run=(difficulty,side)=>{
    setDifficulty(difficulty)
    const squad=new Squad(5)
    squad.active=true
    const bot=squad.players.find(p=>p.side===side && p.number===7)
    // Keep everyone else away, so this bot is the one chasing.
    for(const other of squad.players) Object.assign(other,{x:other.side*13,z:8,cooldown:9})
    Object.assign(bot,{x:0,z:-6,cooldown:0})
    const world=new R.World({x:0,y:0,z:0})
    const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,b.radius,0))
    Object.assign(g,{controllingBall:false,strikeKind:null})
    g.playerPosition.set(-12,0,8)
    for(let t=0;t<0.5;t+=1/60) squad.update(ball,bounds,1/60)
    world.free()
    return bot.z+6
  }
  assert.ok(run('easy',-1)<run('normal',-1) && run('normal',-1)<run('hard',-1))
  assert.equal(run('easy',1),run('hard',1))

  // A better keeper covers more of the same wide shot.
  const reach=skill=>{
    const keeper=new KeeperMotion()
    const ball={ballPosition:{x:bounds.halfLength-7.6,y:0.4,z:0},ballVelocity:{x:16,y:0,z:4}}
    for(let i=0;i<30;i++){
      keeper.update(ball,bounds.halfLength-1,p.goalWidth,1/60,false,skill)
      ball.ballPosition.x+=16/60
      ball.ballPosition.z+=4/60
    }
    return keeper.z
  }
  assert.ok(reach(DIFFICULTY_CONFIG.easy.keeper)<reach(1) && reach(1)<reach(DIFFICULTY_CONFIG.hard.keeper))

  const from={x:0,z:0}, to={x:10,z:0}
  assert.equal(clearance(from,to,[{x:5,z:2}]),2)
  assert.equal(clearance(from,to,[{x:-3,z:4}]),5)
  assert.equal(clearance(from,to,[{x:5,z:2},{x:9,z:-1}]),1)
  setDifficulty('normal')
}

// Blue varies its shots, presses in pairs only on hard, and its keeper never throws to a teammate inside the area.
{
  const still=(size,difficulty,place,then)=>{
    setMode(0)
    setMode(size)
    setDifficulty(difficulty)
    const squad=new Squad(size), world=new R.World({x:0,y:0,z:0})
    const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(place.x,b.radius,place.z))
    Object.assign(g,{controllingBall:false,strikeKind:null})
    squad.active=true
    const out=then(squad,ball)
    world.free()
    return out
  }
  for(const level of ['easy','normal','hard']){
    const sides=new Set()
    for(let i=0;i<60;i++) sides.add(still(5,level,{x:-bounds.halfLength+5.1,z:0},(squad,ball)=>{
      g.playerPosition.set(12,0,8)
      Object.assign(squad.players.find(p=>p.side<0),{x:-bounds.halfLength+5.4,z:0})
      squad.update(ball,bounds,1/60)
      return Math.sign(ball.linvel().z)
    }))
    assert.ok(sides.has(1) && sides.has(-1),`Blue always shoots at the same corner on ${level}`)
  }
  const closing=level=>still(5,level,{x:-2,z:0},(squad,ball)=>{
    g.playerPosition.set(-2.7,0,0)
    g.controllingBall=true
    squad.lastTeam=1
    const blue=squad.players.filter(p=>p.side<0)
    const gap=p=>Math.hypot(p.x+2,p.z)
    const before=new Map(blue.map(p=>[p,gap(p)]))
    for(let i=0;i<20;i++) squad.update(ball,bounds,1/60)
    return blue.filter(p=>before.get(p)-gap(p)>1).length
  })
  // Khó in 5v5 now sends one presser, so the pair press is checked without that size's changes.
  const {SIZE_CONFIG}=await import('./src/game/core/GameConfig.ts')
  assert.equal(closing('hard'),closing('normal'))
  const five=SIZE_CONFIG[5]
  delete SIZE_CONFIG[5]
  assert.ok(closing('hard')>closing('normal'))
  SIZE_CONFIG[5]=five
  const thrown=still(2,'hard',{x:0,z:0},squad=>{
    Object.assign(squad.players[0],{x:bounds.halfLength-1.1,z:7})
    g.playerPosition.set(0,0,0)
    return squad.awayRestartAngle({kind:'clearance',team:-1,x:bounds.halfLength-1.9,z:0})
  })
  assert.ok(Math.sin(thrown)<-0.9,'The blue keeper threw to a teammate inside the area')
  setDifficulty('normal')
}
console.log('Difficulty checks passed')

// Switching: control moves to the nearest teammate, and the old player stays where they were.
for(const size of [1,5]){
  setMode(0)
  setMode(size)
  const squad=new Squad(size)
  g.playerPosition.set(-3,0,1)
  const nine=squad.players.find(p=>p.side>0 && p.number===9)
  const spot=nine && {x:nine.x,z:nine.z}
  // A receiving teammate's live playback/motion is captured into the handoff so the human can continue it.
  if (nine) {
    Object.assign(nine.playbackRef.current, { clip: 'run', time: 0.3, duration: 0.58, timeScale: 1, loop: true })
    Object.assign(nine.motion, { speed: 6.2, localRight: 0, localForward: 1, acceleration: 0, turnRate: 0 })
  }
  squad.switchPlayer({x:-3,z:6})
  if(size===1){
    const next=squad.takeHandoff()
    assert.equal(next,null)
    assert.equal(match.getState().number,10)
    continue
  }
  // The swap pairs the outgoing bot with the human handoff: its gameplay position moves now, but its
  // rendered spot/rotation stay held until the player step consumes the handoff, so both avatars
  // change rendered positions in the same frame (no missing receiver / overlapping avatars frame).
  assert.equal(nine.snapPending, true, 'swapped-out bot holds its rendered spot until the handoff is consumed')
  assert.deepEqual({x:nine.x,z:nine.z},{x:-3,z:1}, 'swapped-out bot gameplay position already at the old human spot')
  const next=squad.takeHandoff()
  assert.equal(nine.snapPending, false, 'consuming the handoff releases the outgoing bot in the same frame as the human move')
  assert.equal(match.getState().number,9)
  assert.deepEqual({x:next.x,z:next.z},spot)
  assert.equal(nine.number,10)
  assert.deepEqual({x:nine.x,z:nine.z},{x:-3,z:1})
  assert.ok(next.playback && next.playback.clip === 'run' && next.playback.time === 0.3 && next.playback.duration === 0.58, 'handoff carries the receiver playback snapshot')
  assert.ok(next.motion && next.motion.speed === 6.2 && next.motion.localForward === 1, 'handoff carries the receiver motion sample')
  assert.ok(next.playback !== nine.playback && next.motion !== nine.motion, 'handoff snapshots are copies')
  assert.equal(nine.snap, true, 'the swapped-out body snaps to the old human spot instead of sliding')
  g.playerPosition.set(next.x,0,next.z)
  squad.switchPlayer({x:-9,z:0})
  assert.equal(match.getState().number,4)
  assert.deepEqual(squad.players.filter(p=>p.side>0).map(p=>p.number).sort(),[10,7,9])
}
console.log('Player switching checks passed')

// Near-ball switching assist: auto-switch to the best red teammate with hysteresis, dwell, cooldown and guards.
{
  const { SWITCH_ASSIST_CONFIG: assist } = await import('./src/game/core/GameConfig.ts')
  const fresh = (size = 5) => {
    setMode(0); setMode(size); resumePlay()
    return new Squad(size)
  }
  const place = (squad, spots) => {
    for (const [num, x, z] of spots) {
      const p = squad.players.find(q => q.side > 0 && q.number === num)
      if (p) Object.assign(p, { x, z, cooldown: 0 })
    }
  }
  const humanAt = (x, z) => { g.playerPosition.set(x, 0.66, z); g.playerVelocity.set(0, 0, 0) }
  const ballAt = (x, z) => { g.ballPosition.set(x, b.radius, z); g.ballVelocity.set(0, 0, 0) }
  const scenario = (opts = {}) => {
    const squad = fresh()
    place(squad, [[4, -12, 8], [7, -12, -8], [9, 4.5, 0]])
    humanAt(-10, 0); ballAt(5, 0)
    Object.assign(g, { controllingBall: false, strikeKind: null, ...opts })
    return squad
  }

  // Basic loose ball near a teammate: dwell, then switch to the teammate nearest the ball.
  {
    const squad = scenario()
    assert.equal(match.getState().number, 10)
    assert.equal(squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, assist.dwell / 2), undefined,
      'Assist does not fire before its dwell time')
    assert.equal(squad.switchAssistTargetNumber, 9, 'Assist tracks the nearest red teammate')
    assert.equal(match.getState().number, 10)
    const switched = squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, assist.dwell)
    assert.equal(switched, 9, 'Assist switches to the red teammate nearest a nearby loose ball')
    assert.equal(match.getState().number, 9)
    assert.equal(squad.assistSwitchCount, 1)
    assert.equal(squad.switchAssistTargetNumber, 0, 'Dwell target clears after the switch')
    const next = squad.takeHandoff()
    assert.ok(next && Math.abs(next.x - 4.5) < 1e-9 && Math.abs(next.z) < 1e-9, 'Human takes over at the teammate spot')
    const old = squad.players.find(p => p.side > 0 && p.number === 10)
    assert.ok(old && old.x === -10 && old.z === 0, 'Old human becomes the teammate at the old spot')
  }

  // Hysteresis: a teammate not clearly closer than the human does not take over.
  {
    const squad = fresh()
    place(squad, [[4, -12, 8], [7, -12, -8], [9, 3.3, 0]])
    humanAt(0, 0); ballAt(2, 0)
    Object.assign(g, { controllingBall: false, strikeKind: null })
    for (let i = 0; i < 30; i++) squad.updateSwitchAssist({ x: 2, z: 0 }, { x: 0, z: 0 }, 0.05)
    assert.equal(match.getState().number, 10, 'A teammate not clearly closer than the human does not take over')
    assert.equal(squad.assistSwitchCount, 0)
    place(squad, [[9, 2.8, 0]])
    for (let i = 0; i < 10; i++) squad.updateSwitchAssist({ x: 2.6, z: 0 }, { x: 0, z: 0 }, 0.05)
    assert.equal(match.getState().number, 9, 'Assist fires when the teammate is clearly closer than the human')
    assert.equal(squad.assistSwitchCount, 1)
  }

  // Cooldown protects a recent manual switch; afterwards the clearly better teammate takes over.
  {
    const squad = fresh()
    place(squad, [[4, -12, 8], [7, -12, -8], [9, 4, 0]])
    humanAt(-10, 0); ballAt(4.5, 0)
    Object.assign(g, { controllingBall: false, strikeKind: null })
    const manual = squad.switchPlayer({ x: 4.5, z: 0 })
    assert.equal(manual, 9, 'Manual switch picks the nearest-to-ball teammate')
    assert.equal(match.getState().number, 9)
    assert.equal(squad.switchCooldown, assist.cooldown, 'Manual switch starts the assist cooldown')
    squad.takeHandoff()
    place(squad, [[10, -9.5, 0]]) // the old human is now AI #10 at its old spot
    humanAt(4, 0)
    for (let i = 0; i < Math.floor((assist.cooldown - 0.1) / 0.05); i++) {
      squad.updateSwitchAssist({ x: -9.5, z: 0 }, { x: 4, z: 0 }, 0.05)
    }
    assert.equal(match.getState().number, 9, 'Assist cooldown protects a recent manual switch')
    assert.equal(squad.assistSwitchCount, 0)
    for (let i = 0; i < Math.ceil((assist.cooldown + assist.dwell) / 0.05) + 2; i++) {
      squad.updateSwitchAssist({ x: -9.5, z: 0 }, { x: 4, z: 0 }, 0.05)
    }
    assert.equal(match.getState().number, 10, 'Assist resumes after its cooldown')
    assert.equal(squad.assistSwitchCount, 1)
  }

  // Dwell resets when the nearest candidate changes, so a flickering ball never switches control.
  {
    const squad = fresh()
    place(squad, [[4, -12, 8], [7, 3.2, 0], [9, 3.6, 0]])
    humanAt(-2, 0); ballAt(4, 0)
    Object.assign(g, { controllingBall: false, strikeKind: null })
    for (let i = 0; i < 40; i++) {
      place(squad, [[7, i % 2 ? 3.2 : 3.6, 0], [9, i % 2 ? 3.6 : 3.2, 0]])
      assert.equal(squad.updateSwitchAssist({ x: 4, z: 0 }, { x: -2, z: 0 }, 0.05), undefined,
        'Flickering candidates never switch')
    }
    assert.equal(match.getState().number, 10)
    const lingering = squad.switchAssistTargetNumber
    assert.equal(lingering, 9, 'The last flickering candidate is #9 but did not settle')
    place(squad, [[7, 3.2, 0], [9, 8, 0]])
    for (let i = 0; i < 5; i++) squad.updateSwitchAssist({ x: 4, z: 0 }, { x: -2, z: 0 }, 0.05)
    assert.equal(match.getState().number, 7, 'A stable nearest teammate switches after the dwell')
  }

  // Guard: never while the human controls the ball; clears any candidate.
  {
    const squad = scenario({ controllingBall: true })
    for (let i = 0; i < 20; i++) squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, 0.05)
    assert.equal(match.getState().number, 10, 'Assist never fires while the human controls the ball')
    assert.equal(squad.assistSwitchCount, 0)
    assert.equal(squad.switchAssistTargetNumber, 0, 'Ineligible assist clears its candidate')
  }

  // Guard: the caller can veto during actions/charges (canSwitch), and dwell does not carry over.
  {
    const squad = scenario()
    for (let i = 0; i < 10; i++) squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, 0.05, false)
    assert.equal(match.getState().number, 10, 'Assist respects the canSwitch guard')
    assert.equal(squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, assist.dwell / 2, true), undefined,
      'Dwell starts fresh after an ineligible frame')
    assert.equal(squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, assist.dwell, true), 9)
  }

  // Guards: restarts, goal result, full time, pause; resumes after pause.
  {
    let squad = scenario()
    beginRestart({ kind: 'kickoff', team: 1, x: 0, z: 0 })
    for (let i = 0; i < 30; i++) squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, 0.05)
    assert.equal(match.getState().number, 10, 'Assist never fires during a restart')
    assert.equal(squad.assistSwitchCount, 0)

    squad = scenario()
    score('goal')
    assert.equal(phase(), 'result')
    for (let i = 0; i < 30; i++) squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, 0.05)
    assert.equal(match.getState().number, 10, 'Assist never fires during a goal celebration')

    squad = scenario()
    tick(200)
    assert.equal(phase(), 'fullTime')
    for (let i = 0; i < 30; i++) squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, 0.05)
    assert.equal(match.getState().number, 10, 'Assist never fires at full time')

    squad = scenario()
    togglePause()
    assert.equal(match.getState().paused, true)
    for (let i = 0; i < 30; i++) squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, 0.05)
    assert.equal(match.getState().number, 10, 'Assist never fires while paused')
    togglePause()
    for (let i = 0; i < 10; i++) squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, 0.05)
    assert.equal(match.getState().number, 9, 'Assist resumes normally after pause')
  }

  // Guards: keeper-hold restart and the restart holding step keep their rules.
  {
    const squad = scenario()
    beginRestart({ kind: 'keeper', team: 1, x: -bounds.halfLength + 1.85, z: 0 })
    ballAt(-bounds.halfLength + 1.85, 0)
    for (let i = 0; i < 30; i++) squad.updateSwitchAssist(g.ballPosition, { x: -10, z: 0 }, 0.05)
    assert.equal(match.getState().number, 10, 'Assist leaves red keeper-hold restarts untouched')
    assert.equal(squad.assistSwitchCount, 0)
  }
  {
    const squad = scenario()
    squad.releaseDelay = 0.24
    for (let i = 0; i < 10; i++) squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, 0.05)
    assert.equal(match.getState().number, 10, 'Assist waits out a restart holding step')
    squad.releaseDelay = 0
    for (let i = 0; i < 5; i++) squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, 0.05)
    assert.equal(match.getState().number, 9)
  }

  // Guard: an active Q called run is never overruled; switching works again after it ends.
  {
    const squad = scenario({ controllingBall: true })
    const called = squad.callRunner({ x: 5, z: 0 }, bounds)
    assert.ok(called && squad.callTime > 0, 'Q called run is active')
    Object.assign(g, { controllingBall: false })
    for (let i = 0; i < 20; i++) squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, 0.05)
    assert.equal(match.getState().number, 10, 'Assist does not overrule an active Q called run')
    assert.equal(squad.assistSwitchCount, 0)
    assert.ok(squad.callTime > 0 && squad.calledRunner, 'The called run stays active')
    squad.clearCall()
    for (let i = 0; i < 5; i++) squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, 0.05)
    assert.equal(match.getState().number, 9, 'Assist works again after the called run ends')
  }

  // Guard: a pending handoff waits before the assist can move control again.
  {
    const squad = scenario()
    squad.switchPlayer({ x: 5, z: 0 })
    squad.switchCooldown = 0
    place(squad, [[10, -9.5, 0]])
    for (let i = 0; i < 20; i++) squad.updateSwitchAssist({ x: -9.5, z: 0 }, { x: 4.5, z: 0 }, 0.05)
    assert.equal(squad.assistSwitchCount, 0, 'Assist waits while a human handoff is pending')
    squad.takeHandoff()
    for (let i = 0; i < 5; i++) squad.updateSwitchAssist({ x: -9.5, z: 0 }, { x: 4.5, z: 0 }, 0.05)
    assert.equal(squad.assistSwitchCount, 1, 'Assist can switch once the handoff is taken')
  }

  // 1v1/2v2: only one outfield player per side, so the assist is a no-op.
  for (const size of [1, 2]) {
    const squad = fresh(size)
    humanAt(-2, 0); ballAt(0, 0)
    Object.assign(g, { controllingBall: false, strikeKind: null })
    for (let i = 0; i < 20; i++) squad.updateSwitchAssist({ x: 0, z: 0 }, { x: -2, z: 0 }, 0.05)
    assert.equal(match.getState().number, 10, `${size}v${size} has no teammate to switch to`)
    assert.equal(squad.assistSwitchCount, 0)
    assert.equal(squad.nearestMate({ x: 0, z: 0 }), undefined)
  }

  // Manual switching near the ball picks the best teammate: pass receiver over slightly nearer mate.
  {
    const squad = fresh()
    place(squad, [[4, -12, 8], [7, 0.6, 0], [9, 1.8, 0]])
    humanAt(-10, 0); ballAt(0, 0)
    Object.assign(g, { controllingBall: false, strikeKind: null })
    assert.equal(squad.nearestMate({ x: 0, z: 0 }).number, 7, 'Nearest-to-ball teammate is selected with no pass in flight')
    const nine = squad.players.find(p => p.side > 0 && p.number === 9)
    squad.receiver = nine
    squad.receiveTime = 1.2
    assert.equal(squad.nearestMate({ x: 0, z: 0 }), nine, 'Pass receiver is preferred for interception')
    const picked = squad.switchPlayer({ x: 0, z: 0 })
    assert.equal(picked, 9, 'Manual switch takes the pass receiver')
    assert.equal(match.getState().number, 9)
    assert.equal(nine.number, 10, 'The receiver becomes the old human shirt number as AI')
    assert.equal(squad.assistSwitchCount, 0, 'Manual switching does not count as an assist switch')
  }

  // Opponent on the ball beside the human vs beside a teammate: stay on the human, switch to the presser.
  {
    const squad = fresh()
    place(squad, [[4, -12, 8], [7, -12, -8], [9, 0.8, 0]])
    humanAt(0.4, 0); ballAt(0, 0)
    Object.assign(g, { controllingBall: false, strikeKind: null })
    for (let i = 0; i < 20; i++) squad.updateSwitchAssist({ x: 0, z: 0 }, { x: 0.4, z: 0 }, 0.05)
    assert.equal(match.getState().number, 10, 'Assist stays on the human marking the ball')
    humanAt(-8, 0)
    for (let i = 0; i < 5; i++) squad.updateSwitchAssist({ x: 0, z: 0 }, { x: -8, z: 0 }, 0.05)
    assert.equal(match.getState().number, 9, 'Assist switches to the mate on a loose or contested ball')
  }

  // Radius boundary: exactly `radius` is eligible; anything past it is not, even with the human far away.
  {
    const squad = fresh()
    place(squad, [[4, -12, 8], [7, -12, -8], [9, assist.radius, 0]])
    humanAt(-10, 0); ballAt(0, 0)
    Object.assign(g, { controllingBall: false, strikeKind: null })
    let switched
    for (let i = 0; i < 10 && switched === undefined; i++) switched = squad.updateSwitchAssist({ x: 0, z: 0 }, { x: -10, z: 0 }, 0.05)
    assert.equal(switched, 9, 'A teammate exactly at the assist radius is eligible')
    assert.equal(match.getState().number, 9)
    assert.equal(squad.assistSwitchCount, 1)
  }
  {
    const squad = fresh()
    place(squad, [[4, -12, 8], [7, -12, -8], [9, assist.radius + 0.01, 0]])
    humanAt(-10, 0); ballAt(0, 0)
    Object.assign(g, { controllingBall: false, strikeKind: null })
    for (let i = 0; i < 30; i++) squad.updateSwitchAssist({ x: 0, z: 0 }, { x: -10, z: 0 }, 0.05)
    assert.equal(match.getState().number, 10, 'A teammate just outside the assist radius is never eligible')
    assert.equal(squad.assistSwitchCount, 0)
    assert.equal(squad.switchAssistTargetNumber, 0)
  }

  // Receiver bonus only ranks eligible candidates in the assist: an out-of-radius receiver
  // cannot mask a nearer mate inside the radius (manual nearestMate keeps its approved bonus).
  {
    const squad = fresh()
    place(squad, [[4, -12, 8], [7, assist.radius - 0.1, 0], [9, assist.radius + 1, 0]])
    humanAt(-15, 0); ballAt(0, 0)
    Object.assign(g, { controllingBall: false, strikeKind: null })
    const seven = squad.players.find(p => p.side > 0 && p.number === 7)
    const nine = squad.players.find(p => p.side > 0 && p.number === 9)
    squad.receiver = nine
    squad.receiveTime = 1.2
    assert.equal(squad.nearestMate({ x: 0, z: 0 }), nine, 'Manual nearestMate still prefers the receiver bonus')
    const switched = squad.updateSwitchAssist({ x: 0, z: 0 }, { x: -15, z: 0 }, assist.dwell)
    assert.equal(switched, 7, 'Assist ranks only mates inside the radius before applying the receiver bonus')
    assert.equal(seven.number, 10)
    assert.equal(squad.switchAssistTargetNumber, 0)
  }

  // Receiver bonus expires with receiveTime: once the pass window closes the nearest mate wins.
  {
    const squad = fresh()
    place(squad, [[4, -12, 8], [7, 0.5, 0], [9, 1.8, 0]])
    humanAt(-10, 0); ballAt(0, 0)
    Object.assign(g, { controllingBall: false, strikeKind: null })
    const nine = squad.players.find(p => p.side > 0 && p.number === 9)
    squad.receiver = nine
    squad.receiveTime = 0.05
    assert.equal(squad.nearestMate({ x: 0, z: 0 }), nine, 'Active pass receiver is preferred')
    const world = new R.World({ x: 0, y: 0, z: 0 })
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, b.radius, 0))
    for (const p of squad.players) p.cooldown = 9
    squad.active = true
    squad.update(body, bounds, 0.1)
    world.free()
    assert.ok(squad.receiveTime <= 0 && squad.receiver === undefined, 'Receiver expires after receiveTime')
    assert.equal(squad.nearestMate({ x: 0, z: 0 }).number, 7, 'Expired receiver bonus no longer applies')
  }

  // Cooldown ticks in open-play time only: not while paused or during restarts, even when ineligible.
  {
    const squad = scenario()
    squad.switchCooldown = 0.3
    togglePause()
    for (let i = 0; i < 10; i++) squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, 0.05)
    assert.equal(squad.switchCooldown, 0.3, 'Paused frames do not tick the assist cooldown')
    togglePause()
    beginRestart({ kind: 'kickoff', team: 1, x: 0, z: 0 })
    for (let i = 0; i < 10; i++) squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, 0.05)
    assert.equal(squad.switchCooldown, 0.3, 'Dead-ball restart frames do not tick the assist cooldown')
    resumePlay()
    Object.assign(g, { controllingBall: true })
    for (let i = 0; i < 4; i++) squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, 0.05)
    assert.ok(Math.abs(squad.switchCooldown - 0.1) < 1e-9, 'Ineligible open-play frames still tick the cooldown')
    Object.assign(g, { controllingBall: false })
    for (let i = 0; i < 2; i++) squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, 0.05)
    assert.ok(squad.switchCooldown < 1e-9, 'Open-play cooldown reaches zero')
  }

  // Rematch/reset path: resetPlay resets control to #10; squad.reset clears assist state; kickoff restart blocks it.
  {
    const squad = scenario()
    squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, assist.dwell / 2)
    assert.equal(squad.switchAssistTargetNumber, 9)
    tick(200)
    assert.equal(phase(), 'fullTime')
    resetPlay()
    assert.equal(phase(), 'playing', 'Rematch starts open play')
    assert.equal(match.getState().number, 10, 'Rematch resets the controlled red player to #10')
    squad.reset()
    assert.equal(squad.switchAssistTargetNumber, 0, 'Squad reset (rematch/resetBall) clears the assist candidate')
    assert.equal(squad.switchCooldown, 0, 'Squad reset clears the assist cooldown')
    assert.equal(squad.assistSwitchCount, 0, 'Squad reset clears the assist switch counter')
    beginRestart({ kind: 'kickoff', team: 1, x: 0, z: 0 })
    place(squad, [[4, -12, 8], [7, -12, -8], [9, 4.5, 0]])
    humanAt(-10, 0); ballAt(5, 0)
    Object.assign(g, { controllingBall: false, strikeKind: null })
    for (let i = 0; i < 20; i++) squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, 0.05)
    assert.equal(match.getState().number, 10, 'Rematch kickoff restart blocks the assist')
    resumePlay()
    for (let i = 0; i < 5; i++) squad.updateSwitchAssist({ x: 5, z: 0 }, { x: -10, z: 0 }, 0.05)
    assert.equal(match.getState().number, 9, 'Assist works in open play after a rematch kickoff')
  }

  const { readFileSync } = await import('node:fs')
  const chibi = readFileSync('src/game/entities/ChibiPlayer.tsx', 'utf8')
  assert.match(chibi, /squad\.updateSwitchAssist\([^)]*canSwitch/, 'ChibiPlayer runs the near-ball assist behind the canSwitch guard')
  assert.match(chibi, /gameRuntime\.switchAssistCount/, 'ChibiPlayer publishes switch-assist telemetry')
  const sim = readFileSync('match-sim.mjs', 'utf8')
  assert.match(sim, /squad\.updateSwitchAssist\(g\.ballPosition, g\.playerPosition, DT, canSwitch && !g\.controllingBall\)/,
    'match-sim mirrors the guarded near-ball assist call')
  assert.match(sim, /g\.switchAssistCount = squad\?\.assistSwitchCount \?\? 0/, 'match-sim mirrors assist telemetry')
  setMode(0); setMode(5); resumePlay()
  Object.assign(g, { controllingBall: false, strikeKind: null })
}
console.log('Near-ball switching assist checks passed')

// Pause: any phase resumes unchanged, a new match is never paused, and full time cannot be paused.
{
  setMode(0)
  setMode(5)
  tick(10)
  score('goal')
  const before=match.getState()
  togglePause()
  assert.deepEqual(match.getState(),{...before,paused:true})
  togglePause()
  assert.deepEqual(match.getState(),before)
  togglePause()
  setMode(4)
  assert.equal(match.getState().paused,false)
  tick(1000)
  assert.equal(phase(),'fullTime')
  togglePause()
  assert.equal(match.getState().paused,false)
}
console.log('Pause checks passed')

// Restarts lead somewhere: with an idle human, blue keeps its own kick-ins and corners at every size.
function idleRestart(size,restart,seconds){
  setMode(0)
  setMode(size)
  const squad=new Squad(size)
  const world=new R.World({x:0,y:-9.81,z:0})
  world.createCollider(R.ColliderDesc.cuboid(30,0.1,20).setTranslation(0,-0.1,0))
  const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(restart.x,b.radius,restart.z).setLinearDamping(b.linearDamping).setAngularDamping(b.angularDamping))
  world.createCollider(R.ColliderDesc.ball(b.radius).setMass(b.mass).setFriction(b.friction).setRestitution(b.restitution),ball)
  g.playerPosition.set(-12,0,8)
  g.controllingBall=false
  squad.startRestart(restart)
  squad.takeHandoff()
  g.playerPosition.set(-12,0,8)
  // Real restarts wait while BallStep runs moveForRestart before the blue taker plays.
  for(let t=0;t<0.6;t+=1/60) squad.moveForRestart(restart,bounds,1/60)
  squad.resume(ball,restart,squad.awayRestartAngle(restart),false)
  let touches=0, foul=null
  const touch=squad.recordTouch.bind(squad)
  squad.recordTouch=(...args)=>{touches++;touch(...args)}
  for(let t=0;t<seconds && !foul;t+=1/60){
    world.step()
    squad.update(ball,bounds,1/60)
    foul=squad.violation
  }
  world.free()
  return {touches,foul}
}
for(const size of [1,2,3,4,5]) for(const side of [-1,1]) for(const restart of [
    {kind:'line',team:-1,x:3,z:side*bounds.halfWidth},{kind:'corner',team:-1,x:-bounds.halfLength,z:side*bounds.halfWidth}]){
  const {touches,foul}=idleRestart(size,restart,2.5)
  assert.equal(foul,null,`Blue fouled itself from a ${restart.kind} in ${size}v${size}`)
  assert.ok(touches>0,`Nobody reached the ${restart.kind} in ${size}v${size}`)
}
// Pressing Q in the same frame must not stop blue from playing the ball at its feet.
for(const tapped of [false,true]){
  setMode(0)
  setMode(5)
  const squad=new Squad(5)
  const world=new R.World({x:0,y:0,z:0})
  const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,b.radius,0))
  Object.assign(squad.players.find(p=>p.side<0 && p.number===10),{x:0.6,z:0})
  Object.assign(g,{controllingBall:false,strikeKind:null})
  g.playerPosition.set(-12,0,8)
  squad.active=true
  if(tapped) squad.switchPlayer(ball.translation())
  squad.update(ball,bounds,1/60)
  assert.equal(squad.lastTeam,-1,'Q stopped blue from playing')
  world.free()
}
// A ball squeezed between two players must come loose by itself.
for(const at of [{x:12.4,z:-0.4},{x:2.6,z:-7.4}]){
  setMode(0)
  setMode(5)
  const squad=new Squad(5)
  const world=new R.World({x:0,y:-9.81,z:0})
  world.createCollider(R.ColliderDesc.cuboid(30,0.1,20).setTranslation(0,-0.1,0))
  for(const dx of [-0.4,0.4]) world.createCollider(R.ColliderDesc.capsule(0.35,0.32).setTranslation(at.x+dx,0.67,at.z))
  const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(at.x,0.8,at.z).setCcdEnabled(true))
  world.createCollider(R.ColliderDesc.ball(b.radius).setMass(b.mass).setFriction(b.friction).setRestitution(b.restitution),ball)
  Object.assign(g,{controllingBall:false,strikeKind:null})
  g.playerPosition.set(-12,0,8)
  squad.active=true
  let low=false
  for(let t=0;t<2.5;t+=1/60){
    // Physics and the squad alternate as in the game, but no bot may play the ball here.
    for(const p of squad.players) p.cooldown=1
    world.step()
    squad.update(ball,bounds,1/60)
    low||=ball.translation().y<0.45
  }
  assert.ok(low,'A wedged ball stayed out of reach')
  world.free()
}
console.log('Restart follow-up checks passed')

// Blue defending: under pressure it clears up the wing, never from 1v1, and one spare player covers the goal.
{
  const defend=(size,difficulty)=>{
    setMode(0)
    setMode(size)
    setDifficulty(difficulty)
    const squad=new Squad(size)
    const world=new R.World({x:0,y:0,z:0})
    const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(9,b.radius,1))
    const blue=squad.players.filter(p=>p.side<0)
    // Everyone else is behind the ball, so there is no pass forward.
    blue.forEach((p,i)=>Object.assign(p,i?{x:11,z:-6+i}:{x:9.6,z:1}))
    Object.assign(g,{controllingBall:false,strikeKind:null})
    g.playerPosition.set(8,0,1)
    squad.active=true
    squad.update(ball,bounds,1/60)
    const v=ball.linvel()
    world.free()
    return v
  }
  const cleared=defend(5,'normal')
  assert.ok(cleared.x<-5 && cleared.y>3 && cleared.z>0,'Pressured blue should clear up the near wing')
  assert.ok(defend(1,'normal').y<1)

  setDifficulty('normal')
  const squad=new Squad(5)
  const world=new R.World({x:0,y:0,z:0})
  const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(4,b.radius,2))
  g.playerPosition.set(3.4,0,2)
  squad.active=true
  for(let i=0;i<120;i++){
    g.controllingBall=true
    for(const p of squad.players) if(p.side<0 && p.number===10) Object.assign(p,{x:-2,z:-4,cooldown:1})
    squad.update(ball,bounds,1/60)
    ball.setTranslation({x:4,y:b.radius,z:2},true)
    ball.setLinvel({x:0,y:0,z:0},true)
  }
  const cover=squad.players.filter(p=>p.side<0 && p.x>4.5 && Math.abs(p.z-1.2)<1.2)
  assert.ok(cover.length>=1,'Nobody stands between the ball and the goal')
  world.free()
}
console.log('Blue defending checks passed')

// The marked teammate is the one who gets the pass, and looking does not change the squad.
for(const size of [1,2,3,4,5]) for(let turn=0;turn<8;turn++){
  const squad=new Squad(size)
  const ball={x:-2,z:1}, facing=turn*Math.PI/4
  const before=JSON.stringify(squad)
  const marked=squad.findPass(ball,facing)
  squad.nearestMate(ball)
  assert.equal(JSON.stringify(squad),before)
  assert.equal(Boolean(marked),size>=3)
  assert.equal(squad.passTarget(ball,facing),marked?Math.atan2(marked.x-ball.x,marked.z-ball.z):facing)
}
console.log('Pass marker checks passed')

// A stopped match says why.
{
  setMode(0)
  setMode(5)
  const touch=(restart,throwing,id,ball)=>{
    const squad=new Squad(5)
    Object.assign(squad,{untouched:restart,throwing,kicker:10})
    squad.recordTouch(id,ball,bounds)
    return squad.violation?.reason
  }
  assert.equal(touch({kind:'line',team:1,x:0,z:8},false,10,{x:0,z:5}),'twice')
  assert.equal(touch({kind:'line',team:1,x:0,z:8},false,7,{x:0,z:5}),undefined)
  assert.equal(touch({kind:'clearance',team:1,x:-bounds.halfLength+1.6,z:0},true,-10,{x:-bounds.halfLength+1.6,z:0}),'area')
  const l=bounds.halfLength
  const from={x:l-0.5,y:0.3,z:0}, to={x:l+0.5,y:0.3,z:0}
  assert.equal(judgeBall(from,to,p,b.radius,{untouched:{kind:'line',team:1,x:0,z:8},lastTeam:1}).reason,'direct')
  assert.equal(judgeBall({...from,z:5},{...to,z:5},p,b.radius,{untouched:null,lastTeam:1}).reason,undefined)
}
console.log('Whistle reason checks passed')

// Accidents cost little: R gives blue the kickoff, and leaving the window pauses a match.
{
  const { pauseMatch, matchUnderway }=await import('./src/game/systems/Match.ts')
  setMode(0)
  assert.equal(matchUnderway(),false)
  pauseMatch()
  assert.equal(match.getState().paused,false,'Practice should not pause')
  setMode(5)
  assert.equal(resetPlay().team,1,'Red opens a new match')
  assert.equal(matchUnderway(),false)
  resumePlay()
  tick(1)
  assert.equal(matchUnderway(),true)
  assert.equal(resetPlay().team,-1,'R in open play should not give red the ball')
  beginRestart({kind:'kickoff',team:1,x:0,z:0})
  assert.equal(resetPlay().team,1,'R at a kickoff keeps the same taker')
  score('away')
  assert.equal(resetPlay().team,1,'The side that conceded kicks off')
  pauseMatch()
  pauseMatch()
  assert.equal(match.getState().paused,true)
  togglePause()
  tick(500)
  assert.equal(matchUnderway(),false)
  pauseMatch()
  assert.equal(match.getState().paused,false,'Full time has nothing to pause')
  assert.equal(resetPlay().team,1,'Red opens a rematch')
}
console.log('Accident protection checks passed')

// Full time sums up the match, and a rematch counts from zero.
{
  const { recordStrike }=await import('./src/game/systems/Match.ts')
  setMode(0)
  setMode(5)
  resumePlay()
  recordStrike('kick',1)
  recordStrike('kick',1)
  recordStrike('kick',-1)
  recordStrike('pass',1)
  recordStrike('tackle',1)
  for(let i=0;i<60;i++) tick(1,-1)
  assert.equal(match.getState().summary,null)
  for(let i=0;i<120;i++) tick(1,1)
  assert.equal(match.getState().phase.kind,'fullTime')
  assert.deepEqual(match.getState().summary,{shots:{red:2,blue:1},possession:67,tackles:1})
  resetPlay()
  assert.equal(match.getState().summary,null)
  resumePlay()
  tick(500,-1)
  assert.deepEqual(match.getState().summary,{shots:{red:0,blue:0},possession:0,tackles:0})
}
// Full time names every goal, per team, and every new match starts empty.
{
  const { startCup, startChallenge }=await import('./src/game/systems/Match.ts')
  const { scorerText }=await import('./src/app/components/scorerText.ts')
  const names=()=>[scorerText(match.getState().scorers,1),scorerText(match.getState().scorers,-1)]
  const goal=(result,id)=>{ resetPlay(); resumePlay(); score(result,0,id) }
  assert.equal(scorerText([],1),'')
  setMode(0)
  score('goal',0,10)
  assert.deepEqual(match.getState().scorers,[],'Practice lists nothing')
  startChallenge()
  score('goal',1,10)
  assert.deepEqual(match.getState().scorers,[],'The challenge lists nothing')
  setMode(5)
  resumePlay()
  score('save')
  assert.deepEqual(match.getState().scorers,[],'A save is not a goal')
  for(const [result,id] of [['goal',10],['away',-9],['goal',10],['goal',7],['away',4]]) goal(result,id)
  assert.deepEqual(names(),['Tuấn ×2, Mạnh','Thắng, Hùng (phản lưới)'])
  resetPlay()
  resumePlay()
  tick(500)
  const full=match.getState()
  assert.equal(full.phase.kind,'fullTime')
  assert.deepEqual(names(),['Tuấn ×2, Mạnh','Thắng, Hùng (phản lưới)'])
  assert.equal(full.scorers.length,full.goals+full.away)
  resetPlay()
  assert.deepEqual(match.getState().scorers,[],'A rematch starts empty')
  goal('goal',9)
  setMode(3)
  assert.deepEqual(match.getState().scorers,[],'Another mode starts empty')
  startCup()
  resumePlay()
  tick(500)
  assert.equal(match.getState().phase.kind,'playing')
  score('goal',0,9)
  resetPlay()
  assert.equal(match.getState().phase.kind,'fullTime')
  assert.deepEqual(names(),['Khánh',''],'A golden goal is listed')
  resetPlay()
  assert.deepEqual(match.getState().scorers,[],'A new cup round starts empty')
  assert.deepEqual(match.getInitialState().scorers,[])
  setMode(0)
  setMode(5)
}
console.log('Match summary checks passed')

setMode(0)
setMode(5)
for (const side of [-1,1]) {
  const post = p.goalWidth / 2
  const inside = at(side*(line+b.radius+0.02),post)
  const before = at(side*(line-0.4),post)
  const teams = {untouched:null,lastTeam:side}
  assert.equal(judgeBall(before,inside,p,b.radius,teams),null)
  assert.equal(judgeBall(inside,before,p,b.radius,teams),null)
  assert.equal(judgeBall(inside,at(side*(line+0.5),post),p,b.radius,teams).kind,'clearance')
  assert.equal(judgeBall(before,at(side*(line+0.5),post),p,b.radius,{...teams,lastTeam:-side}).kind,'corner')
}
assert.ok(passSpeed(1)>passSpeed(0.5) && passSpeed(0.5)>passSpeed(0))
for (const kind of ['line','corner']) for (const team of [-1,1]) {
  const squad = new Squad(5)
  const restart = {kind,team,x:kind==='corner'?team*line:0,z:bounds.halfWidth}
  squad.startRestart(restart)
  const start = squad.players.map(p=>[p.x,p.z])
  for(let i=0;i<60;i++) squad.moveForRestart(restart,bounds,1/60)
  assert.ok(squad.players.some((p,i)=>p.side===team && Math.hypot(p.x-start[i][0],p.z-start[i][1])>0.5))
  for (const player of squad.players.filter(p=>p.side!==team)) {
    assert.ok(Math.hypot(player.x-restart.x,player.z-restart.z)>=5)
  }
}
const runners = new Squad(5)
const from = {x:-4,z:0}
const normal = runners.passTarget(from,Math.PI/2)
const through = runners.passTarget(from,Math.PI/2,true)
assert.ok(Math.sin(through)>Math.sin(normal))
for (const style of ['normal','low','curl']) {
  const world = new R.World({x:0,y:-9.81,z:0})
  world.createCollider(R.ColliderDesc.cuboid(30,0.1,20).setTranslation(0,-0.1,0))
  const ball = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(-2.75,b.radius,0).setLinearDamping(b.linearDamping))
  world.createCollider(R.ColliderDesc.ball(b.radius).setMass(b.mass),ball)
  aimAtGoal(ball.translation(),line,p.goalWidth,0)
  g.shotPower = 0.65
  g.shotStyle = style
  shootBall(ball)
  let peak = 0, bend = 0
  for(let i=0;i<90 && ball.translation().x<line;i++) {
    bendBall(ball,world.timestep)
    world.step()
    peak = Math.max(peak,ball.translation().y)
    bend = Math.max(bend,Math.abs(ball.translation().z))
  }
  assert.ok(style==='low' ? peak<0.3 : peak>0.8)
  assert.ok(style==='curl' ? bend>0.25 : bend<0.01)
  assert.ok(Math.abs(ball.translation().z)<0.4)
  world.free()
}
console.log('Post rebounds, through passes, restart runs and shot styles passed')

const {inputManager}=await import('./src/game/controls/InputManager.ts')
globalThis.window = new EventTarget()
const detach = inputManager.attach()
function keyEvent(type,code) {
  window.dispatchEvent(Object.assign(new Event(type),{code}))
}
keyEvent('keydown','KeyE')
assert.ok(inputManager.isSprinting())
keyEvent('keyup','KeyE')
keyEvent('keydown','KeyW')
assert.ok(inputManager.consume('KeyW'))
assert.deepEqual(inputManager.getMoveDirection(),{x:0,z:0})
keyEvent('keyup','KeyW')
keyEvent('keydown','KeyD')
keyEvent('keyup','KeyD')
assert.equal(inputManager.readCharge().style,'normal')
keyEvent('keydown','KeyD')
keyEvent('keyup','KeyD')
assert.deepEqual(inputManager.readCharge(),{key:'KeyD',released:true,style:'low'})
assert.equal(inputManager.readCharge().key,null)
keyEvent('keydown','KeyZ')
keyEvent('keydown','KeyD')
keyEvent('keyup','KeyD')
keyEvent('keyup','KeyZ')
assert.equal(inputManager.readCharge().style,'curl')
detach()
for (const kind of ['line','corner']) {
  const speeds=[]
  for(const power of [0.1,0.9]) {
    const squad = new Squad(5)
    const restart = {kind,team:1,x:kind==='corner'?line:0,z:bounds.halfWidth}
    const world=new R.World({x:0,y:-9.81,z:0})
    const ball=world.createRigidBody(R.RigidBodyDesc.dynamic())
    squad.startRestart(restart)
    g.passPower=power
    g.lofted=false
    squad.resume(ball,restart,Math.PI,false)
    speeds.push(Math.hypot(ball.linvel().x,ball.linvel().z))
    world.free()
  }
  assert.ok(speeds[1]>speeds[0]+4)
}
console.log('Keyboard and charged restart checks passed')

const {defendRestart}=await import('./src/game/systems/MovementSystem.ts')
const {chargeKick}=await import('./src/game/systems/KickControl.ts')
const {startChallenge,targets}=await import('./src/game/systems/Match.ts')
for (const fps of [20,60,120]) {
  const state = {position:{x:0,z:0},velocity:{x:0,z:0},facing:0}
  for(let i=0;i<fps/2;i++) updateMovement(state,{x:1,z:0},false,1/fps,13,8)
  assert.ok(Math.abs(state.facing-Math.PI/2)<0.05, 'Player must face the direction of travel')
  for(let i=0;i<fps/2;i++) updateMovement(state,{x:1,z:0},false,1/fps,13,8)
  assert.ok(Math.abs(state.facing-Math.PI/2)<0.01, 'Holding right must not cause drift')
}
for(const kind of ['kickoff','line','corner']) {
  const r = {kind,team:-1,x:kind==='corner'?-line:0,z:kind==='kickoff'?0:bounds.halfWidth}
  const squad = new Squad(5)
  g.playerPosition.set(-3.5,0,1.4)
  squad.startRestart(r)
  const {x,z,facing}=squad.takeHandoff() ?? {x:-3.5,z:1.4,facing:Math.PI/2}
  const state={position:{x,z},velocity:{x:0,z:0},facing}
  for(let i=0;i<60;i++) {
    defendRestart(state,{x:1,z:0},false,1/60,bounds,r,squad.players)
    assert.ok(Math.hypot(state.position.x-r.x,state.position.z-r.z)>=(kind==='kickoff'?3:5)-0.001)
    if(kind==='kickoff') assert.ok(state.position.x<0)
  }
  assert.ok(Math.hypot(state.position.x-x,state.position.z-z)>0.3)
}
const disconnect = inputManager.attach()
for (const key of ['KeyS','KeyA','KeyW']) {
  inputManager.setRestartControls(true)
  keyEvent('keydown',key)
  for(let i=0;i<36;i++) assert.equal(chargeKick(inputManager.readCharge(),true,true,1/60),null)
  assert.ok(match.getState().power>=50)
  keyEvent('keyup',key)
  assert.equal(chargeKick(inputManager.readCharge(),true,true,1/60),'pass')
  assert.equal(chargeKick(inputManager.readCharge(),true,true,1/60),null)
  assert.equal(match.getState().power,0)
}
disconnect()
startChallenge()
for(let i=0;i<targets.length;i++) {
  score(i===3?'save':i===4?'miss':'goal',i===2?0:targets[i]*1.4)
  resetPlay()
}
assert.equal(phase(),'fullTime')
assert.equal(match.getState().challenge.points,5)
resetPlay()
assert.equal(phase(),'playing')
assert.equal(match.getState().challenge.attempt,0)
console.log('Defensive movement, charged releases and five-shot challenge passed')

// Touch buttons and keys share one path.
{
  const stop=inputManager.attach()
  const read=()=>inputManager.readCharge()
  startChallenge()
  inputManager.hold('KeyD')
  assert.deepEqual(read(),{key:'KeyD',released:false,style:'normal'})
  inputManager.hold('KeyD')
  inputManager.release('KeyD')
  assert.deepEqual(read(),{key:'KeyD',released:true,style:'normal'})
  assert.equal(read().key,null,'One release is one shot')
  inputManager.release('KeyD')
  assert.equal(read().key,null,'A second finger lifting adds no shot')
  inputManager.hold('KeyD')
  inputManager.release('KeyD')
  assert.deepEqual(read(),{key:'KeyD',released:true,style:'normal'},'A double tap on glass is not a low shot')
  keyEvent('keydown','KeyD')
  keyEvent('keyup','KeyD')
  read()
  inputManager.hold('KeyD')
  assert.equal(read().style,'normal','A tap after a key press is not a low shot')
  inputManager.cancel('KeyD')
  chargeKick(read(),true,false,1/60)
  for (const drop of [()=>inputManager.cancel('KeyD'),()=>inputManager.clearQueue(),()=>inputManager.setRestartControls(false),
      ()=>window.dispatchEvent(new Event('blur')),()=>window.dispatchEvent(new Event('visibilitychange'))]) {
    inputManager.hold('KeyD')
    assert.equal(chargeKick(read(),true,false,0.3),null)
    assert.equal(match.getState().power,35)
    drop()
    assert.equal(chargeKick(read(),true,false,0.3),null)
    assert.equal(match.getState().power,0)
    inputManager.release('KeyD')
    assert.equal(chargeKick(read(),true,false,0.3),null,'A dropped charge must not shoot later')
    assert.equal(match.getState().struck,null)
    assert.equal(match.getState().challenge.attempt,0)
    inputManager.hold('KeyD')
    chargeKick(read(),true,false,0.1)
    assert.equal(match.getState().power,15,'The next hold starts from zero')
    inputManager.cancel('KeyD')
    chargeKick(read(),true,false,0.1)
  }
  // The second thumb can aim during a charge.
  inputManager.hold('KeyD')
  for (const aim of [-1,0,1]) {
    inputManager.setAim(aim)
    assert.equal(inputManager.shotDirection(),aim)
    inputManager.hold('Digit'+(aim+2))
    inputManager.release('Digit'+(aim+2))
    assert.equal(inputManager.shotDirection(),aim)
  }
  assert.equal(chargeKick(read(),true,false,0.5),null)
  inputManager.release('KeyD')
  assert.equal(chargeKick(read(),true,false,0.1),'kick')
  assert.equal(match.getState().power,0)
  assert.equal(match.getState().struck,65)
  score('goal',0)
  assert.equal(match.getState().struck,65,'The result can still explain the shot')
  resetPlay()
  assert.equal(match.getState().struck,null)
  setMode(5)
  inputManager.hold('KeyD')
  inputManager.release('KeyD')
  assert.equal(chargeKick(read(),true,false,0.5),'kick')
  assert.equal(match.getState().struck,null,'Only the challenge reports the power used')
  inputManager.setAim(0)
  stop()
  inputManager.hold('KeyD')
  assert.equal(read().key,'KeyD')
  window.dispatchEvent(new Event('visibilitychange'))
  assert.equal(read().key,'KeyD','A detached manager leaves no listener behind')
  inputManager.cancel('KeyD')
}

// A record is a higher score than before, not an equal one.
{
  const saved=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const items=new Map()
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>items.get(key)??null,setItem:(key,value)=>items.set(key,value)}})
  for (const [goals,record,best] of [[0,false,0],[3,true,6],[3,false,6],[2,false,6],[4,true,8]]) {
    startChallenge()
    assert.equal(match.getState().challenge.record,false)
    for(let i=0;i<targets.length;i++) {
      score(i<goals?'goal':'miss',targets[i]*1.4)
      if(i<targets.length-1) assert.equal(match.getState().challenge.record,false)
      resetPlay()
    }
    assert.equal(phase(),'fullTime')
    assert.equal(match.getState().challenge.record,record)
    assert.equal(match.getState().challenge.best,best)
  }
  if(saved) Object.defineProperty(globalThis,'localStorage',saved)
  else delete globalThis.localStorage
}

// The challenge fits the player, the ball and the goal mouth on every screen within 1.5 seconds.
{
  const {fitZoom}=await import('./src/game/camera/BroadcastMotion.ts')
  const {PerspectiveCamera,Vector3}=await import('three')
  const spawn=line-10.5
  g.strikeKind=null
  g.controllingBall=true
  g.ballVelocity.set(0,0,0)
  g.ballPosition.set(spawn+0.75,b.radius,0)
  g.playerPosition.set(spawn,0,0)
  g.keeperPosition.set(line-1,0,0)
  const motion=new BroadcastMotion()
  for(let i=0;i<90;i++) motion.update(g,1/60,true)
  assert.ok(Math.abs(motion.zoom-0.8)<0.005)
  for (const [w,h] of [[390,844],[375,667],[360,640],[375,553],[768,1024],[844,390],[667,375],[1440,900],[1920,1080]]) {
    const fit=fitZoom(w/h,camera.challengeHalfWidth)
    assert.equal(fit<0.8,w/h<0.9,`Only upright screens change their framing, not ${w}x${h}`)
    const view=new PerspectiveCamera(camera.fov,w/h,camera.near,camera.far)
    view.zoom=Math.min(motion.zoom,fit)
    view.position.set(motion.target.x,camera.position.y+motion.target.y-camera.target.y,camera.position.z+motion.target.z)
    view.lookAt(motion.target)
    view.updateProjectionMatrix()
    view.updateMatrixWorld()
    const points=[[spawn-0.56,0,0],[spawn+0.75-b.radius,b.radius,0]]
    for (const z of [-1,1]) for (const y of [0,p.goalHeight]) points.push([line,y,z*p.goalWidth/2])
    for (const point of points) {
      const at=new Vector3(...point).project(view)
      const margin=Math.min((1-Math.abs(at.x))*w/2,(1-Math.abs(at.y))*h/2)
      assert.ok(margin>=16,`${point} is ${margin.toFixed(1)} px from the edge at ${w}x${h}`)
    }
  }
}

// A phone never shrinks the drawn ball to a dot, and a desktop window draws it as before.
{
  const {fitZoom,ballScale}=await import('./src/game/camera/BroadcastMotion.ts')
  const {Vector3}=await import('three')
  // The near touchline is +z, the far one -z.
  const near=getFieldBounds(p).halfWidth-b.radius
  // Where the camera settles on a ball at z, and how the ball looks from there.
  const look=(w,h,z,challenge)=>{
    g.strikeKind=null
    g.controllingBall=true
    g.ballVelocity.set(0,0,0)
    g.ballPosition.set(challenge?line-9.75:0,b.radius,z)
    g.playerPosition.set(g.ballPosition.x-0.75,0,z)
    g.keeperPosition.set(line-1,0,0)
    g.defenderGap=Infinity
    const motion=new BroadcastMotion()
    for(let i=0;i<90;i++) motion.update(g,1/60,challenge)
    const zoom=Math.min(motion.zoom,fitZoom(w/h,challenge?camera.challengeHalfWidth:camera.matchHalfWidth))
    const eye=new Vector3(motion.target.x,camera.position.y+motion.target.y-camera.target.y,camera.position.z+motion.target.z)
    const distance=eye.distanceTo(g.ballPosition)
    const scale=ballScale(distance,zoom,h)
    return {scale,pixels:scale*b.radius*zoom*h/(Math.tan(camera.fov*Math.PI/360)*distance)}
  }
  for(const [w,h] of [[1440,900],[1280,800]]) {
    for(const z of [near,0,-near]) assert.equal(look(w,h,z,false).scale,1,`Match ${w}x${h} at z ${z}`)
    for(const z of [near,0]) assert.equal(look(w,h,z,true).scale,1,`Challenge ${w}x${h} at z ${z}`)
  }
  for(const [w,h] of [[844,390],[667,375],[390,844],[360,640]]) {
    for(const [z,challenge] of [[near,false],[0,false],[-near,false],[0,true]]) {
      const {scale,pixels}=look(w,h,z,challenge)
      assert.ok(pixels>=11,`${pixels.toFixed(2)} px at ${w}x${h}, z ${z}`)
      assert.ok(scale<=camera.maxBallScale)
    }
  }
  assert.equal(ballScale(2,1,390),1)
  assert.equal(ballScale(500,1,390),1.6)
}

const {percentile}=await import('./src/shared/utils/math.ts')
const frames=[50,16,17,100,16]
assert.equal(percentile(frames,0.5),17)
assert.equal(percentile(frames,0.95),100)
assert.equal(percentile([30,10],0.5),10)
assert.equal(percentile([33],0.95),33)
assert.deepEqual(frames,[50,16,17,100,16],'Measuring must not reorder the frames')
console.log('Touch input, record, framing and frame time checks passed')

// A perfect five goes on until the first shot that misses the marked corner.
{
  const {keeperSkill,targetFor,setDifficulty}=await import('./src/game/systems/Match.ts')
  const {CHALLENGE_CONFIG:bonus,DIFFICULTY_CONFIG:levels}=await import('./src/game/core/GameConfig.ts')
  const {inBonus,shotLabel,endText}=await import('./src/app/components/challengeText.ts')
  const {challengeUrl,readRival,shareText}=await import('./src/app/components/challengeLink.ts')
  const saved=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const items=new Map(), key='san-phui-five-shots'
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>items.get(key)??null,setItem:(key,value)=>items.set(key,value)}})
  const state=()=>match.getState().challenge
  const shoot=(result,side=1)=>{ score(result,targetFor(state().attempt)*side*1.4); const now=phase(); resetPlay(); return now }
  const perfect=count=>{ startChallenge(); for(let i=0;i<count;i++) shoot('goal') }
  for (const [end,side,points] of [['miss',1,14],['save',1,14],['goal',-1,15]]) {
    items.clear()
    perfect(4)
    assert.equal(shotLabel(state(),true),'Cú 5/5')
    assert.ok(!inBonus(state()))
    shoot('goal')
    assert.equal(phase(),'playing','A perfect five continues')
    assert.ok(inBonus(state()))
    assert.equal(shotLabel(state(),true),'Cú thêm 1')
    assert.equal(shotLabel(state(),false),'Cú 5/5')
    shoot('goal'); shoot('goal')
    assert.equal(items.get(key),'14','Leaving halfway keeps the record')
    assert.equal(phase(),'playing')
    shoot(end,side)
    assert.equal(phase(),'fullTime','The first bonus shot off target ends the run')
    assert.equal(state().points,points)
    assert.ok(state().record)
    assert.ok(!inBonus(state()))
    startChallenge()
    assert.equal(state().best,points,'A best score above 10 survives a reload')
  }
  // Four perfect shots and a wide one stop at five, as before.
  perfect(4)
  shoot('goal',-1)
  assert.equal(phase(),'fullTime')
  assert.equal(state().points,9)
  for (const [value,best] of [['1e999',0],['-3',0],['7.5',0],['abc',0],['',0],['1000',0],['999',999],['10',10]]) {
    items.set(key,value)
    startChallenge()
    assert.equal(state().best,best,`Saved best ${value}`)
  }
  assert.deepEqual([0,1,2,3,4,5,6,9,10].map(targetFor),[-1,1,1,-1,1,-1,1,1,-1])

  for (const level of ['easy','normal','hard']) {
    setMode(5)
    setDifficulty(level)
    assert.equal(keeperSkill(),levels[level].keeper)
    startChallenge()
    let last=0
    for(let i=0;i<20;i++) {
      const skill=keeperSkill()
      if(i<=5) assert.equal(skill,bonus.keeperStart,'The same keeper at every level')
      else assert.ok(skill>last || skill===bonus.keeperMax)
      last=skill
      shoot('goal')
    }
    assert.equal(last,bonus.keeperMax)
    assert.equal(match.getState().difficulty,level)
  }
  setMode(5)
  setDifficulty('normal')

  const site='https://san-phui.vercel.app/'
  assert.equal(challengeUrl(site,14),site+'?keo=14')
  assert.equal(shareText(14),'Tôi được 14 điểm ở Sân Phủi. Thua thì bao trà đá nhé!')
  for (const points of [0,9,14,999]) assert.equal(readRival(new URL(challengeUrl(site,points)).search),points)
  assert.equal(readRival('?fbclid=abc&keo=14'),14)
  for (const search of ['','?keo=','?keo=abc','?keo=-3','?keo=1.5','?keo=1e2','?keo=1000','?keo=+5','?keo=%205','?KEO=5']) assert.equal(readRival(search),null,search)
  const end=(points,rival,record=false)=>endText({attempt:5,points,best:9,hit:false,record},4,rival)
  assert.equal(end(8,null).title,'5 CÚ SÚT')
  assert.equal(end(8,null,true).title,'KỶ LỤC MỚI!')
  assert.equal(end(8,null).score,'8 / 10 điểm')
  assert.equal(end(15,null).score,'15 điểm')
  assert.equal(end(8,7).title,'THẮNG KÈO!')
  assert.equal(end(8,8).title,'HÒA KÈO!')
  assert.equal(end(0,0).title,'HÒA KÈO!','A rival score of 0 is still a rival')
  assert.equal(end(8,9).title,'THUA KÈO! Bao trà đá nhé.')
  if(saved) Object.defineProperty(globalThis,'localStorage',saved)
  else delete globalThis.localStorage

  // The strongest keeper lets the best power through on both sides, and stops a power that beat the first one.
  const shot=(power,aim,skill)=>{
    const rig=createKeeper(), motion=new KeeperMotion(), world=new R.World({x:0,y:-9.81,z:0})
    world.createCollider(R.ColliderDesc.cuboid(20,0.1,12).setTranslation(0,-0.1,0))
    const still=()=>world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(line-1,0.77,0))
    const body=still(), hands=rig.sides.map(still)
    world.createCollider(R.ColliderDesc.capsule(0.49,0.275),body)
    for (const hand of hands) world.createCollider(R.ColliderDesc.ball(0.125).setRestitution(0.48),hand)
    const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(line-9.75,b.radius,0).setLinearDamping(b.linearDamping).setAngularDamping(b.angularDamping).setCcdEnabled(true))
    world.createCollider(R.ColliderDesc.ball(b.radius).setMass(b.mass).setFriction(b.friction).setRestitution(b.restitution),ball)
    let goal=false
    for(let i=0;i<150 && !goal;i++) {
      if(i===20) {
        aimAtGoal(ball.translation(),line,p.goalWidth,aim)
        Object.assign(g,{shotPower:power,shotStyle:'normal'})
        shootBall(ball)
      }
      const before=ball.translation()
      g.ballPosition.copy(before)
      g.ballVelocity.copy(ball.linvel())
      motion.update(g,line-1,p.goalWidth,world.timestep,false,skill)
      rig.pose(motion,line-1)
      body.setNextKinematicTranslation(rig.center)
      body.setNextKinematicRotation(rig.root.quaternion)
      hands.forEach((hand,i)=>hand.setNextKinematicTranslation(rig.sides[i].hand))
      world.step()
      goal=crossesGoal(before,ball.translation(),p,b.radius) && ball.translation().z*aim>=0.9
    }
    world.free()
    return goal
  }
  for (const aim of [-1,1]) {
    for (const power of [0.78,0.8]) assert.ok(shot(power,aim,bonus.keeperMax),`${power} must beat the best keeper`)
    assert.ok(shot(0.6,aim,bonus.keeperStart))
    assert.ok(!shot(0.6,aim,bonus.keeperMax),'The run must get harder')
  }
}
console.log('Bonus run, keeper skill and challenge link checks passed')

// 1v1: small goals, and the shot goes where the player faces.
{
  const {pitchFor,DIFFICULTY_CONFIG}=await import('./src/game/core/GameConfig.ts')
  const {crossesGoal}=await import('./src/game/systems/Match.ts')
  for(const size of [0,2,3,4,5]) assert.equal(pitchFor(p,size),p,'Only 1v1 changes the goals')
  const small=pitchFor(p,1)
  assert.equal(p.goalWidth,4.4)
  assert.deepEqual([small.length,small.width],[p.length,p.width])
  const goal=(pitch,y,z,side=1)=>crossesGoal({x:side*(line-0.2),y,z},{x:side*(line+0.4),y,z},pitch,b.radius,side)
  for(const side of [1,-1]) {
    assert.ok(goal(small,b.radius,0.5,side))
    assert.ok(!goal(small,b.radius,0.8,side) && goal(p,b.radius,0.8,side),'Wide of a small goal')
    assert.ok(!goal(small,1.2,0,side) && goal(p,1.2,0,side),'Over a small goal')
  }
  for(const facing of [Math.PI/2,0.4,-2]) {
    aimAtGoal({x:3,z:4},line,small.goalWidth,1,facing)
    assert.equal(g.shotAngle,facing,'Nothing corrects a shot in 1v1')
    assert.ok(g.shotDistance>0)
  }
  // Blue aims inside the posts before its error is added.
  const shoot=(size,roll)=>{
    setMode(0)
    setMode(size)
    setDifficulty('hard')
    const squad=new Squad(size),world=new R.World({x:0,y:0,z:0}),random=Math.random
    const ballX=-line+4.6
    const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(ballX,b.radius,0))
    squad.players.filter(q=>q.side<0).forEach((q,i)=>Object.assign(q,i?{x:line-1.6,z:-6+i}:{x:ballX+0.6,z:0}))
    Object.assign(g,{controllingBall:false,strikeKind:null})
    g.playerPosition.set(5,0,5)
    squad.active=true
    // The third roll is the error: one half means none.
    let n=0
    Math.random=()=>[0.5,roll,0.5][n++]??0.5
    try { squad.update(ball,bounds,1/60) } finally { Math.random=random }
    const v=ball.linvel()
    assert.equal(g.strikeKind,'kick')
    world.free()
    return v.z*(line+ballX)/-v.x
  }
  for(const roll of [0.1,0.9]) {
    assert.ok(Math.abs(shoot(1,roll))<small.goalWidth/2-b.radius)
    assert.ok(Math.abs(Math.abs(shoot(5,roll))-1.48)<0.01,'Bigger matches keep their corners')
  }
  assert.ok(DIFFICULTY_CONFIG.hard.shotError<DIFFICULTY_CONFIG.easy.shotError)
  setMode(0)
}
console.log('Small goal checks passed')

// Neighbourhood cup: rounds, saved progress and the golden goal.
{
  const {startCup,level,keeperSkill,setDifficulty}=await import('./src/game/systems/Match.ts')
  const {CUP}=await import('./src/game/core/CupConfig.ts')
  const {DIFFICULTY_CONFIG:levels}=await import('./src/game/core/GameConfig.ts')
  const saved=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const items=new Map(), key='san-phui-cup'
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>items.get(key)??null,setItem:(key,value)=>items.set(key,value)}})
  let whistles=0
  const off=onGameEvent(event=>{ whistles+=event.kind==='fullTime' })
  const round=()=>match.getState().cup.round
  const goal=result=>{ resumePlay(); score(result); tick(2.8); resetPlay() }
  const timeUp=()=>{ resumePlay(); tick(200) }

  setMode(0)
  setMode(5)
  setDifficulty('hard')
  assert.deepEqual(CUP.map(c=>c.difficulty),['easy','normal','hard'])
  startCup()
  assert.deepEqual([round(),match.getState().size,level(),keeperSkill()],[0,5,'easy',levels.easy.keeper])

  // A loss repeats the round and saves nothing.
  goal('away'); timeUp()
  assert.equal(phase(),'fullTime')
  assert.ok(!items.has(key))
  resetPlay()
  assert.deepEqual([round(),match.getState().away],[0,0])

  // R during a cup match neither wins nor loses it.
  resumePlay(); tick(10)
  assert.equal(resetPlay().team,-1)
  assert.deepEqual([round(),match.getState().clock],[0,170])

  // A win is saved at full time, so a reload on the end card keeps it.
  goal('goal'); timeUp()
  assert.equal(items.get(key),'1')
  startCup()
  assert.deepEqual([round(),match.getState().goals,match.getState().clock,level()],[1,0,180,'normal'])

  // Level at 0:00: play goes on, also from a ball out, with the clock held at 0.
  resumePlay(); tick(179.5)
  beginRestart(throwIn)
  whistles=0
  resumePlay(); tick(1)
  assert.equal(phase(),'playing')
  tick(5)
  assert.equal(match.getState().clock,0)
  beginRestart(throwIn); tick(5); resumePlay(); tick(5)
  assert.equal(phase(),'playing')
  resetPlay()
  assert.equal(phase(),'playing','R cannot end a level match')
  resumePlay(); tick(1)
  score('goal'); tick(2.8)
  assert.equal(whistles,0,'The celebration comes first')
  resetPlay()
  assert.equal(phase(),'fullTime')
  assert.deepEqual([whistles,match.getState().goals,match.getState().summary.possession],[1,1,100])
  assert.equal(items.get(key),'2')
  tick(5)
  assert.equal(whistles,1)

  // The final: a golden goal against red loses, and the round stays.
  resetPlay()
  assert.deepEqual([round(),level()],[2,'hard'])
  timeUp(); goal('away')
  assert.equal(phase(),'fullTime')
  assert.equal(items.get(key),'2')
  resetPlay()
  assert.equal(round(),2)
  // Winning it saves round 0, and R starts the cup over.
  goal('goal'); timeUp()
  assert.equal(items.get(key),'0')
  assert.equal(round(),2,'The champion card still shows the final')
  resetPlay()
  assert.equal(round(),0)

  for (const [value,start] of [['3',0],['999',0],['-1',0],['1.5',0],['abc',0],['',0],['2',2]]) {
    items.set(key,value)
    startCup()
    assert.equal(round(),start,`Saved round ${value}`)
  }

  // Leaving keeps the player's own difficulty, also for the same size, and ordinary matches still draw.
  for (const leave of [()=>setMode(5),()=>setMode(0),startChallenge]) {
    startCup()
    leave()
    assert.equal(match.getState().cup,null)
    assert.equal(level(),'hard')
  }
  setMode(5)
  timeUp()
  assert.equal(phase(),'fullTime')

  // Blocked storage still lets the cup move on.
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){ throw new Error('blocked') }})
  startCup()
  assert.equal(round(),0)
  goal('goal'); timeUp(); resetPlay()
  assert.equal(round(),1)

  off()
  if(saved) Object.defineProperty(globalThis,'localStorage',saved)
  else delete globalThis.localStorage
  setMode(0)
  setMode(5)
  setDifficulty('normal')
}
console.log('Neighbourhood cup checks passed')

// One build per key. Each player gets a clone that shares the parts and moves alone.
{
  const {buildPlayer,KEEPER_GLOVE,BODY}=await import('./src/game/entities/player/PlayerRig.ts')
  const {createPlayerClips}=await import('./src/game/entities/player/PlayerAnimations.ts')
  const {AnimationMixer,Vector3}=await import('three')
  const create=document.createElement
  let canvases=0
  document.createElement=(...args)=>{ canvases++; return create(...args) }
  const first=buildPlayer('home',8), built=canvases
  const second=buildPlayer('home',8)
  assert.ok(built>0)
  assert.equal(canvases,built)
  buildPlayer('away',8)
  assert.equal(canvases,built*2)
  document.createElement=create
  const parts=root=>{ const out=[]; root.traverse(o=>{ if(o.isMesh) out.push(o) }); return out }
  const twins=parts(second)
  parts(first).forEach((mesh,i)=>{
    assert.notEqual(mesh,twins[i])
    assert.equal(mesh.geometry,twins[i].geometry)
    assert.equal(mesh.material,twins[i].material)
  })
  // One skinned body that casts a shadow and one ink line that does not, on a skeleton of the clone's own.
  assert.deepEqual(twins.map(mesh=>[mesh.isSkinnedMesh,mesh.castShadow]),[[true,true],[true,false]])
  assert.equal(twins[0].skeleton,twins[1].skeleton)
  assert.ok(twins[0].skeleton.bones.every(bone=>second.getObjectByName(bone.name)===bone))
  assert.ok(twins.every(mesh=>mesh.boundingSphere.radius>1.5))
  // Every look (all five simple haircuts plus the keeper's short fringe) must stay within the 8,000-triangle player budget.
  const budgetPlayers = [
    ['home',8,first],['home',10,buildPlayer('home',10)],['home',4,buildPlayer('home',4)],
    ['home',7,buildPlayer('home',7)],['home',9,buildPlayer('home',9)],['away',10,buildPlayer('away',10)],
    ['away',4,buildPlayer('away',4)],['away',7,buildPlayer('away',7)],['away',9,buildPlayer('away',9)],
    ['goalkeeper',1,buildPlayer('goalkeeper',1)],
  ]
  for (const [team,number,root] of budgetPlayers) {
    const triangles=parts(root).reduce((n,{geometry:g})=>n+(g.index??g.attributes.position).count/3,0)
    assert.ok(triangles<=8000,`${team} #${number} stays within the 8,000-triangle budget (${triangles})`)
  }
  // Palms face +Z in bind pose: each thumb must extend outside the body, not toward the other hand.
  const gloves=buildPlayer('goalkeeper',1)
  gloves.updateMatrixWorld(true)
  const gloveMesh=parts(gloves)[0], local=new Vector3()
  // The glove now hangs on the wrist joint; its local space is shifted up from the forearm by the wrist offset.
  const wristOffset=BODY.field.hand-0.04
  for (const [side,sign] of [['Left',-1],['Right',1]]) {
    const bone=gloves.getObjectByName(`${side}Wrist`)
    assert.ok(bone,`${side} wrist joint exists for keeper glove flex`)
    const index=gloveMesh.skeleton.bones.indexOf(bone), inverse=bone.matrixWorld.clone().invert()
    const {position,skinIndex}=gloveMesh.geometry.attributes
    let outward=0,inward=0,verts=0
    for(let i=0;i<position.count;i++){
      if(skinIndex.getX(i)!==index) continue
      verts++
      local.fromBufferAttribute(position,i).applyMatrix4(inverse)
      assert.ok([local.x,local.y,local.z].every(Number.isFinite))
      if(local.y>KEEPER_GLOVE.y+wristOffset+0.035) continue
      outward=Math.max(outward,sign*local.x)
      inward=Math.max(inward,-sign*local.x)
    }
    assert.ok(verts>100,`${side} glove must be weighted to its wrist joint`)
    assert.ok(outward>inward+0.02,`${side} glove thumb must point outward: ${outward} vs ${inward}`)
  }
  const thigh=root=>root.getObjectByName('LeftThigh').quaternion
  const shin=root=>root.getObjectByName('LeftShin').quaternion
  const rest=thigh(second).clone(), restShin=shin(second).clone()
  const mixer=new AnimationMixer(first)
  mixer.clipAction(createPlayerClips().run).play()
  mixer.update(0.2)
  assert.ok(thigh(first).angleTo(rest)>0.05 || shin(first).angleTo(restShin)>0.05)
  assert.equal(thigh(second).angleTo(rest),0)
  assert.equal(shin(second).angleTo(restShin),0)
}
console.log('Player model cache checks passed')

// The keeper's rig drives physics from poses, never from a sideways roll of the root.
{
  const still={y:0.7,z:0,roll:0,reach:0,high:0,stride:0,aim:0,state:'READY',selectedAction:null,lastSaveAction:null,animationProgress:0,carry:0,scoop:0,follow:0,forward:0,ready:0,windup:0,delivery:null,locked:false}
  const keeper=createKeeper()
  const recorded=[
    [{},13,[12.972436,0.847381,0,12.732102,0.696854,-0.384962,12.732102,0.696854,0.384962]],
    [{state:'DIVING_LOW_RIGHT',selectedAction:'diveLowRight',lastSaveAction:'diveLowRight',y:0.46,z:0.95,reach:1,roll:1.02,high:0.1,aim:1,locked:true},13,
      [12.97426,0.500695,1.086257,12.75872,0.793328,1.849793,12.844883,0.141205,1.860077]],
    [{state:'DIVING_LOW_LEFT',selectedAction:'diveLowLeft',lastSaveAction:'diveLowLeft',y:0.46,z:-0.95,reach:1,roll:-1.02,high:0.1,aim:-1,locked:true},13,
      [12.97426,0.500695,-1.086257,12.844883,0.141205,-1.860077,12.75872,0.793328,-1.849793]],
    [{state:'DIVING_HIGH_RIGHT',selectedAction:'diveHighRight',lastSaveAction:'diveHighRight',y:0.92,z:0.95,reach:1,roll:0.8,high:0.95,aim:1,locked:true},13,
      [12.985729,1.000064,1.074504,12.924446,1.549331,1.714527,12.953407,0.929837,1.934034]],
    [{state:'LANDING',selectedAction:'diveLowRight',lastSaveAction:'diveLowRight',y:0.46,z:0.95,reach:1,roll:1.02,high:0.1,aim:1,locked:true},13,
      [12.97426,0.500695,1.086257,12.75872,0.793328,1.849793,12.844883,0.141205,1.860077]],
  ]
  for (const [motion,x,expected] of recorded) {
    keeper.pose({...still,...motion},x)
    const now=[keeper.center,keeper.sides[0].hand,keeper.sides[1].hand].flatMap(v=>v.toArray())
    now.forEach((value,i)=>assert.ok(Math.abs(value-expected[i])<2e-5,`keeper pose ${i}: ${value} != ${expected[i]}`))
    assert.ok(Math.abs(keeper.root.rotation.x)<1e-9 && Math.abs(keeper.root.rotation.z)<1e-9,'Keeper root never rolls sideways')
    assert.ok(Math.abs(keeper.root.rotation.y+Math.sign(x)*Math.PI/2)<1e-9,'Keeper root keeps only its yaw')
  }
  // A dive moves the pelvis and skeleton, and its torso collider follows the tilted spine.
  keeper.pose({...still,state:'DIVING_LOW_RIGHT',selectedAction:'diveLowRight',lastSaveAction:'diveLowRight',y:0.46,z:0.95,reach:1,roll:1.02,high:0.1,aim:1,locked:true},13)
  assert.ok(keeper.sides[1].hand.z-keeper.root.position.z>0.7,'Lead glove extends toward the ball side')
  assert.ok(keeper.root.getObjectByName('Hips').rotation.z<-0.9,'Pelvis tilts into the dive')
  assert.ok(keeper.root.getObjectByName('Spine').rotation.z<-0.3,'Spine follows the pelvis tilt')
  assert.ok(keeper.bodyQuaternion.angleTo(keeper.root.quaternion)>0.5,'Torso collider follows the animated torso')
  assert.ok(keeper.proxies.every(proxy=>proxy.at.y-proxy.radius>-0.02),'Landing pose stays above the pitch')
  // Left and right low dives mirror each other around the keeper.
  const right=[keeper.center.z,keeper.sides[0].hand.z,keeper.sides[1].hand.z]
  keeper.pose({...still,state:'DIVING_LOW_LEFT',selectedAction:'diveLowLeft',lastSaveAction:'diveLowLeft',y:0.46,z:-0.95,reach:1,roll:-1.02,high:0.1,aim:-1,locked:true},13)
  assert.ok(Math.abs(keeper.center.z+right[0])<1e-5 && Math.abs(keeper.sides[1].hand.z+right[1])<1e-5 && Math.abs(keeper.sides[0].hand.z+right[2])<1e-5,'Dive poses mirror')
}
console.log('Keeper pose checks passed')

// Faces and feet: expressions follow the match, and every clip stands on the ground.
{
  const {expressionFor,mood}=await import('./src/game/entities/player/Face.ts')
  const {createPlayerClips,ACTION_DURATION}=await import('./src/game/entities/player/PlayerAnimations.ts')
  const goal={phase:{kind:'result',result:'goal'},goals:1,away:0}
  assert.deepEqual([mood(goal,1),mood(goal,-1),mood({...goal,phase:{kind:'playing'}},1)],['joy','dismay',null])
  assert.equal(expressionFor('fall','joy'),'pain')
  assert.equal(expressionFor('sprint',null),'effort')
  assert.equal(expressionFor('idle',null),'neutral')
  assert.deepEqual([ACTION_DURATION.kick,ACTION_DURATION.pass,ACTION_DURATION.tackle],[0.65,0.5,0.85])
  const {buildPlayer}=await import('./src/game/entities/player/PlayerRig.ts')
  const {AnimationMixer,Vector3}=await import('three')
  for (const [name,clip] of Object.entries(createPlayerClips())) {
    const root=buildPlayer('home',10), mixer=new AnimationMixer(root)
    mixer.clipAction(clip).play()
    for (let i=0;i<20;i++) {
      mixer.setTime(clip.duration*i/20)
      root.updateMatrixWorld(true)
      for (const side of ['Left','Right']) {
        const sole=new Vector3(0,-0.43,0.045).applyMatrix4(root.getObjectByName(side+'Shin').matrixWorld)
        assert.ok(sole.y>-0.02,`${name} sinks a foot to ${sole.y}`)
      }
    }
  }
}
console.log('Face and clip checks passed')

// Power shot mocap variant: shared 0.65 threshold, derived Power_Kick_Shot segment (1x, 0.65 s,
// contact at 0.25 s) and live selection wiring (below threshold/special/pass stay procedural).
{
  const { readFileSync } = await import('node:fs')
  const { buildPlayer, disposeSkeletons } = await import('./src/game/entities/player/PlayerRig.ts')
  const { ACTION_DURATION } = await import('./src/game/entities/player/PlayerAnimations.ts')
  const { POWER_SHOT_THRESHOLD, STRIKE_CONTACT } = await import('./src/game/core/GameConfig.ts')
  const { MOCAP_JOINTS } = await import('./src/game/entities/player/mocap/MocapTypes.ts')
  const { createPowerKickClip, usesPowerKick, selectPowerKick, selectRestartPowerKick, playbackSource, POWER_KICK_SOURCE } =
    await import('./src/game/entities/player/mocap/PowerKickClip.ts')
  const shot = (await import('./src/game/entities/player/mocap/clips/Power_Kick_Shot.ts')).default
  const { AnimationMixer, Quaternion, LoopOnce } = await import('three')
  // Shared threshold and unchanged gameplay timing contract.
  assert.equal(POWER_SHOT_THRESHOLD, 0.65, 'shared power-shot threshold is 0.65')
  assert.equal(ACTION_DURATION.kick, 0.65, 'kick action duration unchanged')
  assert.equal(STRIKE_CONTACT.kick, 0.25, 'kick contact time unchanged')
  // Derived segment metadata: source 2.05 -> 2.70 s of the 4.45 s clip, 0.65 s at 1x, 21 samples.
  assert.equal(shot.id, 'Power_Kick_Shot')
  assert.equal(shot.source, '09_Power_Kick.fbx')
  assert.equal(shot.sourceStart, 2.05, 'segment starts at source 2.05 s')
  assert.equal(shot.sourceEnd, 2.7, 'segment ends at source 2.70 s')
  assert.equal(shot.sourceDuration, 4.45, 'full source duration kept')
  assert.equal(shot.duration, 0.65, 'derived segment plays 0.65 s at 1x')
  assert.equal(shot.duration, ACTION_DURATION.kick, 'segment duration matches kick action duration')
  assert.equal(shot.playbackSpeed, 1, '1x real-time contract')
  assert.equal(shot.fps, 30, '30 fps sample rate')
  assert.equal(shot.frameCount, 21, '21 samples including endpoints')
  assert.equal(shot.times.length, 21)
  assert.equal(shot.times[0], 0)
  assert.equal(shot.times[20], 0.65)
  for (let i = 1; i < shot.times.length; i++) {
    assert.ok(shot.times[i] > shot.times[i - 1], 'segment sample times strictly increase')
    assert.ok(Math.abs((shot.times[i] - shot.times[i - 1]) - shot.duration / 20) < 1e-4, 'uniform sample spacing')
  }
  // Contact alignment: source ~2.30 s (toe forward extension) lands at 0.25 s clip time.
  assert.ok(Math.abs(shot.sourceStart + STRIKE_CONTACT.kick - 2.30) < 1e-9, 'mocap contact maps to STRIKE_CONTACT.kick')
  assert.ok(shot.sourceStart + STRIKE_CONTACT.kick < shot.sourceEnd, 'contact sits inside the derived segment')
  // 11 joints, finite unit quaternions, endpoint continuity, vertical hips only (no horizontal root).
  assert.deepEqual(Object.keys(shot.tracks).sort(), [...MOCAP_JOINTS].sort(), 'segment carries all 11 mapped joints')
  const quat = (joint, frame) => {
    const q = shot.tracks[joint]
    return new Quaternion(q[frame * 4], q[frame * 4 + 1], q[frame * 4 + 2], q[frame * 4 + 3])
  }
  let maxStart = 0, maxEnd = 0, endVsStart = 0
  for (const joint of MOCAP_JOINTS) {
    const q = shot.tracks[joint]
    assert.equal(q.length, shot.frameCount * 4, `${joint} quaternion count`)
    for (let i = 0; i < q.length; i += 4) {
      assert.ok(q.slice(i, i + 4).every(Number.isFinite), `${joint} finite quaternion`)
      assert.ok(Math.abs(Math.hypot(q[i], q[i + 1], q[i + 2], q[i + 3]) - 1) < 1e-4, `${joint} unit quaternion`)
    }
    maxStart = Math.max(maxStart, quat(joint, 0).angleTo(quat(joint, 1)))
    maxEnd = Math.max(maxEnd, quat(joint, shot.frameCount - 2).angleTo(quat(joint, shot.frameCount - 1)))
    endVsStart = Math.max(endVsStart, quat(joint, 0).angleTo(quat(joint, shot.frameCount - 1)))
  }
  assert.ok(maxStart < 0.45, `segment starts on the take pose (${(maxStart * 180 / Math.PI).toFixed(1)} deg)`)
  assert.ok(maxEnd < 0.45, `segment ends on a true pose (${(maxEnd * 180 / Math.PI).toFixed(1)} deg)`)
  assert.ok(endVsStart > 0.15, 'segment end pose differs from its start pose')
  assert.equal(shot.hipsY.length, shot.frameCount)
  assert.ok(shot.hipsY.every(y => Number.isFinite(y) && y > 0.2 && y < 1.4), 'hips height finite and in rig range')
  assert.ok(Math.max(...shot.hipsY) - Math.min(...shot.hipsY) > 0.02, 'vertical hips motion kept')
  assert.equal('x' in shot || 'z' in shot, false, 'no horizontal root arrays')
  // Live runtime clip built from the small segment module (not the full preview catalog).
  const clip = createPowerKickClip()
  assert.equal(clip.duration, 0.65)
  assert.equal(clip.tracks.filter(track => track.name.endsWith('.quaternion')).length, 11)
  assert.deepEqual(clip.tracks.filter(track => track.name.endsWith('.position')).map(track => track.name), ['Hips.position'])
  const pos = clip.tracks.find(track => track.name === 'Hips.position')
  for (let i = 0; i < pos.values.length; i += 3) {
    assert.equal(pos.values[i], 0, 'Hips X stripped')
    assert.equal(pos.values[i + 2], 0, 'Hips Z stripped')
    assert.ok(pos.values[i + 1] > 0.2 && pos.values[i + 1] < 1.4, 'Hips Y kept')
  }
  for (const track of clip.tracks) {
    assert.ok(track.values.every(Number.isFinite), `${track.name} values finite`)
    assert.equal(track.times[0], 0)
    assert.ok(Math.abs(track.times[track.times.length - 1] - 0.65) < 1e-5)
  }
  // 1x mixer playback: ball contact at 0.25 s, one-shot clamps at 0.65 s.
  const rig = buildPlayer('home', 10)
  const mixer = new AnimationMixer(rig)
  const action = mixer.clipAction(clip)
  action.setLoop(LoopOnce, 1)
  action.clampWhenFinished = true
  action.play()
  assert.equal(action.timeScale, 1, 'Power_Kick_Shot plays at 1x')
  mixer.update(STRIKE_CONTACT.kick)
  assert.ok(Math.abs(action.time - 0.25) < 1e-6, 'contact at 0.25 s of mocap playback')
  mixer.update(0.40)
  assert.ok(Math.abs(action.time - 0.65) < 1e-6 && action.paused, 'one-shot clamps at 0.65 s')
  mixer.update(0.5)
  assert.equal(action.time, 0.65, 'finished action stays on the true end pose')
  mixer.stopAllAction()
  disposeSkeletons(rig)
  // Threshold helper: below 0.65 stays procedural, at/above uses mocap; special/pass excluded.
  assert.equal(usesPowerKick(0), false)
  assert.equal(usesPowerKick(POWER_SHOT_THRESHOLD - 1e-6), false, 'below threshold stays procedural')
  assert.equal(usesPowerKick(POWER_SHOT_THRESHOLD), true, 'at threshold uses mocap')
  assert.equal(usesPowerKick(0.95), true, 'full charge uses mocap')
  assert.equal(usesPowerKick(Number.NaN), false)
  assert.equal(selectPowerKick('kick', 0.649), false)
  assert.equal(selectPowerKick('kick', 0.65), true)
  assert.equal(selectPowerKick('pass', 1), false, 'pass stays procedural')
  assert.equal(selectPowerKick(null, 1), false)
  assert.equal(selectPowerKick('kick', 1, true), false, 'special X close-up excluded')
  // Restart path: keeper-held restarts are distribution throws/punts, never power kicks; direct
  // charged restart shots keep the same threshold.
  assert.equal(selectRestartPowerKick('kick', 0.9, true), false, 'keeper-held restart never selects power-kick mocap')
  assert.equal(selectRestartPowerKick('kick', 1, true), false, 'keeper punt/throw at full power stays procedural')
  assert.equal(selectRestartPowerKick('pass', 0.9, false), false, 'pass restart stays procedural')
  assert.equal(selectRestartPowerKick('kick', 0.649, false), false, 'direct restart below threshold stays procedural')
  assert.equal(selectRestartPowerKick('kick', 0.65, false), true, 'direct charged restart at threshold uses mocap')
  assert.equal(selectRestartPowerKick(null, 1, false), false, 'no action never selects power-kick mocap')
  assert.equal(playbackSource('kick', true), POWER_KICK_SOURCE)
  assert.equal(playbackSource('kick', false), 'procedural')
  assert.equal(playbackSource('kick', undefined), 'procedural')
  assert.equal(playbackSource('pass', true), 'procedural')
  assert.equal(playbackSource('kick', true, true), 'procedural')
  assert.equal(POWER_KICK_SOURCE, 'mocap:Power_Kick_Shot')
  // Shared constant + live wiring (source assertions keep the architecture contract verifiable headless).
  const ballControl = readFileSync('src/game/systems/BallControlSystem.ts', 'utf8')
  assert.match(ballControl, /POWER_SHOT_THRESHOLD/, 'BallControlSystem imports the shared constant')
  assert.match(ballControl, /gameRuntime\.shotPower >= POWER_SHOT_THRESHOLD/, 'powerShot uses the shared threshold')
  assert.doesNotMatch(ballControl, /shotPower\s*>=\s*0\.65/, 'no inline 0.65 threshold remains')
  const chibi = readFileSync('src/game/entities/ChibiPlayer.tsx', 'utf8')
  assert.match(chibi, /selectPowerKick\(strike, gameRuntime\.shotPower\)/, 'charged release selects mocap at the threshold')
  assert.match(chibi, /special: true, powerKick: false/, 'special close-up is excluded from mocap power kick')
  assert.match(chibi, /selectRestartPowerKick\(gameRuntime\.action, gameRuntime\.shotPower, keeperHold\)/, 'restart path excludes keeper-held restarts from power-kick mocap')
  assert.match(chibi, /const keeperHold = red && squad\.hasKeepers && \(restart\.kind === 'keeper' \|\| restart\.kind === 'clearance'\)/, 'keeperHold covers keeper and clearance restarts')
  assert.match(chibi, /powerKick\.current = false/, 'powerKick flag is cleared on reset/restart/special')
  const playerModel = readFileSync('src/game/entities/player/PlayerModel.tsx', 'utf8')
  assert.match(playerModel, /playbackSource\(wanted, powerKick\?\.current, hero\)/, 'PlayerModel picks mocap via the shared selector')
  assert.match(playerModel, /source: activeKey === 'kick:power' \? POWER_KICK_SOURCE : activeKey === 'pass:mocap'/, 'debug animationState exposes live mocap action sources')
  assert.match(playerModel, /activeKey === 'dribble:mocap'/, 'dribble segment uses its own unsynced 1x playback action')
  assert.match(playerModel, /activeKey === 'touch:mocap'/, 'first-touch cue uses a dedicated one-shot action')
  const liveBallClips = readFileSync('src/game/entities/player/mocap/LiveBallClips.ts', 'utf8')
  assert.match(liveBallClips, /contactTime === STRIKE_CONTACT\.pass/, 'live pass contact is tied to the shared gameplay contact constant')
  assert.match(liveBallClips, /sourceEnd !== undefined/, 'live pass must be a trimmed derived segment')
  assert.match(liveBallClips, /shouldUseLivePass\(openPlay: boolean/, 'set-piece fallback is an explicit selector condition')
  assert.match(liveBallClips, /speed <= PLAYER_CONFIG\.walkSpeed/, 'dribble covers normal carry speed but leaves sprint procedural')
  assert.match(playerModel, /touchActive\.current = false/, 'first-touch one-shot latch resets after its clip completes')
  const ballStepSource = readFileSync('src/game/systems/BallControlSystem.ts', 'utf8')
  assert.match(ballStepSource, /!held && receivePass && !sameHumanPasser[\s\S]*strikeId !== gameRuntime\.lastFirstTouchStrikeId[\s\S]*match\.getState\(\)\.phase\.kind === 'playing'[\s\S]*firstTouchEventId\+\+/, 'only a new non-self red-pass control transition in play publishes the cue once per pass')
  assert.match(ballStepSource, /match\.getState\(\)\.number === gameRuntime\.humanPassStrikeNumber/, 'self-pass suppression is scoped to the passer, not an incoming teammate')
  assert.match(chibi, /firstTouchEventId !== seenFirstTouchEvent\.current/, 'ChibiPlayer observes each authoritative event once')
  assert.doesNotMatch(chibi, /next\.firstTouch/, 'handoff payload cannot fire a duplicate cue')
  // Exercise both real receive paths: already-controlled receiver and a receiver selected via Squad handoff.
  const receiveBall = x => ({
    translation: () => ({ x, y: b.radius, z: 0 }),
    linvel: () => ({ x: 0, y: 0, z: 0 }),
    mass: () => b.mass,
    applyImpulse: () => {},
    setAngvel: () => {},
  })
  const prepReceive = () => {
    Object.assign(g, { action: null, actionTime: 0, ballActionConsumed: false, controllingBall: false, strikeKind: 'pass', strikeTeam: 1,
      playerFacing: Math.PI / 2, isSprinting: false })
    g.playerPosition.set(0, 0.66, 0)
    g.playerVelocity.set(0, 0, 0)
  }
  setMode(0); setMode(5)
  const beforeDirect = g.firstTouchEventId
  prepReceive()
  const directBall = receiveBall(0.4)
  touchBall(directBall, 1, -1, b.radius)
  assert.equal(g.controllingBall, true, 'direct red-pass receiver gains human control')
  assert.equal(g.firstTouchEventId, beforeDirect + 1, 'already-controlled human receives one cue event')
  touchBall(directBall, 1.02, 1, b.radius)
  assert.equal(g.firstTouchEventId, beforeDirect + 1, 'held-ball dribble ticks do not duplicate the receive event')
  g.controllingBall = false
  touchBall(receiveBall(2), 1.04, 1, b.radius)
  assert.equal(g.controllingBall, false, 'ordinary dribble recapture test first loses control at reach')
  touchBall(directBall, 1.06, 1, b.radius)
  assert.equal(g.controllingBall, true, 'ordinary dribble may regain control')
  assert.equal(g.firstTouchEventId, beforeDirect + 1, 'ordinary dribble recapture of the same pass does not retrigger first-touch')
  // Exercise Squad's actual receiver handoff, then the same authoritative BallControlSystem touch.
  const handoffSquad = new Squad(5)
  const mate = handoffSquad.players.find(p => p.side > 0 && p.number === 7)
  for (const p of handoffSquad.players) Object.assign(p, p === mate ? { x: 5, z: 0 } : { x: p.side * 18, z: p.side * 8 })
  handoffSquad.passTarget({ x: 0, z: 0 }, Math.PI / 2)
  assert.equal(handoffSquad.switchPlayer({ x: 5, z: 0 }), 7, 'pass receiver is selected by the real handoff path')
  const handoff = handoffSquad.takeHandoff()
  assert.ok(handoff, 'real Squad handoff payload is consumed')
  g.strikeId++
  g.humanPassStrikeId = g.strikeId
  g.humanPassStrikeNumber = 10
  prepReceive()
  g.playerPosition.set(handoff.x, 0.66, handoff.z)
  const handoffBall = receiveBall(handoff.x + 0.4)
  const beforeHandoff = g.firstTouchEventId
  touchBall(handoffBall, 2, -1, b.radius, 1 / 60, handoffSquad)
  assert.equal(g.controllingBall, true, 'handoff receiver gains control on the real ball touch')
  assert.equal(g.firstTouchEventId, beforeHandoff + 1, 'handoff receive publishes exactly one event')
  touchBall(handoffBall, 2.02, 2, b.radius, 1 / 60, handoffSquad)
  assert.equal(g.firstTouchEventId, beforeHandoff + 1, 'paired handoff/touch cannot duplicate the event')
  // Rejected cases use the real touchBall path too: blue clearance, shot, own pass wind-up, and restart.
  const beforeRejected = g.firstTouchEventId
  for (const opts of [
    { strikeKind: 'pass', strikeTeam: -1, action: null },
    { strikeKind: 'kick', strikeTeam: 1, action: null },
    { strikeKind: 'pass', strikeTeam: 1, action: 'pass' },
    { strikeKind: 'pass', strikeTeam: 1, action: null, humanPassStrikeId: g.strikeId, humanPassStrikeNumber: match.getState().number },
  ]) {
    prepReceive()
    Object.assign(g, opts)
    touchBall(receiveBall(0.4), 3, -1, b.radius)
  }
  beginRestart(resetPlay())
  prepReceive()
  touchBall(receiveBall(0.4), 4, -1, b.radius)
  assert.equal(g.firstTouchEventId, beforeRejected, 'clearances, shots, own pass wind-up, and restart do not publish a cue')
  // Actual one-shot mixer playback clamps once, and the same completion condition clears the latch.
  setMode(0); setMode(5)
  const { createLiveBallClips, configureLiveAction } = await import('./src/game/entities/player/mocap/LiveBallClips.ts')
  const touchRig = buildPlayer('home', 10), touchMixer = new AnimationMixer(touchRig)
  const touchClip = createLiveBallClips().touch, touchAction = touchMixer.clipAction(touchClip)
  configureLiveAction(touchAction, false)
  touchAction.play()
  touchMixer.update(0.49)
  assert.ok(!touchAction.paused && touchAction.time < touchClip.duration, 'first-touch cue is active before its endpoint')
  touchMixer.update(0.02)
  assert.ok(touchAction.paused && Math.abs(touchAction.time - touchClip.duration) < 1e-6, 'first-touch cue clamps once at its 1x endpoint')
  assert.match(playerModel, /activeKey === 'touch:mocap' && current\.time >= current\.getClip\(\)\.duration\) touchActive\.current = false/, 'PlayerModel resets the cue latch after the one-shot')
  touchMixer.stopAllAction()
  disposeSkeletons(touchRig)
  assert.doesNotMatch(playerModel, /from\s+['"][^'"]*MocapClips['"]/, 'PlayerModel must not import the full preview mocap catalog')
  const powerKickModule = readFileSync('src/game/entities/player/mocap/PowerKickClip.ts', 'utf8')
  assert.doesNotMatch(powerKickModule, /from\s+['"][^'"]*MocapClips['"]/, 'PowerKickClip only bundles the derived segment')
  assert.match(powerKickModule, /from '\.\/clips\/Power_Kick_Shot'/, 'PowerKickClip imports the derived segment module')
  assert.match(readFileSync('src/game/entities/player/mocap/MocapClips.ts', 'utf8'), /Power_Kick_Shot/, 'preview catalog includes Power_Kick_Shot')
}
console.log('Live mocap ball-action checks passed')

// The ring keeps its promise: high passes and red set pieces reach the ringed teammate.
{
const {LOB_FLIGHT}=await import('./src/game/core/GameConfig.ts')
const {restartAngle}=await import('./src/game/systems/Restarts.ts')
assert.equal(LOB_FLIGHT,1.06)
const pitch=()=>{
  const world=new R.World({x:0,y:-9.81,z:0})
  world.createCollider(R.ColliderDesc.cuboid(30,0.1,20).setTranslation(0,-0.1,0))
  const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(-7,b.radius,0).setLinearDamping(b.linearDamping).setAngularDamping(b.angularDamping).setCcdEnabled(true))
  world.createCollider(R.ColliderDesc.ball(b.radius).setMass(b.mass).setFriction(b.friction).setRestitution(b.restitution),ball)
  return {world,ball}
}
const lob=(squad,ball)=>{
  Object.assign(g,{controllingBall:true,action:'pass',actionTime:0.2,ballActionConsumed:false,lofted:true,throughPass:false,passPower:0.5,playerFacing:Math.PI/2,strikeKind:null})
  g.playerPosition.set(-7.7,0.66,0)
  g.playerVelocity.set(0,0,0)
  touchBall(ball,0,-1,b.radius,0,squad)
  g.action=null
}
for(const d of [3,5,8,12,14]) for(const still of [true,false]) {
  setMode(0); setMode(5)
  const squad=new Squad(5), {world,ball}=pitch()
  const mate=squad.players.find(q=>q.side>0&&q.number===7)
  for(const q of squad.players) Object.assign(q,q===mate?{x:-7+d,z:0}:{x:q.side*13,z:q.side*8,cooldown:q.side<0?99:0})
  squad.active=true
  lob(squad,ball)
  let caught
  // A still teammate: the ball alone must first come down beside them.
  if(still) {
    let up=false
    for(let i=0;i<120;i++) {
      world.step()
      const q=ball.translation()
      up ||= q.y>0.6
      if(up && q.y<b.radius+0.03) break
    }
    const q=ball.translation()
    assert.ok(Math.hypot(q.x-(-7+d),q.z)<1,`A lob must land within 1 m at ${d} m`)
  } else for(let i=0;i<90;i++) {
    squad.update(ball,bounds,1/60)
    if(g.controllingBall) { caught=match.getState().number; break }
    world.step()
  }
  if(!still) assert.equal(caught,7,`A lob to a teammate ${d} m away must be collected within 1.5 s`)
  world.free()
}
// Without a teammate to aim at, the high pass keeps its old weight.
for(const squad of [new Squad(1),new Squad(2),undefined]) {
  const {world,ball}=pitch()
  lob(squad,ball)
  assert.ok(Math.abs(Math.hypot(ball.linvel().x,ball.linvel().z)-passSpeed(0.5))<0.001)
  world.free()
}
const arrows=[{x:0,z:0},{x:1,z:0},{x:-1,z:0},{x:0,z:1},{x:0,z:-1}]
const spots=[...[-8,-2,4,9].flatMap(x=>[-1,1].map(s=>({kind:'line',team:1,x,z:s*bounds.halfWidth}))),...[-1,1].map(s=>({kind:'corner',team:1,x:line,z:s*bounds.halfWidth}))]
let ringed=0
for(const size of [1,2,3,4,5]) for(const spot of spots) for(const arrow of arrows) for(const lofted of [false,true]) {
  setMode(0); setMode(size)
  const squad=new Squad(size), {world,ball}=pitch()
  // The human taker stands at the restart spot while the throw-in or corner is set up.
  g.playerPosition.set(spot.x,0,spot.z)
  squad.startRestart(spot)
  for(let i=0;i<60;i++) squad.moveForRestart(spot,bounds,1/60)
  const facing=restartAngle(spot,arrow)
  // D follows the arrows, and W leads the runner.
  const dAngle=squad.aimRestart(spot,arrow,false,true)
  const wAngle=squad.aimRestart(spot,arrow,true,false)
  const angle=squad.aimRestart(spot,arrow,false,false), mate=squad.restartMate
  if(!mate) {
    assert.deepEqual([dAngle,wAngle,angle],[facing,facing,facing])
  } else {
    ringed++
    const toMate=Math.atan2(mate.x-spot.x,mate.z-spot.z)
    assert.equal(dAngle,arrow.x||arrow.z?facing:toMate)
    assert.equal(wAngle,Math.atan2(mate.x-spot.x+2.6,mate.z-spot.z))
    g.lofted=lofted; g.passPower=0.5
    ball.setTranslation({x:spot.x,y:b.radius,z:spot.z},true)
    squad.resume(ball,spot,angle,false)
    const v=ball.linvel()
    assert.ok(Math.abs((mate.x-spot.x)*v.z-(mate.z-spot.z)*v.x)/Math.hypot(v.x,v.z)<0.5)
    assert.equal(squad.receiver,mate,'The ringed teammate comes for the ball')
    assert.equal(squad.restartMate,mate,'The ring does not jump when the ball is struck')
  }
  if(size<3) assert.equal(mate,undefined)
  world.free()
}
console.log("Ringed set pieces",ringed,"of 300 possible")
assert.ok(ringed>200)
// A kickoff and blue's restarts have no ring of this kind.
{
  const squad=new Squad(5)
  for(const r of [{kind:'kickoff',team:1,x:0,z:0},{kind:'line',team:-1,x:0,z:bounds.halfWidth}]) {
    assert.equal(squad.aimRestart(r,{x:0,z:0},false,false),restartAngle(r,{x:0,z:0}))
    assert.equal(squad.restartMate,undefined)
  }
}
// Blue's passes are untouched.
{
  setMode(0); setMode(5)
  const squad=new Squad(5), {world,ball}=pitch(), random=Math.random
  Math.random=()=>0.5
  squad.active=true
  Object.assign(squad.players.find(q=>q.side<0),{x:3,z:0,cooldown:0})
  g.playerPosition.set(2,0.66,0.8); g.playerVelocity.set(0,0,0); g.controllingBall=false
  ball.setTranslation({x:2.4,y:b.radius,z:0},true)
  squad.update(ball,bounds,1/60)
  Math.random=random
  const v=ball.linvel()
  assert.ok(Math.hypot(v.x+13.8359,v.y-3.5,v.z+2.1369)<0.001,`Blue clear velocity changed: ${JSON.stringify([v.x,v.y,v.z])}`)
  world.free()
}
}
console.log('Passes reach the ringed teammate')

// Smoother passing and receiving: faster charged ground passes, lofted passes that drop on the
// runner, red receivers who meet the ball, and a cushioned human first touch on a red pass.
{
  const {PASS_CONFIG}=await import('./src/game/core/GameConfig.ts')
  const {loftedPass,loftFlight}=await import('./src/game/systems/BallControlSystem.ts')
  const passWorld=()=>{
    const world=new R.World({x:0,y:-9.81,z:0})
    world.timestep=1/60
    world.createCollider(R.ColliderDesc.cuboid(40,0.1,30).setTranslation(0,-0.1,0))
    const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,b.radius,0)
      .setLinearDamping(b.linearDamping).setAngularDamping(b.angularDamping).setCcdEnabled(true))
    world.createCollider(R.ColliderDesc.ball(b.radius).setMass(b.mass).setFriction(b.friction).setRestitution(b.restitution),ball)
    return {world,ball}
  }
  const cleanPass=()=>{
    Object.assign(g,{controllingBall:false,action:null,actionTime:0,ballActionConsumed:false,
      playerFacing:Math.PI/2,lofted:false,throughPass:false,strikeKind:null,strikeTeam:1,passPower:0.5})
    g.playerVelocity.set(0,0,0)
  }

  // Ground pass speeds: stronger than the old 9.36-15.36 m/s band at every charge level.
  assert.ok(passSpeed(0)>=10.2&&passSpeed(1)>=16.2,`Expected stronger pass speeds, got ${passSpeed(0)}..${passSpeed(1)}`)
  assert.ok(Math.abs(passSpeed(0.5)-(PASS_CONFIG.minSpeed+PASS_CONFIG.maxSpeed)/2)<0.001,'Pass speed grows linearly with charge')
  assert.ok(PASS_CONFIG.chargeTime<=0.65,'Open-play pass charge is quicker than the 0.95 s shot hold')
  // The open-play pass charge reaches full power in PASS_CONFIG.chargeTime frames.
  Object.assign(g,{charging:false,shotPower:0,passPower:0})
  const chargeFrames=Math.ceil(PASS_CONFIG.chargeTime*60)
  for(let i=0;i<chargeFrames;i++) chargeKick({key:'KeyS',released:false,style:'normal'},true,false,1/60)
  assert.ok(g.passPower>=0.999,'A full pass charge fills in PASS_CONFIG.chargeTime')
  assert.equal(chargeKick({key:'KeyS',released:true,style:'normal'},true,false,1/60),'pass')
  assert.ok(passSpeed(g.passPower)>16,'Full charge pass leaves at the top speed')
  Object.assign(g,{charging:false,shotPower:0,passPower:0.5})

  // Lofted passes: the actual ball lands on the aimed teammate (not short), with a visible arc.
  for(const d of [4,8,12,16]){
    setMode(0); setMode(5)
    const squad=new Squad(5),{world,ball}=passWorld()
    const mate=squad.players.find(q=>q.side>0&&q.number===7)
    for(const q of squad.players) Object.assign(q,q===mate?{x:d,z:0,cooldown:0,vx:0,vz:0}:{x:q.side*13,z:q.side*8,cooldown:q.side<0?99:0})
    squad.active=true
    Object.assign(g,{controllingBall:true,action:'pass',actionTime:0.2,ballActionConsumed:false,lofted:true,throughPass:false,passPower:0.5,playerFacing:Math.PI/2,strikeKind:null,strikeTeam:1})
    g.playerPosition.set(-0.7,0.66,0); g.playerVelocity.set(0,0,0)
    ball.setTranslation({x:0,y:b.radius,z:0},true)
    ball.setLinvel({x:0,y:0,z:0},true)
    touchBall(ball,0,-1,b.radius,0,squad)
    assert.equal(g.strikeKind,'pass')
    const aim={...squad.passAim}
    const v0=ball.linvel(),flight=loftFlight(d)
    assert.ok(v0.y>4.5&&aim&&Math.hypot(aim.x-mate.x,aim.z-mate.z)<0.001,'Lofted pass aims at the teammate')
    let peak=0,landed=null,landT=0
    for(let i=0;i<150;i++){
      world.step()
      const q=ball.translation()
      peak=Math.max(peak,q.y)
      if(landed===null&&i>2&&q.y<=b.radius+0.03){ landed=q; landT=(i+1)/60 }
      if(landed&&i>Math.ceil(landT*60)+4) break
    }
    assert.ok(peak>1.2,`Lofted pass ${d} m rises clearly (peak ${peak})`)
    assert.ok(Math.hypot(landed.x-mate.x,landed.z-mate.z)<0.4,`Lofted pass ${d} m lands on the runner (${landed.x.toFixed(2)},${landed.z.toFixed(2)})`)
    assert.ok(Math.abs(landT-flight)<0.15,`Lofted pass ${d} m flies its planned time (${landT.toFixed(2)} vs ${flight.toFixed(2)})`)
    world.free()
  }

  // A moving receiver is led into stride, and lofted passes use a longer lead than ground passes.
  {
    const squad=new Squad(5)
    const [deep,free,nine]=squad.players.filter(q=>q.side>0)
    Object.assign(deep,{x:3,z:4,cooldown:9}); Object.assign(free,{x:3,z:-4,cooldown:9}); Object.assign(nine,{x:6,z:0,cooldown:9,vx:5,vz:0})
    squad.passTarget({x:0,z:0},Math.PI/2)
    const groundLead=squad.passAim.x-6
    assert.ok(Math.abs(groundLead-5*PASS_CONFIG.leadTime)<0.01,`Ground pass leads a moving receiver (${groundLead})`)
    squad.passTarget({x:0,z:0},Math.PI/2,false,undefined,true)
    const loftLead=squad.passAim.x-6
    assert.ok(loftLead>groundLead&&loftLead<=PASS_CONFIG.loft.maxLead+0.001,'Lofted pass leads the runner further')
    assert.ok(squad.receiveTime>=PASS_CONFIG.receiveTime,'Receiver keeps chasing long enough for the pass')
  }

  // Red AI receiver meets and collects a ground pass quickly, then hands control to the human.
  for(const [d,power,limit] of [[8,0.5,0.5],[14,1,0.85]]){
    setMode(0); setMode(5)
    const squad=new Squad(5),{world,ball}=passWorld()
    cleanPass()
    g.playerPosition.set(-0.7,0.66,0)
    const mate=squad.players.find(q=>q.side>0&&q.number===7)
    for(const q of squad.players) Object.assign(q,q===mate?{x:d,z:0,cooldown:0,vx:0,vz:0}:{x:q.side*13,z:q.side*8,cooldown:q.side<0?99:0})
    squad.active=true
    const angle=squad.passTarget({x:0,z:0},Math.PI/2)
    ball.setLinvel({x:Math.sin(angle)*passSpeed(power),y:0.25,z:Math.cos(angle)*passSpeed(power)},true)
    let caught=null
    for(let i=0;i<Math.round(limit*60);i++){
      squad.update(ball,bounds,1/60)
      if(match.getState().number===7&&g.controllingBall){caught=i/60;break}
      world.step()
    }
    assert.ok(caught!==null,`Red receiver collects a ${d} m ground pass within ${limit} s`)
    assert.ok(squad.handoff,'Control passes to the human receiver')
    world.free()
  }

  // Human first touch: a fast red pass is cushioned under control instead of skipping past;
  // an opponent clearance at the same speed and a shot are still not vacuumed up.
  const receiveCase=(speed,strikeKind,strikeTeam)=>{
    cleanPass()
    Object.assign(g,{strikeKind,strikeTeam})
    g.playerPosition.set(0,0.66,0); g.playerVelocity.set(0,0,0); g.playerFacing=Math.PI/2
    const {world,ball}=passWorld()
    ball.setTranslation({x:5,y:b.radius+0.02,z:0},true)
    ball.setLinvel({x:-speed,y:0.25,z:0},true)
    let caught=null,touchSpeed=null
    for(let i=0;i<120;i++){
      world.step()
      const q=ball.translation()
      g.ballPosition.set(q.x,q.y,q.z)
      touchBall(ball,i/60,-1,b.radius,1/60)
      if(g.controllingBall&&caught===null){caught=i/60;touchSpeed=Math.hypot(ball.linvel().x,ball.linvel().z)}
      if(q.x<-3)break
    }
    world.free()
    return {caught,touchSpeed}
  }
  const fastPass=receiveCase(passSpeed(1),'pass',1)
  assert.ok(fastPass.caught!==null&&fastPass.caught<0.5,'A full-power red pass is received within 0.5 s')
  assert.ok(fastPass.touchSpeed!==null&&fastPass.touchSpeed<=PASS_CONFIG.softTouchSpeed+0.5,`First touch cushions the pass (${fastPass.touchSpeed})`)
  assert.equal(receiveCase(passSpeed(1),'pass',-1).caught,null,'A fast blue clearance is not trapped on the first touch')
  assert.equal(receiveCase(passSpeed(1),'kick',1).caught,null,'A fast shot is not trapped on the first touch')

  // Lofted pass into a standing human: it is collected as it comes down, without bouncing away.
  {
    cleanPass()
    Object.assign(g,{strikeKind:'pass',strikeTeam:1})
    g.playerPosition.set(0,0.66,0); g.playerVelocity.set(0,0,0); g.playerFacing=Math.PI/2
    const {world,ball}=passWorld(),{speed,lift}=loftedPass(10)
    ball.setTranslation({x:10,y:b.radius,z:0},true)
    ball.setLinvel({x:-speed,y:lift,z:0},true)
    let caught=null
    for(let i=0;i<150;i++){
      world.step()
      const q=ball.translation()
      g.ballPosition.set(q.x,q.y,q.z)
      touchBall(ball,i/60,-1,b.radius,1/60)
      if(g.controllingBall){caught=i/60;break}
    }
    assert.ok(caught!==null&&caught>0.85&&caught<1.4,`A lofted pass is controlled as it lands (${caught})`)
    assert.ok(Math.hypot(ball.translation().x,ball.translation().z)<1.25,'The lofted pass comes down in reach of the receiver')
    world.free()
  }
  setMode(0); setMode(5)
}
console.log('Pass power, loft arc and receiving checks passed')

// Whole matches through BallStep, with a scripted red player and fixed seeds.
const {readFileSync}=await import('node:fs')
assert.ok(!/(Match|Restarts)'/.test(readFileSync('src/game/entities/Football.tsx','utf8')),'Match rules stay out of Football.tsx')

// Headless harness integration: match-sim's playerStep mirrors ChibiPlayer's near-ball assist,
// so a loose ball near a red mate really switches control through the harness (not just unit tests).
{
  const still = () => ({ move: { x: 0, z: 0 }, strike: null })
  withSeed(1, () => {
    const rig = createRig({ size: 5, difficulty: 'normal' })
    const { frame, ball, squad } = rig
    try {
      frame(still)
      resumePlay(); ball.setEnabled(true)
      frame(still) // consume the kickoff handoff and publish the human's position
      const reds = squad.players.filter(p => p.side > 0)
      const target = reds.find(p => p.number === 9)
      for (const p of reds) if (p !== target) Object.assign(p, { x: -14, z: p.number % 2 ? 8 : -8, cooldown: 9 })
      for (const p of squad.players.filter(p => p.side < 0)) Object.assign(p, { x: -16, z: -8, cooldown: 9 })
      Object.assign(target, { x: 8, z: 0, cooldown: 0 })
      ball.setTranslation({ x: 5, y: b.radius + 0.03, z: 0 }, true)
      ball.setLinvel({ x: 0, y: 0, z: 0 }, true)
      ball.setAngvel({ x: 0, y: 0, z: 0 }, true)
      Object.assign(g, { controllingBall: false, strikeKind: null })
      const oldHuman = { x: g.playerPosition.x, z: g.playerPosition.z }
      assert.equal(match.getState().number, 10)
      assert.equal(g.switchAssistCount, 0)
      let switched = -1
      for (let i = 0; i < 40; i++) {
        frame(still)
        if (squad.assistSwitchCount > 0) { switched = i; break }
      }
      assert.ok(switched >= 0, 'Headless match-sim playerStep triggers the near-ball assist')
      assert.equal(match.getState().number, 9, 'Headless assist switches control to the nearby red teammate')
      assert.equal(g.switchAssistCount, 1, 'Headless assist mirrors the telemetry count')
      assert.ok(g.switchAssistCooldown > 0, 'Headless assist mirrors the telemetry cooldown')
      // The assist runs before match-sim's handoff block, like ChibiPlayer, so the handoff is
      // already consumed in the same playerStep that switched control.
      assert.equal(squad.handoff, null, 'Assist handoff is consumed in the same playerStep')
      assert.ok(Math.abs(g.playerPosition.x - 8) < 0.05 && Math.abs(g.playerPosition.z) < 0.05,
        'Same playerStep moves the human to the target spot')
      assert.ok(Math.abs(rig.state.position.x - 8) < 0.05 && Math.abs(rig.state.position.z) < 0.05,
        'Same playerStep updates the human movement state to the target spot')
      const old = squad.players.find(p => p.side > 0 && p.number === 10)
      assert.ok(old && Math.abs(old.x - oldHuman.x) < 0.05 && Math.abs(old.z - oldHuman.z) < 0.05,
        'Old human becomes the AI teammate at its old spot in the headless path')
    } finally { inputManager.clearHeld(); rig.dispose() }
  })
}
console.log('Headless switch-assist integration passed')

// SETPIECE-PASS: red throw-ins and corners must release into red play instead of letting the
// taker's own body deflect the ball into a false double touch or an opponent restart.
{
  const {PLAYER_CONFIG,SET_PIECE_CONFIG}=await import('./src/game/core/GameConfig.ts')
  const stay={move:{x:0,z:0},strike:null}
  const segDist=(p,a,to)=>{
    const dx=to.x-a.x,dz=to.z-a.z,l2=Math.max(0.0001,dx*dx+dz*dz)
    const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/l2))
    return Math.hypot(a.x+dx*t-p.x,a.z+dz*t-p.z)
  }
  /** Stage a real red line/corner restart through BallStep and fast-forward its setup. */
  const prepareRestart=(rig,size,kind,side,arrow)=>{
    const {frame,ball,squad,bounds:field}=rig
    const tag=`${size}v${size} ${kind} side ${side}`
    frame(()=>stay)
    let guard=0
    while(match.getState().phase.kind!=='playing'&&guard++<120){
      const ph=match.getState().phase
      frame(()=>ph.kind==='restart'&&ph.restart.team===1?{move:{x:0,z:0},strike:'pass'}:stay)
    }
    assert.equal(match.getState().phase.kind,'playing',`${tag}: reaches open play`)
    for(let i=0;i<20;i++) frame(()=>stay)
    if(kind==='corner'){
      ball.setTranslation({x:field.halfLength-0.05,y:b.radius,z:side*3},true)
      ball.setLinvel({x:5,y:0,z:0},true)
    }else{
      ball.setTranslation({x:-3,y:b.radius,z:side*(field.halfWidth-0.05)},true)
      ball.setLinvel({x:0,y:0,z:side*5},true)
    }
    for(let i=0;i<40;i++){
      squad.lastTeam=-1
      frame(()=>stay)
      if(match.getState().phase.kind==='restart') break
    }
    const staged=match.getState().phase
    assert.equal(staged.kind,'restart',`${tag}: ball out creates a restart`)
    assert.equal(staged.restart.kind,kind,`${tag}: restart kind`)
    assert.equal(staged.restart.team,1,`${tag}: restart belongs to red`)
    const r=staged.restart
    // Fast-forward the restart movement so the ring is chosen from real set-piece positions.
    squad.moveForRestart(r,field,10)
    const setup={move:arrow,strike:null}
    for(let i=0;i<6;i++) frame(()=>setup)
    squad.moveForRestart(r,field,10)
    frame(()=>setup)
    const human={x:g.playerPosition.x,z:g.playerPosition.z}
    assert.ok(Math.abs(human.x)<=field.halfLength+1.2-PLAYER_CONFIG.radius-0.12+1e-6&&
      Math.abs(human.z)<=field.halfWidth+1.2-PLAYER_CONFIG.radius-0.12+1e-6,`${tag}: taker remains clear of the B40 fence`)
    const gap=Math.hypot(human.x-r.x,human.z-r.z)
    assert.ok(Math.abs(gap-SET_PIECE_CONFIG.stanceGap)<1e-6,`${tag}: taker stands at the correct gap`)
    const alignment=((r.x-human.x)*Math.sin(g.playerFacing)+(r.z-human.z)*Math.cos(g.playerFacing))/gap
    assert.ok(alignment>0.999,`${tag}: player faces the ball, directly behind it in the delivery direction`)
    const minGap=PLAYER_CONFIG.radius+b.radius
    assert.ok(gap>minGap,`${tag}: taker stands clear of the ball (${gap.toFixed(2)} m > ${minGap.toFixed(2)} m)`)
    return {frame,ball,squad,field,r,human,mate:squad.restartMate,tag,minGap}
  }
  const runSetPiecePass=(size,kind,mode,arrow,side=1,power=null)=>{
    return withSeed(1,()=>{
      const rig=createRig({size,difficulty:'normal'})
      const {frame,ball,squad}=rig
      try{
        const {r,human,mate,tag,minGap}=prepareRestart(rig,size,kind,side,arrow)
        const press={move:arrow,strike:mode==='kick'?'kick':'pass',lofted:mode==='loft',through:mode==='through'}
        assert.equal(squad.violation,null,`${tag} ${mode}: no violation before the kick`)
        if(mode!=='kick'&&size>=3) assert.ok(mate,`${tag} ${mode}: ringed teammate selected`)
        if(mode!=='kick'&&mate&&!arrow.x&&!arrow.z){
          const target={x:mate.x+(mode==='through'?2.6:0),z:mate.z}
          assert.ok(segDist(human,{x:r.x,z:r.z},target)>minGap,`${tag} ${mode}: clear lane to the ringed mate`)
        }
        const mateNumber=mate?.number??0
        frame(()=>{
          if(power!==null) g.passPower=power
          return press
        })
        assert.equal(match.getState().phase.kind,'playing',`${tag} ${mode}: release resumes play`)
        assert.equal(squad.violation,null,`${tag} ${mode}: no violation on release`)
        const v=ball.linvel(),horizontal=Math.hypot(v.x,v.z)
        if(mode==='kick'){
          assert.ok(horizontal>10,`${tag} D: kick launches (${horizontal.toFixed(2)} m/s)`)
          if(arrow.x||arrow.z){
            const angle=Math.atan2(arrow.x,arrow.z)
            assert.ok(Math.abs(Math.sin(angle)*v.z-Math.cos(angle)*v.x)/horizontal<0.02,`${tag} D: kick follows the arrow`)
          }
          for(let i=0;i<20;i++){
            frame(()=>stay)
            assert.equal(match.getState().phase.kind,'playing',`${tag} D: stays in play`)
            assert.equal(squad.violation,null,`${tag} D: no violation after release`)
          }
          return true
        }
        assert.ok(squad.untouched,`${tag} ${mode}: untouched set after release`)
        assert.equal(squad.kicker,match.getState().number,`${tag} ${mode}: human taker is the kicker`)
        if(mate){
          const angle=Math.atan2(mate.x-r.x+(mode==='through'?2.6:0),mate.z-r.z)
          assert.ok(Math.abs(Math.sin(angle)*v.z-Math.cos(angle)*v.x)/horizontal<0.02,
            `${tag} ${mode}: pass aims at the ringed teammate`)
        }
        // Corner through passes with 3/4 outfielders can be cut out by blue; still require a clean release.
        const strict=size>=3&&!(kind==='corner'&&mode==='through'&&size<5)
        let received=false
        const frames=size>=3?180:100
        for(let i=0;i<(strict?frames:60);i++){
          frame(()=>stay)
          assert.equal(squad.violation,null,`${tag} ${mode}: no false double touch`)
          const ph=match.getState().phase
          if(ph.kind==='restart') assert.fail(`${tag} ${mode}: unexpected restart ${JSON.stringify(ph.restart)}`)
          if(strict&&g.controllingBall){ received=true; break }
        }
        if(strict){
          assert.ok(received,`${tag} ${mode}: ringed red teammate receives the pass`)
          if(squad.assistSwitchCount===0) assert.equal(match.getState().number,mateNumber,`${tag} ${mode}: ringed teammate takes control`)
          else assert.ok(g.controllingBall&&squad.lastTeam===1&&match.getState().phase.kind==='playing',`${tag} ${mode}: near-ball assist keeps red control`)
          assert.equal(squad.lastTeam,1,`${tag} ${mode}: possession stays red`)
          assert.equal(squad.untouched,null,`${tag} ${mode}: untouched clears on reception`)
        }else if(size<3){
          assert.equal(match.getState().phase.kind,'playing',`${tag} ${mode}: lone taker tap stays in play`)
        }
        return true
      }finally{
        inputManager.clearHeld(); rig.dispose()
      }
    })
  }
  const runDoubleTouch=(kind)=>{
    return withSeed(1,()=>{
      const rig=createRig({size:5,difficulty:'normal'})
      const {frame,ball,squad,bounds:field}=rig
      const tag=`5v5 ${kind} double touch`
      try{
        prepareRestart(rig,5,kind,1,{x:0,z:0})
        frame(()=>({move:{x:0,z:0},strike:'pass'}))
        assert.equal(match.getState().phase.kind,'playing',`${tag}: pass releases`)
        assert.equal(squad.violation,null,`${tag}: clean pass has no violation`)
        assert.equal(Math.abs(squad.kicker),match.getState().number,`${tag}: human is the kicker`)
        // The taker genuinely plays the ball again before any teammate touches it.
        squad.recordTouch(match.getState().number,ball.translation(),field)
        assert.equal(squad.violation?.reason,'twice',`${tag}: second taker touch is a twice violation`)
        frame(()=>stay)
        const ph=match.getState().phase
        assert.equal(ph.kind,'restart',`${tag}: the violation stops play`)
        assert.equal(ph.restart.reason,'twice',`${tag}: restart reason stays twice`)
        assert.equal(ph.restart.kind,'indirect',`${tag}: indirect restart is awarded`)
        assert.equal(ph.restart.team,-1,`${tag}: opponent gets the restart`)
      }finally{
        inputManager.clearHeld(); rig.dispose()
      }
    })
  }
  const arrows=[{x:0,z:0},{x:1,z:0},{x:-1,z:0},{x:0,z:-1},{x:0,z:1}]
  let setPieceCases=0
  for(const kind of ['line','corner']) for(const mode of ['pass','loft','through']){
    for(const size of [3,4,5]) for(const arrow of arrows){
      runSetPiecePass(size,kind,mode,arrow); setPieceCases++
    }
    for(const size of [1,2]){ runSetPiecePass(size,kind,mode,arrows[0]); setPieceCases++ }
  }
  // Both touchlines: opposite side keeps the same safe placement and release.
  for(const kind of ['line','corner']) for(const size of [3,4,5]){
    runSetPiecePass(size,kind,'pass',{x:0,z:0},-1); setPieceCases++
  }
  // D follows the arrow on a throw-in (aimed along the line or into the pitch) without self-deflection.
  for(const [side,arrow] of [[1,{x:1,z:0}],[1,{x:-1,z:0}],[1,{x:0,z:-1}],[-1,{x:-1,z:0}],[-1,{x:0,z:1}]]){
    runSetPiecePass(5,'line','kick',arrow,side); setPieceCases++
  }
  // Low-power passes fly below the open-play dribble speed cap, so the taker must stay guarded and shielded.
  for(const kind of ['line','corner']) for(const arrow of arrows){
    runSetPiecePass(5,kind,'pass',arrow,1,0.02); setPieceCases++
  }
  for(const kind of ['line','corner']) runDoubleTouch(kind)
  console.log('Red set-piece pass release checks passed',setPieceCases,'cases')
}

// F5-01: dead-ball restarts never auto-time-out or flip possession; blue AI still takes its restart.
{
  const {CENTRE_DROP}=await import('./src/game/systems/Restarts.ts')
  setMode(0); setMode(5)
  for(const kind of ['line','corner','keeper','clearance','indirect']){
    beginRestart({kind,team:1,x:0,z:0})
    const started=match.getState().phase
    for(let i=0;i<600;i++) tick(1/60)
    assert.deepEqual(match.getState().phase,started,`${kind} restart keeps team and kind past any timeout`)
    assert.equal('seconds' in match.getState(),false,'Match state exposes no restart countdown')
  }
  withSeed(1,()=>{
    const rig=createRig({size:5,difficulty:'normal'})
    const {frame,ball,bounds:field}=rig
    try {
      frame()
      for(const kind of ['line','corner','clearance','indirect','keeper']){
        resumePlay(); ball.setEnabled(true)
        const r={kind,team:1,x:kind==='corner'?-field.halfLength:(kind==='keeper'||kind==='clearance')?-(field.halfLength-1.9):0,z:kind==='corner'?field.halfWidth:0}
        beginRestart(r)
        for(let i=0;i<300;i++) frame()
        const ph=match.getState().phase
        assert.equal(ph.kind,'restart',`${kind}: dead-ball restart holds past the old 4 s limit`)
        assert.deepEqual([ph.restart.kind,ph.restart.team],[kind,1],`${kind}: stalled restart keeps team and kind`)
        assert.equal(ph.restart.reason,undefined,`${kind}: stalled restart has no late reason`)
      }
    } finally { inputManager.clearHeld(); rig.dispose() }
  })
  withSeed(1,()=>{
    const rig=createRig({size:5,difficulty:'normal'})
    const {frame,ball,bounds:field,squad}=rig
    try {
      frame(); resumePlay(); ball.setEnabled(true)
      squad.lastTeam=1
      ball.setTranslation({x:0,y:b.radius,z:field.halfWidth-0.05},true)
      ball.setLinvel({x:0,y:0,z:4},true)
      let found=false
      for(let i=0;i<12;i++){ frame(); if(match.getState().phase.kind==='restart'){ found=true; break } }
      assert.ok(found,'Ball out creates a restart')
      const restarted=match.getState().phase
      assert.deepEqual([restarted.restart.kind,restarted.restart.team],['line',-1])
      let delay=0
      for(;delay<300;delay++){ if(match.getState().phase.kind==='playing') break; frame() }
      assert.equal(match.getState().phase.kind,'playing','Blue AI still takes its own restart')
      assert.ok(delay>=125&&delay<210,`Blue restart fires after its ~2.2 s delay (${delay} frames)`)
    } finally { inputManager.clearHeld(); rig.dispose() }
  })

  // F5-02: 1v1 and 2v2 kickoffs drop the ball over the centre spot; 3v3+ kickoff is unchanged.
  for(const size of [1,2]) withSeed(1,()=>{
    const rig=createRig({size,difficulty:'normal'})
    const {frame,ball,squad,keepers,bounds:field}=rig
    try {
      frame()
      const phase=match.getState().phase
      assert.equal(phase.kind,'playing',`${size}v${size} kickoff drop starts normal play`)
      assert.equal(squad.untouched,null,`${size}v${size}: no second-touch restriction`)
      assert.equal(squad.violation,null)
      assert.equal(squad.taker,undefined,`${size}v${size}: no designated taker`)
      assert.equal(squad.kicker,0)
      assert.equal(squad.lastTouchId,0)
      assert.equal(squad.active,true,`${size}v${size}: squad active from the drop`)
      const p=ball.translation(),v=ball.linvel()
      assert.ok(Math.abs(p.x)<0.01&&Math.abs(p.z)<0.01,`${size}v${size}: ball over centre spot`)
      assert.ok(Math.abs(p.y-CENTRE_DROP.height)<0.02,`${size}v${size}: ball dropped from height (${p.y})`)
      assert.ok(Math.hypot(v.x,v.y,v.z)<0.01,`${size}v${size}: dropped ball starts at rest`)
      assert.ok(squad.handoff&&Math.abs(squad.handoff.x+CENTRE_DROP.gap)<0.01&&Math.abs(squad.handoff.z)<0.01,`${size}v${size}: human red starts own half near centre`)
      const blue=squad.players.find(q=>q.side<0)
      assert.ok(blue&&blue.x>2.2&&blue.x<=CENTRE_DROP.gap+0.2,`${size}v${size}: blue bot starts own half near centre (${blue?.x})`)
      if(size===2) for(const k of keepers){
        const at=k.body.translation()
        assert.ok(Math.abs(at.x)>field.halfLength-2.2&&Math.abs(at.z)<1,'2v2 keepers stay in their goals')
      }
      frame()
      assert.ok(g.playerPosition.x<0&&Math.abs(g.playerPosition.x+CENTRE_DROP.gap)<0.05,`${size}v${size}: human handoff in own half`)
      let touched=false
      const record=squad.recordTouch.bind(squad)
      squad.recordTouch=(...args)=>{ touched=true; record(...args) }
      for(let i=0;i<240&&!touched;i++) frame()
      assert.ok(touched,`${size}v${size}: first touch starts normal play`)
      assert.equal(match.getState().phase.kind,'playing')
      assert.equal(squad.violation,null)
    } finally { inputManager.clearHeld(); rig.dispose() }
  })
  withSeed(1,()=>{
    const rig=createRig({size:2,difficulty:'normal'})
    const {frame,ball,bounds:field,keepers}=rig
    const line=field.halfLength
    try {
      frame()
      for(const k of keepers) Object.assign(k.motion,{z:1.5,advance:2.5,state:'TRACKING'})
      ball.setEnabled(true)
      ball.setTranslation({x:line-0.4,y:0.5,z:0},true)
      ball.setLinvel({x:12,y:0,z:0},true)
      let scored=false
      for(let i=0;i<40;i++){ frame(); const ph=match.getState().phase; if(ph.kind==='result'&&(ph.result==='goal'||ph.result==='away')){ scored=true; break } }
      assert.ok(scored,'2v2 staged goal through BallStep')
      let reset=false
      for(let i=0;i<240;i++){ frame(); if(match.getState().phase.kind==='playing'){ reset=true; break } }
      assert.ok(reset,'2v2 returns to the centre drop after a goal')
      frame()
      const ph=match.getState().phase
      assert.equal(ph.kind,'playing','2v2 kickoff after goal stays in normal play')
      const p=ball.translation()
      assert.ok(Math.abs(p.x)<0.2&&Math.abs(p.z)<0.2&&p.y>3.5,'2v2 kickoff after goal is a centre drop')
      for(const k of keepers){
        const at=k.body.translation()
        assert.ok(Math.abs(at.x-k.x)<0.6&&Math.abs(at.z)<0.6,`2v2 keeper returns to goal (${at.x},${at.z})`)
        assert.equal(k.motion.state,'READY','2v2 keeper resets to ready stance')
        assert.ok(Math.abs(k.motion.z)<0.2&&Math.abs(k.motion.advance)<0.2,'2v2 keeper motion reset at centre drop')
      }
    } finally { inputManager.clearHeld(); rig.dispose() }
  })
  for(const size of [3,4,5]) withSeed(1,()=>{
    const rig=createRig({size,difficulty:'normal'})
    try {
      rig.frame()
      const ph=match.getState().phase
      assert.equal(ph.kind,'restart',`${size}v${size} kickoff stays a restart`)
      assert.deepEqual([ph.restart.kind,ph.restart.team],['kickoff',1])
      assert.equal(rig.squad.untouched,null)
      assert.ok(rig.squad.kickoffSupport,`${size}v${size} kickoff support stays`)
      assert.ok(rig.squad.handoff,`${size}v${size} kickoff human taker stays`)
      rig.frame()
      assert.equal(match.getState().phase.kind,'restart')
    } finally { inputManager.clearHeld(); rig.dispose() }
  })
}
console.log('F5 restart timer removal and 1v1/2v2 centre drop checks passed')

{
  const state=()=>match.getState(), random=Math.random
  let redGoals=0, blueGoals=0, stalled=0
  for(let size=1;size<=5;size++) for(const difficulty of ['easy','normal','hard']) {
    let touched=false, quiet=0, score=0, taker=0, current=null, age=0
    const at=`${size}v${size} ${difficulty}`
    const result=playMatch({size,difficulty,seed:size,onFrame({ball,squad}){
      if(!squad.watched) {
        const record=squad.recordTouch.bind(squad)
        squad.recordTouch=(...args)=>{ touched=true; record(...args) }
        squad.watched=true
      }
      const {phase:now,goals,away}=state()
      const p=ball.translation()
      assert.ok([p.x,p.y,p.z].every(Number.isFinite),`${at}: ball position`)
      quiet=now.kind!=='playing' || touched ? 0 : quiet+DT
      touched=false
      assert.ok(quiet<10,`${at}: nothing happened for 10 s`)
      const total=goals+away
      assert.ok(total-score===0 || total-score===1 && !taker,`${at}: one goal, one point`)
      if(total>score) {
        const kickoffSide=now.result==='goal'?-1:1
        if(kickoffSide<0) redGoals++
        else blueGoals++
        // 1v1/2v2 restart with a centre drop in open play instead of a kickoff restart.
        taker=size>=3?kickoffSide:0
      }
      score=total
      if(now!==current) {
        if(size<=2&&current?.kind==='result'&&now.kind==='restart') assert.fail(`${at}: 1v1/2v2 kickoff after a goal must be a centre drop, not a restart`)
        if(now.kind==='restart') assert.notEqual(now.restart.reason,'late',`${at}: dead-ball restarts never time out`)
        if(current?.kind==='restart' && now.kind==='restart' && age>=4 && !now.restart.reason) {
          assert.equal(now.restart.team,current.restart.team,`${at}: no automatic restart turnover`)
          assert.equal(now.restart.kind,current.restart.kind,`${at}: stalled restart keeps its kind`)
        }
        if(taker && now.kind==='restart') {
          assert.deepEqual([now.restart.kind,now.restart.team],['kickoff',taker],`${at}: kickoff after a goal`)
          taker=0
        }
        current=now
        age=0
      }
      age+=DT
      if(now.kind==='restart' && now.restart.team>0 && !now.restart.reason && age>4) stalled++
      // Red may take as long as it likes over a restart; blue AI still releases on its own short delay.
      if(now.kind==='restart' && now.restart.team<0 && !now.restart.reason) assert.ok(age<4.1,`${at}: blue restart overran`)
    }})
    assert.ok(result.fullTime,`${at}: reaches full time`)
    assert.equal(result.goals+result.away,score)
  }
  assert.ok(redGoals && blueGoals,'The matches must exercise goals at both ends')
  assert.ok(stalled>0,'Whole matches exercise dead-ball restarts held past the old limit')
  assert.deepEqual(playMatch({seed:7}),playMatch({seed:7}),'One seed, one match')
  assert.equal(Math.random,random)

  const restart=()=>[state().phase.restart?.kind,state().phase.restart?.team]
  // Named cases, each set up by moving the ball.
  const run=(size,check)=>withSeed(1,()=>{
    const rig=createRig({size})
    const put=(x,y,z,vx=0)=>{ rig.ball.setTranslation({x,y,z},true); rig.ball.setLinvel({x:vx,y:0,z:0},true) }
    const open=()=>{ resumePlay(); rig.ball.setEnabled(true) }
    const until=(kind,seconds)=>{
      for(let t=0;t<seconds;t+=DT) { if(state().phase.kind===kind) return t; rig.frame() }
      assert.fail(`No ${kind} within ${seconds} s`)
    }
    rig.frame()
    check({rig,put,open,until})
    rig.dispose()
  })
  run(5,({rig,put,open,until})=>{
    open()
    put(rig.bounds.halfLength-1.6,0.85,0,2)
    rig.frame(undefined,['away-glove'])
    assert.deepEqual(restart(),['keeper',-1],'Blue catches a glove contact')
    until('playing',3)
    assert.ok(rig.ball.linvel().x < -1, 'The throw goes toward midfield')
  })
  for (const side of [-1,1]) run(5,({rig,put,open})=>{
    open()
    const line = rig.bounds.halfLength
    put(side*(line-0.1),0.72,0.8,side*21)
    rig.frame()
    assert.equal(state().phase.result,side===1?'goal':'away')
    let peak = 0
    for(let i=0;i<35;i++) {
      rig.frame()
      peak = Math.max(peak,side*rig.ball.translation().x-line+b.radius)
    }
    assert.ok(peak > rig.pitch.goalDepth && peak < rig.pitch.goalDepth+0.7,'The ball stretches the back net')
    assert.ok(side*rig.ball.linvel().x <= 0,'The net returns the ball')
  })
  run(5,({rig,put,open,until})=>{
    for(const [side,taker] of [[1,-1],[-1,1]]) {
      open()
      put(side*(rig.bounds.halfLength+0.9),0.3,0)
      rig.frame()
      assert.equal(state().phase.result,side>0?'goal':'away')
      until('restart',3.5)
      assert.deepEqual(restart(),['kickoff',taker])
    }
    open()
    rig.squad.lastTeam=-1
    put(0,0.3,rig.bounds.halfWidth+0.9)
    rig.frame()
    assert.deepEqual(restart(),['line',1])
    const stalled=state().phase
    for(let t=0;t<6;t+=DT) rig.frame()
    assert.equal(state().phase,stalled,'A dead-ball kick-in never times out')
    assert.deepEqual(restart(),['line',1])

    open()
    put(-(rig.bounds.halfLength-1.6),0.8,0,-1)
    rig.frame(undefined,['home-glove'])
    assert.deepEqual(restart(),['keeper',1],'A slow ball on the glove is held')
    for (let i=0;i<20;i++) rig.frame()
    const firstHold = rig.ball.translation().x
    for (let i=0;i<75;i++) rig.frame()
    assert.ok(Math.abs(rig.ball.translation().x - firstHold) < 0.02, 'Red keeper stands still without input')
    assert.ok(Math.abs(rig.ball.translation().y-g.homeHands.y) < 0.02)
    inputManager.hold('ArrowRight')
    for (let i=0;i<60;i++) rig.frame()
    assert.ok(rig.ball.translation().x > firstHold + 1.5, 'Human input moves the red keeper while carrying')
    assert.ok(Math.abs(rig.ball.translation().y-g.homeHands.y) < 0.02)
    inputManager.release('ArrowRight')
    for (let i=0;i<20;i++) rig.frame()
    const stopped = rig.ball.translation().x
    for (let i=0;i<20;i++) rig.frame()
    assert.ok(Math.abs(rig.ball.translation().x - stopped) < 0.02, 'Releasing input stops the keeper')


    open()
    rig.squad.lastTeam=-1
    put(-(rig.bounds.halfLength-0.6),0.8,3,-8)
    rig.frame(undefined,['home-glove'])
    assert.equal(state().phase.kind,'playing','A fast ball is not held')
    put(-(rig.bounds.halfLength+0.9),0.3,4)
    rig.frame()
    assert.deepEqual(restart(),['corner',-1])

    // Contacts come after the goal check, so the glove cannot take the goal back.
    open()
    put(-(rig.bounds.halfLength-0.1),0.3,0)
    rig.frame()
    put(-(rig.bounds.halfLength+0.3),0.3,0,-1)
    rig.frame(undefined,['home-glove'])
    assert.equal(state().phase.result,'away')
  })
  run(0,({rig,put,until})=>{
    g.strikeKind='kick'
    const t=until('result',3)
    assert.ok(Math.abs(t-2.5)<0.05)
    assert.equal(state().phase.result,'miss')
    until('playing',2)
    rig.frame()
    put(rig.bounds.halfLength-2.6,0.8,3,-2)
    rig.frame(undefined,['goalkeeper'])
    rig.frame()
    assert.equal(state().phase.result,'save')
  })
  setMode(5)
}
console.log('Whole matches through BallStep passed')

// The cup and 5v5 are one size, but FieldBot names its body before the ball step resets shirt numbers, so each needs its own team.
assert.match(readFileSync('src/game/scene/GameScene.tsx','utf8'),/new Squad\(size\)[^\n]*\[size, cup\]/)

// A level can differ by team size. Only blue reads it.
{
  const {SIZE_CONFIG}=await import('./src/game/core/GameConfig.ts')
  const {blueSkill,startCup}=await import('./src/game/systems/Match.ts')
  const levels=['easy','normal','hard']
  const at=(size,level)=>{ setDifficulty(level); return blueSkill(size) }
  setMode(0)
  setMode(5)
  for(let size=1;size<=5;size++) {
    for(const level of levels) if(!SIZE_CONFIG[size]?.[level]) assert.deepEqual(at(size,level),DIFFICULTY_CONFIG[level])
    assert.ok(at(size,'hard').chase>=at(size,'normal').chase && at(size,'normal').chase>=at(size,'easy').chase)
  }

  // The cup final is Khó whatever the player chose.
  const saved=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>'2',setItem(){}}})
  setDifficulty('easy')
  startCup()
  assert.deepEqual(blueSkill(5),{...DIFFICULTY_CONFIG.hard,...SIZE_CONFIG[5].hard})
  if(saved) Object.defineProperty(globalThis,'localStorage',saved)
  else delete globalThis.localStorage

  // How far a red teammate runs towards a loose ball in half a second.
  const run=(size,level)=>{
    setMode(0)
    setMode(size)
    setDifficulty(level)
    const squad=new Squad(size), world=new R.World({x:0,y:0,z:0})
    const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,b.radius,0))
    const bot=squad.players.find(p=>p.side>0)
    for(const other of squad.players) Object.assign(other,{x:other.side*13,z:8,cooldown:9})
    Object.assign(bot,{x:0,z:-6,cooldown:0})
    Object.assign(g,{controllingBall:false,strikeKind:null})
    g.playerPosition.set(-12,0,8)
    squad.active=true
    for(let i=0;i<30;i++) squad.update(ball,bounds,1/60)
    world.free()
    return bot.z+6
  }
  const usual=run(5,'normal')
  assert.ok(usual>1)
  for(const size of [3,4,5]) for(const level of levels) assert.equal(run(size,level),usual)
  setMode(0)
  setMode(5)
  setDifficulty('normal')
}
// The chosen level survives a reload. The cup and the challenge leave it alone.
{
  const {readLevel,startCup}=await import('./src/game/systems/Match.ts')
  const saved=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const items=new Map(), key='san-phui-level'
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>items.get(key)??null,setItem:(key,value)=>items.set(key,value)}})
  for (const level of ['hard','easy','normal']) {
    setDifficulty(level)
    assert.equal(items.get(key),level)
    assert.equal(readLevel(),level)
  }
  for (const bad of [null,'','HARD','2','toString','__proto__']) {
    items.set(key,bad)
    assert.equal(readLevel(),'normal',String(bad))
  }
  setDifficulty('hard')
  startCup()
  startChallenge()
  assert.equal(items.get(key),'hard')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){ throw new Error('blocked') }})
  assert.equal(readLevel(),'normal')
  setDifficulty('easy')
  assert.equal(match.getState().difficulty,'easy')
  if(saved) Object.defineProperty(globalThis,'localStorage',saved)
  else delete globalThis.localStorage
  setMode(0)
  setMode(5)
  setDifficulty('normal')
}
console.log('Team size level checks passed')

// The on-screen stick moves, sprints and aims.
{
  const stop=inputManager.attach()
  inputManager.setAim(0)
  inputManager.setStick({x:0.4,z:0})
  assert.deepEqual(inputManager.getMoveDirection(),{x:0.4,z:0},'A light push is slow')
  assert.ok(!inputManager.isSprinting())
  assert.equal(inputManager.shotDirection(),0)
  inputManager.setStick({x:0.6,z:-0.8})
  assert.ok(inputManager.isSprinting())
  assert.equal(inputManager.shotDirection(),-1)
  inputManager.hold('KeyD')
  inputManager.setStick(null)
  assert.deepEqual(inputManager.getMoveDirection(),{x:0,z:0})
  assert.ok(!inputManager.isSprinting())
  assert.equal(inputManager.shotDirection(),-1,'Letting go keeps the aim')
  assert.equal(inputManager.readCharge().key,'KeyD','Lifting one thumb leaves the other alone')
  inputManager.setStick({x:0.1,z:0.1})
  assert.equal(inputManager.shotDirection(),-1,'A resting thumb does not aim')
  inputManager.setStick({x:1,z:0.1})
  assert.equal(inputManager.shotDirection(),0)
  inputManager.clearQueue()
  assert.equal(inputManager.getMoveDirection().x,1,'A new restart does not drop the stick')
  window.dispatchEvent(new Event('blur'))
  assert.deepEqual(inputManager.getMoveDirection(),{x:0,z:0})
  inputManager.setAim(0)
  stop()
  const {fitZoom}=await import('./src/game/camera/BroadcastMotion.ts')
  for(const [w,h] of [[1440,900],[1024,768],[667,375]]) assert.ok(fitZoom(w/h,camera.matchHalfWidth)>=camera.closeZoom,'Wide screens keep their match camera')
  assert.ok(fitZoom(390/844,camera.matchHalfWidth)<0.7)
}
console.log('Touch stick checks passed')

// The blue keeper takes a ball off the human's feet, so running it into the goal is not a winning plan.
{
  const {runInPlayer}=await import('./match-sim.mjs')
  // A sprinting ball 0.6 m in front of the blue keeper, one frame.
  const meet=(size,dribbled,check)=>withSeed(1,()=>{
    const rig=createRig({size})
    rig.frame()
    resumePlay()
    rig.ball.setEnabled(true)
    rig.frame() // The first frame's reset parks the keeper position.
    const keeper=size>1 ? g.keeperPosition : {x:rig.bounds.halfLength-1,z:0}
    rig.ball.setTranslation({x:keeper.x-0.6,y:b.radius,z:keeper.z},true)
    rig.ball.setLinvel({x:0,y:0,z:7},true)
    g.controllingBall=dribbled
    rig.frame()
    check(rig)
    rig.dispose()
  })
  meet(5,true,rig=>{
    assert.equal(match.getState().phase.kind,'playing','Proximity is not a save')
    const glove = rig.keepers[0].rig.sides[0].hand
    rig.ball.setTranslation({x:glove.x-0.2,y:glove.y,z:glove.z},true)
    rig.ball.setLinvel({x:1,y:0,z:0},true)
    for(let i=0;i<4 && match.getState().phase.kind==='playing';i++) rig.frame()
    assert.deepEqual([match.getState().phase.restart?.kind,match.getState().phase.restart?.team],['keeper',-1])
    for(let t=0;t<4 && match.getState().phase.kind==='restart';t+=DT) rig.frame()
    assert.equal(match.getState().phase.kind,'playing')
    for(let t=0;t<0.3;t+=DT) rig.frame()
    assert.equal(match.getState().phase.kind,'playing','The throw leaves the keeper')
    assert.ok(rig.ball.translation().x<rig.bounds.halfLength-2.5,'Blue throws it out')
  })
  // Struck balls are saved by contact only. 1v1 and the challenge have no keeper who holds.
  for(const [size,dribbled] of [[5,false],[1,true],[0,true]]) {
    meet(size,dribbled,()=>assert.equal(match.getState().phase.kind,'playing',`size ${size}`))
  }

  // The same ball is a shot when struck, and no reason to dive when dribbled.
  const reach=controllingBall=>{
    const motion=new KeeperMotion()
    const ball={controllingBall,ballPosition:{x:11,y:b.radius,z:1},ballVelocity:{x:7,y:0,z:0}}
    let most=0
    for(let i=0;i<60;i++) { motion.update(ball,13,p.goalWidth,DT,false); most=Math.max(most,motion.reach) }
    return most
  }
  assert.equal(reach(true),0,'A dribble starts no dive')
  assert.ok(reach(false)>0.9,'A shot does')

  // A dribble that rolls loose is still a dribble until somebody strikes it.
  const motion=new KeeperMotion()
  const loose={controllingBall:true,strikeId:1,ballPosition:{x:7,y:b.radius,z:1},ballVelocity:{x:9,y:0,z:0}}
  const run=()=>{ for(let i=0;i<30;i++) motion.update(loose,13,p.goalWidth,DT,false) }
  run()
  loose.controllingBall=false
  run()
  assert.equal(motion.events,0,'A knock-on is not a shot')
  loose.strikeId=2
  run()
  assert.ok(motion.events>0,'A struck ball is')

  // Run-in drift guard: 24 deterministic seeds through the mirrored headless assist must stay
  // strictly under 50% (G-05/P6-05) and actually exercise the assist (not a vacuous gate).
  const runInSeeds=24
  let wins=0, assistMatches=0, assistSwitches=0
  for(let seed=1;seed<=runInSeeds;seed++) {
    let prev=0, seen=0
    const result=playMatch({size:3,seed,player:runInPlayer,onFrame({squad}){
      const count=squad.assistSwitchCount
      if(count>prev){ assistSwitches+=count-prev; seen+=count-prev }
      prev=count
    }})
    wins+=result.goals>result.away
    if(seen>0) assistMatches++
  }
  assert.ok(wins<runInSeeds/2,`Only running at goal won ${wins} of ${runInSeeds} (${Math.round(100*wins/runInSeeds)}%, must stay <50%)`)
  assert.ok(assistMatches>0&&assistSwitches>0,`Run-in matches exercised the mirrored near-ball assist (${assistMatches}/${runInSeeds}, ${assistSwitches} switches)`)
  console.log(`Run-in guard: 3v3 normal won ${wins} of ${runInSeeds}; mirrored assist fired in ${assistMatches} matches (${assistSwitches} switches)`)
  setMode(5)
}
console.log('Blue keeper checks passed')

{
  setMode(0)
  setMode(5)
  const keeper = new KeeperMotion()
  const attack = { controllingBall:true, ballPosition:{x:line-2.6,y:0.17,z:0}, ballVelocity:{x:0,y:0,z:0} }
  for (let i=0;i<45;i++) keeper.update(attack,line-0.6,p.goalWidth,1/60,false)
  assert.ok(keeper.advance > 1 && keeper.scoop > 0.8, 'Close down a dribble and lower the gloves')
  const high = new KeeperMotion()
  const flight = { controllingBall:false, ballPosition:{x:line-7.6,y:1.3,z:0}, ballVelocity:{x:14,y:3.5,z:0} }
  let peak = 0, jumped = false, sawPrepare = false
  for(let i=0;i<42;i++) {
    high.update(flight,line-0.6,p.goalWidth,1/60,false)
    peak = Math.max(peak, high.y)
    jumped ||= high.technique === 'jumpCatch' && high.state === 'JUMP_CATCH'
    sawPrepare ||= high.state === 'PREPARE_SAVE'
    flight.ballPosition.x += 14/60
    flight.ballPosition.y += flight.ballVelocity.y/60
    flight.ballVelocity.y -= 9.81/60
  }
  assert.ok(sawPrepare && jumped, 'A high central shot goes through preparation into a jump catch')
  assert.ok(peak > 0.85, 'The keeper leaves the ground to intercept a high central shot')
  assert.equal(high.invalidTransitions, 0, 'Jump catch uses legal state transitions')
  console.log('Keeper footwork, catches, throws and jumps passed')
}

// F2: the human controls the red goalkeeper while he holds the ball.
{
  const {KEEPER_CARRY_CONFIG:carry}=await import('./src/game/core/GameConfig.ts')
  const {keeperConfig}=await import('./src/game/systems/KeeperConfig.ts')
  const {onGameEvent}=await import('./src/game/core/GameEvents.ts')
  const {chargeKick}=await import('./src/game/systems/KickControl.ts')
  const {runInPlayer}=await import('./match-sim.mjs')
  const {Quaternion}=await import('three')
  const resetRuntime=()=>{
    inputManager.clearHeld()
    g.keeperMove=null
    g.ballPosition.set(0,0,0); g.ballVelocity.set(0,0,0); g.ballAngularVelocity.set(0,0,0)
    g.controllingBall=false; g.curveTime=0; g.playerVelocity.set(0,0,0); g.fieldPlayers=[]
  }
  const fakeRuntime=()=>({
    ballPosition:{x:-(line-1.85),y:0.94,z:0}, ballVelocity:{x:0,y:0,z:0}, ballAngularVelocity:{x:0,y:0,z:0},
    controllingBall:false, curveTime:0, curveAngle:0, curveAcceleration:0,
    fieldPlayers:[], playerPosition:{x:-line,y:0,z:0}, playerFacing:Math.PI/2, keeperMove:null,
  })
  const fresh=()=>{
    const m=new KeeperMotion()
    m.line=line; m.halfWidth=bounds.halfWidth; m.height=p.goalHeight
    return m
  }
  const redRestart={kind:'keeper',team:1,x:-(line-1.85),z:0}
  const worldX=m=>-(line-1)+m.advance, worldZ=m=>-m.z

  // Direct carry motion: all four directions, acceleration, stop, facing and penalty-arc clamps.
  setMode(0); setMode(5); resumePlay(); beginRestart(redRestart)
  const {PENALTY_RADIUS}=await import('./src/game/core/FieldBounds.ts')
  const post=p.goalWidth/2
  const inner=PENALTY_RADIUS-carry.areaMargin
  const depthOf=m=>1+m.advance
  const arcDist=m=>Math.hypot(depthOf(m),Math.max(0,Math.abs(m.z)-post))
  const insideArc=m=>arcDist(m)<=inner+1e-6
  {
    const idle=fresh(), rt=fakeRuntime()
    for(let i=0;i<60;i++) idle.update(rt,line-1,p.goalWidth,DT,false,1,1)
    assert.equal(idle.state,'HOLDING_BALL','Red keeper holds the ball')
    assert.ok(Math.abs(idle.advance)<1e-9 && Math.abs(idle.z)<1e-9,'No-input red keeper stays put (no auto-walk)')
    assert.equal(idle.invalidTransitions,0,'No invalid transitions while holding')
  }
  const runDir=(dir,advance,frames)=>{ const m=fresh(), rt=fakeRuntime(); m.advance=advance; rt.keeperMove=dir; for(let i=0;i<frames;i++) m.update(rt,line-1,p.goalWidth,DT,false,1,1); return m }
  const right=runDir({x:1,z:0},0.5,60), left=runDir({x:-1,z:0},3.5,60), up=runDir({x:0,z:-1},1.5,60), down=runDir({x:0,z:1},1.5,60)
  const startRight=-(line-1)+0.5, startLeft=-(line-1)+3.5, startSide=-(line-1)+1.5
  assert.ok(worldX(right)>startRight+2.5 && Math.abs(worldZ(right))<0.05,'Right input moves red keeper toward +X')
  assert.ok(worldX(left)<startLeft-2.5 && Math.abs(worldZ(left))<0.05,'Left input moves red keeper toward -X')
  assert.ok(worldZ(up)<-2.5 && Math.abs(worldX(up)-startSide)<0.05,'Up input moves red keeper toward -Z')
  assert.ok(worldZ(down)>2.5 && Math.abs(worldX(down)-startSide)<0.05,'Down input moves red keeper toward +Z')
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
  assert.ok(Math.abs(wrap(right.yaw))<0.05,'Right movement faces +X')
  assert.ok(Math.abs(Math.abs(wrap(left.yaw))-Math.PI)<0.05,'Left movement faces -X')
  assert.ok(Math.abs(up.yaw-Math.PI/2)<0.05,'Up movement faces -Z')
  assert.ok(Math.abs(down.yaw+Math.PI/2)<0.05,'Down movement faces +Z')
  for(const m of [right,left,up,down]) {
    assert.ok(Math.abs(Math.hypot(m.forward,m.lateral)-carry.speed)<0.02,`Carry speed is ${carry.speed} m/s`)
    assert.ok(carry.speed>=3 && carry.speed<=4 && carry.acceleration>=14,'Carry tuning in the F2 window')
    assert.equal(m.invalidTransitions,0,'Carry direction transitions stay legal')
  }
  {
    const m=fresh(), rt=fakeRuntime()
    const v=[]
    for(let i=0;i<30;i++){ rt.keeperMove={x:1,z:0}; m.update(rt,line-1,p.goalWidth,DT,false,1,1); v.push(m.forward) }
    const accel=Math.max(...v.map((value,i)=>i?(value-v[i-1])/DT:value/DT))
    assert.ok(accel>=14 && accel<=carry.acceleration+1,`Carry acceleration ${accel}`)
    assert.ok(Math.abs(v.at(-1)-carry.speed)<0.01,'Carry reaches steady speed')
    rt.keeperMove={x:0,z:0}
    let frames=0
    while(Math.hypot(m.forward,m.lateral)>=0.05 && frames<30){ m.update(rt,line-1,p.goalWidth,DT,false,1,1); frames++ }
    assert.ok(frames<=15,'Carry stops quickly when input is released')
  }
  {
    const m=fresh(), rt=fakeRuntime(); rt.keeperMove={x:1,z:1}
    const speeds=[]
    for(let i=0;i<60;i++){ m.update(rt,line-1,p.goalWidth,DT,false,1,1); if(i>30) speeds.push(Math.hypot(m.forward,m.lateral)) }
    assert.ok(speeds.every(s=>Math.abs(s-carry.speed)<0.05),'Diagonal carry is normalized to carry speed')
    assert.ok(Math.abs(Math.abs(m.forward)-Math.SQRT1_2*carry.speed)<0.05 && Math.abs(Math.abs(m.lateral)-Math.SQRT1_2*carry.speed)<0.05,'Diagonal components share speed')
  }
  // Clamps: the carry stays inside the 6 m penalty arc around the posts, never behind the goal line
  // and never anywhere near the centre line/touchlines (same area as Restarts.inArea).
  const centre=runDir({x:1,z:0},1.5,400), behind=runDir({x:-1,z:0},1.5,400), sideUp=runDir({x:0,z:-1},1.5,400), sideDown=runDir({x:0,z:1},1.5,400)
  assert.ok(insideArc(centre) && depthOf(centre)<=inner+1e-6 && depthOf(centre)>inner-0.05,'Keeper stops at the penalty arc depth')
  assert.ok(worldX(centre)<0 && Math.abs(worldX(centre))<line-carry.goalMargin,'Keeper never crosses the centre line')
  assert.ok(worldX(behind)>=-line+carry.goalMargin-1e-6 && worldX(behind)>-line,`Keeper never goes behind the own goal line (${worldX(behind).toFixed(4)} vs ${(-line+carry.goalMargin).toFixed(4)})`)
  assert.ok(depthOf(behind)>=carry.goalMargin-1e-6,'Keeper respects the goal-line carry margin')
  for(const m of [sideUp,sideDown]) {
    assert.ok(insideArc(m),'Lateral carry stays inside the penalty arc')
    assert.ok(Math.abs(worldZ(m))<bounds.halfWidth-carry.areaMargin,'Keeper stays inside the touchlines')
    assert.ok(Math.abs(m.lateral)<=carry.speed+1e-6,'Clamped lateral speed does not exceed carry speed')
    assert.ok(worldX(m)<0 && worldX(m)>-line,'Lateral carry stays between the own goal line and the centre line')
  }
  assert.ok(Math.abs(centre.forward)<=carry.speed+1e-6 && Math.abs(behind.forward)<1e-6,'Clamped outward depth speed is stopped')
  for(const m of [centre,behind,sideUp,sideDown]) assert.equal(m.invalidTransitions,0,'Clamped carry transitions stay legal')
  // Many headings from inside the area: never escapes the margin arc, centre line or touchline.
  {
    let worstArc=0, minDepth=Infinity, maxLateral=0
    for(let i=0;i<16;i++) {
      const angle=i*Math.PI/8
      const m=fresh(), rt=fakeRuntime(); m.advance=2.5; rt.keeperMove={x:Math.cos(angle),z:Math.sin(angle)}
      for(let j=0;j<300;j++) {
        m.update(rt,line-1,p.goalWidth,DT,false,1,1)
        const depth=depthOf(m), dist=arcDist(m)
        assert.ok(depth>0 && depth<line,'Carry depth stays in front of the goal line and in the own half')
        assert.ok(worldX(m)<0,'Carry never reaches the centre line')
        assert.ok(Math.abs(worldZ(m))<bounds.halfWidth,'Carry never reaches the touchline')
        assert.ok(inArea({x:worldX(m),z:worldZ(m)},1,bounds),'Carry point satisfies Restarts.inArea')
        assert.ok(dist<=inner+1e-6,`Heading ${i} escapes the penalty arc margin (${dist.toFixed(3)} > ${inner})`)
        worstArc=Math.max(worstArc,dist); minDepth=Math.min(minDepth,depth); maxLateral=Math.max(maxLateral,Math.abs(worldZ(m)))
      }
      assert.equal(m.invalidTransitions,0,`Heading ${i} carry transitions stay legal`)
    }
    assert.ok(worstArc>inner-0.06,'Carry can reach the penalty arc boundary')
    assert.ok(minDepth>=carry.goalMargin-1e-6,'Carry never crosses the goal-line floor')
    assert.ok(maxLateral<post+inner-1e-6 && maxLateral<bounds.halfWidth,'Carry lateral extent stays inside the arc and touchlines')
  }
  // Hold entry at the shallow goal-line floor remains legal inside the arc (no snap/escape).
  {
    const m=fresh(), rt=fakeRuntime(); m.advance=(carry.goalMargin-0.35)-1
    rt.keeperMove={x:0,z:0}
    for(let i=0;i<10;i++) m.update(rt,line-1,p.goalWidth,DT,false,1,1)
    assert.ok(insideArc(m) && depthOf(m)>=carry.goalMargin-0.35-1e-6,'Shallow hold entry stays inside the arc')
  }
  // Shallow collect below the carry margin: no first-frame snap, no retreat behind the floor, can walk out.
  let shallowReport=null
  {
    const m=fresh(), rt=fakeRuntime()
    m.advance=(carry.goalMargin-0.35)-(1) // depth = goalMargin - 0.35, shallower than carry goalMargin
    const beforeDepth=1+m.advance
    m.update(rt,line-1,p.goalWidth,DT,false,1,1)
    const firstJump=Math.abs((1+m.advance)-beforeDepth)
    assert.ok(firstJump<=carry.speed*DT+1e-9,`Hold entry does not snap the keeper (${beforeDepth} -> ${1+m.advance})`)
    rt.keeperMove={x:-1,z:0}
    m.update(rt,line-1,p.goalWidth,DT,false,1,1)
    assert.ok(Math.abs((1+m.advance)-beforeDepth)<=carry.speed*DT+1e-9,'A shallow keeper cannot retreat further')
    assert.ok(1+m.advance>0,'A shallow keeper stays in front of the goal line')
    rt.keeperMove={x:1,z:0}
    for(let i=0;i<40;i++) m.update(rt,line-1,p.goalWidth,DT,false,1,1)
    assert.ok(1+m.advance>=carry.goalMargin,'A shallow keeper walks forward out of the carry margin')
    assert.equal(m.invalidTransitions,0,'Shallow hold entry transitions stay legal')
    shallowReport={beforeDepth:Number(beforeDepth.toFixed(3)),firstJump:Number(firstJump.toFixed(4)),after:Number((1+m.advance).toFixed(3)),invalidTransitions:m.invalidTransitions}
  }
  // Blue keeper AI hold still walks the ball out on its own.
  resumePlay(); beginRestart({kind:'keeper',team:-1,x:line-1.85,z:0})
  {
    const blue=fresh(), rt=fakeRuntime()
    for(let i=0;i<60;i++) blue.update(rt,line-1,p.goalWidth,DT,false,1,-1)
    assert.ok(blue.advance>0.5,'Blue keeper AI still advances while holding')
    assert.equal(blue.invalidTransitions,0,'Blue AI hold transitions stay legal')
  }
  // Ring selection and pass angle use the keeper's current position once he has moved.
  {
    setMode(0); setMode(5)
    const squad=new Squad(5)
    const r={kind:'keeper',team:1,x:-(line-1.85),z:0}
    const reds=squad.players.filter(p=>p.side===1)
    for(const p of squad.players){ p.x=p.side*8; p.z=p.number*0.5 }
    const near=reds[0], far=reds[1], third=reds[2]
    near.x=r.x+5.25; near.z=0
    far.x=-1; far.z=2
    if(third){ third.x=5; third.z=-6 }
    const moved={x:-6,z:0}
    const movedAngle=squad.aimRestart(r,{x:0,z:0},false,false,moved)
    assert.equal(squad.restartMate,far,'Ring selection uses the current keeper position')
    assert.ok(Math.abs(movedAngle-Math.atan2(far.x-moved.x,far.z-moved.z))<1e-9,'Pass angle uses the current keeper position')
    const oldAngle=squad.aimRestart(r,{x:0,z:0},false,false)
    assert.equal(squad.restartMate,near,'The stale restart spot would ring the near mate')
    assert.ok(Math.abs(oldAngle-Math.atan2(near.x-r.x,near.z-r.z))<1e-9)
  }
  // Defensive state guard: commit() never locks from an illegal state.
  {
    const guard=fresh()
    guard.state='RECOVERY'
    guard.locked=false; guard.attempts=0; guard.technique=null; guard.selectedAction=null
    guard.commit('diveLowLeft',0.4,0.6,0.2)
    assert.equal(guard.state,'RECOVERY','Illegal commit keeps the previous state')
    assert.equal(guard.locked,false,'Illegal commit does not lock the keeper')
    assert.equal(guard.attempts,0,'Illegal commit does not count an attempt')
    assert.equal(guard.technique,null,'Illegal commit does not set a technique')
    assert.equal(guard.selectedAction,null,'Illegal commit does not set an action')
    assert.equal(guard.saveElapsed,0,'Illegal commit does not start a save timeline')
  }

  const captureRed=(size=3,difficulty='normal')=>withSeed(1,()=>{
    resetRuntime()
    const rig=createRig({size,difficulty})
    const {ball,bounds:field,frame}=rig
    const half=field.halfLength
    g.ballPosition.copy(ball.translation()); g.ballVelocity.set(0,0,0); g.controllingBall=false
    frame()
    resumePlay()
    ball.setEnabled(true)
    ball.setTranslation({x:-(half-1.85),y:0.8,z:0},true)
    ball.setLinvel({x:-1,y:0,z:0},true)
    g.ballPosition.copy(ball.translation()); g.ballVelocity.copy(ball.linvel())
    frame(undefined,['home-glove'])
    assert.deepEqual([match.getState().phase.kind,match.getState().phase.restart?.kind,match.getState().phase.restart?.team],['restart','keeper',1],'Red keeper catches and holds')
    return rig
  })
  const holdRig=(size=3)=>{
    resetRuntime()
    const rig=createRig({arena:true,size,difficulty:'normal'})
    const {ball,frame,keepers}=rig
    const half=rig.bounds.halfLength
    g.ballPosition.copy(ball.translation()); g.ballVelocity.set(0,0,0); g.controllingBall=false
    frame()
    resumePlay()
    ball.setEnabled(false)
    beginRestart({kind:'keeper',team:1,x:-(half-1.85),z:0})
    const red=keepers.find(k=>k.x<0)
    red.motion.advance=2 // start inside the penalty arc with room in every direction
    for(let i=0;i<12;i++) frame()
    return {...rig, red}
  }

  // Rig/ball/collider integration with the touch stick path, gait naturalness and error bounds.
  const dirs=[
    {name:'right',stick:{x:1,z:0},axis:'x',sign:1,yaw:0},
    {name:'left',stick:{x:-1,z:0},axis:'x',sign:-1,yaw:Math.PI},
    {name:'up',stick:{x:0,z:-1},axis:'z',sign:-1,yaw:Math.PI/2},
    {name:'down',stick:{x:0,z:1},axis:'z',sign:1,yaw:-Math.PI/2},
  ]
  const jointNames=['Hips','Spine','Head','LeftArm','RightArm','LeftForearm','RightForearm','LeftThigh','RightThigh','LeftShin','RightShin']
  const gaitReport={}
  for(const dir of dirs) withSeed(1,()=>{
    const rig=holdRig(3)
    const {ball,frame,red}=rig
    const {motion,rig:model}=red
    inputManager.setStick(dir.stick)
    const start={x:model.root.position.x,z:model.root.position.z}
    let targetErr=0, handsErr=0, bodyErr=0, maxGlove=0, maxPelvis=0, maxJoint=0, maxYawStep=0, roll=0
    let strideMin=Infinity, strideMax=-Infinity, bankMin=Infinity, bankMax=-Infinity, pitchMin=Infinity, pitchMax=-Infinity
    const feet=model.proxies.filter(p=>p.part==='foot')
    const foot=feet.map(()=>({min:Infinity,max:-Infinity}))
    const joints=jointNames.map(name=>model.root.getObjectByName(name))
    const prevQ=joints.map(j=>j.getWorldQuaternion(new Quaternion()).clone())
    const q=new Quaternion(), prevGlove=model.sides.map(s=>s.hand.clone()), prevPelvis=model.root.position.clone()
    let prevYaw=motion.yaw
    try {
      for(let i=0;i<45;i++){
        frame()
        const p=ball.translation(), hands=g.homeHands
        targetErr=Math.max(targetErr,Math.hypot(p.x-(hands.x+carry.holdOffset),p.y-hands.y,p.z-hands.z))
        handsErr=Math.max(handsErr,Math.hypot(p.x-hands.x,p.y-hands.y,p.z-hands.z))
        const bodyAt=red.body.translation(), centre=model.center
        bodyErr=Math.max(bodyErr,Math.hypot(bodyAt.x-centre.x,bodyAt.y-centre.y,bodyAt.z-centre.z))
        const gloveJump=Math.max(prevGlove[0].distanceTo(model.sides[0].hand),prevGlove[1].distanceTo(model.sides[1].hand))
        const pelvisJump=prevPelvis.distanceTo(model.root.position)
        maxGlove=Math.max(maxGlove,gloveJump); maxPelvis=Math.max(maxPelvis,pelvisJump)
        for(let j=0;j<joints.length;j++){ joints[j].getWorldQuaternion(q); maxJoint=Math.max(maxJoint,prevQ[j].angleTo(q)); prevQ[j].copy(q) }
        model.sides.forEach((s,k)=>prevGlove[k].copy(s.hand)); prevPelvis.copy(model.root.position)
        maxYawStep=Math.max(maxYawStep,Math.abs(motion.yaw-prevYaw)); prevYaw=motion.yaw
        roll=Math.max(roll,Math.abs(model.root.rotation.x),Math.abs(model.root.rotation.z))
        strideMin=Math.min(strideMin,motion.stride); strideMax=Math.max(strideMax,motion.stride)
        bankMin=Math.min(bankMin,motion.bank); bankMax=Math.max(bankMax,motion.bank)
        pitchMin=Math.min(pitchMin,motion.pitch); pitchMax=Math.max(pitchMax,motion.pitch)
        feet.forEach((proxy,k)=>{ foot[k].min=Math.min(foot[k].min,proxy.at.y-proxy.radius); foot[k].max=Math.max(foot[k].max,proxy.at.y-proxy.radius) })
      }
      const moved=model.root.position
      const travel=dir.axis==='x'?moved.x-start.x:moved.z-start.z
      const sideways=dir.axis==='x'?moved.z-start.z:moved.x-start.x
      assert.ok(travel*dir.sign>1.0,`${dir.name}: keeper translates while carrying (${travel})`)
      assert.ok(Math.abs(sideways)<0.12,`${dir.name}: movement stays on its axis`)
      assert.ok(targetErr<=0.05,`${dir.name}: held ball tracks the hands (${targetErr})`)
      assert.ok(handsErr<=0.05,`${dir.name}: held ball stays at the hands (${handsErr})`)
      assert.ok(bodyErr<0.2,`${dir.name}: collider follows the carried keeper (${bodyErr})`)
      assert.ok(Math.abs(wrap(motion.yaw-dir.yaw))<0.2,`${dir.name}: keeper faces movement`)
      assert.ok(maxYawStep<=keeperConfig.turn*DT+1e-4,`${dir.name}: yaw turn stays capped`)
      assert.ok(maxGlove<=0.7 && maxPelvis<=0.7 && maxJoint<=0.9,`${dir.name}: carry pose continuity glove ${maxGlove} pelvis ${maxPelvis} joint ${maxJoint}`)
      assert.ok(roll<1e-9,`${dir.name}: root stays upright`)
      assert.ok(strideMax-strideMin>0.5,`${dir.name}: stride advances while walking (${strideMax-strideMin})`)
      assert.ok(Math.max(...foot.map(f=>f.max-f.min))>0.03,`${dir.name}: foot lifts while walking`)
      assert.ok(dir.axis==='z'?bankMax-bankMin>0.1:pitchMax-pitchMin>0.1,`${dir.name}: weight shifts into the carry`)
      gaitReport[dir.name]={travel:Number(travel.toFixed(2)),stride:Number((strideMax-strideMin).toFixed(2)),footLift:Number(Math.max(...foot.map(f=>f.max-f.min)).toFixed(3)),bank:Number((bankMax-bankMin).toFixed(3)),pitch:Number((pitchMax-pitchMin).toFixed(3)),targetErr:Number(targetErr.toFixed(4)),handsErr:Number(handsErr.toFixed(4)),bodyErr:Number(bodyErr.toFixed(3))}
    } finally { inputManager.clearHeld(); rig.dispose() }
  })

  // 3v3 touch path: stick moves the keeper, S charges/releases a short pass from the moved spot,
  // the outfield human stays parked and controls play again after release; D long throw fires once.
  withSeed(1,()=>{
    const rig=captureRed(3)
    const {ball,frame,keepers,squad}=rig
    const red=keepers.find(k=>k.x<0)
    const mate=squad.players.find(p=>p.side===1)
    for(let i=0;i<10;i++) frame(()=>({move:{x:0,z:0},strike:null}))
    const parked={x:g.playerPosition.x,z:g.playerPosition.z}
    const keeperStartX=ball.translation().x
    inputManager.setStick({x:1,z:0})
    let kicks=0
    const off=onGameEvent(e=>{ if(e.kind==='kick') kicks++ })
    const control=()=>{
      const charge=inputManager.readCharge()
      const s=chargeKick(charge,true,false,DT)
      return { move:inputManager.getMoveDirection(), strike:s }
    }
    try {
      for(let i=0;i<60;i++) frame(control)
      assert.ok(ball.translation().x>keeperStartX+2.5,'Touch stick moves red keeper toward +X')
      assert.ok(Math.hypot(g.playerPosition.x-parked.x,g.playerPosition.z-parked.z)<1e-6,'Outfield human stays parked while keeper carries')
      inputManager.setStick({x:0,z:0})
      for(let i=0;i<10;i++) frame(control)
      // Place a red outlet 8.4 m ahead of the moved keeper: underarm range from the current spot.
      const ballAt=ball.translation()
      mate.x=ballAt.x+8.4; mate.z=ballAt.z
      for(const other of squad.players) if(other!==mate){ other.x=line-4; other.z=other.side*3 }
      const strikeStartX=ballAt.x
      inputManager.hold('KeyS')
      let released=false, delivery=null
      for(let i=0;i<90;i++){
        if(i===20) inputManager.release('KeyS')
        frame(control)
        if(red.motion.delivery) delivery=red.motion.delivery
        if(match.getState().phase.kind==='playing'){ released=true; break }
      }
      assert.ok(released,'S release resumes play from the moved keeper')
      assert.equal(kicks,1,'Release strikes the ball exactly once')
      assert.equal(delivery,'underarm','Delivery range is chosen from the keeper current position')
      assert.ok(ball.translation().x>strikeStartX-0.5 && g.strikeOrigin.x>strikeStartX-1.2,'Pass leaves from the moved keeper position, not the old restart spot')
      assert.ok(Math.hypot(ball.linvel().x,ball.linvel().z)>6,'Short pass leaves with pass speed')
      // The human regains the outfield avatar and can move it again.
      inputManager.setStick({x:1,z:0})
      for(let i=0;i<30;i++) frame(control)
      assert.ok(Math.hypot(g.playerPosition.x-parked.x,g.playerPosition.z-parked.z)>0.4,'Outfield control returns after release')
      assert.notEqual(red.motion.state,'DISTRIBUTION','S release leaves DISTRIBUTION')
      assert.equal(red.motion.invalidTransitions,0,'S release has no invalid state transitions')
    } finally { off(); inputManager.clearHeld(); rig.dispose() }
  })
  withSeed(1,()=>{
    const rig=captureRed(3)
    const {ball,frame,keepers}=rig
    const red=keepers.find(k=>k.x<0)
    for(let i=0;i<10;i++) frame(()=>({move:{x:0,z:0},strike:null}))
    inputManager.setStick({x:1,z:0})
    let kicks=0
    const off=onGameEvent(e=>{ if(e.kind==='kick') kicks++ })
    const control=()=>{
      const charge=inputManager.readCharge()
      const s=chargeKick(charge,true,false,DT)
      return { move:inputManager.getMoveDirection(), strike:s }
    }
    try {
      for(let i=0;i<30;i++) frame(control)
      const movedX=ball.translation().x
      inputManager.setStick({x:0,z:0})
      inputManager.hold('KeyD')
      let released=false, delivery=null
      for(let i=0;i<90;i++){
        if(i===18) inputManager.release('KeyD')
        frame(control)
        if(red.motion.delivery) delivery=red.motion.delivery
        if(match.getState().phase.kind==='playing'){ released=true; break }
      }
      assert.ok(released,'D release resumes play')
      assert.equal(kicks,1,'Long throw strikes exactly once')
      assert.equal(delivery,'punt','D long throw from the moved keeper is a punt')
      assert.ok(ball.translation().x>movedX-0.5 && Math.hypot(ball.linvel().x,ball.linvel().z)>14,'Punt leaves from the moved spot at long range')
      let postState=null
      for(let i=0;i<4;i++){ frame(control); if(i===0) postState=red.motion.state }
      assert.notEqual(postState,'DISTRIBUTION','D release leaves DISTRIBUTION immediately')
      assert.equal(red.motion.invalidTransitions,0,'D release has no invalid state transitions')
    } finally { off(); inputManager.clearHeld(); rig.dispose() }
  })

  // Close deflection/rebound returns on target in the first frames after S/D release:
  // the keeper must leave DISTRIBUTION immediately and stay able to react and save.
  const deflectionReport=[]
  const deflectionScene = (key) => withSeed(1,()=>{
    const rig=captureRed(3)
    const {ball,bounds,frame,keepers,squad}=rig
    const line=bounds.halfLength
    const red=keepers.find(k=>k.x<0)
    const motion=red.motion
    const control=()=>{
      const charge=inputManager.readCharge()
      const s=chargeKick(charge,true,false,DT)
      return { move:inputManager.getMoveDirection(), strike:s }
    }
    try {
      // Park the outfield human and freeze squad AI so the trajectory is deterministic.
      squad.update=()=>{}
      squad.handoff={x:line-2,z:7,facing:Math.PI/2}
      frame(control)
      g.fieldPlayers=[]
      for(let i=0;i<10;i++) frame(control)
      inputManager.setStick({x:1,z:0})
      for(let i=0;i<55;i++) frame(control)
      inputManager.setStick({x:0,z:0})
      for(let i=0;i<5;i++) frame(control)
      let delivery=null, released=false
      inputManager.hold(key)
      for(let i=0;i<100;i++){
        if(i===18) inputManager.release(key)
        const before=match.getState().phase
        frame(control)
        if(motion.delivery) delivery=motion.delivery
        const now=match.getState().phase
        if(before.kind==='restart' && now.kind==='playing'){
          released=true
          break
        }
      }
      assert.ok(released,`${key}: released from the moved keeper`)
      assert.ok(delivery,`${key}: delivery selected`)
      assert.equal(motion.state,'DISTRIBUTION',`${key}: release frame is still in DISTRIBUTION wind-up`)
      const p=ball.translation()
      // A nearby parked opponent deflects the ball back toward the red goal on target.
      const opp=squad.players.find(q=>q.side===-1)
      for(const q of squad.players){ q.cooldown=9; q.x=line-2; q.z=q.side*7 }
      opp.x=p.x+2.75; opp.z=0
      // Ball has just rebounded off the parked opponent: it is at the contact side moving back on target.
      ball.setTranslation({x:p.x+2.25,y:0.78,z:0},true)
      ball.setLinvel({x:-9,y:1.2,z:0},true)
      g.ballPosition.copy(ball.translation()); g.ballVelocity.copy(ball.linvel()); g.ballAngularVelocity.set(0,0,0)
      g.controllingBall=false
      const beforeAttempts=motion.attempts
      let firstState=null, sawAttempt=false, sawSaveState=false, lockedEver=false, maxInvalid=0
      for(let i=0;i<90;i++){
        frame(control)
        if(i===0) firstState=motion.state
        maxInvalid=Math.max(maxInvalid,motion.invalidTransitions)
        if(motion.state==='PREPARE_SAVE'||motion.attempts>beforeAttempts) sawAttempt=true
        if(motion.technique||motion.selectedAction) sawSaveState=true
        if(motion.locked) lockedEver=true
      }
      assert.notEqual(firstState,'DISTRIBUTION',`${key}: keeper leaves DISTRIBUTION on the first release frame`)
      assert.ok(firstState==='READY'||firstState==='TRACKING'||firstState==='POSITIONING',`${key}: first post-release state is legal (${firstState})`)
      assert.equal(motion.invalidTransitions,0,`${key}: no invalid transitions after deflection`)
      assert.equal(maxInvalid,0,`${key}: no invalid transitions during deflection`)
      assert.ok(sawAttempt&&motion.attempts>beforeAttempts,`${key}: keeper reacts and attempts the return`)
      assert.ok(sawSaveState&&lockedEver,`${key}: return triggers a committed save`)
      assert.equal(motion.locked,false,`${key}: keeper is not left locked`)
      assert.notEqual(motion.state,'DISTRIBUTION',`${key}: keeper is not stuck in DISTRIBUTION`)
      deflectionReport.push({key,delivery,firstState,attemptsBefore:beforeAttempts,attemptsAfter:motion.attempts,saveState:motion.state,locked:motion.locked,invalidTransitions:motion.invalidTransitions})
    } finally { inputManager.clearHeld(); rig.dispose() }
  })
  deflectionScene('KeyS')
  deflectionScene('KeyD')

  // No 4 s turnover: a keeper holding the ball keeps it for as long as the human likes.
  withSeed(1,()=>{
    const rig=captureRed(5)
    const {ball,frame,keepers}=rig
    const redMotion=keepers.find(k=>k.x<0).motion
    inputManager.setStick({x:1,z:0})
    try {
      for(let i=0;i<380;i++){
        if(i===150) inputManager.clearHeld()
        frame()
        const phase=match.getState().phase
        assert.equal(phase.kind,'restart',`Keeper hold stays a restart past the old limit (frame ${i})`)
        assert.equal(phase.restart.kind,'keeper','Keeper hold keeps its kind')
        assert.equal(phase.restart.team,1,'Keeper hold keeps the same team')
        assert.equal(phase.restart.reason,undefined,'Keeper hold has no late reason')
        assert.ok(Math.abs(ball.translation().y-g.homeHands.y)<0.08,'Ball stays in the keeper hands')
      }
    } finally { inputManager.clearHeld(); rig.dispose() }
    assert.equal(redMotion.invalidTransitions,0,'Red keeper carry/long hold has no invalid transitions')
  })
  withSeed(1,()=>{
    const rig=captureRed(3)
    const {frame}=rig
    const player=runInPlayer(), before=g.strikeId
    let playing=false
    try {
      for(let i=0;i<140;i++){ frame(player); if(match.getState().phase.kind==='playing'){ playing=true; break } }
    } finally { inputManager.clearHeld(); rig.dispose() }
    assert.ok(playing,'Scripted red player releases the keeper hold')
    assert.ok(g.strikeId>before,'Scripted release goes through strikeBall')
  })

  // Pause/blur drop held movement keys and charges.
  {
    assert.match(readFileSync('src/game/core/GameLoop.ts','utf8'),/clearHeld\(\)/,'Paused loop clears held movement keys')
    inputManager.hold('ArrowRight'); inputManager.setStick({x:1,z:0}); inputManager.hold('KeyD')
    assert.ok(inputManager.getMoveDirection().x>0)
    assert.ok(chargeKick(inputManager.readCharge(),true,false,0.1)===null && match.getState().power>0.05)
    inputManager.clearHeld()
    assert.deepEqual(inputManager.getMoveDirection(),{x:0,z:0},'Pause drops held movement')
    assert.equal(inputManager.readCharge().key,null,'Pause drops held charge')
    assert.equal(chargeKick(inputManager.readCharge(),true,false,0.1),null)
    assert.equal(match.getState().power,0,'Dropped charge shows no power')
    // Blur and visibility loss drop the same held movement and charge.
    const detach=inputManager.attach()
    inputManager.hold('ArrowRight'); inputManager.setStick({x:0,z:1}); inputManager.hold('KeyD')
    assert.ok(inputManager.getMoveDirection().z>0 && inputManager.readCharge().key==='KeyD')
    window.dispatchEvent(new Event('blur'))
    assert.deepEqual(inputManager.getMoveDirection(),{x:0,z:0},'Blur drops held movement')
    assert.equal(inputManager.readCharge().key,null,'Blur drops held charge')
    inputManager.hold('ArrowLeft'); inputManager.setStick({x:1,z:0}); inputManager.hold('KeyS')
    window.dispatchEvent(new Event('visibilitychange'))
    assert.deepEqual(inputManager.getMoveDirection(),{x:0,z:0},'Hidden page drops held movement')
    assert.equal(inputManager.readCharge().key,null,'Hidden page drops held charge')
    detach()
  }
  console.log('Keeper hold control checks passed',JSON.stringify({gait:gaitReport,shallow:shallowReport,deflections:deflectionReport}))
  setMode(0); setMode(5)
}

// F3: roster source of truth and scorer attribution.
{
  const {ROSTER,SHIRT_NUMBERS,playerName,playerTag}=await import('./src/game/core/Roster.ts')
  const seenNames=new Set()
  for(const team of [1,-1]) for(const number of SHIRT_NUMBERS){
    const name=playerName(team,number)
    assert.equal(name,ROSTER[team][number],`roster entry ${team}/${number}`)
    assert.ok(name.length>0,`roster name ${team}/${number} is empty`)
    assert.ok(/[\u00C0-\u1EF9]/.test(name),`roster name ${team}/${number} keeps Vietnamese diacritics`)
    seenNames.add(name)
    const tag=playerTag(team,number)
    assert.equal(tag,`#${number} · ${name.toUpperCase()}`,`tag ${team}/${number}`)
    assert.ok(tag.includes(name.toUpperCase()),`uppercase tag keeps diacritics ${tag}`)
  }
  assert.equal(seenNames.size,10,'all roster names are unique')
  assert.equal(playerName(1,1),'Bảo')
  assert.equal(playerName(1,10),'Tuấn')
  assert.equal(playerName(-1,1),'Sơn')
  assert.equal(playerName(-1,10),'Dũng')
  assert.equal(playerName(1,99),'Cầu thủ #99','unknown number falls back safely')
  assert.equal(playerName(-1,2),'Cầu thủ #2')
  assert.equal(playerTag(1,99),'#99 · CẦU THỦ #99')
  assert.equal(playerName(0,10),playerName(1,10),'non-negative team resolves to home roster')

  const at=(x,z)=>({x,y:b.radius,z})
  const over=[at(line-0.2,0),at(line+0.4,0)]
  const out=[at(0.2-line,0),at(-line-0.4,0)]
  const scorer=()=>match.getState().scorer
  setMode(0); setMode(5)
  // Direct score fallback uses the scoring team's #10; reset/new match clear it.
  score('goal')
  assert.deepEqual(scorer(),{team:1,number:10,ownGoal:false,name:playerName(1,10)},'direct goal fallback scorer')
  resetPlay()
  assert.equal(scorer(),null,'resetPlay clears scorer')
  score('away')
  assert.deepEqual(scorer(),{team:-1,number:10,ownGoal:false,name:playerName(-1,10)},'direct away fallback scorer')
  resetPlay()
  const squad=new Squad(5)
  // Human goal through the signed last-touch id.
  squad.recordTouch(10,{x:0,z:0},bounds)
  assert.equal(judgeBall(...over,p,b.radius,squad),null)
  assert.equal(match.getState().phase.result,'goal')
  assert.deepEqual(scorer(),{team:1,number:10,ownGoal:false,name:playerName(1,10)},'human goal scorer')
  resetPlay()
  assert.equal(scorer(),null)
  // AI red goal.
  squad.recordTouch(7,{x:0,z:0},bounds)
  judgeBall(...over,p,b.radius,squad)
  assert.deepEqual(scorer(),{team:1,number:7,ownGoal:false,name:playerName(1,7)},'AI red scorer')
  resetPlay()
  // Blue goal.
  squad.recordTouch(-9,{x:0,z:0},bounds)
  judgeBall(...out,p,b.radius,squad)
  assert.equal(match.getState().phase.result,'away')
  assert.deepEqual(scorer(),{team:-1,number:9,ownGoal:false,name:playerName(-1,9)},'blue scorer')
  resetPlay()
  // Own goals from either side.
  squad.recordTouch(-4,{x:0,z:0},bounds)
  judgeBall(...over,p,b.radius,squad)
  assert.deepEqual(scorer(),{team:-1,number:4,ownGoal:true,name:playerName(-1,4)},'blue own goal')
  resetPlay()
  squad.recordTouch(4,{x:0,z:0},bounds)
  judgeBall(...out,p,b.radius,squad)
  assert.deepEqual(scorer(),{team:1,number:4,ownGoal:true,name:playerName(1,4)},'red own goal')
  resetPlay()
  // No known touch falls back deterministically; keepers are #1.
  squad.reset()
  assert.equal(squad.lastTouchId,0,'squad reset clears last touch')
  judgeBall(...over,p,b.radius,squad)
  assert.deepEqual(scorer(),{team:1,number:10,ownGoal:false,name:playerName(1,10)},'unknown touch fallback')
  resetPlay()
  squad.recordTouch(1,{x:0,z:0},bounds)
  judgeBall(...over,p,b.radius,squad)
  assert.deepEqual(scorer(),{team:1,number:1,ownGoal:false,name:playerName(1,1)},'home keeper scorer is #1')
  resetPlay()
  squad.recordTouch(-1,{x:0,z:0},bounds)
  judgeBall(...over,p,b.radius,squad)
  assert.deepEqual(scorer(),{team:-1,number:1,ownGoal:true,name:playerName(-1,1)},'away keeper own goal is #1')
  resetPlay()
  // Save/miss and a new mode clear scorer; result keeps it until reset.
  setMode(0); setMode(5)
  score('goal')
  assert.ok(scorer(),'scorer kept during result')
  assert.equal(match.getState().phase.kind,'result','result phase holds the scorer')
  setMode(4)
  assert.equal(scorer(),null,'new match clears scorer')
  setMode(5)
  score('save')
  assert.equal(scorer(),null,'save result clears scorer')
  resetPlay()
  score('miss')
  assert.equal(scorer(),null,'miss result clears scorer')
  resetPlay()
  // BallStep touched-name mapping: human uses match number, bots keep sign, keepers are #1, other bodies do not overwrite.
  withSeed(1,()=>{
    const rig=createRig({arena:true,size:5})
    const {frame,squad:matchSquad}=rig
    try {
      frame(); resumePlay(); frame()
      frame(undefined,['human-player'])
      assert.equal(matchSquad.lastTouchId,match.getState().number,'human touch uses match number')
      frame(undefined,['7'])
      assert.equal(matchSquad.lastTouchId,7,'red bot touch keeps signed id')
      frame(undefined,['-9'])
      assert.equal(matchSquad.lastTouchId,-9,'blue bot touch keeps signed id')
      frame(undefined,['home-keeper'])
      assert.equal(matchSquad.lastTouchId,1,'home keeper touch is #1')
      frame(undefined,['away-glove'])
      assert.equal(matchSquad.lastTouchId,-1,'away keeper touch is #1 with sign')
      frame(undefined,['goal-frame'])
      assert.equal(matchSquad.lastTouchId,-1,'non-player body does not overwrite the last toucher')
    } finally { rig.dispose() }
  })
  console.log('Roster and scorer attribution passed',JSON.stringify({names:[...seenNames],tags:[playerTag(1,10),playerTag(-1,9)]}))
  setMode(0); setMode(5)
}

// F4: goal celebration timing and pure goal-camera controller.
{
  const {celebrationDuration,celebrationElapsed,celebrationProgress}=await import('./src/game/systems/Match.ts')
  const {GoalCamera,impactPoint,GOAL_CAMERA_IMPACT_DURATION,GOAL_CAMERA_RETURN_DURATION}=await import('./src/game/camera/GoalCamera.ts')

  // Practice/challenge keep the 1.65 s celebration; matches use 2.8 s.
  setMode(0)
  assert.equal(celebrationDuration(),1.65,'practice celebration stays 1.65 s')
  score('goal',0,10)
  assert.equal(celebrationDuration(),1.65)
  assert.equal(celebrationElapsed(),0)
  tick(1.6)
  assert.ok(!celebrationOver(),'practice celebration not over at 1.6 s')
  tick(0.05)
  assert.ok(celebrationOver(),'practice celebration over at 1.65 s')
  assert.equal(celebrationProgress(),1)
  resetPlay()

  setMode(5)
  assert.equal(celebrationDuration(),2.8,'match celebration is 2.8 s')
  tick(0.5)
  score('goal',0,10)
  assert.equal(match.getState().phase.result,'goal')
  assert.equal(celebrationElapsed(),0,'celebration starts at zero')
  assert.equal(celebrationProgress(),0)
  const clockBefore=match.getState().clock
  tick(0.5)
  assert.ok(Math.abs(celebrationElapsed()-0.5)<1e-9,'celebration elapsed follows game time')
  assert.ok(Math.abs(celebrationProgress()-0.5/2.8)<1e-9,'celebration progress follows elapsed')
  assert.equal(match.getState().clock,clockBefore,'match clock stays frozen during result')
  // Pause freezes the cinematic timeline; manual tick while paused does not advance it.
  togglePause()
  tick(1)
  assert.equal(match.getState().paused,true)
  assert.equal(celebrationElapsed(),0.5,'celebration elapsed frozen while paused')
  assert.ok(Math.abs(celebrationProgress()-0.5/2.8)<1e-9)
  togglePause()
  tick(2.2)
  assert.ok(!celebrationOver(),'match celebration not over at 2.7 s')
  assert.ok(celebrationProgress()>0.95 && celebrationProgress()<1)
  tick(0.1)
  assert.ok(celebrationOver(),'match celebration over at 2.8 s')
  assert.equal(celebrationProgress(),1)
  assert.equal(resetPlay().team,-1,'kickoff after a red goal still goes to blue')
  assert.equal(phase(),'playing')
  assert.equal(celebrationElapsed(),0,'playing phase has no result elapsed')
  assert.equal(celebrationProgress(),0)
  // R/reset during the result still works before the celebration ends.
  score('goal',0,10)
  tick(0.4)
  assert.ok(!celebrationOver())
  assert.equal(resetPlay().team,-1,'early reset during result still works')
  assert.equal(phase(),'playing')
  // 1v1 matches also use the match cinematic length.
  setMode(1)
  assert.equal(celebrationDuration(),2.8,'1v1 uses match celebration duration')

  // GoalCamera keyframes, bounds, side mirroring, scorer targeting and fallback.
  const pitch={halfLength:line,halfWidth:pitchHalfWidth,goalWidth:p.goalWidth,goalHeight:p.goalHeight,goalDepth:p.goalDepth}
  const keeperX=line-1
  const sceneBase=(over={})=>({
    duration:2.8, elapsed:0, goalSide:1,
    scorer:{team:1,number:10,ownGoal:false}, controlledNumber:10,
    playerPosition:{x:-4,z:2},
    fieldPlayers:[{x:-4,z:2,side:1,number:10},{x:6,z:-1,side:1,number:7},{x:8,z:0,side:-1,number:9}],
    keepers:[{team:1,x:-keeperX,z:0},{team:-1,x:keeperX,z:0}],
    ballPosition:{x:line+0.3,y:0.8,z:1.4},
    netImpact:{y:0.85,z:1.4,speed:18,delay:0.05},
    pitch,
    ...over,
  })
  const camera=new GoalCamera()
  const finitePose=pose=>[
    pose.position.x,pose.position.y,pose.position.z,pose.target.x,pose.target.y,pose.target.z,
    pose.zoom,pose.fov,pose.progress,pose.blend,pose.shake,pose.anchor.x,pose.anchor.z,
  ].every(Number.isFinite)
  assert.equal(GOAL_CAMERA_IMPACT_DURATION,0.8)
  assert.ok(GOAL_CAMERA_RETURN_DURATION>0 && GOAL_CAMERA_RETURN_DURATION<0.8)

  const idle=camera.sample(sceneBase({elapsed:-0.1}))
  assert.equal(idle.active,false); assert.equal(idle.phase,'idle'); assert.equal(idle.blend,1); assert.ok(finitePose(idle))
  const start=camera.sample(sceneBase({elapsed:0}))
  assert.equal(start.active,true); assert.equal(start.phase,'impact'); assert.equal(start.blend,0)
  assert.equal(start.progress,0); assert.ok(start.shake>0); assert.ok(finitePose(start))
  const midImpact=camera.sample(sceneBase({elapsed:0.4}))
  assert.equal(midImpact.phase,'impact')
  assert.ok(Math.abs(midImpact.position.x)>Math.abs(start.position.x),'impact camera pushes in toward the goal')
  assert.ok(midImpact.zoom>start.zoom,'impact zoom pushes in')
  assert.ok(midImpact.shake<start.shake && midImpact.shake>0,'impact shake decays')
  const lateImpact=camera.sample(sceneBase({elapsed:0.799}))
  const heroStart=camera.sample(sceneBase({elapsed:0.8}))
  assert.equal(lateImpact.phase,'impact','impact lasts until 0.8 s')
  assert.equal(heroStart.phase,'hero','hero phase starts at 0.8 s')
  assert.ok(Math.hypot(heroStart.position.x-lateImpact.position.x,heroStart.position.y-lateImpact.position.y,heroStart.position.z-lateImpact.position.z)<0.2,'impact-to-hero boundary is continuous')

  // Hero framing targets the scorer: human red, AI red, AI blue, keeper, and goalmouth fallback.
  const heroHuman=camera.sample(sceneBase({elapsed:1.4,fieldPlayers:[{x:5,z:5,side:1,number:10},{x:6,z:-1,side:1,number:7}]}))
  assert.ok(Math.hypot(heroHuman.target.x+4,heroHuman.target.z-2)<0.5,'human scorer position, including its 0.12 m framing offset')
  const heroRedAi=camera.sample(sceneBase({elapsed:1.4,scorer:{team:1,number:7,ownGoal:false}}))
  assert.ok(Math.hypot(heroRedAi.target.x-6,heroRedAi.target.z+1)<0.5,'AI red scorer framed')
  const heroBlueAi=camera.sample(sceneBase({elapsed:1.4,goalSide:-1,scorer:{team:-1,number:9,ownGoal:false}}))
  assert.ok(Math.hypot(heroBlueAi.target.x-8,heroBlueAi.target.z)<0.5,'AI blue scorer framed')
  const heroKeeper=camera.sample(sceneBase({elapsed:1.4,goalSide:-1,scorer:{team:-1,number:1,ownGoal:true}}))
  assert.ok(Math.hypot(heroKeeper.target.x-keeperX,heroKeeper.target.z)<0.7,'keeper scorer framed')
  const heroFallback=camera.sample(sceneBase({elapsed:1.4,scorer:null}))
  assert.ok(heroFallback.anchor.fallback,'missing scorer uses fallback')
  assert.ok(Math.abs(heroFallback.anchor.x-(line-2.4))<1e-6,'fallback sits in the goalmouth area')
  assert.ok(Math.hypot(heroFallback.target.x-heroFallback.anchor.x,heroFallback.target.z-heroFallback.anchor.z)<0.5,'fallback camera targets the goalmouth')
  const heroMissing=camera.sample(sceneBase({elapsed:1.4,scorer:{team:1,number:99,ownGoal:false}}))
  assert.ok(heroMissing.anchor.fallback,'unknown scorer number falls back')

  // Side mirroring across the YZ plane: x flips, z stays.
  const plusHero=camera.sample(sceneBase({elapsed:1.4,goalSide:1,scorer:{team:1,number:7,ownGoal:false},fieldPlayers:[{x:7,z:1.5,side:1,number:7}]}))
  const minusHero=camera.sample(sceneBase({elapsed:1.4,goalSide:-1,scorer:{team:-1,number:7,ownGoal:false},fieldPlayers:[{x:-7,z:1.5,side:-1,number:7}]}))
  assert.ok(Math.abs(plusHero.position.x+minusHero.position.x)<1e-6,'hero camera mirrors in x')
  assert.ok(Math.abs(plusHero.position.z-minusHero.position.z)<1e-6,'hero camera keeps z')
  assert.ok(Math.abs(plusHero.target.x+minusHero.target.x)<1e-6,'hero target mirrors in x')
  const plusImpact=camera.sample(sceneBase({elapsed:0.3,goalSide:1}))
  const minusImpact=camera.sample(sceneBase({elapsed:0.3,goalSide:-1}))
  assert.ok(Math.abs(plusImpact.position.x+minusImpact.position.x)<1e-6,'impact camera mirrors in x')
  assert.ok(Math.abs(plusImpact.position.z-minusImpact.position.z)<1e-6,'impact camera keeps z')

  // Every sampled keyframe is finite, grounded and inside the pitch/interval bounds.
  for(const t of [0,0.1,0.25,0.4,0.6,0.79,0.8,0.95,1.2,1.8,2.3,2.5,2.7,2.79]){
    const pose=camera.sample(sceneBase({elapsed:t}))
    assert.ok(pose.active,`active at ${t}`)
    assert.ok(finitePose(pose),`finite camera at ${t}`)
    assert.ok(pose.position.y>=0.7&&pose.position.y<=12,`camera above ground at ${t}`)
    assert.ok(Math.abs(pose.position.x)<=line-0.8,`camera inside pitch x at ${t} (${pose.position.x})`)
    assert.ok(Math.abs(pose.position.z)<=pitchHalfWidth-0.88,`camera inside pitch z at ${t} (${pose.position.z})`)
    assert.ok(pose.zoom>=0.8&&pose.zoom<=2.4,`zoom range at ${t}`)
    assert.ok(pose.target.y>=0.1&&pose.target.y<=4.1,`target y at ${t}`)
  }
  const blendEarly=camera.sample(sceneBase({elapsed:2.3})).blend
  const blendMid=camera.sample(sceneBase({elapsed:2.5})).blend
  const blendLate=camera.sample(sceneBase({elapsed:2.7})).blend
  const complete=camera.sample(sceneBase({elapsed:2.8}))
  assert.equal(blendEarly,0,'no return blend before the last 0.45 s')
  assert.ok(blendMid>0&&blendLate>blendMid&&blendLate<1,'return blend advances smoothly')
  assert.equal(complete.active,false,'camera completes at the celebration end')
  assert.equal(complete.phase,'idle')
  assert.equal(complete.blend,1,'completed controller returns broadcast weight 1')
  assert.equal(complete.progress,1)
  assert.ok(finitePose(complete))
  // Reduced motion stays on the broadcast framing; partial/empty scenes stay finite.
  const reducedPose=camera.sample(sceneBase({elapsed:1.2,reducedMotion:true}))
  assert.equal(reducedPose.active,false,'reduced motion disables the cinematic camera')
  assert.equal(reducedPose.blend,1); assert.equal(reducedPose.shake,0); assert.equal(reducedPose.phase,'idle')
  const bare=camera.sample({duration:2.8,elapsed:1.5,goalSide:-1})
  assert.equal(bare.active,true); assert.ok(finitePose(bare),'partial scene stays finite')
  const zero=camera.sample({duration:0,elapsed:0,goalSide:1})
  assert.equal(zero.active,false); assert.ok(finitePose(zero))

  // Impact framing tracks the real ball once it is inside the goal and frames it near screen centre.
  const inGoalScene=sceneBase({elapsed:0.3,ballPosition:{x:line+0.6,y:0.75,z:1.7},netImpact:{y:1.1,z:1.1,speed:16,delay:0.05}})
  const framed=impactPoint(inGoalScene)
  assert.ok(Math.abs(framed.x-(line+0.6))<1e-6 && Math.abs(framed.y-0.75)<1e-6 && Math.abs(framed.z-1.7)<1e-6,'impact point uses the real ball inside the goal')
  const framedPose=camera.sample(inGoalScene)
  assert.ok(Math.hypot(framedPose.target.x-framed.x,framedPose.target.y-framed.y,framedPose.target.z-framed.z)<1e-6,'impact camera targets the ball/impact point')
  const flightPose=camera.sample(sceneBase({elapsed:0.3,ballPosition:{x:line-3.6,y:0.8,z:2.2},netImpact:{y:1.25,z:-1.1,speed:16,delay:0.05}}))
  assert.ok(Math.abs(flightPose.target.z+1.1)<0.01 && Math.abs(flightPose.target.y-1.25)<0.01,'impact target uses netImpact while the ball is in flight')
  const {PerspectiveCamera,Vector3}=await import('three')
  const desktop=new PerspectiveCamera(44,1280/800,0.1,200)
  desktop.zoom=framedPose.zoom
  desktop.position.set(framedPose.position.x,framedPose.position.y,framedPose.position.z)
  desktop.lookAt(framedPose.target.x,framedPose.target.y,framedPose.target.z)
  desktop.updateProjectionMatrix(); desktop.updateMatrixWorld()
  const focusNdc=new Vector3(framed.x,framed.y,framed.z).project(desktop)
  assert.ok(Math.abs(focusNdc.x)<0.35 && Math.abs(focusNdc.y)<0.35 && focusNdc.z<1,`impact focus near centre (${focusNdc.x.toFixed(2)}, ${focusNdc.y.toFixed(2)})`)
  const phoneView=new PerspectiveCamera(44,844/390,0.1,200)
  phoneView.zoom=framedPose.zoom
  phoneView.position.copy(desktop.position)
  phoneView.lookAt(framedPose.target.x,framedPose.target.y,framedPose.target.z)
  phoneView.updateProjectionMatrix(); phoneView.updateMatrixWorld()
  const phoneNdc=new Vector3(framed.x,framed.y,framed.z).project(phoneView)
  assert.ok(Math.abs(phoneNdc.x)<0.5 && Math.abs(phoneNdc.y)<0.5,'impact focus stays on screen on phone landscape')

  // 1v1 uses the small goals: impact/fallback targets stay inside the small goal mouth.
  const smallPitch={halfLength:line,halfWidth:pitchHalfWidth,goalWidth:1.6,goalHeight:1.2,goalDepth:0.9}
  const smallBall=impactPoint(sceneBase({elapsed:0.3,pitch:smallPitch,ballPosition:{x:line+0.5,y:0.6,z:0.62},netImpact:{y:0.75,z:0.55,speed:14,delay:0.04}}))
  assert.ok(Math.abs(smallBall.z)<=smallPitch.goalWidth/2+0.2 && smallBall.y<=smallPitch.goalHeight,'1v1 ball impact point stays in the small goal mouth')
  const smallPredicted=impactPoint(sceneBase({elapsed:0.3,pitch:smallPitch,ballPosition:{x:line-2.6,y:0.6,z:2.2},netImpact:{y:2.5,z:1.4,speed:14,delay:0.04}}))
  assert.ok(Math.abs(smallPredicted.z)<=smallPitch.goalWidth/2-0.2+1e-9,'predicted 1v1 impact z stays inside the small goal')
  assert.ok(smallPredicted.y<=smallPitch.goalHeight-0.12+1e-9,'predicted 1v1 impact y stays below the small crossbar')
  const smallImpact=camera.sample(sceneBase({elapsed:0.3,pitch:smallPitch,ballPosition:{x:line+0.5,y:0.6,z:0.62}}))
  assert.ok(finitePose(smallImpact) && Math.abs(smallImpact.target.z)<=smallPitch.goalWidth/2+0.2,'1v1 impact camera target inside the small goal')
  const smallHero=camera.sample(sceneBase({elapsed:1.4,pitch:smallPitch,scorer:null,fieldPlayers:[],ballPosition:{x:line+0.4,y:0.6,z:0.4}}))
  assert.ok(smallHero.anchor.fallback && Math.abs(smallHero.anchor.z)<=smallPitch.goalWidth/2,'1v1 fallback anchor inside the small goal mouth')
  assert.ok(smallHero.position.y>=0.7 && Math.abs(smallHero.position.x)<=line-0.8 && Math.abs(smallHero.position.z)<=pitchHalfWidth-0.88,'1v1 hero camera stays inside bounds')

  // Keepers freeze while play is stopped, so result duration (1.65 s vs 2.8 s) cannot change kickoff.
  {
    const runtime={controllingBall:false,ballPosition:{x:8,y:0.4,z:1.0},ballVelocity:{x:13,y:2.5,z:-1.2},ballAngularVelocity:{x:0,y:0,z:0},curveTime:0,curveAngle:0,curveAcceleration:0,fieldPlayers:[],playerPosition:{x:0,y:0,z:0},playerFacing:0,keeperMove:null}
    const m=new KeeperMotion(); m.line=line; m.halfWidth=bounds.halfWidth; m.height=p.goalHeight
    let active=false
    for(let i=0;i<45;i++){
      runtime.ballPosition.x=8+i*13/60
      runtime.ballPosition.y=0.4+runtime.ballVelocity.y*i/60-4.905*(i/60)**2
      m.update(runtime,line-1,p.goalWidth,DT,false)
      if(m.state!=='READY'||m.attempts>0||m.advance>0.05) active=true
    }
    assert.ok(active,'keeper is active before play stops')
    const summarize=k=>JSON.stringify(Object.fromEntries(Object.entries(k).filter(([,v])=>typeof v==='number'||typeof v==='string'||typeof v==='boolean').sort()))
    const before=summarize(m)
    for(let i=0;i<100;i++) m.update(runtime,line-1,p.goalWidth,DT,true)
    assert.equal(summarize(m),before,'keeper simulation freezes while play is stopped')
    for(let i=0;i<68;i++) m.update(runtime,line-1,p.goalWidth,DT,true)
    assert.equal(summarize(m),before,'extra result time does not change keeper state')
    assert.equal(m.invalidTransitions,0,'frozen keeper adds no invalid transitions')
    m.update(runtime,line-1,p.goalWidth,DT,false)
    assert.notEqual(summarize(m),before,'keeper resumes once play restarts')

    // Whole-rig check: two identical matches reach a goal; one waits 1.65 s, the other 2.8 s of result.
    const still=()=>({move:{x:0,z:0},strike:null})
    const runResult=(resultFrames)=>withSeed(1,()=>{
      const sim=createRig({size:3,difficulty:'normal'})
      const {frame,ball,keepers:simKeepers,bounds:simBounds}=sim
      const simLine=simBounds.halfLength
      const spawn={...ball.translation()}
      try {
        frame(still); resumePlay(); ball.setEnabled(true); frame(still)
        ball.setTranslation({x:simLine-0.5,y:0.85,z:1.2},true)
        ball.setLinvel({x:14,y:0.9,z:0.8},true)
        let scored=false
        for(let i=0;i<30;i++){
          frame(still)
          const phase=match.getState().phase
          if(phase.kind==='result'&&(phase.result==='goal'||phase.result==='away')){ scored=true; break }
        }
        assert.ok(scored,'staged real shot is judged a goal through BallStep')
        const keeperState=()=>simKeepers.map(k=>({
          state:k.motion.state, advance:k.motion.advance, z:k.motion.z, y:k.motion.y, reach:k.motion.reach,
          roll:k.motion.roll, ready:k.motion.ready, fatigue:k.motion.fatigue, stride:k.motion.stride,
          forward:k.motion.forward, lateral:k.motion.lateral, locked:k.motion.locked, savePhase:k.motion.savePhase,
          attempts:k.motion.attempts, invalid:k.motion.invalidTransitions,
          body:[k.body.translation().x,k.body.translation().y,k.body.translation().z],
        }))
        for(let i=0;i<resultFrames;i++) frame(still)
        assert.ok(playStopped(),'still inside the goal result')
        const frozen=keeperState()
        const kick=resetPlay().team
        g.kickoffTeam=kick; g.resetBall=true
        // The reset happens after physics in the real frame; clear the stale runtime ball snapshot for that frame.
        g.ballPosition.set(spawn.x,spawn.y,spawn.z)
        g.ballVelocity.set(0,0,0)
        g.ballAngularVelocity.set(0,0,0)
        for(let i=0;i<40;i++) frame(still)
        return {
          frozen, kick, phase:match.getState().phase.kind, keeper:keeperState(),
          ball:[ball.translation().x,ball.translation().y,ball.translation().z],
          player:[g.playerPosition.x,g.playerPosition.z],
          field:g.fieldPlayers.map(p=>[p.x,p.z,p.side,p.number]),
        }
      } finally { sim.dispose() }
    })
    const shortResult=runResult(98), longResult=runResult(165)
    assert.deepEqual(shortResult.frozen,longResult.frozen,'frozen keeper state is identical for 1.65 s and 2.8 s results')
    assert.deepEqual(shortResult.keeper,longResult.keeper,'kickoff keeper state is independent of result duration')
    assert.deepEqual(shortResult.ball,longResult.ball,'kickoff ball is identical')
    assert.deepEqual(shortResult.player,longResult.player,'kickoff human position is identical')
    assert.deepEqual(shortResult.field,longResult.field,'kickoff field players are identical')
    assert.equal(shortResult.kick,longResult.kick)
    console.log('Result-duration independence passed',JSON.stringify({results:[1.65,2.8],keeperStates:shortResult.keeper.map(k=>k.state),kick:shortResult.kick}))
  }

  console.log('Goal cinematic timing and camera passed',JSON.stringify({
    matchDuration:2.8, practiceDuration:1.65, impactDuration:GOAL_CAMERA_IMPACT_DURATION,
    returnDuration:GOAL_CAMERA_RETURN_DURATION, blend:[blendEarly,Number(blendMid.toFixed(3)),Number(blendLate.toFixed(3))],
    focus:[Number(focusNdc.x.toFixed(3)),Number(focusNdc.y.toFixed(3))],
  }))
  setMode(0); setMode(5)
}

// 60 FPS pose continuity through idle/dribble → save → landing → recovery → hold.
{
  const {Quaternion,Vector3}=await import('three')
  const {strikeBall}=await import('./src/game/systems/BallControlSystem.ts')
  const names=['Hips','Spine','Head','LeftArm','RightArm','LeftForearm','RightForearm','LeftThigh','RightThigh','LeftShin','RightShin']
  const total={glove:0,pelvis:0,joint:0,boundaryGlove:0,boundaryPelvis:0,boundaryJoint:0,roll:0}
  const stats={glove:0,pelvis:0,joint:0,boundaryGlove:0,boundaryPelvis:0,boundaryJoint:0,roll:0}
  const check=(label,prepare,frames,each,expected)=>{
    withSeed(1,()=>{
    const rig=createRig({arena:true,size:5,difficulty:'normal'})
    const {ball,bounds,frame,keepers}=rig
    const {motion,x,rig:model}=keepers[0]
    const line=bounds.halfLength
    try{
      // Start from a clean ball state even though match-sim's snapshot was taken mid-file.
      g.ballPosition.copy(ball.translation())
      g.ballVelocity.set(0,0,0)
      g.ballAngularVelocity?.set(0,0,0)
      g.controllingBall=false
      g.curveTime=0
      g.playerVelocity.set(0,0,0)
      g.playerFacing=Math.PI/2
      frame()
      resumePlay()
      ball.setEnabled(true)
      g.fieldPlayers=[]
      g.playerPosition.set(-line,0,0)
      g.playerFacing=Math.PI/2
      g.playerVelocity.set(0,0,0)
      g.controllingBall=false
      motion.seed=1729
      prepare({rig,ball,line,motion})
      model.pose(motion,x)
      keepers[0].body.setTranslation(model.center,true)
      keepers[0].hands.forEach((body,i)=>body.setTranslation(model.proxies[i].at,true))
      const joints=names.map(name=>model.root.getObjectByName(name))
      const previous={glove:[model.sides[0].hand.clone(),model.sides[1].hand.clone()],pelvis:model.root.position.clone(),rotation:joints.map(()=>new Quaternion())}
      joints.forEach((joint,i)=>joint.getWorldQuaternion(previous.rotation[i]))
      const current=new Quaternion()
      const seen=new Set([motion.state])
      let lastState=motion.state,lastPhase=motion.savePhase
      for(const key of Object.keys(stats)) stats[key]=0
      for(let tick=0;tick<frames;tick++){
        each?.({tick,ball,line,motion})
        frame()
        seen.add(motion.state)
        const gloveJump=Math.max(previous.glove[0].distanceTo(model.sides[0].hand),previous.glove[1].distanceTo(model.sides[1].hand))
        const pelvisJump=previous.pelvis.distanceTo(model.root.position)
        let jointJump=0
        joints.forEach((joint,i)=>{
          joint.getWorldQuaternion(current)
          jointJump=Math.max(jointJump,previous.rotation[i].angleTo(current))
          previous.rotation[i].copy(current)
        })
        previous.glove[0].copy(model.sides[0].hand)
        previous.glove[1].copy(model.sides[1].hand)
        previous.pelvis.copy(model.root.position)
        stats.glove=Math.max(stats.glove,gloveJump)
        stats.pelvis=Math.max(stats.pelvis,pelvisJump)
        stats.joint=Math.max(stats.joint,jointJump)
        if(motion.state!==lastState || motion.savePhase!==lastPhase){
          stats.boundaryGlove=Math.max(stats.boundaryGlove,gloveJump)
          stats.boundaryPelvis=Math.max(stats.boundaryPelvis,pelvisJump)
          stats.boundaryJoint=Math.max(stats.boundaryJoint,jointJump)
        }
        stats.roll=Math.max(stats.roll,Math.abs(model.root.rotation.x),Math.abs(model.root.rotation.z))
        assert.ok([model.root.position.x,model.root.position.y,model.root.position.z,
          model.sides[0].hand.x,model.sides[0].hand.y,model.sides[0].hand.z].every(Number.isFinite),`${label}: pose stays finite`)
        lastState=motion.state
        lastPhase=motion.savePhase
      }
      for(const value of expected) assert.ok(seen.has(value),`${label}: ${value} not visited (${[...seen]})`)
      assert.ok(stats.glove<=0.7,`${label}: glove jumped ${stats.glove.toFixed(3)} m in one frame`)
      assert.ok(stats.pelvis<=0.7,`${label}: pelvis jumped ${stats.pelvis.toFixed(3)} m in one frame`)
      assert.ok(stats.joint<=0.9,`${label}: joint rotated ${stats.joint.toFixed(3)} rad in one frame`)
      assert.ok(stats.boundaryGlove<=0.7,`${label}: boundary glove pop ${stats.boundaryGlove.toFixed(3)} m`)
      assert.ok(stats.boundaryPelvis<=0.7,`${label}: boundary pelvis pop ${stats.boundaryPelvis.toFixed(3)} m`)
      assert.ok(stats.boundaryJoint<=0.9,`${label}: boundary joint pop ${stats.boundaryJoint.toFixed(3)} rad`)
      assert.ok(stats.roll<1e-9,`${label}: keeper root rolled sideways ${stats.roll}`)
      assert.equal(motion.invalidTransitions,0,`${label}: invalid transitions`)
      for(const key of Object.keys(total)) total[key]=Math.max(total[key],stats[key])
    } finally {
      rig.dispose()
    }
    })
  }
  const ground=b.radius+0.01
  const launch=(ball,line,origin,velocity)=>{
    ball.setTranslation(new Vector3(line-origin[0],origin[1],origin[2]),true)
    strikeBall(ball,'kick',new Vector3(...velocity))
    g.ballPosition.copy(ball.translation())
    g.ballVelocity.copy(ball.linvel())
    g.ballAngularVelocity.set(0,0,0)
  }
  // Idle → chest catch → landing → recovery → hold → distribution release.
  check('catch hold',({ball,line})=>launch(ball,line,[10,ground,0],[14,5,0]),300,undefined,
    ['PREPARE_SAVE','STANDING_CATCH','LANDING','RECOVERY','HOLDING_BALL','DISTRIBUTION'])
  // Idle → low corner dive → landing → recovery.
  check('low dive',({ball,line})=>launch(ball,line,[10,ground,-4],[15,0,8.6]),160,undefined,
    ['PREPARE_SAVE','DIVING_LOW_RIGHT','LANDING','RECOVERY'])
  // Dribble/close-down → close-range shot → save → landing → recovery.
  check('dribble then shot',({ball,line})=>{
    ball.setTranslation(new Vector3(line-6.2,ground,0.4),true)
    ball.setLinvel({x:0,y:0,z:0},true)
    g.ballPosition.copy(ball.translation())
    g.ballVelocity.set(0,0,0)
    g.playerPosition.set(line-6.75,0,0.22)
    g.playerFacing=Math.PI/2
    g.playerVelocity.set(3.2,0,0)
    g.controllingBall=true
  },180,({tick,ball})=>{
    if(tick<20){
      const p=ball.translation()
      const next=new Vector3(p.x+3.2/60,p.y,p.z)
      ball.setTranslation(next,true)
      g.ballPosition.copy(next)
      g.ballVelocity.set(3.2,0,0)
      g.playerVelocity.set(3.2,0,0)
      g.playerPosition.set(next.x-0.55,0,next.z-0.18)
      g.playerFacing=Math.PI/2
      g.controllingBall=true
    } else if(tick===20){
      g.controllingBall=false
      const p=ball.translation()
      strikeBall(ball,'kick',new Vector3(12,3,0.5))
      g.ballPosition.copy(p)
      g.ballVelocity.copy(ball.linvel())
      g.ballAngularVelocity.set(0,0,0)
    }
  },['POSITIONING','PREPARE_SAVE','LANDING','RECOVERY'])
  console.log('Keeper pose continuity passed',JSON.stringify({
    maxGloveJump:Number(total.glove.toFixed(3)),maxPelvisJump:Number(total.pelvis.toFixed(3)),maxJointJump:Number(total.joint.toFixed(3)),
    maxBoundaryGloveJump:Number(total.boundaryGlove.toFixed(3)),maxBoundaryPelvisJump:Number(total.boundaryPelvis.toFixed(3)),
    maxBoundaryJointJump:Number(total.boundaryJoint.toFixed(3)),maxRootRoll:total.roll}))
}

// N2: standard gamepad support through InputManager and the game loop.
{
  const stopInput = inputManager.attach()
  const savedNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  const setNavigator = (getGamepads) => Object.defineProperty(globalThis, 'navigator', {
    configurable: true, writable: true, value: getGamepads === undefined ? {} : { getGamepads },
  })
  const makePad = (index = 0, mapping = 'standard', connected = true) => ({
    index, mapping, connected, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  })
  const pad = makePad()
  let pads = [pad]
  const setButton = (buttonPad, index, down) => { buttonPad.buttons[index] = { pressed: down, value: down ? 1 : 0 } }
  const press = (button, down) => setButton(pad, button, down)
  const poll = (time, paused = false) => inputManager.pollGamepads(paused, time)
  const resetInput = (time) => {
    inputManager.clearHeld()
    inputManager.setStick(null)
    inputManager.setRestartControls(false)
    inputManager.setAim(0)
    pad.axes = [0, 0, 0, 0]
    for (let i = 0; i < pad.buttons.length; i++) pad.buttons[i] = { pressed: false, value: 0 }
    pads = [pad]
    pad.connected = true
    poll(time); poll(time + 1)
  }
  const DIR = (x = 0, z = 0) => ({ x, z })
  const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps

  try {
    setMode(0); setMode(5)
    setNavigator(() => pads)
    inputManager.clearHeld(); inputManager.setStick(null); inputManager.setRestartControls(false); inputManager.setAim(0)

    // Absent/empty/throwing API, non-standard mapping and disconnected pads are safe no-ops.
    assert.doesNotThrow(() => poll(1000))
    assert.deepEqual(inputManager.getMoveDirection(), DIR(), 'no pads means no pad stick')
    assert.equal(inputManager.isSprinting(), false)
    assert.equal(inputManager.readCharge().key, null)
    setNavigator(undefined)
    assert.doesNotThrow(() => poll(1001), 'missing Gamepad API is safe')
    setNavigator(() => { throw new Error('blocked') })
    assert.doesNotThrow(() => poll(1002), 'throwing Gamepad API is safe')
    const nonStandard = makePad(0, '')
    const disconnected = makePad(1, 'standard', false)
    setButton(nonStandard, 0, true); nonStandard.axes[0] = 1
    setButton(disconnected, 0, true); disconnected.axes[0] = 1
    setNavigator(() => [null, nonStandard, disconnected])
    assert.doesNotThrow(() => poll(1003))
    assert.deepEqual(inputManager.getMoveDirection(), DIR(), 'non-standard/disconnected pads ignored')
    assert.equal(inputManager.isSprinting(), false)
    assert.equal(inputManager.readCharge().key, null)
    assert.equal(inputManager.consume('Escape'), false)
    setNavigator(() => pads)

    // Left stick: dead zone, analog magnitude, sprint threshold, no aim change, movement parity.
    resetInput(2000)
    pad.axes = [0.5, 0]; poll(2010)
    assert.deepEqual(inputManager.getMoveDirection(), DIR(0.5, 0), 'left stick analog direction')
    assert.equal(inputManager.isSprinting(), false)
    let moveState = { position: { x: 0, z: 0 }, velocity: { x: 0, z: 0 }, facing: Math.PI / 2 }
    for (let i = 0; i < 60; i++) updateMovement(moveState, inputManager.getMoveDirection(), inputManager.isSprinting(), 1 / 60, line, pitchHalfWidth)
    assert.ok(near(Math.hypot(moveState.velocity.x, moveState.velocity.z), 0.5 * 6.4, 0.05), '0.5 stick moves at 3.2 m/s walk')
    pad.axes = [0.1, 0.1]; poll(2020)
    assert.deepEqual(inputManager.getMoveDirection(), DIR(), 'inside dead zone is neutral')
    assert.equal(inputManager.isSprinting(), false)
    pad.axes = [Math.SQRT1_2, -Math.SQRT1_2]; poll(2030)
    const diag = inputManager.getMoveDirection()
    assert.ok(near(Math.hypot(diag.x, diag.z), 1, 1e-9) && near(diag.x, Math.SQRT1_2, 1e-9) && near(diag.z, -Math.SQRT1_2, 1e-9), 'full diagonal stays unit length')
    assert.equal(inputManager.isSprinting(), true, 'full stick sprints')
    pad.axes = [0.6, 0.8]; poll(2040)
    assert.ok(inputManager.isSprinting(), 'magnitude > 0.9 sprints')
    moveState = { position: { x: 0, z: 0 }, velocity: { x: 0, z: 0 }, facing: Math.PI / 2 }
    for (let i = 0; i < 60; i++) updateMovement(moveState, inputManager.getMoveDirection(), inputManager.isSprinting(), 1 / 60, line, pitchHalfWidth)
    assert.ok(near(Math.hypot(moveState.velocity.x, moveState.velocity.z), 9.2, 0.05), 'full stick moves at 9.2 m/s sprint')
    pad.axes = [2, 0]; poll(2050)
    assert.ok(near(inputManager.getMoveDirection().x, 1, 1e-9) && near(inputManager.getMoveDirection().z, 0, 1e-9), 'analog magnitude clamped to 1')
    inputManager.setAim(1); pad.axes = [0, 1]; poll(2060)
    assert.equal(inputManager.shotDirection(), 1, 'left stick never changes aim')
    pad.axes = [0, 0]; poll(2070)

    // Touch stick still has precedence over the pad stick and keeps its own aim behavior.
    inputManager.setStick({ x: 0, z: 0.4 })
    pad.axes = [1, 0]; poll(2080)
    assert.deepEqual(inputManager.getMoveDirection(), DIR(0, 0.4), 'touch stick wins over pad stick')
    assert.equal(inputManager.isSprinting(), false, 'pad full deflection does not sprint while touch stick wins')
    inputManager.setStick(null)
    assert.deepEqual(inputManager.getMoveDirection(), DIR(1, 0), 'pad stick returns when touch stick lifts')
    assert.equal(inputManager.isSprinting(), true)
    inputManager.setAim(0); pad.axes = [0, 0]; poll(2090)

    // D-pad aim left (-1), right (+1), up (0), edge-triggered only.
    press(14, true); poll(2100)
    assert.equal(inputManager.shotDirection(), -1, 'D-pad left aims left')
    inputManager.setAim(1); poll(2110)
    assert.equal(inputManager.shotDirection(), 1, 'holding D-pad does not repeatedly overwrite aim')
    press(14, false); poll(2120)
    inputManager.setAim(0); press(15, true); poll(2130)
    assert.equal(inputManager.shotDirection(), 1, 'D-pad right aims right')
    press(15, false); poll(2140)
    inputManager.setAim(1); press(12, true); poll(2150)
    assert.equal(inputManager.shotDirection(), 0, 'D-pad up aims centre')
    press(12, false); poll(2160)

    // A: hold charges KeyD, repeated polls do not re-fire, release commits once; release alone is a no-op.
    resetInput(3000)
    press(0, true); poll(3010)
    let charge = inputManager.readCharge()
    assert.deepEqual(charge, { key: 'KeyD', released: false, style: 'normal' }, 'A starts KeyD charge')
    assert.equal(chargeKick(charge, true, false, 0.2), null)
    const firstPower = match.getState().power
    assert.ok(firstPower > 0, 'A hold builds power')
    poll(3040); poll(3080)
    charge = inputManager.readCharge()
    assert.equal(charge.key, 'KeyD'); assert.equal(charge.released, false)
    assert.equal(chargeKick(charge, true, false, 0.2), null)
    assert.ok(match.getState().power > firstPower, 'repeated poll while held does not reset the charge')
    press(0, false); poll(3200)
    charge = inputManager.readCharge()
    assert.deepEqual(charge, { key: 'KeyD', released: true, style: 'normal' }, 'A release commits once')
    assert.equal(chargeKick(charge, true, false, 0.01), 'kick')
    assert.equal(chargeKick(inputManager.readCharge(), true, false, 0.01), null, 'single commit')
    press(0, false); poll(3210)
    assert.equal(inputManager.readCharge().key, null, 'release without press is a no-op')
    pad.axes = [0, 0]; poll(3220)

    // Double-tap A within 240 ms produces a low shot.
    resetInput(3300)
    press(0, true); poll(3310); press(0, false); poll(3320)
    let tap = inputManager.readCharge()
    assert.equal(tap.released, true); assert.equal(tap.style, 'normal')
    assert.equal(chargeKick(tap, true, false, 0.016), 'kick')
    press(0, true); poll(3420) // 100 ms after last release
    tap = inputManager.readCharge()
    assert.deepEqual(tap, { key: 'KeyD', released: true, style: 'low' }, 'double-tap A is a low shot')
    assert.equal(chargeKick(tap, true, false, 0.016), 'kick')
    assert.equal(g.shotStyle, 'low', 'low shot style reaches gameplay input')
    press(0, false); poll(3500); inputManager.readCharge()

    // B: pass (KeyS).
    resetInput(4000)
    press(1, true); poll(4010)
    charge = inputManager.readCharge()
    assert.equal(charge.key, 'KeyS'); assert.equal(charge.released, false)
    press(1, false); poll(4050)
    charge = inputManager.readCharge()
    assert.deepEqual(charge, { key: 'KeyS', released: true, style: 'normal' })
    assert.equal(chargeKick(charge, true, false, 0.01), 'pass')
    inputManager.readCharge()

    // X: off-ball tackle/loft as queued KeyA; set-piece charge when KeyA is active.
    resetInput(5000)
    press(2, true); poll(5010)
    assert.equal(inputManager.consume('KeyA'), true, 'X without ball queues KeyA')
    poll(5020); assert.equal(inputManager.consume('KeyA'), false, 'held X does not repeat')
    press(2, false); poll(5030)
    press(2, true); poll(5040); assert.equal(inputManager.consume('KeyA'), true, 'X can trigger again after release')
    press(2, false); poll(5050)
    inputManager.setRestartControls(true)
    press(2, true); poll(5060)
    charge = inputManager.readCharge(); assert.equal(charge.key, 'KeyA', 'X charges on set pieces')
    press(2, false); poll(5070)
    charge = inputManager.readCharge(); assert.equal(charge.released, true); assert.equal(charge.key, 'KeyA')
    assert.equal(chargeKick(charge, true, true, 0.01), 'pass')
    inputManager.setRestartControls(false); inputManager.readCharge()

    // Y: switch player (KeyQ edge).
    resetInput(6000)
    press(3, true); poll(6010)
    assert.equal(inputManager.consume('KeyQ'), true, 'Y queues switch')
    poll(6020); assert.equal(inputManager.consume('KeyQ'), false, 'held Y does not repeat')
    press(3, false); poll(6030)
    press(3, true); poll(6040); assert.equal(inputManager.consume('KeyQ'), true, 'Y repeats after release')
    press(3, false); poll(6050)

    // LB: through ball KeyW (queued normally, charged on set pieces).
    resetInput(7000)
    press(4, true); poll(7010)
    assert.equal(inputManager.consume('KeyW'), true, 'LB queues through ball')
    press(4, false); poll(7020)
    inputManager.setRestartControls(true)
    press(4, true); poll(7030)
    charge = inputManager.readCharge(); assert.equal(charge.key, 'KeyW', 'LB charges on set pieces')
    press(4, false); poll(7040)
    charge = inputManager.readCharge(); assert.equal(charge.released, true); assert.equal(charge.key, 'KeyW')
    assert.equal(chargeKick(charge, true, true, 0.01), 'pass')
    inputManager.setRestartControls(false); inputManager.readCharge()

    // RB + A: curl shot modifier.
    resetInput(8000)
    press(5, true); poll(8010)
    assert.equal(inputManager.readCharge().key, null, 'RB alone is only a modifier')
    press(0, true); poll(8020)
    charge = inputManager.readCharge()
    assert.equal(charge.key, 'KeyD'); assert.equal(charge.style, 'curl'); assert.equal(charge.released, false)
    press(0, false); poll(8030)
    charge = inputManager.readCharge()
    assert.deepEqual(charge, { key: 'KeyD', released: true, style: 'curl' }, 'RB+A is a curl kick')
    assert.equal(chargeKick(charge, true, false, 0.01), 'kick')
    assert.equal(g.shotStyle, 'curl')
    press(5, false); poll(8040)

    // RT: sprint KeyE.
    resetInput(9000)
    press(7, true); poll(9010)
    assert.equal(inputManager.isSprinting(), true, 'RT sprints')
    assert.deepEqual(inputManager.getMoveDirection(), DIR(), 'RT alone does not move')
    press(7, false); poll(9020)
    assert.equal(inputManager.isSprinting(), false, 'RT release stops sprint')

    // Start queues pause once per press; while paused only Start works and held actions do not ghost-fire.
    resetInput(10000)
    press(9, true); poll(10010)
    assert.equal(inputManager.consume('Escape'), true, 'Start queues pause')
    poll(10020); assert.equal(inputManager.consume('Escape'), false, 'held Start does not repeat')
    press(9, false); poll(10030)
    press(9, true); poll(10040); assert.equal(inputManager.consume('Escape'), true, 'fresh Start queues pause again')
    press(9, false); poll(10050)
    resetInput(11000)
    inputManager.setAim(0)
    press(0, true); press(1, true); press(14, true); pad.axes = [1, 0]
    poll(11010, true)
    assert.deepEqual(inputManager.getMoveDirection(), DIR(), 'paused ignores pad stick')
    assert.equal(inputManager.isSprinting(), false)
    assert.equal(inputManager.readCharge().key, null, 'paused ignores action holds')
    assert.equal(inputManager.shotDirection(), 0, 'paused ignores D-pad aim')
    assert.equal(inputManager.consume('KeyA'), false)
    press(0, false); press(1, false); press(14, false); pad.axes = [0, 0, 0, 0]; poll(11020, true)
    press(9, true); poll(11030, true)
    assert.equal(inputManager.consume('Escape'), true, 'Start works while paused')
    poll(11040, true); assert.equal(inputManager.consume('Escape'), false, 'paused Start does not repeat')
    press(9, false); poll(11050, true)
    // Held A across pause/resume needs a fresh press.
    resetInput(12000)
    press(0, true); poll(12010)
    assert.equal(inputManager.readCharge().key, 'KeyD')
    poll(12020, true); inputManager.clearQueue(); inputManager.clearHeld()
    assert.equal(inputManager.readCharge().key, null, 'pause clears the charge')
    poll(12030, true); poll(12040)
    assert.equal(inputManager.readCharge().key, null, 'held button does not ghost-fire after resume')
    press(0, false); poll(12050)
    assert.equal(inputManager.readCharge().key, null, 'release without fresh press is a no-op')
    press(0, true); poll(12060)
    assert.equal(inputManager.readCharge().key, 'KeyD', 'fresh press works after resume')
    press(0, false); poll(12070); inputManager.readCharge()

    // Blur and visibility loss clear held pad state and require neutral input before acting again.
    resetInput(13000)
    press(0, true); pad.axes = [1, 0]; poll(13010)
    assert.equal(inputManager.readCharge().key, 'KeyD')
    assert.deepEqual(inputManager.getMoveDirection(), DIR(1, 0))
    window.dispatchEvent(new Event('blur'))
    assert.equal(inputManager.readCharge().key, null, 'blur clears pad charge')
    assert.deepEqual(inputManager.getMoveDirection(), DIR(), 'blur clears pad stick')
    assert.equal(inputManager.isSprinting(), false)
    poll(13020)
    assert.equal(inputManager.readCharge().key, null, 'held input after blur is ignored until neutral')
    press(0, false); pad.axes = [0, 0, 0, 0]; poll(13030); poll(13040)
    press(0, true); poll(13050)
    assert.equal(inputManager.readCharge().key, 'KeyD', 'fresh press works after blur neutral')
    press(0, false); poll(13060); inputManager.readCharge()
    inputManager.clearHeld(); poll(13070)
    press(1, true); poll(13080)
    assert.equal(inputManager.readCharge().key, 'KeyS')
    window.dispatchEvent(new Event('visibilitychange'))
    assert.equal(inputManager.readCharge().key, null, 'visibility loss clears pad charge')
    press(1, false); poll(13090); poll(13100)

    // Disconnect clears stick and cancels a pending charge without firing it.
    resetInput(14000)
    press(0, true); pad.axes = [1, 0]; poll(14010)
    assert.equal(inputManager.readCharge().key, 'KeyD')
    assert.deepEqual(inputManager.getMoveDirection(), DIR(1, 0))
    pads = []
    poll(14020)
    assert.equal(inputManager.readCharge().key, null, 'disconnect cancels the charge')
    assert.deepEqual(inputManager.getMoveDirection(), DIR(), 'disconnect clears pad stick')
    assert.equal(inputManager.isSprinting(), false)
    assert.equal(inputManager.consume('KeyD'), false)
    pad.connected = false; pads = [pad]; press(0, false); pad.axes = [0, 0, 0, 0]
    poll(14030)
    assert.deepEqual(inputManager.getMoveDirection(), DIR(), 'disconnected flag is ignored')
    pad.connected = true; pads = [pad]; poll(14040); poll(14050)
    press(0, true); poll(14060)
    assert.equal(inputManager.readCharge().key, 'KeyD', 'reconnected pad works after neutral')
    press(0, false); poll(14070); inputManager.readCharge()

    // Simultaneous keyboard + pad keeps each source alive until both release.
    resetInput(15000)
    keyEvent('keydown', 'KeyD')
    assert.equal(inputManager.readCharge().key, 'KeyD')
    press(0, true); poll(15010)
    assert.equal(inputManager.readCharge().key, 'KeyD')
    press(0, false); poll(15020)
    let held = inputManager.readCharge()
    assert.equal(held.key, 'KeyD'); assert.equal(held.released, false, 'pad release does not cancel keyboard hold')
    keyEvent('keyup', 'KeyD')
    held = inputManager.readCharge()
    assert.equal(held.key, 'KeyD'); assert.equal(held.released, true, 'keyboard release commits once')
    assert.equal(chargeKick(held, true, false, 0.01), 'kick')
    resetInput(15100)
    keyEvent('keydown', 'KeyD')
    press(0, true); poll(15110)
    keyEvent('keyup', 'KeyD')
    held = inputManager.readCharge()
    assert.equal(held.key, 'KeyD'); assert.equal(held.released, false, 'keyboard release leaves pad hold alive')
    press(0, false); poll(15120)
    held = inputManager.readCharge()
    assert.equal(held.key, 'KeyD'); assert.equal(held.released, true, 'pad release commits after keyboard release')
    assert.equal(chargeKick(held, true, false, 0.01), 'kick')
    // Keyboard movement resumes when the pad stick is neutral; pad stick takes over while deflected.
    resetInput(15200)
    keyEvent('keydown', 'ArrowRight')
    poll(15210)
    assert.deepEqual(inputManager.getMoveDirection(), DIR(1, 0))
    pad.axes = [0, 1]; poll(15220)
    assert.deepEqual(inputManager.getMoveDirection(), DIR(0, 1), 'pad stick overrides keyboard while deflected')
    pad.axes = [0, 0]; poll(15230)
    assert.deepEqual(inputManager.getMoveDirection(), DIR(1, 0), 'keyboard direction returns when pad is neutral')
    keyEvent('keyup', 'ArrowRight')

    const gameLoop = readFileSync('src/game/core/GameLoop.ts', 'utf8')
    assert.ok(gameLoop.includes('inputManager.pollGamepads(match.getState().paused)'), 'GameLoop polls InputManager once per frame')
    assert.ok(gameLoop.indexOf('pollGamepads') < gameLoop.indexOf("consume('KeyP')"), 'gamepad polling runs before pause handling')
    console.log('Gamepad input checks passed', JSON.stringify({
      pads: 'standard-only', deadZone: 0.18, mappings: 'A:D B:S X:A Y:Q LB:W RB:Z RT:E Start:Escape',
      dpad: 'left:-1 right:+1 up:0', stickParity: { half: 3.2, full: 9.2 },
      pause: 'Start/Escape, paused ignores actions', cleanup: 'blur/visibility/disconnect',
    }))
  } finally {
    stopInput()
    inputManager.clearHeld(); inputManager.setStick(null); inputManager.setRestartControls(false); inputManager.setAim(0)
    if (savedNavigator) Object.defineProperty(globalThis, 'navigator', savedNavigator)
    else delete globalThis.navigator
  }
}

// The special shot: the gauge, when X is legal, the freeze and the one shot after it.
{
  const M=await import('./src/game/systems/Match.ts')
  const {SPECIAL_CONFIG:S}=await import('./src/game/core/GameConfig.ts')
  const {createRig,DT}=await import('./match-sim.mjs')
  const energy=()=>match.getState().energy
  const full=()=>{for(let i=0;i<20;i++)M.recordStrike('tackle',1)}

  M.setMode(0); M.setMode(5); M.resumePlay()
  assert.equal(energy(),0)
  M.recordStrike('kick',-1); M.recordStrike('pass',1); M.recordStrike('kick',1,true)
  assert.equal(energy(),0,'Blue shots, passes and the special shot itself fill nothing')
  M.recordStrike('kick',1)
  assert.equal(energy(),Math.floor(S.shot/5)*5)
  M.recordStrike('tackle',1)
  assert.equal(energy(),Math.floor((S.shot+S.tackle)/5)*5)
  M.tick(10,1); M.tick(10,-1)
  assert.equal(energy(),Math.floor((S.shot+S.tackle+10*S.perSecond)/5)*5,'Only red\'s time on the ball fills')
  M.score('goal'); M.resetPlay(); M.score('away')
  assert.equal(energy(),Math.floor((S.shot+S.tackle+10*S.perSecond+S.goal+S.conceded)/5)*5,'Kept over goals and restarts')

  M.setMode(0); M.setMode(5)
  assert.equal(M.startSpecial(),false,'Not in a restart or with an empty gauge')
  M.resumePlay()
  assert.equal(M.startSpecial(),false,'Empty gauge')
  full(); full()
  assert.equal(energy(),100,'Capped')
  M.beginRestart({kind:'line',team:1,x:0,z:9})
  assert.equal(M.startSpecial(),false,'Restart')
  M.resumePlay(); M.togglePause()
  assert.equal(M.startSpecial(),false,'Paused')
  M.togglePause()
  assert.equal(M.startSpecial(),true)
  assert.equal(energy(),0)
  assert.deepEqual(match.getState().special,{number:10})
  assert.equal(M.startSpecial(),false,'Already on its way')
  M.tickSpecial(S.seconds-0.1)
  assert.ok(match.getState().special)
  M.pauseMatch()
  assert.ok(match.getState().paused)
  M.togglePause(); M.tickSpecial(0.11)
  assert.equal(match.getState().special,null)
  for(const [name,reset] of [['R',()=>M.resetPlay()],['mode change',()=>M.setMode(3)],['rematch',()=>{M.tick(999);M.resetPlay()}]]) {
    M.setMode(0); M.setMode(5); M.resumePlay(); full(); M.startSpecial()
    reset()
    assert.equal(match.getState().special,null,name+' clears the close-up')
  }
  M.setMode(0); M.setMode(5); M.resumePlay(); full(); M.tick(999); M.resetPlay()
  assert.equal(energy(),0,'A rematch starts empty')
  M.startCup(); M.resumePlay(); full(); M.score('goal'); M.resetPlay(); M.tick(999); M.resetPlay()
  assert.equal(match.getState().phase.kind,'playing')
  assert.equal(energy(),0,'Each cup match starts empty')
  M.startChallenge()
  full()
  assert.equal(energy(),0)
  assert.equal(M.startSpecial(),false,'None in the challenge')
  M.setMode(0)
  assert.equal(energy(),100)
  assert.equal(M.startSpecial(),true)
  assert.equal(energy(),100,'Practice stays full')

  // In a real rig: nothing moves in the close-up, and it ends in exactly one shot.
  const rig=createRig({size:5})
  let x=false
  const control=()=>({move:{x:1,z:0},strike:null,special:x})
  for(let i=0;i<600&&match.getState().phase.kind!=='restart';i++)rig.frame(control)
  M.resumePlay(); rig.ball.setEnabled(true)
  const spot=(at)=>{
    rig.state.position={x:at,z:0}; rig.state.velocity={x:0,z:0}; rig.state.facing=Math.PI/2
    g.playerPosition.set(at,0.66,0); g.playerFacing=Math.PI/2; g.controllingBall=true
    rig.ball.setTranslation({x:at+0.7,y:0.18,z:0},true); rig.ball.setLinvel({x:0,y:0,z:0},true); g.ballPosition.set(at+0.7,0.18,0)
  }
  rig.squad.players.forEach(p=>{p.x=-12;p.cooldown=99})
  full()
  spot(-5); x=true
  rig.frame(control)
  assert.equal(match.getState().special,null,'Not from the own half')
  assert.equal(energy(),100,'A dropped press keeps the gauge')
  x=false; spot(4); rig.frame(control); x=true
  rig.frame(control)
  assert.ok(match.getState().special,'Starts in the other half with the ball')
  x=false
  const frozen=()=>JSON.stringify([rig.ball.translation(),rig.state.position,rig.squad.players.map(p=>[p.x,p.z]),match.getState().clock])
  const before=frozen(), shots=g.strikeId
  let held=0
  while(match.getState().special){rig.frame(control);held++; if(match.getState().special)assert.equal(frozen(),before)}
  assert.ok(Math.abs(held*DT-S.seconds)<0.05,'The close-up lasts its time')
  let kicks=0,seen=shots
  for(let i=0;i<60;i++){rig.frame(control); if(g.strikeId!==seen){seen=g.strikeId; if(g.strikeKind==='kick')kicks++}}
  assert.equal(kicks,1,'Exactly one shot')
  assert.ok(g.specialStrikeId>shots&&!g.specialShot)
  rig.dispose()
  // Into each corner it beats the hard keeper even from 16 m. Without keepers it stays under the small bar.
  const {aimAtGoal,shootBall}=await import('./src/game/systems/BallControlSystem.ts')
  for(const [size,aim] of [[5,-1],[5,0],[5,1],[1,0]]) {
    const shot=createRig({size,arena:size===5,difficulty:'hard'})
    shot.frame(); M.resumePlay(); shot.ball.setEnabled(true)
    if(size===1) shot.squad.players.forEach(q=>{q.x=-12;q.z=8;q.cooldown=99})
    const line=shot.bounds.halfLength, x=line-(size===1?8:16)
    g.fieldPlayers=[]; g.playerPosition.set(x-0.7,0,0); g.playerFacing=Math.PI/2
    shot.ball.setTranslation({x,y:0.18,z:0},true); shot.ball.setLinvel({x:0,y:0,z:0},true)
    for(let i=0;i<90&&size===5;i++)shot.frame()
    aimAtGoal(shot.ball.translation(),line,shot.pitch.goalWidth,aim,size===1?Math.PI/2:undefined,true)
    g.specialShot=true
    shootBall(shot.ball)
    for(let i=0;i<120&&match.getState().phase.kind==='playing';i++)shot.frame()
    assert.equal(match.getState().goals,1,`Special shot ${size}v${size} aim ${aim} scores`)
    shot.dispose()
  }
  // With no corner chosen it takes the one away from the keeper, the same one when level.
  for(const [z,aim] of [[0.6,-1],[-0.6,1],[0,1]]) {
    g.keeperPosition.set(13,0,z)
    aimAtGoal({x:4,z:0},14,4.4,0,undefined,true)
    assert.equal(g.shotAim,aim,`Keeper at z ${z}`)
    assert.equal(Math.sign(Math.cos(g.shotAngle)),aim)
  }
  aimAtGoal({x:4,z:0},14,4.4,-1,undefined,true); assert.equal(g.shotAim,-1,'A chosen corner stays')
  aimAtGoal({x:4,z:0},14,4.4,0); assert.equal(g.shotAim,0,'An ordinary shot still goes down the middle')
  console.log('Special shot checks passed')
}

// Special shot while moving: held movement and prior velocity must not whiff the kick.
{
  const M=await import('./src/game/systems/Match.ts')
  const {createRig}=await import('./match-sim.mjs')
  const full=()=>{for(let i=0;i<20;i++)M.recordStrike('tackle',1)}
  for(const size of [1,2,5]){
    const rig=createRig({size})
    const {frame,ball,state,squad}=rig
    const still=()=>()=>({move:{x:0,z:0},strike:null})
    // F5-02: 1v1/2v2 kickoffs start directly in playing with a centre drop; 3v3+ wait at a kickoff restart.
    for(let i=0;i<600;i++){
      frame(still())
      const kind=M.match.getState().phase.kind
      if(kind==='restart'||(kind==='playing'&&i>=1))break
    }
    M.resumePlay(); ball.setEnabled(true)
    squad?.players.forEach(q=>{q.x=-12;q.cooldown=99})
    frame(still())
    // End of a dribble in the attacking half: moving at sprint speed with the ball just ahead.
    state.position={x:4,z:0}; state.velocity={x:9.2,z:0}; state.facing=Math.PI/2
    g.playerPosition.set(4,0.66,0); g.playerFacing=Math.PI/2; g.controllingBall=true
    ball.setTranslation({x:4.7,y:0.18,z:0},true); ball.setLinvel({x:9.2,y:0,z:0},true)
    g.ballPosition.set(4.7,0.18,0); g.ballVelocity.set(9.2,0,0)
    full()
    const specialBefore=g.specialStrikeId
    let started=false, kicks=0, specialKicks=0, seen=g.strikeId, windupDrift=0
    for(let i=0;i<150;i++){
      // Keep the movement key held through the close-up and wind-up; press X on the first frame.
      frame(()=>({move:{x:1,z:0},strike:null,special:i===0}))
      if(M.match.getState().special)started=true
      if(g.strikeId!==seen){
        seen=g.strikeId
        if(g.strikeKind==='kick'){kicks++; if(g.specialStrikeId>specialBefore)specialKicks++}
      }
      if(started&&!g.ballActionConsumed)windupDrift=Math.max(windupDrift,Math.hypot(state.position.x-4,state.position.z))
      if(specialKicks)break
    }
    assert.ok(started,`${size}v${size}: moving special close-up starts`)
    assert.equal(kicks,1,`${size}v${size}: moving special shot kicks exactly once`)
    assert.equal(specialKicks,1,`${size}v${size}: one special strike`)
    assert.ok(g.specialStrikeId>specialBefore&&g.specialStrikeId===g.strikeId,`${size}v${size}: specialStrikeId advances`)
    assert.ok(windupDrift<0.05,`${size}v${size}: shooter feet stay planted during the special wind-up (${windupDrift.toFixed(2)} m)`)
    const v=ball.linvel()
    assert.ok(Math.hypot(v.x,v.y,v.z)>25,`${size}v${size}: ball receives the special velocity`)
    assert.equal(g.specialShot,false,`${size}v${size}: special flag clears after the strike`)
    rig.dispose()
  }
  console.log('Moving special shot checks passed')
}

// Keeper handling: committed catches use the predictor's threshold and always catch or clear decisively.
{
  const {Vector3}=await import('three')
  const {resolveContact}=await import('./src/game/systems/KeeperHandling.ts')
  const {catchSpeedLimit,keeperAttributes}=await import('./src/game/systems/KeeperConfig.ts')
  const {SaveChoice}=await import('./src/game/systems/KeeperPrediction.ts')
  const ratings={...keeperAttributes}
  const bounds=getFieldBounds(p)
  const limit=catchSpeedLimit(ratings,1)
  const below=limit-0.2, above=limit+0.2
  const fakeBody=(x,team,vx,vy=0,vz=0)=>{
    let v={x:vx,y:vy,z:vz}
    const at={x,y:1,z:0}
    return {
      translation:()=>at, linvel:()=>({...v}),
      setLinvel:next=>{v={...next}}, applyImpulse:()=>{}, setAngvel:()=>{}, mass:()=>b.mass,
    }
  }
  const fakeMotion=(selectedAction,{roll=0,lateral=0}={})=>({
    selectedAction, skill:1, ratings, roll, lateral, catchable:false,
    view:{opponent:false,lane:0},
  })
  const goalX=line-1.5
  const strike=(team,action,part,{speed,post=0.1,handsZ=0.05,roll=0}={})=>{
    g[team>0?'homeHands':'awayHands'].set(-team*goalX,1,handsZ)
    const body=fakeBody(-team*goalX,team,-team*post,0,0)
    const incoming=new Vector3(-team*speed,0,0)
    const motion=fakeMotion(action,{roll})
    const outcome=resolveContact(body,part,team,bounds,incoming,motion)
    return {outcome,v:body.linvel(),motion}
  }
  assert.ok(below>15&&above<17,`Shared catch limit stays in the normal range (${limit.toFixed(2)})`)
  // Prediction and handling agree at the shared threshold.
  const path={target:{y:1,time:0.5},onGoal:true,divingReachable:true,allowedHeight:2}
  const viewAt=speed=>({velocity:new Vector3(-speed,0,0),opponent:false,attacker:10})
  assert.equal(new SaveChoice().choose(path,viewAt(below),0,ratings,1),'standingCatch','Prediction picks catch below threshold')
  assert.equal(new SaveChoice().choose(path,viewAt(above),0,ratings,1),'parry','Prediction picks parry above threshold')
  for(const action of ['standingCatch','lowCatch','jumpCatch']){
    const low=strike(1,action,'glove',{speed:below})
    assert.equal(low.outcome,'catch',`${action} just below threshold catches (${below.toFixed(2)}/{limit.toFixed(2)})`)
    assert.equal(low.motion.catchable,true,`${action} marks the ball catchable below threshold`)
    // Just above threshold, even after a weak contact response, must clear away from goal, never spill.
    const high=strike(1,action,'glove',{speed:above,post:0.1})
    assert.equal(high.outcome,'parry',`${action} just above threshold parries, not spills`)
    assert.equal(high.motion.catchable,false,`${action} is not catchable above threshold`)
    assert.ok(high.v.x>0,`${action} clearance goes away from the red goal (x=${high.v.x.toFixed(2)})`)
    const energy=Math.hypot(high.v.x,high.v.y,high.v.z)
    assert.ok(energy>above*0.55,`${action} clearance is decisive (${energy.toFixed(2)} m/s)`)
    assert.ok(high.v.x>energy*0.3,`${action} clearance is not sideways/soft (${high.v.x.toFixed(2)}/${energy.toFixed(2)})`)
  }
  // Glove contact at the real reference speed (central chest shot) still catches cleanly.
  const reference=strike(1,'standingCatch','glove',{speed:Math.hypot(14,5)})
  assert.equal(reference.outcome,'catch','Normal-speed central shot catches')
  // Chest/forearm/shoulder contact during a catch commitment clears decisively instead of spilling.
  for(const [part,handsZ] of [['keeper',0.05],['chest',0.8],['forearm',0.8]]){
    const r=strike(1,'standingCatch',part,{speed:below,handsZ})
    assert.equal(r.outcome,'parry',`${part} contact in a catch commitment clears instead of spilling`)
    assert.ok(r.v.x>0,`${part} clearance goes away from goal`)
  }
  // Close chest contact within the catch envelope catches.
  assert.equal(strike(1,'standingCatch','chest',{speed:below,handsZ:0.35}).outcome,'catch','Fresh close chest contact catches')
  // Parry on the blue (right) goal redirects to -X (team-relative away from goal) with real energy.
  const blue=strike(-1,'parry','glove',{speed:22,post:2})
  assert.equal(blue.outcome,'parry','Blue power parry resolves as parry')
  assert.ok(blue.v.x<0,'Blue parry goes away from the +X goal')
  const blueSpeed=Math.hypot(blue.v.x,blue.v.y,blue.v.z)
  assert.ok(blueSpeed>12&&Math.abs(blue.v.x)>blueSpeed*0.3,'Blue parry is decisive and team-relative')
  // Block, foot and spread-block behaviour stay intact.
  assert.equal(strike(1,'spreadBlock','chest',{speed:12}).outcome,'block','Spread block body contact stays a block')
  assert.equal(strike(1,'spreadBlock','glove',{speed:12}).outcome,'block','Spread block glove contact stays labelled a block')
  assert.equal(strike(1,'standingCatch','foot',{speed:12}).outcome,'foot','Foot contact stays a foot outcome')
  const outside=fakeBody(line-1,1,-12,0,0)
  assert.equal(resolveContact(outside,'glove',1,bounds,new Vector3(-12,0,0),fakeMotion('standingCatch')),'block','Contact outside the area stays a block')
  g.homeHands.set(0,0,0); g.awayHands.set(0,0,0)
  console.log('Keeper catch threshold and clearance checks passed', JSON.stringify({limit:Number(limit.toFixed(2)),below:Number(below.toFixed(2)),above:Number(above.toFixed(2))}))
}

// P1: deterministic player movement precision, bounds, collision, tackle and restart rules.
{
  const {PLAYER_CONFIG:movePlayer}=await import('./src/game/core/GameConfig.ts')
  const {separatePlayers,defendRestart}=await import('./src/game/systems/MovementSystem.ts')
  const {normalize2D}=await import('./src/shared/utils/math.ts')
  const {CENTER_RADIUS:centerRadius}=await import('./src/game/core/FieldBounds.ts')
  const field=getFieldBounds(p) // default 40 x 22 m pitch: halfLength 19.6, halfWidth 10.6
  const fresh=(x=0,z=0,facing=0)=>({position:{x,z},velocity:{x:0,z:0},facing})
  const speedOf=s=>Math.hypot(s.velocity.x,s.velocity.z)
  const near=(a,b,eps=1e-6)=>Math.abs(a-b)<=eps
  const finiteState=s=>[s.position.x,s.position.z,s.velocity.x,s.velocity.z,s.facing].every(Number.isFinite)
  const withinField=(s,radius=movePlayer.radius,limit=field)=>{
    assert.ok(Number.isFinite(s.position.x)&&Number.isFinite(s.position.z),'position stays finite')
    assert.ok(Math.abs(s.position.x)<=limit.halfLength-radius+1e-9,`x inside pitch (${s.position.x})`)
    assert.ok(Math.abs(s.position.z)<=limit.halfWidth-radius+1e-9,`z inside pitch (${s.position.z})`)
  }
  const stepMove=(s,input,sprint,fps,seconds,controlling=false,limit=field)=>{
    const dt=1/fps,frames=Math.round(seconds*fps)
    for(let i=0;i<frames;i++) updateMovement(s,input,sprint,dt,limit.halfLength,limit.halfWidth,controlling)
    return s
  }

  // P1-01: keyboard mapping, cancelling, normalized diagonals and analog touch stick.
  {
    const stopInput=inputManager.attach()
    inputManager.clearHeld(); inputManager.setStick(null); inputManager.setRestartControls(false)
    try {
      const key=(code,down)=>keyEvent(down?'keydown':'keyup',code)
      const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
      for(const [code,[x,z]] of Object.entries(dirs)){
        inputManager.clearHeld()
        key(code,true)
        const d=inputManager.getMoveDirection()
        assert.ok(near(d.x,x,1e-9)&&near(d.z,z,1e-9),`${code} moves to (${x}, ${z})`)
        key(code,false)
      }
      inputManager.clearHeld()
      key('ArrowLeft',true); key('ArrowRight',true)
      assert.deepEqual(inputManager.getMoveDirection(),{x:0,z:0},'left + right cancel')
      key('ArrowLeft',false); key('ArrowRight',false)
      key('ArrowUp',true); key('ArrowDown',true)
      assert.deepEqual(inputManager.getMoveDirection(),{x:0,z:0},'up + down cancel')
      key('ArrowUp',false); key('ArrowDown',false)
      key('ArrowRight',true); key('ArrowUp',true)
      const diag=inputManager.getMoveDirection()
      const inv=1/Math.SQRT2
      assert.ok(near(diag.x,inv,1e-9)&&near(diag.z,-inv,1e-9),'diagonal is normalized')
      assert.ok(near(Math.hypot(diag.x,diag.z),1,1e-9),'diagonal magnitude 1')
      key('ArrowRight',false); key('ArrowUp',false)
      const cardinal=fresh(); stepMove(cardinal,{x:1,z:0},false,60,1.2)
      const diagonal=fresh(); stepMove(diagonal,diag,false,60,1.2)
      assert.ok(near(speedOf(cardinal),movePlayer.walkSpeed,0.05),`cardinal walk ${speedOf(cardinal)}`)
      assert.ok(near(speedOf(diagonal),speedOf(cardinal),0.05),`diagonal ${speedOf(diagonal)} equals cardinal ${speedOf(cardinal)}`)

      inputManager.clearHeld(); inputManager.setStick({x:0,z:1})
      assert.ok(inputManager.isSprinting(),'full stick marks sprint')
      const fullStick=fresh(); stepMove(fullStick,inputManager.getMoveDirection(),inputManager.isSprinting(),60,1.2)
      assert.ok(near(speedOf(fullStick),movePlayer.sprintSpeed,0.05),'full stick reaches 9.2')
      inputManager.setStick({x:0,z:0.95})
      assert.ok(inputManager.isSprinting(),'>0.9 marks sprint without snapping')
      const analog=fresh(); stepMove(analog,inputManager.getMoveDirection(),inputManager.isSprinting(),60,1.2)
      const analogTarget=0.95*movePlayer.sprintSpeed
      assert.ok(near(speedOf(analog),analogTarget,0.05)&&Math.abs(speedOf(analog)-movePlayer.sprintSpeed)>0.3,'0.95 stick scales to 8.74')
      inputManager.setStick({x:0,z:0.5})
      assert.equal(inputManager.isSprinting(),false,'0.5 stick is walk')
      const half=fresh(); stepMove(half,inputManager.getMoveDirection(),inputManager.isSprinting(),60,1.2)
      assert.ok(near(speedOf(half),0.5*movePlayer.walkSpeed,0.05),'0.5 stick scales walk speed')
      inputManager.setStick(null)
      inputManager.clearHeld(); key('ArrowRight',true); key('KeyE',true)
      assert.ok(inputManager.isSprinting(),'E marks sprint')
      const keyboardSprint=fresh(); stepMove(keyboardSprint,inputManager.getMoveDirection(),inputManager.isSprinting(),60,1.2)
      assert.ok(near(speedOf(keyboardSprint),movePlayer.sprintSpeed,0.05),'keyboard sprint reaches 9.2')
      inputManager.clearHeld()
    } finally {
      stopInput(); inputManager.clearHeld(); inputManager.setStick(null); inputManager.setRestartControls(false)
    }
  }

  // P1-02: exact speeds, ball-control cap and plant-foot turning.
  {
    assert.ok(near(movePlayer.walkSpeed,6.4,1e-9)&&near(movePlayer.sprintSpeed,9.2,1e-9))
    const walk=fresh(); stepMove(walk,{x:0,z:1},false,60,1.0)
    assert.ok(near(speedOf(walk),6.4,0.05),`walk speed ${speedOf(walk)}`)
    const sprint=fresh(); stepMove(sprint,{x:0,z:1},true,60,1.0)
    assert.ok(near(speedOf(sprint),9.2,0.05),`sprint speed ${speedOf(sprint)}`)
    const ballWalk=fresh(); stepMove(ballWalk,{x:0,z:1},false,60,1.0,true)
    assert.ok(near(speedOf(ballWalk),6.4,0.05),'moving with the ball does not exceed walk speed')
    const ballSprint=fresh(); stepMove(ballSprint,{x:0,z:1},true,60,1.0,true)
    assert.ok(near(speedOf(ballSprint),9.2,0.05),'moving with the ball does not exceed sprint speed')

    const capAngle=Math.asin(0.149)
    const capped=fresh(0,0,capAngle)
    for(let i=0;i<90;i++){ capped.facing=capAngle; updateMovement(capped,{x:1,z:0},false,1/60,field.halfLength,field.halfWidth,true) }
    assert.ok(near(speedOf(capped),2.6,1e-6),`plant-foot cap is 2.6 (${speedOf(capped)})`)
    const aboveAngle=Math.asin(0.151)
    const above=fresh(0,0,aboveAngle)
    for(let i=0;i<90;i++){ above.facing=aboveAngle; updateMovement(above,{x:1,z:0},false,1/60,field.halfLength,field.halfWidth,true) }
    assert.ok(near(speedOf(above),6.4,1e-6),'alignment above 0.15 is not capped')
    const lost=fresh(0,0,capAngle)
    for(let i=0;i<90;i++){ lost.facing=capAngle; updateMovement(lost,{x:1,z:0},false,1/60,field.halfLength,field.halfWidth,true) }
    const beforeLost=speedOf(lost)
    lost.facing=capAngle; updateMovement(lost,{x:1,z:0},false,1/60,field.halfLength,field.halfWidth,false)
    assert.ok(speedOf(lost)>beforeLost&&speedOf(lost)>2.6,'losing the ball restores movement immediately')
    for(let i=0;i<90;i++) updateMovement(lost,{x:1,z:0},false,1/60,field.halfLength,field.halfWidth,false)
    assert.ok(near(speedOf(lost),6.4,0.05),'walk speed restored after losing the ball')

    // A genuine 90-degree cut while controlling starts capped, then releases once turned.
    const cut=fresh(0,0,0)
    let sawCap=false,sawRelease=false
    for(let i=0;i<120;i++){
      const align=Math.sin(cut.facing)
      updateMovement(cut,{x:1,z:0},false,1/60,field.halfLength,field.halfWidth,true)
      if(align<0.15){ sawCap=true; assert.ok(speedOf(cut)<=2.6+1e-6,'misaligned cut stays capped') }
      else sawRelease=true
      if(align>=0.15&&speedOf(cut)>=6.4-1e-6) break
    }
    assert.ok(sawCap&&sawRelease,'plant-foot cut caps then releases')
    assert.ok(near(speedOf(cut),6.4,1e-6),'cut reaches walk speed after alignment')
  }

  // P1-03: acceleration/deceleration responsiveness and no overshoot at 30/60/120 FPS.
  {
    const accelerationTime=(fps,sprint)=>{
      const target=sprint?9.2:6.4,dt=1/fps,s=fresh()
      let time=0
      for(let i=0;i<Math.round(0.6*fps);i++){
        updateMovement(s,{x:0,z:1},sprint,dt,field.halfLength,field.halfWidth)
        time+=dt
        assert.ok(speedOf(s)<=target+1e-9,`no overshoot ${fps} ${sprint}`)
        if(speedOf(s)>=target-1e-9) return time
      }
      return Infinity
    }
    const stopTime=(fps,sprint)=>{
      const dt=1/fps,s=fresh()
      stepMove(s,{x:0,z:1},sprint,fps,1.0)
      const initial=speedOf(s)
      let time=0,last=initial
      for(let i=0;i<Math.round(0.5*fps);i++){
        updateMovement(s,{x:0,z:0},false,dt,field.halfLength,field.halfWidth)
        time+=dt
        const v=speedOf(s)
        assert.ok(v<=last+1e-9,'stopping is monotonic')
        last=v
        if(v<=1e-9) return time
      }
      return Infinity
    }
    for(const fps of [30,60,120]){
      const walkT=accelerationTime(fps,false)
      const sprintT=accelerationTime(fps,true)
      assert.ok(walkT<=0.25+1e-9,`walk acceleration at ${fps} FPS: ${walkT}`)
      assert.ok(sprintT<=(fps===30?0.30:0.25)+1e-9,`sprint acceleration at ${fps} FPS: ${sprintT}`)
      assert.ok(stopTime(fps,false)<=0.20+1e-9,`walk stop at ${fps} FPS`)
      assert.ok(stopTime(fps,true)<=0.20+1e-9,`sprint stop at ${fps} FPS`)
      const steady=fresh()
      stepMove(steady,{x:1,z:0},true,fps,1.0)
      const v=speedOf(steady),facing=steady.facing
      stepMove(steady,{x:1,z:0},true,fps,0.5)
      assert.ok(near(speedOf(steady),v,1e-9),'steady run has no speed jitter')
      assert.ok(steady.facing>=facing-1e-12&&steady.facing<=Math.PI/2+1e-12&&Math.abs(steady.facing-facing)<1e-3,'steady run facing settles without jitter')
    }
  }

  // P1-04: facing rotation follows 1 - exp(-rotationLerp * dt) and converges.
  {
    for(const fps of [60,120]){
      const s=fresh(0,0,0); s.velocity.x=3
      updateMovement(s,{x:1,z:0},false,1/fps,field.halfLength,field.halfWidth)
      const expected=(Math.PI/2)*(1-Math.exp(-movePlayer.rotationLerp/fps))
      assert.ok(near(s.facing,expected,1e-9),`facing step at ${fps} FPS should be ${expected} (got ${s.facing})`)
    }
    for(const fps of [20,30,60,120]){
      const s=fresh(0,0,0)
      stepMove(s,{x:1,z:0},false,fps,0.5)
      assert.ok(Math.abs(s.facing-Math.PI/2)<0.05,`facing converges by 0.5 s at ${fps} FPS`)
      stepMove(s,{x:1,z:0},false,fps,0.5)
      assert.ok(Math.abs(s.facing-Math.PI/2)<0.01,`facing holds at ${fps} FPS`)
    }
  }

  // P1-05: bounds and finite positions from every corner/direction at all frame rates.
  {
    const maxX=field.halfLength-movePlayer.radius,maxZ=field.halfWidth-movePlayer.radius
    for(const cx of [-1,1]) for(const cz of [-1,1]) for(const fps of [30,60,120]) for(let k=0;k<8;k++){
      const angle=k*Math.PI/4
      const s=fresh(cx*maxX,cz*maxZ)
      stepMove(s,{x:Math.sin(angle),z:Math.cos(angle)},k%2===0,fps,3)
      withinField(s)
      assert.ok(finiteState(s),`corner ${cx},${cz} dir ${k} at ${fps} FPS finite`)
    }
    const edge=fresh(maxX-0.01,maxZ-0.01)
    updateMovement(edge,{x:Math.SQRT1_2,z:Math.SQRT1_2},true,0.05,field.halfLength,field.halfWidth)
    withinField(edge); assert.ok(finiteState(edge),'max 0.05 dt step cannot escape')
    const zero=fresh(maxX,maxZ)
    updateMovement(zero,{x:1,z:1},true,0,field.halfLength,field.halfWidth)
    withinField(zero); assert.ok(finiteState(zero),'dt=0 stays finite')
  }

  // P1-06: player separation, tangential sliding and boundary clamp behaviour.
  {
    const s=fresh(0,0,0); s.velocity.x=3; s.velocity.z=2
    separatePlayers(s,[{x:0.5,z:0}],field)
    assert.ok(near(Math.hypot(s.position.x-0.5,s.position.z),0.72,1e-6),'human kept 0.72 m away')
    assert.ok(near(s.velocity.x,0,1e-9)&&near(s.velocity.z,2,1e-9),'inward velocity removed, tangential kept')
    const overlap=fresh(0,0,0); overlap.velocity.x=4
    separatePlayers(overlap,[{x:0,z:0}],field)
    withinField(overlap); assert.ok(finiteState(overlap))
    assert.ok(near(Math.hypot(overlap.position.x,overlap.position.z),0.72,1e-6),'overlap separates along a stable normal')

    // AI at its clamp limit (length - 0.36) and human at its clamp: separation stays inside bounds.
    const aiLimit=field.halfLength-0.36, humanLimit=field.halfLength-movePlayer.radius
    assert.ok(near(field.halfLength,19.6,1e-9)&&near(field.halfWidth,10.6,1e-9),'default pitch bounds 40 x 22 m')
    assert.ok(near(aiLimit,19.24,1e-9)&&near(humanLimit,19.18,1e-9),'boundary clamp constants')
    const boundary=fresh(humanLimit,0,0); boundary.velocity.x=5
    separatePlayers(boundary,[{x:aiLimit,z:0}],field)
    withinField(boundary); assert.ok(finiteState(boundary))
    const boundaryGap=Math.hypot(boundary.position.x-aiLimit,boundary.position.z)
    assert.ok(boundaryGap>=0.72-1e-6||near(boundary.position.x,humanLimit,1e-9),`boundary gap ${boundaryGap}`)
    // Geometry-relaxed case: AI between centre and wall; human stays clamped inside bounds.
    const relaxed=fresh(humanLimit,0,0); relaxed.velocity.x=5
    const innerAi=field.halfLength-0.7
    separatePlayers(relaxed,[{x:innerAi,z:0}],field)
    withinField(relaxed); assert.ok(finiteState(relaxed))
    assert.ok(near(relaxed.position.x,humanLimit,1e-9),'human cannot be pushed outside the fence')
    assert.ok(Math.hypot(relaxed.position.x-innerAi,0)<0.72,'relaxed gap is what boundary clamps imply')

    // Separation is deliberately skipped during an active slide tackle in ChibiPlayer.
    const chibi=readFileSync('src/game/entities/ChibiPlayer.tsx','utf8')
    assert.match(chibi,/action\.current\?\.name !== 'tackle'\) separatePlayers/,'tackle skips separation')
  }

  // P1-07: slide tackle speed/decay/straight line, boundary rules, strike via strikeBall, stun.
  {
    for(const [key,value] of Object.entries({slideSpeed:10,slideTime:0.5,winUntil:0.35,followThrough:0.3,reach:1.1,cone:0.35,ballSpeed:6,stunRadius:1.6,stun:0.8}))
      assert.equal(slide[key],value,`TACKLE_CONFIG.${key}`)
    assert.equal(ACTION_DURATION.tackle,0.85,'tackle animation duration 0.85 s')
    for(const t of [0,0.125,0.25,0.375,0.5,0.6]){
      const s=fresh(0,0,Math.PI/2)
      updateTackle(s,t,false,1/60,field.halfLength,field.halfWidth)
      const expected=10*Math.max(0,1-(t/0.5)**2)
      assert.ok(near(s.velocity.x,expected,1e-9)&&near(s.velocity.z,0,1e-9),`slide speed at t=${t} is ${expected}`)
      assert.ok(near(speedOf(s),expected,1e-9))
    }
    // Straight-line slide with no steering, decaying to a stop; won cap is ballSpeed.
    const facing=0.7,dirX=Math.sin(facing),dirZ=Math.cos(facing)
    const slideState=fresh(0,0,facing)
    for(let i=0;i<30;i++) updateTackle(slideState,i/60,false,1/60,field.halfLength,field.halfWidth)
    const along=slideState.position.x*dirX+slideState.position.z*dirZ
    const across=Math.abs(slideState.position.x*dirZ-slideState.position.z*dirX)
    assert.ok(across<1e-9,'slide cannot steer sideways')
    assert.equal(slideState.facing,facing,'slide facing unchanged')
    assert.ok(along>3.25&&along<3.4,`slide distance about 3.33 m (${along})`)
    const stopped={...slideState.position}
    for(const t of [0.5,0.6,0.9]){
      updateTackle(slideState,t,false,1/60,field.halfLength,field.halfWidth)
      assert.ok(near(slideState.position.x,stopped.x,1e-9)&&near(slideState.position.z,stopped.z,1e-9),'slide stops after 0.5 s')
      assert.ok(near(speedOf(slideState),0,1e-9))
    }
    for(const t of [0,0.25,0.45,0.5]){
      const w=fresh(0,0,1.0)
      updateTackle(w,t,true,1/60,field.halfLength,field.halfWidth)
      const slideSpeed=10*Math.max(0,1-(t/0.5)**2)
      const expected=Math.min(slideSpeed,6)
      assert.ok(near(speedOf(w),expected,1e-9),`won tackle speed at ${t} is ${expected}`)
    }
    // Ball-win boundaries through touchBall/strikeBall.
    const touchCase=({x,z,y=b.radius,time=0.1,actionTime=time,facing=Math.PI/2})=>{
      const world=new R.World({x:0,y:-9.81,z:0})
      const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x,y,z).setLinearDamping(b.linearDamping).setAngularDamping(b.angularDamping))
      world.createCollider(R.ColliderDesc.ball(b.radius).setMass(b.mass).setFriction(b.friction).setRestitution(b.restitution),ball)
      const saved={action:g.action,actionTime:g.actionTime,playerFacing:g.playerFacing,ballActionConsumed:g.ballActionConsumed,
        controllingBall:g.controllingBall,strikeKind:g.strikeKind,strikeTeam:g.strikeTeam,strikeId:g.strikeId,
        player:[g.playerPosition.x,g.playerPosition.y,g.playerPosition.z],velocity:[g.playerVelocity.x,g.playerVelocity.y,g.playerVelocity.z],
        origin:g.strikeOrigin.clone()}
      g.playerPosition.set(0,0,0); g.playerVelocity.set(0,0,0)
      Object.assign(g,{action:'tackle',actionTime,playerFacing:facing,ballActionConsumed:false,controllingBall:false,strikeKind:null,strikeTeam:1})
      const previousStrike=g.strikeId
      const result=touchBall(ball,time,-1,b.radius,0)
      const v=ball.linvel()
      const out={won:g.strikeKind==='tackle'&&g.ballActionConsumed,result,vx:v.x,vy:v.y,vz:v.z,speed:Math.hypot(v.x,v.y,v.z),strikeDelta:g.strikeId-previousStrike}
      world.free()
      Object.assign(g,{action:saved.action,actionTime:saved.actionTime,playerFacing:saved.playerFacing,ballActionConsumed:saved.ballActionConsumed,
        controllingBall:saved.controllingBall,strikeKind:saved.strikeKind,strikeTeam:saved.strikeTeam,strikeId:saved.strikeId})
      g.playerPosition.set(...saved.player); g.playerVelocity.set(...saved.velocity); g.strikeOrigin.copy(saved.origin)
      return out
    }
    // Rapier stores positions in float32, so test just inside/outside the 1.1 m boundary.
    const hit=touchCase({x:slide.reach-0.001,z:0})
    assert.ok(hit.won,`reach <= 1.1 m wins ${JSON.stringify(hit)}`)
    assert.ok(near(hit.vx,6,1e-6)&&near(hit.vy,0,1e-9)&&near(hit.vz,0,1e-9),'tackle strike is 6 m/s along facing, planar')
    assert.equal(hit.strikeDelta,1,'tackle win strikes once through strikeBall')
    assert.equal(touchCase({x:slide.reach+0.001,z:0}).won,false,'reach > 1.1 m misses')
    const coneWinDx=slide.cone+0.005,coneMissDx=slide.cone-0.005
    assert.equal(touchCase({x:coneWinDx,z:Math.sqrt(1-coneWinDx**2)}).won,true,'cone cos >= 0.35 wins')
    assert.equal(touchCase({x:coneMissDx,z:Math.sqrt(1-coneMissDx**2)}).won,false,'cone cos < 0.35 misses')
    assert.equal(touchCase({x:0.5,z:0,time:slide.winUntil,actionTime:slide.winUntil}).won,true,'time <= 0.35 wins')
    assert.equal(touchCase({x:0.5,z:0,time:slide.winUntil+0.0001,actionTime:slide.winUntil+0.0001}).won,false,'time > 0.35 misses')
    assert.equal(touchCase({x:0.5,z:0,y:b.radius*3.5-0.001}).won,true,'height <= 3.5r wins')
    assert.equal(touchCase({x:0.5,z:0,y:b.radius*3.5+0.001}).won,false,'height > 3.5r misses')
    const angledFacing=0.7,dist=0.8
    const angled=touchCase({x:Math.sin(angledFacing)*dist,z:Math.cos(angledFacing)*dist,facing:angledFacing})
    assert.ok(angled.won&&near(angled.vx,6*Math.sin(angledFacing),1e-6)&&near(angled.vz,6*Math.cos(angledFacing),1e-6),'strike follows facing direction')
    const stunSquad=new Squad(5)
    const blueBots=stunSquad.players.filter(bot=>bot.side<0)
    blueBots.forEach((bot,i)=>{ bot.x=i===0?1.0:5; bot.z=0; bot.cooldown=0 })
    stunSquad.dispossess({x:0,z:0})
    assert.ok(near(stunSquad.locked,slide.stun,1e-9),'tackle stun locks the squad timer')
    assert.ok(blueBots[0].cooldown>=slide.stun-1e-9,'near opponent is stunned for 0.8 s')
    assert.ok(blueBots.slice(1).every(bot=>bot.cooldown===0),'distant opponents are not stunned')
  }

  // P1-08: identical 2 s scripted sequence at 30/60/120 FPS.
  const movementMetrics={}
  {
    const runSequence=fps=>{
      const dt=1/fps
      // Start away from the fences so the comparison measures integration, not a wall clamp.
      const s=fresh(-6,-2,Math.PI/2)
      const walkFrames=Math.round(0.5*fps),sprintFrames=Math.round(0.5*fps),turnFrames=Math.round(0.2*fps),
        walk2Frames=Math.round(0.3*fps),slideFrames=Math.round(0.5*fps)
      const steady={}
      for(let i=0;i<walkFrames;i++) updateMovement(s,{x:1,z:0},false,dt,field.halfLength,field.halfWidth)
      steady.walk=speedOf(s)
      for(let i=0;i<sprintFrames;i++) updateMovement(s,{x:1,z:0},true,dt,field.halfLength,field.halfWidth)
      steady.sprint=speedOf(s)
      for(let i=0;i<turnFrames;i++) updateMovement(s,{x:0,z:1},true,dt,field.halfLength,field.halfWidth)
      for(let i=0;i<walk2Frames;i++) updateMovement(s,{x:1,z:0},false,dt,field.halfLength,field.halfWidth)
      let slideMax=0
      for(let i=0;i<slideFrames;i++){
        updateTackle(s,i*dt,false,dt,field.halfLength,field.halfWidth)
        slideMax=Math.max(slideMax,speedOf(s))
      }
      steady.slide=slideMax
      const frames=walkFrames+sprintFrames+turnFrames+walk2Frames+slideFrames
      assert.equal(frames,Math.round(2*fps),'2 s scripted sequence has exact 2 s frame count')
      withinField(s)
      return {position:{...s.position},steady}
    }
    const runs={30:runSequence(30),60:runSequence(60),120:runSequence(120)}
    const speedSpread=kind=>Math.max(...[30,60,120].map(fps=>runs[fps].steady[kind]))-Math.min(...[30,60,120].map(fps=>runs[fps].steady[kind]))
    const walkSpread=speedSpread('walk'),sprintSpread=speedSpread('sprint'),slideSpread=speedSpread('slide')
    assert.ok(Math.abs(runs[30].steady.walk-movePlayer.walkSpeed)/movePlayer.walkSpeed<=0.02,'walk steady within 2%')
    assert.ok(sprintSpread/Math.max(1,runs[120].steady.sprint)<=0.02,'sprint steady within 2% across FPS')
    assert.ok(walkSpread/Math.max(1,runs[120].steady.walk)<=0.02,'walk steady within 2% across FPS')
    assert.ok(slideSpread/Math.max(1,runs[120].steady.slide)<=0.02,'slide speed within 2% across FPS')
    const drift=(a,b)=>Math.hypot(runs[a].position.x-runs[b].position.x,runs[a].position.z-runs[b].position.z)
    const drift30=drift(30,120),drift60=drift(60,120)
    assert.ok(drift30<=0.10,`30 FPS position within 0.10 m of 120 FPS (diff ${drift30})`)
    assert.ok(drift60<=0.10,`60 FPS position within 0.10 m of 120 FPS (diff ${drift60})`)
    movementMetrics.fpsDiff={walkSpread:Number(walkSpread.toFixed(4)),sprintSpread:Number(sprintSpread.toFixed(4)),slideSpread:Number(slideSpread.toFixed(4)),
      pos30to120:Number(drift30.toFixed(4)),pos60to120:Number(drift60.toFixed(4))}
    movementMetrics.positions={30:Object.fromEntries(Object.entries(runs[30].position).map(([k,v])=>[k,Number(v.toFixed(3))])),
      120:Object.fromEntries(Object.entries(runs[120].position).map(([k,v])=>[k,Number(v.toFixed(3))]))}
  }

  // P1-09: restart exclusion zones, handoff legality and the corner/fence conflict branch.
  {
    const restarts=[{kind:'kickoff',x:0,z:0},{kind:'line',x:0,z:field.halfWidth},{kind:'corner',x:-line,z:field.halfWidth},{kind:'indirect',x:-3,z:1}]
    for(const size of [1,2,3,4,5]){
      setMode(0); setMode(size)
      for(const base of restarts) for(const team of [1,-1]){
        const squad=new Squad(size)
        const r={...base,team}
        squad.startRestart(r,field)
        const handoff=squad.takeHandoff()
        if(handoff){
          assert.ok(Number.isFinite(handoff.x)&&Number.isFinite(handoff.z)&&Number.isFinite(handoff.facing),'handoff finite')
          const apron=team===1&&(r.kind==='line'||r.kind==='corner')
          const margin=apron ? -(1.2-movePlayer.radius-0.12) : movePlayer.radius
          assert.ok(Math.abs(handoff.x)<=field.halfLength-margin+1e-9,`handoff x legal ${size} ${r.kind} ${team}: ${handoff.x}`)
          assert.ok(Math.abs(handoff.z)<=field.halfWidth-margin+1e-9,`handoff z legal ${size} ${r.kind} ${team}: ${handoff.z}`)
          if(apron) {
            const dx=r.x-handoff.x,dz=r.z-handoff.z
            assert.ok((dx*Math.sin(handoff.facing)+dz*Math.cos(handoff.facing))/Math.hypot(dx,dz)>0.999,'ground restart handoff faces ball')
          }
        }
      }
      // Blue restarts: the defender cannot enter the exclusion zone while pushing toward the ball.
      for(const base of restarts){
        const r={...base,team:-1}
        const squad=new Squad(size)
        g.playerPosition.set(-3.5,0,1.4)
        squad.startRestart(r,field)
        const handoff=squad.takeHandoff()??{x:-3.5,z:1.4,facing:Math.PI/2}
        const state={position:{x:handoff.x,z:handoff.z},velocity:{x:0,z:0},facing:handoff.facing}
        withinField(state)
        for(let i=0;i<90;i++){
          const toward=normalize2D(r.x-state.position.x,r.z-state.position.z)
          defendRestart(state,toward,false,1/60,field,r,squad.players)
          withinField(state); assert.ok(finiteState(state),`restart ${r.kind} size ${size} stays legal`)
          const gap=Math.hypot(state.position.x-r.x,state.position.z-r.z)
          if(r.kind==='kickoff'){
            assert.ok(state.position.x<=-movePlayer.radius+1e-6,`kickoff defender cannot cross centre line (size ${size})`)
            assert.ok(gap>=centerRadius-0.001,`kickoff defender stays outside 3 m circle (${gap})`)
          }else{
            assert.ok(gap>=5-0.001,`${r.kind} defender respects 5 m exclusion (size ${size}: ${gap})`)
          }
        }
      }
    }
    // Corner/fence conflict: when clamping kills the projected 5 m spot, the old legal spot is restored.
    const tiny={halfLength:2,halfWidth:2}
    const conflict={position:{x:0,z:0},velocity:{x:0,z:0},facing:0}
    defendRestart(conflict,{x:1,z:0},false,1/60,tiny,{kind:'line',team:-1,x:0,z:2},[])
    assert.ok(near(conflict.position.x,0,1e-12)&&near(conflict.position.z,0,1e-12),'conflict branch restores old legal spot')
    assert.ok(finiteState(conflict))
    assert.ok(near(conflict.velocity.x,0,1e-12)&&near(conflict.velocity.z,0,1e-12))
  }

  console.log('Player movement precision checks passed',JSON.stringify(movementMetrics))
}

// Outfield animation polish (P8): planted stride, weight shift, arm counterbalance, and kick/pass strike beats.
{
  const {buildPlayer}=await import('./src/game/entities/player/PlayerRig.ts')
  const {createPlayerClips,ACTION_DURATION,CONTACT_TIME,STRIKE_TIMING}=await import('./src/game/entities/player/PlayerAnimations.ts')
  const {AnimationMixer,Vector3,Euler,LoopOnce}=await import('three')
  assert.deepEqual(CONTACT_TIME,{kick:0.25,pass:0.19},'Animation contact frames match gameplay strike timing')
  for(const kind of ['kick','pass']) assert.equal(STRIKE_TIMING[kind].contact,CONTACT_TIME[kind],`${kind} authored contact matches gameplay`)
  assert.deepEqual([ACTION_DURATION.kick,ACTION_DURATION.pass,ACTION_DURATION.tackle,ACTION_DURATION.fall,ACTION_DURATION.celebrate],[0.65,0.5,0.85,1.3,1.8])
  // Changing animation code must not change simulation timing: a strike happens only at/after the contact frame.
  for(const [kind,contact] of Object.entries(CONTACT_TIME)) for(const [time,struck] of [[contact-0.012,false],[contact,true]]){
    const world=new R.World({x:0,y:-9.81,z:0})
    world.createCollider(R.ColliderDesc.cuboid(line+4,0.1,pitchHalfWidth+2).setTranslation(0,-0.1,0))
    const ball=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,b.radius,0.7).setLinearDamping(b.linearDamping).setAngularDamping(b.angularDamping))
    world.createCollider(R.ColliderDesc.ball(b.radius).setMass(b.mass).setFriction(b.friction).setRestitution(b.restitution),ball)
    g.playerPosition.set(0,0.66,0); g.playerVelocity.set(0,0,0)
    Object.assign(g,{controllingBall:true,action:kind,actionTime:time,ballActionConsumed:false,playerFacing:0,strikeKind:null,lofted:false,throughPass:false,passPower:0.5,shotAngle:0,shotDistance:5,shotPower:0.5,shotStyle:'normal',specialShot:false})
    touchBall(ball,1,-1,b.radius)
    assert.equal(g.ballActionConsumed,struck,`${kind} contact at ${contact} s`)
    if(struck) assert.equal(g.strikeKind,kind)
    world.free()
  }
  const clips=createPlayerClips()
  const rigFor=name=>{
    const root=buildPlayer('home',10), mixer=new AnimationMixer(root), clip=clips[name]
    const action=mixer.clipAction(clip)
    // One-shot clips clamp at their last frame like PlayerModel; looping clips wrap.
    if(name==='kick'||name==='pass'){ action.setLoop(LoopOnce,1); action.clampWhenFinished=true }
    action.play()
    const at=time=>{
      mixer.setTime(time); root.updateMatrixWorld(true)
      const point=(side,z)=>{ const v=new Vector3(0,-0.43,z).applyMatrix4(root.getObjectByName(side+'Shin').matrixWorld); return {y:v.y,z:v.z} }
      const foot=side=>{ const sole=point(side,0.045), toe=point(side,0.17), heel=point(side,-0.085); return {sole,toe,heel,ground:Math.min(sole.y,toe.y,heel.y),z:sole.z} }
      const rot=joint=>{ const e=new Euler().setFromQuaternion(root.getObjectByName(joint).quaternion,'YXZ'); return {x:e.x,y:e.y,z:e.z} }
      return {left:foot('Left'),right:foot('Right'),hips:new Vector3().setFromMatrixPosition(root.getObjectByName('Hips').matrixWorld),L:rot('LeftArm'),R:rot('RightArm'),SP:rot('Spine'),HR:rot('Hips')}
    }
    return {clip,at}
  }
  const gait={walk:{lift:0.05,roll:0.03,counter:0.85},run:{lift:0.15,roll:0.05,counter:0.85},sprint:{lift:0.22,roll:0.06,counter:0.8}}
  for(const [name,need] of Object.entries(gait)){
    const {clip,at}=rigFor(name)
    const n=120, samples=Array.from({length:n},(_,i)=>at(clip.duration*i/n))
    let minPoint=Infinity, cross=0, legSq=0, armSq=0, rollMin=Infinity, rollMax=-Infinity, spineMin=Infinity, spineMax=-Infinity, hipMin=Infinity, hipMax=-Infinity
    for(const s of samples){
      minPoint=Math.min(minPoint,s.left.ground,s.right.ground,s.left.sole.y,s.right.sole.y)
      const legForward=s.left.z-s.right.z, armForward=(-s.R.x)-(-s.L.x)
      cross+=legForward*armForward; legSq+=legForward*legForward; armSq+=armForward*armForward
      rollMin=Math.min(rollMin,s.HR.z); rollMax=Math.max(rollMax,s.HR.z)
      spineMin=Math.min(spineMin,s.SP.z); spineMax=Math.max(spineMax,s.SP.z)
      hipMin=Math.min(hipMin,s.hips.y); hipMax=Math.max(hipMax,s.hips.y)
    }
    assert.ok(minPoint>-0.02,`${name} feet stay above turf: ${minPoint}`)
    for(const side of ['left','right']){
      const grounds=samples.map(s=>s[side].ground)
      const lift=Math.max(...grounds)-Math.min(...grounds)
      assert.ok(lift>need.lift,`${name} ${side} foot lifts clear: ${lift}`)
      // In-place gait: while the foot is on the ground it travels backward in the character's local space
      // (treadmill-style stance), never forward, smoothly. This measures local stance motion, not world foot locking;
      // world slip at match speed is a documented procedural residual.
      let prev=null, worstForward=0
      for(const s of samples){
        if(s[side].ground>0.02){ prev=null; continue }
        if(prev){
          const dz=s[side].z-prev.z
          worstForward=Math.max(worstForward,dz)
        }
        prev=s[side]
      }
      assert.ok(worstForward<0.03,`${name} ${side} planted foot does not slide forward: ${worstForward}`)
    }
    assert.ok(rollMax-rollMin>need.roll,`${name} hips shift weight side to side: ${rollMax-rollMin}`)
    assert.ok(spineMax-spineMin>need.roll,`${name} torso leans over the stance leg: ${spineMax-spineMin}`)
    assert.ok(hipMax-hipMin>0.02,`${name} has step bounce: ${hipMax-hipMin}`)
    assert.ok(cross/Math.sqrt(legSq*armSq)>need.counter,`${name} arms counterbalance the legs: ${cross/Math.sqrt(legSq*armSq)}`)
  }
  for(const [name,contact] of Object.entries(CONTACT_TIME)){
    const {clip,at}=rigFor(name), timing=STRIKE_TIMING[name]
    const windTime=timing.wind, followTime=timing.follow
    const start=at(0), wind=at(windTime), hit=at(contact), follow=at(followTime), end=at(clip.duration), clamped=at(clip.duration+0.4)
    let minPoint=Infinity
    for(let i=0;i<120;i++){ const s=at(clip.duration*i/119); minPoint=Math.min(minPoint,s.left.ground,s.right.ground,s.left.sole.y,s.right.sole.y) }
    assert.ok(minPoint>-0.02,`${name} feet stay above turf: ${minPoint}`)
    // Support foot stays planted while the kicking foot coils behind, strikes ahead, and follows through high.
    assert.ok(wind.left.ground<0.03&&hit.left.ground<0.03&&follow.left.ground<0.03,`${name} support foot stays planted`)
    assert.ok(Math.max(start.left.z,wind.left.z,hit.left.z,follow.left.z,end.left.z)-Math.min(start.left.z,wind.left.z,hit.left.z,follow.left.z,end.left.z)<0.05,`${name} support foot does not slide`)
    assert.ok(wind.right.z<-0.25&&wind.right.ground>0.02,`${name} clear wind-up behind the body`)
    assert.ok(hit.right.z>0.35,`${name} kicks through the ball at ${contact} s: ${hit.right.z}`)
    assert.ok(hit.right.z-hit.left.z>0.15,`${name} strike foot leads the support foot`)
    assert.ok(follow.right.ground>hit.right.ground+0.1,`${name} visible follow-through lift`)
    assert.ok(hit.SP.z>0.04,`${name} leans over the planted leg`)
    assert.ok(Math.abs(wind.SP.y)>0.2&&Math.sign(wind.SP.y)!==Math.sign(follow.SP.y),`${name} torso coils and unwinds`)
    assert.ok(Math.sign(wind.L.x-wind.R.x)!==Math.sign(follow.L.x-follow.R.x)&&Math.abs(follow.L.x-follow.R.x)>0.4,`${name} arms counter-swing through the kick`)
    assert.ok(Math.abs(start.left.z-end.left.z)<0.02&&Math.abs(start.right.z-end.right.z)<0.02,`${name} settles back to the ready pose`)
    assert.ok(Math.abs(clamped.left.z-end.left.z)<1e-6&&Math.abs(clamped.right.z-end.right.z)<1e-6&&Math.abs(clamped.right.ground-end.right.ground)<1e-6,`${name} one-shot clamp holds the final ready pose`)
  }
  console.log('Outfield animation polish checks passed')
}

// Animation Phase 1: locomotion clip set, state machine, events and runtime foot plant/IK.
{
  const { buildPlayer, disposeSkeletons } = await import('./src/game/entities/player/PlayerRig.ts')
  const A = await import('./src/game/entities/player/PlayerAnimations.ts')
  const { LocomotionStateMachine } = await import('./src/game/entities/player/LocomotionStateMachine.ts')
  const { FootPlantIK } = await import('./src/game/entities/player/FootPlantIK.ts')
  const { GAITS, LOCOMOTION_DURATION, LOCOMOTION_THRESHOLDS, cycleReferenceSpeed, cycleTimeScale, authoredStanceSpeed, isPlantLockFeasible, transitionFade } = await import('./src/game/entities/player/LocomotionConfig.ts')
  const { eventsBetween, nextEventTime, hasBallContact, REQUIRED_MARKERS } = await import('./src/game/entities/player/AnimationEvents.ts')
  const { AnimationMixer, Vector3, Quaternion, LoopOnce } = await import('three')
  const clips = A.createPlayerClips()
  const locomotion = ['idle','athleticReady','walk','jog','run','sprint','accelerate','decelerate','stop','turnLeft90','turnRight90','turn180','strafeLeft','strafeRight','backpedal']
  for (const name of locomotion) {
    assert.ok(clips[name] instanceof Object, `locomotion clip ${name} exists`)
    assert.equal(clips[name].duration, LOCOMOTION_DURATION[name], `${name} duration matches config`)
    assert.ok(clips[name].tracks.some(t => t.name === 'Hips.position[y]'), `${name} keeps vertical pelvis motion`)
    assert.ok(!clips[name].tracks.some(t => /^Hips\.position\[(x|z)\]$/.test(t.name)), `${name} has no root translation (no double movement)`)
  }
  // Cyclic clips play at natural 1x at their reference speeds (no sped-up limb flailing).
  for (const name of Object.keys(GAITS)) {
    const ref = cycleReferenceSpeed(name)
    assert.ok(ref > 0.2 && Number.isFinite(ref), `${name} reference speed positive`)
    assert.ok(authoredStanceSpeed(name) > 0.2, `${name} authored stance sweep positive`)
    assert.equal(cycleTimeScale(name, ref), 1, `${name} is 1x at its natural reference speed`)
  }
  assert.equal(isPlantLockFeasible('run', 6.4, 1), false, 'arcade run speed skips the short-leg gait lock')
  assert.equal(isPlantLockFeasible('run', authoredStanceSpeed('run'), 1), true, 'matched stance speed may lock')
  assert.equal(isPlantLockFeasible('run', authoredStanceSpeed('run') * 0.75, 1), false, 'below the enter band does not start a lock')
  assert.equal(isPlantLockFeasible('run', authoredStanceSpeed('run') * 0.75, 1, true), true, 'an active lock holds through the hysteresis band')
  assert.equal(isPlantLockFeasible('run', authoredStanceSpeed('run') * 0.6, 1, true), false, 'an active lock releases below the exit band')
  assert.equal(cycleTimeScale('run', 0), 0.75, 'slow/zero speed clamps safely near 1x')
  assert.equal(cycleTimeScale('sprint', 100), 1.15, 'extreme speed clamps safely near 1x')
  // Phase 1 clips stand on the turf, keep feet clear in swing, and distinguish walk / jog / run / sprint.
  const metrics = {}
  for (const name of locomotion) {
    const clip = clips[name]
    const root = buildPlayer('home', 10)
    const mixer = new AnimationMixer(root)
    const action = mixer.clipAction(clip)
    action.setLoop(LoopOnce, 1); action.clampWhenFinished = true; action.play()
    const foot = side => {
      const shin = root.getObjectByName(`${side}Shin`)
      const pts = [0.045, -0.085, 0.17].map(z => new Vector3(0, -0.43, z).applyMatrix4(shin.matrixWorld))
      return { ground: Math.min(...pts.map(p => p.y)), z: pts[0].z, x: pts[0].x }
    }
    let minGround = Infinity, liftL = 0, liftR = 0, maxAbs = 0
    const n = 120
    for (let i = 0; i <= n; i++) {
      mixer.setTime(clip.duration * i / n); root.updateMatrixWorld(true)
      const l = foot('Left'), r = foot('Right')
      minGround = Math.min(minGround, l.ground, r.ground)
      maxAbs = Math.max(maxAbs, Math.abs(l.ground), Math.abs(r.ground))
      liftL = Math.max(liftL, l.ground); liftR = Math.max(liftR, r.ground)
    }
    assert.ok(minGround > -0.02, `${name} feet never sink: ${minGround}`)
    assert.ok(Number.isFinite(maxAbs) && maxAbs < 2, `${name} feet finite`)
    metrics[name] = { liftL: +liftL.toFixed(3), liftR: +liftR.toFixed(3) }
    mixer.stopAllAction(); disposeSkeletons(root)
  }
  assert.ok(metrics.walk.liftL > 0.05 && metrics.jog.liftL > metrics.walk.liftL + 0.03, 'jog lifts feet higher than walk')
  assert.ok(metrics.run.liftL > metrics.jog.liftL + 0.02 && metrics.sprint.liftL > metrics.run.liftL + 0.03, 'run/sprint lifts feet progressively higher')
  assert.ok(metrics.strafeLeft.liftL > 0.04 && metrics.strafeRight.liftL > 0.04 && metrics.backpedal.liftL > 0.05, 'strafe/backpedal clear the turf')
  // Strafe clips step/lean to opposite sides.
  {
    const sample = (name) => {
      const root = buildPlayer('home', 10), mixer = new AnimationMixer(root)
      const action = mixer.clipAction(clips[name]); action.play()
      mixer.setTime(clips[name].duration * 0.25); root.updateMatrixWorld(true)
      const z = root.getObjectByName('Spine').rotation.z
      const lx = root.getObjectByName('LeftShin').getWorldPosition(new Vector3()).x
      const rx = root.getObjectByName('RightShin').getWorldPosition(new Vector3()).x
      mixer.stopAllAction(); disposeSkeletons(root)
      return { z, lx, rx }
    }
    const left = sample('strafeLeft'), right = sample('strafeRight')
    assert.ok(Math.sign(left.z) !== Math.sign(right.z) && Math.abs(left.z - right.z) > 0.08, `strafe clips lean to opposite sides: ${left.z.toFixed(3)} vs ${right.z.toFixed(3)}`)
    assert.ok(Math.abs(left.lx - right.lx) > 0.01 || Math.abs(left.rx - right.rx) > 0.01, 'strafe left/right use different footwork')
  }
  // Marker table: all required event kinds are configured; kick/pass ball contact matches gameplay timing.
  const seenKinds = new Set()
  for (const config of Object.values(A.CLIP_EVENTS)) for (const event of config.events) seenKinds.add(event.kind)
  for (const kind of REQUIRED_MARKERS) assert.ok(seenKinds.has(kind), `animation marker ${kind} exists`)
  for (const name of ['kick','pass']) {
    const config = A.CLIP_EVENTS[name]
    const ball = config.events.find(e => e.kind === 'BallContact')
    assert.ok(ball && Math.abs(ball.time - A.CONTACT_TIME[name]) < 1e-9, `${name} BallContact marker matches gameplay ${A.CONTACT_TIME[name]}`)
    assert.equal(hasBallContact(config, 0, A.CONTACT_TIME[name] - 0.01), false, `${name} ball cannot fire before BallContact`)
    assert.equal(hasBallContact(config, 0, A.CONTACT_TIME[name]), true, `${name} fires at BallContact`)
    assert.ok(config.events.some(e => e.kind === 'FollowThrough'))
    assert.ok(config.events.some(e => e.kind === 'RecoveryEnd' && Math.abs(e.time - config.duration) < 1e-6))
  }
  for (const name of ['walk','jog','run','sprint','strafeLeft','strafeRight','backpedal','accelerate','decelerate']) {
    const config = A.CLIP_EVENTS[name]
    assert.equal(config.events.filter(e => e.kind === 'FootPlant').length, 2, `${name} has two FootPlant markers`)
    assert.equal(config.events.filter(e => e.kind === 'FootLift').length, 2, `${name} has two FootLift markers`)
    assert.ok(config.events.every((e, i, list) => i === 0 || e.time >= list[i - 1].time), `${name} events sorted`)
  }
  {
    const walkEvents = A.CLIP_EVENTS.walk
    const wrap = eventsBetween(walkEvents, walkEvents.duration - 0.01, walkEvents.duration + 0.02)
    assert.ok(wrap.length >= 1 && wrap.every(e => e.clipTime > walkEvents.duration - 0.01), 'looping markers wrap across cycle boundary')
    const longSpan = eventsBetween(walkEvents, 0, walkEvents.duration * 10)
    assert.equal(longSpan.length, walkEvents.events.length, 'looping markers report once per call even across many cycles')
    assert.ok(longSpan.every(e => e.clipTime > 0 && e.clipTime <= walkEvents.duration * 10), 'looping marker times stay inside the requested span')
    const once = eventsBetween(A.CLIP_EVENTS.kick, 0, A.CLIP_EVENTS.kick.duration * 3)
    assert.equal(once.filter(e => e.kind === 'BallContact').length, 1, 'one-shot markers fire once')
    assert.ok(nextEventTime(walkEvents, 'FootPlant', 0) > 0)
  }
  // Locomotion state machine selection, hysteresis, one-shots and crossfade metadata.
  {
    const sm = new LocomotionStateMachine()
    const run = (patch = {}, dt = 1 / 60, n = 1) => {
      let out = null
      for (let i = 0; i < n; i++) out = sm.update({ requested: 'idle', calm: false, hero: false, speed: 0, localRight: 0, localForward: 1, acceleration: 0, turnRate: 0, ...patch }, dt)
      return out
    }
    assert.equal(run({ speed: 0 }).clip, 'athleticReady')
    assert.equal(run({ speed: 0, calm: true }).clip, 'idle')
    assert.equal(run({ speed: 0, hero: true }).clip, 'idle')
    sm.reset()
    let out = run({ speed: 1.2 })
    assert.equal(out.clip, 'walk'); assert.ok(out.changed && out.fade > 0)
    assert.equal(run({ speed: 3.5 }).clip, 'jog')
    assert.equal(run({ speed: 6.0 }).clip, 'run')
    assert.equal(run({ speed: 9.0 }).clip, 'sprint')
    assert.ok(Math.abs(out.timeScale - cycleTimeScale('walk', 1.2)) < 1e-6 || out.timeScale > 0)
    // Hysteresis around the jog/run boundary.
    sm.reset(); run({ speed: 6.0 })
    assert.equal(run({ speed: 4.9 }).clip, 'run', 'hysteresis keeps run just below 5.0')
    assert.equal(run({ speed: 4.6 }).clip, 'jog', 'drops to jog below hysteresis band')
    // Speed-driven transitions.
    sm.reset(); assert.equal(run({ speed: 2.0, acceleration: 25 }).clip, 'accelerate')
    sm.reset(); assert.equal(run({ speed: 4.5, acceleration: -30 }).clip, 'decelerate')
    sm.reset(); run({ speed: 4.0 }); assert.equal(run({ speed: 0.3, acceleration: -60 }).clip, 'stop')
    assert.equal(run({ speed: 0, calm: false }, 1 / 60, 1).oneShot, true)
    assert.equal(run({ speed: 0 }, 1 / 60, 30).clip, 'athleticReady', 'stop settles into athleticReady')
    // Local direction states need a stable facing and a short hold so a turning lag never flashes a shuffle.
    sm.reset(); assert.notEqual(run({ speed: 3, localRight: 0.95, localForward: 0.1 }).clip, 'strafeRight', 'single frame lag does not commit a strafe')
    sm.reset(); assert.equal(run({ speed: 3, localRight: 0.95, localForward: 0.1 }, 1 / 60, 6).clip, 'strafeRight')
    sm.reset(); assert.equal(run({ speed: 3, localRight: -0.95, localForward: 0.1 }, 1 / 60, 6).clip, 'strafeLeft')
    sm.reset(); assert.equal(run({ speed: 3, localRight: 0, localForward: -0.95 }, 1 / 60, 6).clip, 'backpedal')
    // A fast facing rotation is a turn, not a sideways shuffle, even when the target is lateral.
    sm.reset(); run({ speed: 6.4, localRight: 0, localForward: 1 }, 1 / 60, 10)
    assert.equal(run({ speed: 6.4, localRight: 0.95, localForward: 0.1, turnRate: 20 }).clip, 'run', 'high-speed lateral cut keeps the forward gait')
    sm.reset(); run({ speed: 6.4, localRight: 0, localForward: 1 }, 1 / 60, 10)
    assert.equal(run({ speed: 6.4, localRight: 0.2, localForward: 0.98, turnRate: 16 }).clip, 'run', 'small steering correction does not trigger a pivot')
    // Turns key off facing-relative heading error at low/moderate speed.
    sm.reset(); out = run({ speed: 2.5, localRight: 0.9, localForward: 0.3, turnRate: 6 })
    assert.equal(out.clip, 'turnRight90'); assert.equal(out.oneShot, true)
    assert.equal(run({ speed: 2.5, turnRate: 0 }, 1 / 60, 1).clip, 'turnRight90', 'turn one-shot holds at least its minimum play time')
    sm.reset(); assert.equal(run({ speed: 2.5, localRight: -0.9, localForward: 0.3, turnRate: -6 }).clip, 'turnLeft90')
    sm.reset(); assert.equal(run({ speed: 2.5, localRight: 0, localForward: -1, turnRate: 12 }).clip, 'turn180')
    sm.reset(); assert.equal(run({ speed: 6.4, localRight: 0.9, localForward: 0.3, turnRate: 12 }).clip, 'run', 'high-speed running never snaps into a pivot one-shot')
    // Pivot cancels once the facing catches up instead of dragging on while running again.
    sm.reset(); run({ speed: 2.5, localRight: 0.9, localForward: 0.3, turnRate: 6 })
    out = run({ speed: 2.5, localRight: 0, localForward: 1, turnRate: 0 }, 1 / 60, 12)
    assert.equal(out.clip, 'walk', 'pivot resolves back to forward locomotion once aligned')
    assert.equal(out.oneShot, false)
    // Stop cancels if the player is already accelerating away again.
    sm.reset(); run({ speed: 4.0 }); assert.equal(run({ speed: 0.3, acceleration: -60 }).clip, 'stop')
    out = run({ speed: 1.2, localRight: 0, localForward: 1, acceleration: 20 }, 1 / 60, 6)
    assert.notEqual(out.clip, 'stop', 'stop one-shot does not hold the player while moving again')
    assert.equal(out.oneShot, false)
    // Noisy acceleration on a steady run cannot flicker accelerate/decelerate.
    sm.reset(); run({ speed: 6.4 })
    for (let i = 0; i < 20; i++) assert.equal(run({ speed: 6.4, acceleration: i % 2 ? 30 : -30 }).clip, 'run', 'steady run ignores alternating acceleration noise')
    // Turn cooldown prevents chained pivots after a cancelled turn.
    sm.reset(); run({ speed: 2.5, localRight: 0.9, localForward: 0.3, turnRate: 6 })
    run({ speed: 2.5, localRight: 0, localForward: 1, turnRate: 0 }, 1 / 60, 12)
    assert.notEqual(run({ speed: 2.5, localRight: 0.9, localForward: 0.3, turnRate: 6 }).clip, 'turnRight90', 'cooldown blocks an immediate second pivot')
    run({ speed: 2.5, localRight: 0, localForward: 1, turnRate: 0 }, 1 / 60, 18)
    assert.equal(run({ speed: 2.5, localRight: 0.9, localForward: 0.3, turnRate: 6 }).clip, 'turnRight90', 'pivot is available again after cooldown')
    // Control handoff seeds the receiver's clip/momentum: an in-flight brake continues and a runner brakes
    // instead of snapping to the ready stance (no stutter when receiving the ball).
    sm.reset(); sm.seedHandoff('stop', 0.2, 0.4)
    let handoffOut = run({ speed: 0, acceleration: -20 })
    assert.equal(handoffOut.clip, 'stop', 'handoff resumes the receiver stop one-shot')
    assert.equal(handoffOut.oneShot, true)
    sm.reset(); sm.seedHandoff('run', 0.3, 6.2)
    handoffOut = run({ speed: 0, acceleration: -120 })
    assert.equal(handoffOut.clip, 'stop', 'handoff from a runner brakes instead of snapping to ready')
    assert.equal(handoffOut.oneShot, true)
    // A held one-shot returns fade 0 from the machine; PlayerModel's fallback still gives the stop
    // clip its normal crossfade when the previous frame showed the seeded cyclic clip.
    assert.equal(handoffOut.fade, LOCOMOTION_THRESHOLDS.fade.stop, 'handoff brake starts with the stop crossfade')
    const held = run({ speed: 0, acceleration: -120 })
    assert.equal(held.clip, 'stop')
    assert.equal(held.fade, 0)
    assert.equal(held.fade > 0 ? held.fade : transitionFade(held.clip), LOCOMOTION_THRESHOLDS.fade.stop, 'held brake keeps a real crossfade after a cyclic seed')
    assert.equal(transitionFade('stop'), LOCOMOTION_THRESHOLDS.fade.stop, 'stop crossfade')
    assert.equal(transitionFade('turnRight90'), LOCOMOTION_THRESHOLDS.fade.turn, 'pivot crossfade')
    assert.equal(transitionFade('run'), LOCOMOTION_THRESHOLDS.fade.locomotion, 'gait crossfade')
    assert.equal(transitionFade('kick'), LOCOMOTION_THRESHOLDS.fade.action, 'action crossfade')
    sm.reset(); sm.seedHandoff('athleticReady', 0.5, 0.3)
    handoffOut = run({ speed: 0, acceleration: 0 })
    assert.equal(handoffOut.clip, 'athleticReady', 'handoff from a nearly stopped receiver settles to ready')
    assert.equal(handoffOut.oneShot, false)
    console.log('Animation Phase 1 state/event/clip checks passed', JSON.stringify(metrics))
  }
  // Foot plant lock + two-bone IK: matched stride holds the stance shoe to ~1 mm on the real rig,
  // and even an animation-rate mismatch is absorbed by pelvis drop instead of visible sliding.
  {
    const runSpeed = authoredStanceSpeed('run')
    const dt = 1 / 60, frames = 150
    const drift = (solveIK, timeScale) => {
      const root = buildPlayer('home', 10)
      const mixer = new AnimationMixer(root)
      const action = mixer.clipAction(clips.run)
      action.play(); action.timeScale = timeScale
      const ik = new FootPlantIK(root)
      root.position.set(0, 0, 0)
      const errors = []
      const freeDrift = []
      let maxAnkleCompensation = 0, maxToeRoll = 0
      root.updateMatrixWorld(true)
      const start = new Map()
      for (let i = 0; i < frames; i++) {
        root.position.z += runSpeed * dt
        root.updateMatrixWorld(true)
        mixer.update(dt)
        if (solveIK) ik.update('run', dt, true, action.time)
        root.updateMatrixWorld(true)
        const clipTime = ((action.time % clips.run.duration) + clips.run.duration) % clips.run.duration
        const phase = clipTime / clips.run.duration
        for (const side of ['left', 'right']) {
          const planted = (side === 'left' ? phase : (phase + 0.5) % 1) < GAITS.run.duty
          const shin = root.getObjectByName(side === 'left' ? 'LeftShin' : 'RightShin')
          const sole = new Vector3(0, -0.43, 0.045).applyMatrix4(shin.matrixWorld)
          if (solveIK) {
            const lock = ik.lockTarget(side)
            if (lock) {
              errors.push(Math.hypot(sole.x - lock.x, sole.y - lock.y, sole.z - lock.z))
              maxAnkleCompensation = Math.max(maxAnkleCompensation, Math.abs(root.getObjectByName(side === 'left' ? 'LeftAnkle' : 'RightAnkle').rotation.x))
              maxToeRoll = Math.max(maxToeRoll, Math.abs(root.getObjectByName(side === 'left' ? 'LeftToe' : 'RightToe').rotation.x))
            }
          } else if (planted) {
            if (!start.has(side)) start.set(side, sole.clone())
            else freeDrift.push(sole.distanceTo(start.get(side)))
          } else start.delete(side)
        }
      }
      mixer.stopAllAction(); disposeSkeletons(root)
      return { max: errors.length ? Math.max(...errors) : 0, count: errors.length, drift: freeDrift.length ? Math.max(...freeDrift) : 0, maxAnkleCompensation, maxToeRoll }
    }
    const locked = drift(true, 1)
    assert.ok(locked.count > 40, `IK locked feet on enough frames: ${locked.count}`)
    assert.ok(locked.max < 0.005, `planted foot lock max error ${locked.max.toFixed(4)} m`)
    assert.ok(locked.maxAnkleCompensation > 0.01 && locked.maxAnkleCompensation <= 0.55, 'planted ankle compensates shin pitch within its safe range')
    assert.ok(locked.maxToeRoll > 0.001 && locked.maxToeRoll <= 0.12, 'toe follows the planted heel-to-toe roll')
    const matchedNoIk = drift(false, 1)
    // Simulate a cadence mismatch: without IK the stance shoe drifts further; with IK the pelvis
    // drop is capped at 4 cm so the rig absorbs part of the error without snapping.
    const mismatchScale = 0.72
    const freeMismatch = drift(false, mismatchScale)
    const lockedMismatch = drift(true, mismatchScale)
    assert.ok(freeMismatch.drift > 0.03, `unlocked stance shoe drifts under mismatch: ${freeMismatch.drift.toFixed(3)} m`)
    assert.ok(lockedMismatch.max < 0.08, `IK cadence mismatch stays bounded without pelvis snap: ${lockedMismatch.max.toFixed(4)} m`)
    assert.ok(lockedMismatch.max < freeMismatch.drift * 0.75, `IK reduces mismatch drift: ${lockedMismatch.max.toFixed(4)} vs ${freeMismatch.drift.toFixed(4)} m`)
    console.log('Animation Phase 1 foot IK checks passed', JSON.stringify({ lockedMax: +locked.max.toFixed(4), lockedFrames: locked.count, matchedFreeDrift: +matchedNoIk.drift.toFixed(3), mismatchFreeDrift: +freeMismatch.drift.toFixed(3), mismatchMax: +lockedMismatch.max.toFixed(4) }))
  }
  // Measure the skinned outsole itself (not the shin's IK proxy) across gait, stop and pivot poses.
  {
    const dt = 1 / 60, yaws = [0, 90, 180, 270].map(degrees => degrees * Math.PI / 180)
    const clipsToCheck = ['run', 'stop', 'turnLeft90']
    const sampleSole = (mesh, side) => {
      const ankle = mesh.skeleton.bones.findIndex(bone => bone.name === `${side}Ankle`)
      const toe = mesh.skeleton.bones.findIndex(bone => bone.name === `${side}Toe`)
      const position = mesh.geometry.attributes.position, skinIndex = mesh.geometry.attributes.skinIndex
      const skinWeight = mesh.geometry.attributes.skinWeight, samples = []
      let lowest = Infinity
      for (let i = 0; i < position.count; i++) {
        const footWeighted = [0, 1, 2, 3].some(k => (skinIndex.getComponent(i, k) === ankle || skinIndex.getComponent(i, k) === toe) && skinWeight.getComponent(i, k) > 0.1)
        if (!footWeighted || Math.abs(position.getX(i) - (side === 'Left' ? -0.098 : 0.098)) > 0.07) continue
        const y = position.getY(i), z = position.getZ(i)
        if (z < -0.09 || z > 0.17) continue
        lowest = Math.min(lowest, y)
      }
      for (let i = 0; i < position.count; i++) {
        const footWeighted = [0, 1, 2, 3].some(k => (skinIndex.getComponent(i, k) === ankle || skinIndex.getComponent(i, k) === toe) && skinWeight.getComponent(i, k) > 0.1)
        if (footWeighted && Math.abs(position.getX(i) - (side === 'Left' ? -0.098 : 0.098)) <= 0.07 && position.getY(i) <= lowest + 0.003 && position.getZ(i) > -0.09 && position.getZ(i) < 0.17) samples.push(i)
      }
      assert.ok(samples.length >= 4, `${side} outsole has enough real skinned sole samples (${samples.length})`)
      return samples
    }
    const actualSole = (mesh, indices) => {
      mesh.skeleton.update()
      const point = new Vector3(), worldY = []
      for (const index of indices) worldY.push(mesh.applyBoneTransform(index, point.fromBufferAttribute(mesh.geometry.attributes.position, index)).applyMatrix4(mesh.matrixWorld).y)
      return { clearance: Math.min(...worldY), flatness: Math.max(...worldY) - Math.min(...worldY) }
    }
    let checkedLocks = 0, worstPenetration = 0, worstClearance = 0, worstFlatness = 0
    for (const yaw of yaws) for (const clipName of clipsToCheck) {
      const root = buildPlayer('home', 10), mesh = root.children.find(child => child.isSkinnedMesh)
      const mixer = new AnimationMixer(root), action = mixer.clipAction(clips[clipName])
      const ik = new FootPlantIK(root), samples = {
        left: sampleSole(mesh, 'Left'), right: sampleSole(mesh, 'Right'),
      }
      root.rotation.y = yaw
      root.updateMatrixWorld(true)
      action.play()
      const frames = clipName === 'run' ? 90 : 48
      for (let frame = 0; frame < frames; frame++) {
        if (clipName === 'run') {
          root.position.x += Math.sin(yaw) * authoredStanceSpeed('run') * dt
          root.position.z += Math.cos(yaw) * authoredStanceSpeed('run') * dt
        }
        root.updateMatrixWorld(true)
        mixer.update(dt)
        ik.update(clipName, dt, true, action.time)
        root.updateMatrixWorld(true)
        for (const side of ['left', 'right']) {
          if (!ik.isLocked(side)) continue
          const sole = actualSole(mesh, samples[side])
          checkedLocks++
          worstPenetration = Math.max(worstPenetration, -sole.clearance)
          worstClearance = Math.max(worstClearance, sole.clearance)
          worstFlatness = Math.max(worstFlatness, sole.flatness)
          assert.ok(sole.clearance >= -0.005, `${clipName} yaw ${yaw * 180 / Math.PI} ${side}: outsole penetrates turf ${sole.clearance.toFixed(4)} m`)
          assert.ok(sole.clearance <= 0.06, `${clipName} yaw ${yaw * 180 / Math.PI} ${side}: locked outsole exceeds its 4.8 cm plant window plus sole-shape allowance ${sole.clearance.toFixed(4)} m`)
          assert.ok(sole.flatness <= 0.025, `${clipName} yaw ${yaw * 180 / Math.PI} ${side}: outsole is not flat ${sole.flatness.toFixed(4)} m`)
        }
      }
      mixer.stopAllAction(); disposeSkeletons(root)
    }
    assert.ok(checkedLocks >= 100, `actual outsole checked in planted windows: ${checkedLocks}`)
    console.log('Skinned outsole ground/flatness checks passed', JSON.stringify({ checkedLocks, maxPenetration: +worstPenetration.toFixed(4), maxClearance: +worstClearance.toFixed(4), maxFlatness: +worstFlatness.toFixed(4), yaws: [0, 90, 180, 270], clips: clipsToCheck }))
    for (const yaw of yaws) {
      const root = buildPlayer('home', 10), ik = new FootPlantIK(root)
      root.rotation.set(0, yaw, 0, 'XYZ')
      root.updateMatrixWorld(true)
      ik.update('run', dt, true, 0); ik.update('run', dt, true, 0)
      assert.ok(ik.isLocked('left'), `yaw ${yaw * 180 / Math.PI}: establish a stance lock before root pitch`)
      root.rotation.x = 0.18
      for (let frame = 0; frame < 18; frame++) {
        root.updateMatrixWorld(true); ik.update('run', dt, true, 0); root.updateMatrixWorld(true)
        if (!ik.isLocked('left')) continue
        const ankle = root.getObjectByName('LeftAnkle')
        const ankleOrigin = ankle.getWorldPosition(new Vector3())
        const up = ankle.localToWorld(new Vector3(0, 1, 0)).sub(ankleOrigin).normalize()
        const forward = ankle.getWorldDirection(new Vector3())
        assert.ok(up.distanceTo(new Vector3(0, 1, 0)) < 1e-5 && Math.abs(forward.y) < 1e-5, `yaw ${yaw * 180 / Math.PI}: planted ankle remains ground-facing under root pitch`)
      }
      assert.ok(ik.isLocked('left'), `yaw ${yaw * 180 / Math.PI}: pitched planted test reached a lock`)
      disposeSkeletons(root)
    }
    console.log('Ankle world-orientation checks passed for root pitch and yaw 0/90/180/270')
  }
  // Every path that leaves IK neutralizes the complete ankle/toe quaternions; a paused frame holds pose.
  {
    const dt = 1 / 60, identity = new Quaternion()
    const startPlanted = () => {
      const root = buildPlayer('home', 10), mixer = new AnimationMixer(root)
      const action = mixer.clipAction(clips.run), ik = new FootPlantIK(root)
      action.play()
      root.updateMatrixWorld(true); ik.update('run', dt, true, 0)
      mixer.update(dt); ik.update('run', dt, true, 0); root.updateMatrixWorld(true)
      assert.ok(ik.isLocked('left'), 'fixture reaches a planted stance')
      const ankle = root.getObjectByName('LeftAnkle'), toe = root.getObjectByName('LeftToe')
      assert.ok(ankle.quaternion.angleTo(identity) > 0.01, 'planted ankle has a non-identity pose')
      assert.ok(toe.quaternion.angleTo(identity) > 0.001, 'planted toe has a non-identity pose')
      return { root, mixer, action, ik, ankle, toe }
    }
    const assertNeutral = ({ ankle, toe }, label) => {
      assert.ok(ankle.quaternion.angleTo(identity) < 1e-7, `${label}: ankle quaternion reset`)
      assert.ok(toe.quaternion.angleTo(identity) < 1e-7, `${label}: toe quaternion reset`)
    }
    const cases = [
      ['reset()', state => state.ik.reset()],
      ['non-IK clip', state => state.ik.update('kick', dt)],
      ['lockAllowed=false', state => state.ik.update('run', dt, true, 0, false)],
      ['active=false', state => state.ik.update('run', dt, false, 0)],
    ]
    for (const [label, terminate] of cases) {
      const state = startPlanted()
      const heldAnkle = state.ankle.quaternion.clone(), heldToe = state.toe.quaternion.clone()
      state.ik.update('kick', 0)
      assert.ok(state.ankle.quaternion.angleTo(heldAnkle) < 1e-7 && state.toe.quaternion.angleTo(heldToe) < 1e-7, 'paused dt=0 preserves the visible pose')
      terminate(state)
      assertNeutral(state, label)
      state.ik.update('run', dt, true, 0)
      assert.ok(state.ik.isLocked('left'), `${label}: locomotion IK can resume`)
      state.mixer.stopAllAction(); disposeSkeletons(state.root)
    }
    console.log('Foot IK exit/reset quaternion checks passed', JSON.stringify({ cases: cases.map(([name]) => name), pausedPoseHeld: true, resumeLocks: cases.length }))
  }
  // Handoff/teleport safety: pass reception, Q switch and restart placement move the rig root in
  // one step. World-space plant locks recorded at the old spot must be dropped so the legs are not
  // dragged up toward it (the "legs fly up when my team receives the ball" report).
  {
    const dt = 1 / 60
    const soleY = (root, side) => {
      root.updateMatrixWorld(true)
      const shin = root.getObjectByName(side + 'Shin')
      let min = Infinity
      for (const z of [0.045, 0.045 - 0.13, 0.045 + 0.125]) {
        const y = new Vector3(0, -0.43, z).applyMatrix4(shin.matrixWorld).y
        if (y < min) min = y
      }
      return min
    }
    const distanceToRoot = (root, lock) => Math.hypot(lock.x - root.position.x, lock.z - root.position.z)
    // (a) A teleport mid-clip drops the old lock and re-anchors the feet beside the new root.
    {
      const root = buildPlayer('home', 10)
      const mixer = new AnimationMixer(root)
      const action = mixer.clipAction(clips.stop)
      action.setLoop(LoopOnce, 1); action.clampWhenFinished = true; action.play()
      const ik = new FootPlantIK(root)
      for (let i = 0; i < 6; i++) { mixer.update(dt); ik.update('stop', dt, true, action.time) }
      root.updateMatrixWorld(true)
      const plantedL = ik.lockTarget('left'), plantedR = ik.lockTarget('right')
      assert.ok(plantedL && plantedR, 'stop clip plants both feet before the handoff')
      assert.ok(distanceToRoot(root, plantedL) < 0.3, 'pre-handoff lock sits at the rig')
      root.position.set(5.2, 0, -3.4)
      mixer.update(dt)
      ik.update('stop', dt, true, action.time)
      assert.ok(soleY(root, 'Left') < 0.08 && soleY(root, 'Right') < 0.08, 'teleport frame keeps both feet on the turf')
      for (const side of ['left', 'right']) {
        const lock = ik.lockTarget(side)
        if (lock) assert.ok(distanceToRoot(root, lock) < 0.9, `${side} lock is re-anchored beside the new root: ${distanceToRoot(root, lock).toFixed(2)} m`)
      }
      let maxFoot = 0, minHips = Infinity
      for (let i = 0; i < 18; i++) {
        mixer.update(dt)
        ik.update('stop', dt, true, action.time)
        root.updateMatrixWorld(true)
        maxFoot = Math.max(maxFoot, soleY(root, 'Left'), soleY(root, 'Right'))
        minHips = Math.min(minHips, root.getObjectByName('Hips').position.y)
      }
      assert.ok(maxFoot < 0.1, `no leg lifts toward the old position after the teleport: ${maxFoot.toFixed(3)} m`)
      assert.ok(minHips > 0.78, `pelvis is not dragged down by a stale lock: ${minHips.toFixed(3)} m`)
      mixer.stopAllAction(); disposeSkeletons(root)
    }
    // (b) A freshly built controller (handoff / Q switch / number swap) ignores its first, possibly
    // stale root transform and still plants cleanly after the rig snaps to the receiver's spot.
    {
      const root = buildPlayer('home', 10)
      const mixer = new AnimationMixer(root)
      const action = mixer.clipAction(clips.turnRight90)
      action.setLoop(LoopOnce, 1); action.clampWhenFinished = true; action.play()
      const ik = new FootPlantIK(root)
      root.position.set(-3.1, 0, -5.7)
      root.updateMatrixWorld(true)
      mixer.update(dt)
      ik.update('turnRight90', dt, true, action.time)
      assert.equal(ik.lockTarget('left'), null, 'fresh controller does not lock to a possibly stale first transform')
      root.position.set(-7.76, 0, -1.82)
      let maxSupport = 0, maxStretch = 0, plantedFrames = 0
      for (let i = 0; i < 24; i++) {
        mixer.update(dt)
        ik.update('turnRight90', dt, true, action.time)
        root.updateMatrixWorld(true)
        maxSupport = Math.max(maxSupport, soleY(root, 'Left'))
        const lock = ik.lockTarget('left')
        if (lock) { plantedFrames++; maxStretch = Math.max(maxStretch, distanceToRoot(root, lock)) }
      }
      assert.ok(plantedFrames > 10, `pivot support foot still plants after the snap: ${plantedFrames} frames`)
      assert.ok(maxSupport < 0.1, `pivot support foot stays grounded after the snap: ${maxSupport.toFixed(3)} m`)
      assert.ok(maxStretch < 0.9, `pivot lock stays beside the rig: ${maxStretch.toFixed(2)} m`)
      mixer.stopAllAction(); disposeSkeletons(root)
    }
    // (c) Defense in depth: a far stale lock is re-anchored instead of stretching the leg.
    {
      const root = buildPlayer('home', 10)
      const mixer = new AnimationMixer(root)
      const action = mixer.clipAction(clips.stop); action.play()
      const ik = new FootPlantIK(root)
      for (let i = 0; i < 5; i++) { mixer.update(dt); ik.update('stop', dt, true, action.time) }
      const lock = ik.lockTarget('left')
      assert.ok(lock, 'foot planted for the stale-lock guard check')
      lock.set(root.position.x + 3, 0, root.position.z - 2)
      mixer.update(dt)
      ik.update('stop', dt, true, action.time)
      root.updateMatrixWorld(true)
      const fresh = ik.lockTarget('left')
      assert.ok(fresh && distanceToRoot(root, fresh) < 0.9, 'far stale lock is re-anchored to the current sole')
      assert.ok(soleY(root, 'Left') < 0.08, 're-anchored foot stays on the turf')
      mixer.stopAllAction(); disposeSkeletons(root)
    }
    console.log('Foot IK handoff/teleport safety checks passed')
  }
}

// Off-ball S switching uses a fresh key-down edge and drops its charge; on-ball S still passes.
{
  inputManager.clearHeld()
  const stop = inputManager.attach()
  const press = (code, repeat = false) => window.dispatchEvent(Object.assign(new Event('keydown'), { code, repeat }))
  const lift = code => window.dispatchEvent(Object.assign(new Event('keyup'), { code }))
  press('KeyS')
  assert.equal(inputManager.consumePress('KeyS'), true, 'A fresh S press reports one switch edge')
  assert.equal(inputManager.consumePress('KeyS'), false, 'The same S press does not report twice')
  press('KeyS', true)
  assert.equal(inputManager.consumePress('KeyS'), false, 'Holding S does not repeat-switch')
  inputManager.discard('KeyS')
  lift('KeyS')
  assert.equal(inputManager.readCharge().key, null, 'The S release after a switch does not pass')
  // On-ball S keeps its charge and release behavior unchanged.
  press('KeyS')
  assert.equal(inputManager.consumePress('KeyS'), true, 'On-ball S still produces a fresh press edge')
  assert.deepEqual(inputManager.readCharge(), { key: 'KeyS', released: false, style: 'normal' }, 'On-ball S starts charging')
  lift('KeyS')
  assert.deepEqual(inputManager.readCharge(), { key: 'KeyS', released: true, style: 'normal' }, 'On-ball S still passes on release')
  // A fast tap before the frame still switches, and discard removes the queued release.
  press('KeyS')
  lift('KeyS')
  assert.equal(inputManager.consumePress('KeyS'), true, 'A fast S tap still reports one edge')
  inputManager.discard('KeyS')
  assert.equal(inputManager.readCharge().key, null, 'A fast off-ball S tap does not pass')
  // Touch and gamepad hold('KeyS') share the same edge and charge path.
  inputManager.hold('KeyS')
  assert.equal(inputManager.consumePress('KeyS'), true, 'hold(KeyS) reports one fresh press')
  inputManager.hold('KeyS')
  assert.equal(inputManager.consumePress('KeyS'), false, 'A held touch/gamepad S does not repeat')
  inputManager.release('KeyS')
  assert.deepEqual(inputManager.readCharge(), { key: 'KeyS', released: true, style: 'normal' }, 'Touch and gamepad S still charge and pass')
  // Q keeps its queued switch edge.
  press('KeyQ')
  assert.equal(inputManager.consume('KeyQ'), true, 'Q still queues its switch')
  lift('KeyQ')
  press('KeyS')
  inputManager.clearQueue()
  assert.equal(inputManager.consumePress('KeyS'), false, 'clearQueue drops a pending switch edge')
  lift('KeyS')
  inputManager.clearHeld()
  stop()
}
console.log('Off-ball S switch edge checks passed')

// F5-03: Q while the human has the ball calls a red teammate into space; off-ball switching is intact.
{
  const {CALL_RUN_CONFIG}=await import('./src/game/systems/SquadRestarts.ts')
  setMode(0); setMode(5); resumePlay()
  for(const size of [1,2]){
    const small=new Squad(size)
    assert.equal(small.callRunner({x:-2,z:0},bounds),undefined,`${size}v${size} has no teammate to call`)
    assert.equal(small.callTime,0)
    assert.equal(small.calledRunner,undefined)
  }
  const squad=new Squad(5)
  const world=new R.World({x:0,y:0,z:0})
  const ballBody=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(-4,b.radius,0))
  const reds=squad.players.filter(p=>p.side>0)
  const blues=squad.players.filter(p=>p.side<0)
  const [deep,free,marked]=reds // #4, #7, #9
  Object.assign(marked,{x:-1,z:4,cooldown:0})
  Object.assign(free,{x:3,z:0,cooldown:0})
  Object.assign(deep,{x:-6,z:4,cooldown:0})
  // Two defenders block the marked teammate's forward lanes; the central runner is open.
  Object.assign(blues[0],{x:3,z:5.5})
  Object.assign(blues[1],{x:3,z:2.5})
  Object.assign(blues[2],{x:12,z:0})
  if(blues[3]) Object.assign(blues[3],{x:-10,z:-8})
  for(const p of squad.players) if(p.side<0) p.cooldown=9
  Object.assign(g,{controllingBall:true,strikeKind:null,throughPass:false})
  g.playerPosition.set(-6,0.66,0); g.playerVelocity.set(0,0,0)
  g.ballPosition.set(-4,b.radius,0); g.ballVelocity.set(0,0,0)
  const ball={x:-4,z:0}
  const number=match.getState().number, handoff=squad.handoff
  const called=squad.callRunner(ball,bounds)
  assert.ok(called&&called.side>0,'Q on the ball calls a red teammate')
  assert.equal(called,free,'The open teammate ahead is chosen over the marked/deep options')
  assert.equal(match.getState().number,number,'Calling a runner does not switch control')
  assert.equal(squad.handoff,handoff,'Calling a runner does not hand off the human')
  assert.equal(squad.callTime,CALL_RUN_CONFIG.duration,'Call lasts its configured time')
  const target=squad.calledTarget
  assert.ok(target,'Called runner has a target')
  assert.ok(target.x>called.x&&target.x<=bounds.halfLength-CALL_RUN_CONFIG.goalMargin+1e-9,'Run target is ahead toward +X and inside the pitch')
  assert.ok(Math.abs(target.z)<=bounds.halfWidth-CALL_RUN_CONFIG.touchlineMargin+1e-9,'Run target stays off the touchline')
  // Movement: the called runner sprints toward target, faster than normal support.
  squad.active=true
  const start={x:called.x,z:called.z}
  let sawSprint=false
  const startGap=Math.hypot(start.x-target.x,start.z-target.z)
  for(let i=0;i<36;i++){
    g.ballPosition.set(ball.x,b.radius,ball.z); g.ballVelocity.set(0,0,0)
    squad.update(ballBody,bounds,1/60)
    if(called.animation.current==='sprint') sawSprint=true
  }
  const moved=Math.hypot(called.x-start.x,called.z-start.z)
  assert.ok(moved>3,'Called runner covers more ground than normal support pace')
  assert.ok(Math.hypot(called.x-target.x,called.z-target.z)<startGap,'Called runner moves toward the target')
  assert.ok(sawSprint,'Called runner uses the sprint animation')
  // Pass targeting prefers and leads the active called runner.
  assert.equal(squad.findPass(ball,-Math.PI/2),called,'Pass prefers the called runner')
  const angle=squad.passTarget(ball,0)
  const goalLine=bounds.halfLength-CALL_RUN_CONFIG.goalMargin
  const lead=Math.min(CALL_RUN_CONFIG.passLead,Math.max(0,goalLine-called.x))
  assert.ok(Math.abs(angle-Math.atan2(called.x+lead-ball.x,called.z-ball.z))<1e-9,'Pass leads the called runner')
  assert.equal(squad.receiver,called,'The called runner is the pass receiver')
  // Expiry clears the call after its lifetime.
  for(let i=0;i<120;i++){
    g.ballPosition.set(ball.x,b.radius,ball.z); g.ballVelocity.set(0,0,0)
    squad.update(ballBody,bounds,1/60)
  }
  assert.equal(squad.callTime,0,'Call expires after its duration')
  assert.equal(squad.calledRunner,undefined,'Expired call leaves no runner')
  assert.equal(squad.calledTarget,null,'Expired call clears target')
  assert.notEqual(squad.findPass(ball,-Math.PI/2),undefined,'Normal pass selection still works')
  // Clamped near the goal line and cleared by restart/reset.
  for(const p of reds) Object.assign(p,{x:bounds.halfLength-2,z:0,cooldown:0})
  for(const p of blues) p.cooldown=9
  const beforeClamp=squad.callRunner({x:bounds.halfLength-2,z:0},bounds)
  assert.ok(squad.calledTarget.x<=bounds.halfLength-CALL_RUN_CONFIG.goalMargin+1e-9,'Run target clamps before the goal line')
  assert.ok(squad.calledTarget.x>=beforeClamp.x,'Clamped run target never sends the runner backwards')
  squad.callRunner(ball,bounds)
  squad.startRestart({kind:'line',team:1,x:0,z:bounds.halfWidth},bounds)
  assert.equal(squad.callTime,0,'Restart clears the called run')
  assert.equal(squad.calledRunner,undefined)
  squad.callRunner(ball,bounds)
  squad.reset()
  assert.equal(squad.callTime,0,'Reset clears the called run')
  assert.equal(squad.calledRunner,undefined)
  assert.equal(squad.calledTarget,null)
  world.free()
  const chibi=readFileSync('src/game/entities/ChibiPlayer.tsx','utf8')
  assert.match(chibi,/controllingBall\)\s*squad\?\.callRunner/,'Q on the ball calls the runner')
  assert.match(chibi,/else squad\?\.switchPlayer/,'Q off the ball still switches player')
  setMode(0); setMode(5)
}
console.log('Q called runner checks passed')

// Pass lead follows the active pitch bounds: through/called passes still lead in the final third,
// and the lead stops at the goal margin line instead of the old 28x18 pitch cap (12.4 m).
{
  const {CALL_RUN_CONFIG}=await import('./src/game/systems/SquadRestarts.ts')
  const goalLine=bounds.halfLength-CALL_RUN_CONFIG.goalMargin
  assert.ok(goalLine>16&&goalLine<bounds.halfLength,'Pitch-relative lead cap sits near the goal line on 40x22')
  const expected=(x,z,lead)=>Math.atan2(x+lead-10,z)
  const leadAngle=(x,z,through=false,called=false,field)=>{
    const squad=new Squad(5)
    const [deep,free,nine]=squad.players.filter(p=>p.side>0)
    const ball={x:10,z:0}
    Object.assign(deep,{x:-10,z:6,cooldown:9})
    Object.assign(free,{x:-10,z:-6,cooldown:9})
    Object.assign(nine,{x,z,cooldown:9})
    for(const p of squad.players) if(p.side<0) Object.assign(p,{x:-15,z:0,cooldown:9})
    if(called){ squad.calledRunner=nine; squad.callTime=1 }
    return squad.passTarget(ball,Math.PI/2,through,field)
  }
  // Final third (x=15 on the 40x22 pitch): the old hardcoded cap gave no lead at all.
  assert.ok(Math.abs(leadAngle(15,2,false,true)-expected(15,2,CALL_RUN_CONFIG.passLead))<1e-9,'Called runner in the final third gets the full 1.8 m lead')
  assert.ok(Math.abs(leadAngle(14,2,true)-expected(14,2,3.4))<1e-9,'Through pass in the final third gets the full 3.4 m lead')
  assert.ok(Math.abs(leadAngle(16,2,true)-expected(16,2,goalLine-16))<1e-9,'Through pass lead shrinks near the goal margin line')
  // At or beyond the goal margin line no lead is added.
  assert.ok(Math.abs(leadAngle(goalLine,2,false,true)-expected(goalLine,2,0))<1e-9,'Called-run lead stops at the goal margin line')
  assert.ok(Math.abs(leadAngle(goalLine+1,2,true)-expected(goalLine+1,2,0))<1e-9,'Through-ball lead never crosses the goal margin line')
  // The formula reproduces the old 28x18 behaviour (halfLength 13.6 - 1.2 = 12.4 m).
  const oldField=getFieldBounds({...p,length:28,width:18})
  assert.ok(Math.abs(oldField.halfLength-CALL_RUN_CONFIG.goalMargin-12.4)<1e-9,'Old 28x18 bounds give the old 12.4 m cap')
  assert.ok(Math.abs(leadAngle(15,2,false,true,oldField)-expected(15,2,0))<1e-9,'Old bounds cap the called-run lead at 12.4 m')
  // Default passTarget bounds follow the active pitch stored by Squad.update during open play.
  const squad=new Squad(5)
  const world=new R.World({x:0,y:0,z:0})
  const ballBody=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(10,b.radius,0))
  const [deep,free,nine]=squad.players.filter(p=>p.side>0)
  const place=()=>{
    for(const p of squad.players) Object.assign(p,{cooldown:9})
    Object.assign(deep,{x:-10,z:6}); Object.assign(free,{x:-10,z:-6}); Object.assign(nine,{x:15,z:2})
  }
  place(); squad.calledRunner=nine; squad.callTime=5; squad.active=true
  Object.assign(g,{controllingBall:false,strikeKind:null})
  g.playerPosition.set(-10,0,0); g.playerVelocity.set(0,0,0)
  squad.update(ballBody,oldField,1/60)
  place() // support drift during update does not affect which bounds passTarget uses
  assert.ok(Math.abs(squad.passTarget({x:10,z:0},Math.PI/2)-expected(15,2,0))<1e-9,'Open play on old bounds uses the old cap')
  squad.update(ballBody,bounds,1/60)
  place()
  assert.ok(Math.abs(squad.passTarget({x:10,z:0},Math.PI/2)-expected(15,2,CALL_RUN_CONFIG.passLead))<1e-9,'Squad.update refreshes the pitch bounds used by passTarget')
  world.free()
  setMode(0); setMode(5)
}
console.log('Pitch-relative pass lead checks passed')

// Match intro serial bumps only for new plays, never for kickoffs, goals, restarts or R in open play.
{
  const {startCup}=await import('./src/game/systems/Match.ts')
  const serial=()=>match.getState().matchSerial
  // Force a known transition into shooting practice.
  setMode(5)
  const beforePractice=serial()
  setMode(0)
  const practice=serial()
  assert.equal(practice,beforePractice+1,'Starting a new mode increments matchSerial once')
  assert.equal(match.getState().size,0)
  // A 5v5 mode change starts a fresh match with its own serial.
  setMode(5)
  const matchSerial=serial()
  assert.equal(matchSerial,practice+1,'Switching to 5v5 increments matchSerial once')
  resumePlay()
  // Kickoff restart, play, goal result and the following kickoff stay in the same intro run.
  beginRestart({kind:'kickoff',team:1,x:0,z:0})
  assert.equal(phase(),'restart')
  assert.equal(serial(),matchSerial,'Kickoff restart keeps matchSerial')
  resumePlay()
  score('goal')
  assert.equal(serial(),matchSerial,'Goal result keeps matchSerial')
  tick(3)
  resetPlay()
  assert.equal(phase(),'playing')
  assert.equal(serial(),matchSerial,'The kickoff after a goal keeps matchSerial')
  // R in open play is a reset, not a new match.
  tick(10)
  resetPlay()
  assert.equal(serial(),matchSerial,'R in open play keeps matchSerial')
  // Full time and a rematch are a new match.
  tick(500)
  assert.equal(phase(),'fullTime')
  resetPlay()
  assert.equal(serial(),matchSerial+1,'Rematch increments matchSerial once')
  assert.equal(phase(),'playing')
  const rematch=serial()
  setMode(5)
  assert.equal(serial(),rematch,'Re-selecting the running mode does not restart or bump')
  // Challenge starts and replays each bump once.
  const beforeChallenge=serial()
  startChallenge()
  assert.equal(serial(),beforeChallenge+1,'Starting the challenge increments matchSerial once')
  assert.ok(match.getState().challenge)
  for(let i=0;i<targets.length;i++){
    score(i===4?'miss':'goal',i===4?0:targets[i]*1.4)
    resetPlay()
  }
  assert.equal(phase(),'fullTime')
  assert.equal(serial(),beforeChallenge+1,'Challenge shots and kickoffs keep matchSerial')
  const beforeChallengeReplay=serial()
  resetPlay()
  assert.equal(phase(),'playing')
  assert.equal(serial(),beforeChallengeReplay+1,'Replaying the challenge increments matchSerial once')
  // Cup start and the next round bump once; a cup match end or R restart does not.
  const beforeCup=serial()
  startCup()
  const cupSerial=serial()
  assert.equal(cupSerial,beforeCup+1,'Starting the cup increments matchSerial once')
  assert.ok(match.getState().cup)
  resumePlay()
  score('goal')
  assert.equal(serial(),cupSerial,'Cup goal result keeps matchSerial')
  tick(3)
  resetPlay()
  assert.equal(serial(),cupSerial,'Cup kickoff after a goal keeps matchSerial')
  resumePlay()
  tick(200)
  assert.equal(phase(),'fullTime')
  assert.equal(serial(),cupSerial,'Cup full time keeps matchSerial')
  const cupRound=match.getState().cup.round
  resetPlay()
  assert.equal(serial(),cupSerial+1,'The next cup round increments matchSerial once')
  assert.notEqual(match.getState().cup.round,cupRound,'The next cup round advances')
}
console.log('Match intro trigger checks passed')
