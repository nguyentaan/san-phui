// Render-only dive continuation must never advance the real keeper or its collision anchors.
import assert from 'node:assert/strict'
import {Vector3,Quaternion} from 'three'
import {createRig,DT,withSeed} from './match-sim.mjs'
const M=await import('./src/game/systems/Match.ts')
const {gameRuntime:g}=await import('./src/game/core/GameRuntime.ts')
const {strikeBall}=await import('./src/game/systems/BallControlSystem.ts')
const {BALL_CONFIG}=await import('./src/game/core/AssetConfig.ts')
const {KEEPER_GLOVE}=await import('./src/game/entities/player/PlayerRig.ts')
const ground=BALL_CONFIG.radius+.01
const names=['Hips','Spine','Head','LeftArm','RightArm','LeftForearm','RightForearm','LeftThigh','RightThigh','LeftShin','RightShin']
const serialized=m=>JSON.stringify(Object.fromEntries(Object.entries(m).filter(([,v])=>typeof v==='number'||typeof v==='string'||typeof v==='boolean'||v===null||Array.isArray(v)).sort()))
const palm=s=>s.elbow.localToWorld(new Vector3(0,KEEPER_GLOVE.y,KEEPER_GLOVE.z))
function shotVelocity(depth,z,targetY,speed,side){
 const D=Math.hypot(depth,z),T=Math.max(.05,D/(speed*.92)),l=BALL_CONFIG.linearDamping
 const damp=1-Math.exp(-l*T)
 const vH=D*l/Math.max(.0001,damp)
 const vy=(((targetY-ground)+9.81*T/l)*l/Math.max(.0001,damp))-9.81/l
 return new Vector3(side*depth/D*vH,vy,side*z/D*vH)
}
const still=()=>({move:{x:0,z:0},strike:null})
function run(side,z,targetY,depth,speed,phaseWanted,held=false){
 return withSeed(1729,()=>{
  const sim=createRig({arena:true,size:5,difficulty:'normal'})
  const {ball,keepers,bounds,frame}=sim
  const {motion,rig,x}=keepers[side>0?0:1]
  const line=bounds.halfLength
  try {
   frame(still);M.resumePlay();g.fieldPlayers=[];g.playerPosition.set(-side*line,0,0);g.playerFacing=Math.PI/2
   ball.setEnabled(false)
   for(let i=0;i<12;i++)frame(still)
   ball.setEnabled(true)
   g.ballVelocity.set(0,0,0);g.ballAngularVelocity.set(0,0,0);g.controllingBall=false;g.curveTime=0;g.playerVelocity.set(0,0,0)
   const origin=new Vector3(side*(line-depth),ground,0),velocity=shotVelocity(depth,z,targetY,speed,side)
   ball.setTranslation(origin,true)
   strikeBall(ball,'kick',velocity)
   ball.setAngvel({x:0,y:0,z:0},true)
   g.ballPosition.copy(origin);g.ballVelocity.copy(velocity)
   motion.advance=0;motion.z=0;rig.pose(motion,x)
   keepers[side>0?0:1].body.setTranslation(rig.center,true)
   keepers[side>0?0:1].hands.forEach((b,i)=>b.setTranslation(rig.proxies[i].at,true))
   let found=false
   for(let i=0;i<80;i++){
    frame(still)
    if(motion.locked&&motion.selectedAction?.startsWith('dive')&&((phaseWanted==='flight'&&motion.savePhase==='extension')||(phaseWanted==='landing'&&motion.state==='LANDING'))){found=true;break}
    if(M.playStopped())break
   }
   assert.ok(found,`real shot did not reach dive ${side} ${z} ${targetY} ${phaseWanted} state=${motion.state}`)
   if(held) motion.outcome='catch' // exercise both-glove cradling in the detached presentation
   const action=motion.selectedAction
   const realState=serialized(motion), anchors=rig.proxies.map(p=>p.at.toArray()),center=rig.center.toArray()
   const visual=motion.forkResultPresentation()
   assert.ok(visual&&visual!==motion&&visual.locked)
   M.score(side>0?'goal':'away')
   // From the scored result, the rendered model completes the save; frozen real motion and
   // proxy anchors must stay identical even if the cinematic is longer than the save.
   const joints=names.map(n=>rig.root.getObjectByName(n))
   const last=joints.map(j=>j.getWorldQuaternion(new Quaternion()))
   const cur=new Quaternion()
   let maxJointStep=0,visualTravel=0,minFreePalm=Infinity,braced=0,finished=-1,rootMin=Infinity
   const initial=rig.root.position.clone(),feet=[]
   for(let i=0;i<165;i++){
    visual.advanceResultPresentation(DT)
    rig.pose(visual,x,false,Math.min(1,(i+1)*DT/.16))
    for(let j=0;j<joints.length;j++){joints[j].getWorldQuaternion(cur);maxJointStep=Math.max(maxJointStep,last[j].angleTo(cur));last[j].copy(cur)}
    visualTravel=Math.max(visualTravel,rig.root.position.distanceTo(initial))
    rootMin=Math.min(rootMin,rig.root.position.y)
    const free=rig.sides.find(s=>s.sign===Math.sign(z)) ?? rig.sides[0]
    const y=palm(free).y;minFreePalm=Math.min(minFreePalm,y)
    if(y>=.015&&y<=.26&&(visual.state==='LANDING'||visual.state==='RECOVERY'))braced++
    if(!visual.locked&&finished===-1)finished=i
    assert.equal(serialized(motion),realState,'the physical keeper must never change')
    assert.deepEqual(rig.proxies.map(p=>p.at.toArray()),anchors,'physical proxies unchanged by result animation')
    assert.deepEqual(rig.center.toArray(),center,'physical chest anchor unchanged')
    assert.ok(Math.abs(rig.root.rotation.z)<1e-9,'no whole-root roll')
   }
   assert.ok(finished>=0&&finished<99,'presentation finishes before 1.65 s practice result')
   assert.ok(visualTravel>.18,'visible motion continues after goal')
   assert.equal(visual.state,'READY')
   assert.ok(rig.root.position.y>rootMin+.15,'keeper gets back up')
   // Both-glove catches do not plant a free hand; only missed/parried dives need bracing.
   if(!held)assert.ok(braced>0,`no ground brace (${minFreePalm})`)
   assert.ok(maxJointStep<=.36,`visually discontinuous result frame ${maxJointStep}`)
   return {side,z,targetY,phaseWanted,action,held,finished,visualTravel:+visualTravel.toFixed(3),minFreePalm:+minFreePalm.toFixed(3),braced,maxJointStep:+maxJointStep.toFixed(3)}
  }finally{sim.dispose()}
 })
}
const results=[
 run(1,1.65,.25,4,14,'flight'),
 run(-1,-1.65,.25,4,14,'flight'),
 run(1,-1.65,1.8,8,14,'flight'),
 run(-1,1.65,1.8,8,14,'flight'),
 run(1,1.65,.25,4,14,'flight',true),
]
console.log('Keeper result-only presentation passed:',JSON.stringify(results,null,2))
