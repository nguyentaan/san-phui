// Pass presentation recovery is independent from the authoritative strike/input timer.
import assert from 'node:assert/strict'
import { AnimationMixer, Quaternion } from 'three'
import './match-sim.mjs'
const { ACTION_DURATION, STRIKE_TIMING, createPlayerClips, fieldAnimation } = await import('./src/game/entities/player/PlayerAnimations.ts')
const { createLiveBallClips, configureLiveAction } = await import('./src/game/entities/player/mocap/LiveBallClips.ts')
const { buildPlayer } = await import('./src/game/entities/player/PlayerRig.ts')
const { gameRuntime:g } = await import('./src/game/core/GameRuntime.ts')
const { touchBall } = await import('./src/game/systems/BallControlSystem.ts')
const { BALL_CONFIG } = await import('./src/game/core/AssetConfig.ts')
const M = await import('./src/game/systems/Match.ts')
const procedural = createPlayerClips(), live = createLiveBallClips()
const results=[]
for (const fps of [60,30,20]) for (const speed of [2.24,4.4,8]) {
  const dt=1/fps, rig=buildPlayer('home',10), mixer=new AnimationMixer(rig)
  const pass=mixer.clipAction(live.pass), run=mixer.clipAction(procedural[speed<3?'walk':speed>7?'sprint':'run'])
  const dribble=mixer.clipAction(live.dribble)
  configureLiveAction(dribble,true); dribble.play();mixer.update(.15)
  configureLiveAction(pass,false);pass.reset().fadeIn(.1).play();dribble.fadeOut(.1)
  const action={name:'pass',time:0}
  let firstReturn=null, strikes=0, consumed=false, oldWeight=1, jointRange=0
  const thigh=rig.getObjectByName('LeftThigh'),q=new Quaternion()
  for(let i=1;i<=Math.ceil(1.0/dt);i++){
    action.time=i*dt
    if(!consumed&&action.time>=STRIKE_TIMING.pass.contact){consumed=true;strikes++}
    const wanted=fieldAnimation(action,consumed,speed,speed>7)
    if(firstReturn===null&&wanted!=='pass'){
      firstReturn=action.time
      configureLiveAction(run,true);run.reset().fadeIn(.12).play();pass.fadeOut(.12)
      q.copy(thigh.quaternion)
    }
    if(action.time<STRIKE_TIMING.pass.follow)assert.equal(wanted,'pass','do not cut wind-up or contact')
    if(firstReturn!==null)assert.notEqual(wanted,'pass','never replay the recovered pass')
    mixer.update(dt)
    if(firstReturn!==null&&action.time>firstReturn+.14){oldWeight=pass.getEffectiveWeight();jointRange=Math.max(jointRange,q.angleTo(thigh.quaternion))}
  }
  assert.equal(strikes,1)
  assert.ok(firstReturn>=STRIKE_TIMING.pass.follow&&firstReturn<STRIKE_TIMING.pass.follow+dt+.0001)
  assert.ok(firstReturn<ACTION_DURATION.pass,'visual exit before game action expires')
  assert.ok(oldWeight<1e-6&&jointRange>.2,'pass weight removed and real gait joint advances')
  assert.equal(fieldAnimation(action,true,0,false),'idle','braking after recovery cannot restart pass')
  results.push({fps,speed,firstReturn:+firstReturn.toFixed(3),oldWeight,jointRange:+jointRange.toFixed(3)})
}
// A missed or standing pass gets its authored full action; other action types are unchanged.
assert.equal(fieldAnimation({name:'pass',time:.4},false,5,false),'pass')
assert.equal(fieldAnimation({name:'pass',time:.4},true,0,false),'pass')
assert.equal(fieldAnimation({name:'kick',time:.4},true,5,false),'kick')
// The actual BallControlSystem contact must mark the passer before Squad can change control.
M.setMode(0); M.setMode(5);M.resumePlay(); M.setControlled(10)
g.playerPosition.set(0,.66,0);g.playerVelocity.set(2,0,0);g.playerFacing=Math.PI/2
Object.assign(g,{action:'pass',actionTime:.2,ballActionConsumed:false,controllingBall:true,lofted:false,throughPass:false,passPower:.6})
let velocity={x:0,y:0,z:0}
const ball={translation:()=>({x:.7,y:BALL_CONFIG.radius,z:0}),linvel:()=>velocity,setLinvel:v=>{velocity={...v}},setAngvel:()=>{},mass:()=>BALL_CONFIG.mass,applyImpulse:()=>{}}
const prior=g.strikeId
touchBall(ball,1,-1,BALL_CONFIG.radius,1/60)
assert.equal(g.strikeId,prior+1);assert.equal(g.ballActionConsumed,true)
assert.equal(g.humanPassStrikeId,g.strikeId);assert.equal(g.humanPassStrikeNumber,10)
M.setControlled(7)
assert.equal(g.humanPassStrikeNumber,10,'handoff does not reattribute the already released pass')
console.log('Moving-pass animation recovered; contact and attribution preserved:',JSON.stringify(results))
