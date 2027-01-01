import { streetLoop } from './neighbourhoodLayout'

type Point = { x: number; z: number }
type Straight = { kind: 'line'; a: Point; b: Point; duration: number; ease: 'in'|'out'|'linear' }
type Turn = { kind: 'turn'; center: Point; radius: number; start: number; sweep: number; duration: number }
type Stop = { kind: 'stop'; at: Point; yaw: number; duration: number }
type Segment = Straight | Turn | Stop
export type TrafficRoute = { segments: Segment[]; duration: number }
export type TrafficPose = { x: number; z: number; yaw: number; lean: number; stopped: boolean }

const RADIUS=1.65
const LANE=1.10
const dir=(a:Point,b:Point):Point=>({x:Math.sign(b.x-a.x),z:Math.sign(b.z-a.z)})
const shift=(a:Point,d:Point,len:number):Point=>({x:a.x+d.x*len,z:a.z+d.z*len})
const distance=(a:Point,b:Point)=>Math.hypot(b.x-a.x,b.z-a.z)
const yaw=(a:Point,b:Point)=>Math.atan2(b.x-a.x,b.z-a.z)

/** Two opposite right-hand lanes on the same connected street loop. Corner arcs fit
 * inside the crossing. Each lap includes a brief eased stop before a crosswalk. */
export function trafficRoute(street:boolean,edge:number,halfW:number,opposite=false):TrafficRoute {
  const loop=streetLoop(street,edge,halfW)
  // Clockwise when viewed from above; right-hand traffic travels on the inside.
  const side=opposite?LANE:-LANE
  const x=loop.x+side,near=loop.near+side,far=loop.far-side
  const nodes=[{x:-x,z:near},{x:-x,z:far},{x:x,z:far},{x:x,z:near}]
  if(opposite) nodes.reverse()
  const segments:Segment[]=[]
  const speed=opposite?2.7:3.05
  const line=(a:Point,b:Point,v:number,ease:Straight['ease']='linear')=>segments.push({kind:'line',a,b,duration:distance(a,b)/v,ease})
  for(let i=0;i<4;i++){
    const prev=nodes[(i+3)%4], corner=nodes[i], next=nodes[(i+1)%4]
    const incoming=dir(prev,corner), outgoing=dir(corner,next)
    const entry=shift(corner,incoming,-RADIUS), exit=shift(corner,outgoing,RADIUS)
    const begin=shift(prev,incoming,RADIUS)
    const brake=shift(entry,incoming,-3.25)
    const stop=shift(entry,incoming,-1.3)
    line(begin,brake,speed)
    line(brake,stop,1.75,i===1?'out':'linear')
    if(i===1) segments.push({kind:'stop',at:stop,yaw:yaw(stop,entry),duration:1.1})
    line(stop,entry,1.25,i===1?'in':'linear')
    const center=shift(entry,outgoing,RADIUS)
    const start=Math.atan2(entry.z-center.z,entry.x-center.x)
    const end=Math.atan2(exit.z-center.z,exit.x-center.x)
    const sweep=Math.atan2(Math.sin(end-start),Math.cos(end-start))
    segments.push({kind:'turn',center,radius:RADIUS,start,sweep,duration:Math.abs(sweep)*RADIUS/1.55})
  }
  return {segments,duration:segments.reduce((n,s)=>n+s.duration,0)}
}

/** Mutates a caller-owned pose; no allocations, physics bodies or frame-driven React state. */
export function sampleTraffic(route:TrafficRoute,time:number,out:TrafficPose):TrafficPose {
  let t=((time%route.duration)+route.duration)%route.duration
  let seg=route.segments[route.segments.length-1]
  for(const s of route.segments){
    if(t<=s.duration){seg=s;break}
    t-=s.duration
  }
  const u=Math.max(0,Math.min(1,t/seg.duration))
  out.lean=0;out.stopped=false
  if(seg.kind==='stop'){
    out.x=seg.at.x;out.z=seg.at.z;out.yaw=seg.yaw;out.stopped=true
  }else if(seg.kind==='line'){
    const v=seg.ease==='in'?u*u:seg.ease==='out'?1-(1-u)*(1-u):u
    out.x=seg.a.x+(seg.b.x-seg.a.x)*v
    out.z=seg.a.z+(seg.b.z-seg.a.z)*v
    out.yaw=yaw(seg.a,seg.b)
  }else{
    const a=seg.start+u*seg.sweep
    out.x=seg.center.x+Math.cos(a)*seg.radius
    out.z=seg.center.z+Math.sin(a)*seg.radius
    const sign=Math.sign(seg.sweep)
    out.yaw=Math.atan2(-Math.sin(a)*sign,Math.cos(a)*sign)
    out.lean=-sign*Math.sin(Math.PI*u)*.11
  }
  return out
}
