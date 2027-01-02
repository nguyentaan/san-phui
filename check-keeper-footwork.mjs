// The world-space sole, rather than the old physics proxy, measures foot skating.
import assert from 'node:assert/strict'
import { Vector3, Quaternion } from 'three'
import { DT } from './match-sim.mjs'
const { KeeperMotion } = await import('./src/game/systems/KeeperMotion.ts')
const { createKeeper } = await import('./src/game/entities/player/KeeperRig.ts')
const { DEFAULT_PITCH } = await import('./src/game/core/GameConfig.ts')
const { getFieldBounds } = await import('./src/game/core/FieldBounds.ts')
const M = await import('./src/game/systems/Match.ts')
const bounds=getFieldBounds(DEFAULT_PITCH), line=bounds.halfLength, width=DEFAULT_PITCH.goalWidth
const sole=(s)=>s.ankle.localToWorld(new Vector3(0,-.072,.04))
function scenario(mode, team, build) {
  M.setMode(0);M.setMode(5)
  const sign=-team, x=sign*(line-1)
  const motion=new KeeperMotion()
  Object.assign(motion,{line,halfWidth:bounds.halfWidth,height:DEFAULT_PITCH.goalHeight,scan:999})
  const rig=build()
  motion.advance=mode==='back'?3.2:mode==='forward'?0:0.7
  motion.targetDepth=mode==='back'?1:mode==='forward'?3.5:1.7
  motion.z=mode==='left'?1.5:mode==='right'?-1.5:0
  motion.targetZ=mode==='left'?-1.7:mode==='right'?1.7:0
  const ball={x:sign*(line-8),y:.17,z:0}
  const zero=()=>({x:0,y:0,z:0})
  const runtime={ballPosition:ball,ballVelocity:zero(),ballAngularVelocity:zero(),curveTime:0,curveAngle:0,curveAcceleration:0,
    controllingBall:false,fieldPlayers:[],playerPosition:ball,playerFacing:0,playerVelocity:zero()}
  let samples=0, drift=0,minY=Infinity,maxY=-Infinity,maxJointStep=0,minWidth=Infinity,groundSamples=0,wideSamples=0,widthTotal=0,maxWidth=0,forwardTotal=0,travelSamples=0
  const old=rig.sides.map(()=>new Vector3()), oldPhase=[-1,-1]
  const qs=rig.sides.flatMap(s=>[s.thigh,s.knee,s.ankle]),prevQ=qs.map(()=>new Quaternion()),q=new Quaternion()
  for(let tick=0;tick<100;tick++){
    motion.update(runtime,line-1,width,DT,false,1,team)
    rig.pose(motion,x)
    const feet=rig.sides.map(sole)
    const speed=Math.hypot(motion.lateral,motion.forward)
    for(let i=0;i<2;i++){
      const phase=(motion.locomotionPhase+i*.5)%1
      if(tick>1&&speed>1&&phase>.12&&phase<.48&&oldPhase[i]>.12&&oldPhase[i]<.48){
        const foot=feet[i],last=old[i]
        drift+=Math.hypot(foot.x-last.x,foot.z-last.z)
        samples++
        if(foot.y<.09)groundSamples++
      }
      if(tick>2&&speed>.5){minY=Math.min(minY,feet[i].y);maxY=Math.max(maxY,feet[i].y)}
      old[i].copy(feet[i]);oldPhase[i]=phase
    }
    if(tick>2&&speed>.5){
      const separation=(feet[1].x-feet[0].x)*Math.cos(rig.root.rotation.y)-(feet[1].z-feet[0].z)*Math.sin(rig.root.rotation.y)
      minWidth=Math.min(minWidth,separation)
      if(speed>1.8){
        wideSamples++;widthTotal+=separation;maxWidth=Math.max(maxWidth,separation)
        const movingX=-sign*motion.forward/speed,movingZ=sign*motion.lateral/speed
        forwardTotal+=Math.abs(movingX*Math.sin(rig.root.rotation.y)+movingZ*Math.cos(rig.root.rotation.y))
        travelSamples++
      }
    }
    qs.forEach((j,i)=>{j.getWorldQuaternion(q);if(tick>0)maxJointStep=Math.max(maxJointStep,q.angleTo(prevQ[i]));prevQ[i].copy(q)})
  }
  assert.ok(samples>=12,mode+' '+team+': insufficient support samples')
  return {mode,team,samples,drift:+(drift/samples).toFixed(4),groundRatio:+(groundSamples/samples).toFixed(3),
    minY:+minY.toFixed(3),maxY:+maxY.toFixed(3),minWidth:+minWidth.toFixed(3),meanWidth:+(widthTotal/wideSamples).toFixed(3),maxWidth:+maxWidth.toFixed(3),heading:+(forwardTotal/travelSamples).toFixed(3),maxJointStep:+maxJointStep.toFixed(3)}
}
const results=[]
for (const team of [-1,1]) for(const mode of ['left','right','forward','back']){
  const result=scenario(mode,team,createKeeper)
  assert.ok(result.drift < .018,JSON.stringify(result))
  assert.ok(result.groundRatio >= .9,JSON.stringify(result))
  assert.ok(result.minY > -.035 && result.maxY > .045,JSON.stringify(result))
  assert.ok(result.minWidth >= .12 && result.maxJointStep < .5,JSON.stringify(result))
  assert.ok(result.meanWidth < .37 && result.maxWidth < .58, `triangle stance: ${JSON.stringify(result)}`)
  assert.ok(result.heading > .75, `keeper does not face travel/backpedal: ${JSON.stringify(result)}`)
  results.push(result)
}
console.log(JSON.stringify(results,null,2))
