import assert from 'node:assert/strict'
import { createRig, withSeed, DT } from './match-sim.mjs'
const { gameRuntime: g } = await import('./src/game/core/GameRuntime.ts')
const { match, resumePlay } = await import('./src/game/systems/Match.ts')
const { restartAngle, restartTakerPose, groundRestart } = await import('./src/game/systems/Restarts.ts')
const { SET_PIECE_CONFIG, PLAYER_CONFIG } = await import('./src/game/core/GameConfig.ts')
const { BALL_CONFIG } = await import('./src/game/core/AssetConfig.ts')
const { returnRestartTaker } = await import('./src/game/systems/MovementSystem.ts')
const stay=()=>({move:{x:0,z:0},strike:null})
const arrows=[{x:0,z:0},{x:1,z:0},{x:-1,z:0},{x:0,z:1},{x:0,z:-1},{x:.707,z:.707}]
const checkPose=(p,r,f,bounds)=>{
  const dx=r.x-p.x,dz=r.z-p.z,gap=Math.hypot(dx,dz)
  assert.ok(Math.abs(gap-SET_PIECE_CONFIG.stanceGap)<1e-6,'correct gap')
  assert.ok(gap>PLAYER_CONFIG.radius+BALL_CONFIG.radius,'body does not touch stationary ball')
  assert.ok((dx*Math.sin(f)+dz*Math.cos(f))/gap>.999999,'ball in front of player')
  const max=1.2-.12-PLAYER_CONFIG.radius
  assert.ok(Math.abs(p.x)<=bounds.halfLength+max+1e-6 && Math.abs(p.z)<=bounds.halfWidth+max+1e-6,'clear of fence')
}
let cases=0
for (const size of [1,2,3,4,5]) withSeed(1,()=>{
 const rig=createRig({size})
 const {squad,bounds,frame,ball}=rig
 try {
  frame(stay)
  for (const team of [1,-1]) for (const side of [1,-1]) {
   const rs=[{kind:'line',team,x:0,z:side*bounds.halfWidth},{kind:'line',team,x:-bounds.halfLength,z:side*bounds.halfWidth},
       {kind:'corner',team,x:team*bounds.halfLength,z:side*bounds.halfWidth}]
   if(size===1)rs.push({kind:'clearance',team,x:-team*(bounds.halfLength-1.9),z:0})
   for (const r of rs) {
    assert.ok(groundRestart(r,squad.hasKeepers))
    for (const arrow of arrows) { const angle=restartAngle(r,arrow);checkPose(restartTakerPose(r,angle),r,angle,bounds);cases++ }
    squad.startRestart(r,bounds)
    if (team===1) {
     const p=squad.takeHandoff();checkPose(p,r,p.facing,bounds)
    } else {
     squad.moveForRestart(r,bounds,DT)
     const p=squad.taker;checkPose(p,r,p.facing,bounds)
    }
   }
  }
  // The temporary outside-line position must walk back into the ordinary bounds.
  const r={kind:'line',team:1,x:0,z:bounds.halfWidth}
  const pose=restartTakerPose(r,Math.PI)
  const state={position:{x:pose.x,z:pose.z},facing:pose.facing,velocity:{x:0,z:0}}
  let frames=0
  while(returnRestartTaker(state,DT,bounds)){frames++;assert.ok(frames<30)}
  assert.ok(frames>1 && state.position.z<=bounds.halfWidth-PLAYER_CONFIG.radius+1e-6)
  // A real ball out of the home goal line yields a red clearance in the no-keeper mode.
  if(size===1) {
   resumePlay();ball.setEnabled(true)
   ball.setTranslation({x:-bounds.halfLength+.05,y:BALL_CONFIG.radius,z:3},true)
   ball.setLinvel({x:-5,y:0,z:0},true)
   for(let i=0;i<45&&match.getState().phase.kind==='playing';i++){squad.lastTeam=-1;frame(stay)}
   const r=match.getState().phase.restart
   assert.equal(r?.kind,'clearance')
   assert.equal(r.team,1)
   for(let i=0;i<4;i++)frame(stay)
   checkPose(g.playerPosition,r,g.playerFacing,bounds)
  }
 } finally {rig.dispose()}
})
console.log('Restart facing passed:',cases,'angles across both teams, all 5 sizes, corners, touchlines and 1v1 clearance; bounded re-entry')
