import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { toon } from '../toon'
import { match } from '../../systems/Match'
import { Baked } from './Baked'
import { GEO, MAT } from './materials'
import { Motorbike, type BikeColor } from './Motorbike'
import { trafficRoute, sampleTraffic, type TrafficPose } from './trafficMotion'
import { useAmbientMotion } from './useAmbientMotion'
import { STREET_BUILDINGS } from '../../maps/configurations/saigonStreet'

type V3=[number,number,number]
const riderSkin=toon({color:'#D8A47D'}), riderShirt=toon({color:'#779DA1'}), riderShirt2=toon({color:'#CDA36D'})
const riderPants=toon({color:'#424D55'}), helmet=toon({color:'#DDD9CA'})
const contact=toon({color:'#454C51'})
const oval=new T.CircleGeometry(1,12)

/** Very small seated rider, all geometry is shared with parked scooters and baked
 * into the moving group. No dynamic shadow render or extra character skeleton. */
function Rider({ second }: {second:boolean}) {
  const shirt=second?riderShirt2:riderShirt
  return <group name="scooter-rider">
    <mesh geometry={GEO.sphere} material={riderPants} position={[0,.85,-.22]} scale={[.19,.11,.20]}/>
    <mesh geometry={GEO.sphere} material={shirt} position={[0,1.075,-.16]} rotation={[.20,0,0]} scale={[.19,.25,.14]}/>
    <mesh geometry={GEO.sphere} material={riderSkin} position={[0,1.36,-.07]} scale={[.135,.15,.13]}/>
    <mesh geometry={GEO.sphere} material={helmet} position={[0,1.425,-.09]} scale={[.16,.13,.15]}/>
    <mesh geometry={GEO.box} material={MAT.steelDark} position={[0,1.395,.047]} scale={[.24,.05,.04]}/>
    {[-1,1].map(s=><group key={s}>
      <mesh geometry={GEO.cylLow} material={riderPants} position={[s*.13,.77,-.005]} rotation={[Math.PI/2,0,0]} scale={[.083,.37,.083]}/>
      <mesh geometry={GEO.cylLow} material={riderPants} position={[s*.15,.58,.14]} scale={[.066,.34,.067]}/>
      <mesh geometry={GEO.sphere} material={MAT.seat} position={[s*.15,.415,.16]} scale={[.075,.047,.13]}/>
      <mesh geometry={GEO.cylLow} material={shirt} position={[s*.19,1.04,.04]} rotation={[-1.02,0,s*.13]} scale={[.063,.29,.062]}/>
      <mesh geometry={GEO.cylLow} material={riderSkin} position={[s*.241,1.02,.22]} rotation={[Math.PI/2,0,0]} scale={[.049,.17,.049]}/>
      <mesh geometry={GEO.sphere} material={riderSkin} position={[s*.265,1.04,.32]} scale={[.047,.045,.06]}/>
    </group>)}
  </group>
}

function TrafficBike({color,second,groupRef,initial}:{color:BikeColor;second:boolean;groupRef:React.RefObject<T.Group|null>;initial:TrafficPose}) {
  return <group ref={groupRef} name={second?'ambient-scooter-b':'ambient-scooter-a'} position={[initial.x,.026,initial.z]} rotation={[0,initial.yaw,initial.lean]}>
    <Baked>
      <mesh geometry={oval} material={contact} rotation={[-Math.PI/2,0,0]} position={[0,-.003,0]} scale={[.34,.91,1]}/>
      <Motorbike position={[0,0,0]} color={color} lean={0} moving/>
      <Rider second={second}/>
    </Baked>
  </group>
}

function buildWire(a:V3,b:V3,top:number,low:number){
  const data:number[]=[],weights:number[]=[]
  for(const bundle of [{y:top,offsets:[-1.05,-.35,.35,1.05],sag:1.08},{y:low,offsets:[-.78,.78],sag:1.38}]){
    for(const offset of bundle.offsets){
      for(let i=0;i<18;i++)for(const k of [i,i+1]){
        const t=k/18
        data.push(a[0]+(b[0]-a[0])*t+offset,bundle.y-4*bundle.sag*t*(1-t),a[2]+(b[2]-a[2])*t)
        weights.push(Math.sin(Math.PI*t))
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(data,3).setUsage(T.DynamicDrawUsage))
  return {geometry,base:Float32Array.from(data),weights:Float32Array.from(weights)}
}

function steamPoints(day:boolean){
  const geometry=new T.BufferGeometry()
  const seeds=new Float32Array(8)
  for(let i=0;i<seeds.length;i++)seeds[i]=i/seeds.length
  geometry.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(seeds.length*3),3))
  geometry.setAttribute('seed',new T.BufferAttribute(seeds,1))
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{time:{value:0},pixelScale:{value:400},strength:{value:day?.27:.19}},
    vertexShader:`
      uniform float time;
      uniform float pixelScale;
      attribute float seed;
      varying float fade;
      void main(){
        float age=fract(seed+time*.29);
        vec3 p=vec3(sin(seed*31.+age*5.)*.07+age*.22,age*.53,cos(seed*21.+age*4.)*.075+age*.14);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((.13+age*.23)*pixelScale/max(1.,-mv.z),1.,28.);
        fade=smoothstep(0.,.16,age)*(1.-age);
      }`,
    fragmentShader:`
      uniform float strength;
      varying float fade;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(.92,.95,.91, strength*fade*(1.-smoothstep(.1,1.,r)));
      }`,
  })
  return {geometry,material}
}

function buildGlow(street:boolean,halfW:number){
  const sources=street?STREET_BUILDINGS.map(b=>[b.x,b.z+3.10*b.scale,1.25] as V3):
    [[8.85,-halfW-2.5,1.7],[-18.8,-halfW-2.0,1.7],[-10.1,-halfW-1.3,.85]] as V3[]
  const parts=sources.map(([x,z,radius])=>new T.PlaneGeometry(radius*2,radius*2)
    .rotateX(-Math.PI/2).translate(x,.065,z))
  const geometry=mergeGeometries(parts)!
  parts.forEach(g=>g.dispose())
  const N=32,pixels=new Uint8Array(N*N*4)
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const i=(y*N+x)*4,d=Math.min(1,Math.hypot((x+.5)/N*2-1,(y+.5)/N*2-1))
    pixels.set([255,194,115,Math.round(220*(1-d)**2)],i)
  }
  const map=new T.DataTexture(pixels,N,N)
  map.colorSpace=T.SRGBColorSpace
  map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true
  const material=new T.MeshBasicMaterial({map,transparent:true,opacity:.40,depthWrite:false,blending:T.AdditiveBlending})
  return {geometry,material,map}
}

interface Props {
  street:boolean; day:boolean; edge:number; halfW:number; flag:T.Material; flagPole:V3; flagHeight:number
  poleA:V3; poleB:V3; topY:number; lowY:number
}

/** Ambient-only layer. Exactly two animated transport groups, one deforming flag,
 * one line batch and eight shader points. One scheduled frame callback, reduced-motion
 * and pause aware, no per-frame React changes or physics. */
export function LivingScenery({street,day,edge,halfW,flag,flagPole,flagHeight,poleA,poleB,topY,lowY}:Props){
  const motionOff=useAmbientMotion()
  const bikeA=useRef<T.Group>(null),bikeB=useRef<T.Group>(null)
  const data=useMemo(()=>{
    const routes=[trafficRoute(street,edge,halfW),trafficRoute(street,edge,halfW,true)]
    const offsets=routes.map((r,i)=>r.duration*(i===0?.27:.32))
    const poses=routes.map((r,i)=>sampleTraffic(r,offsets[i],{x:0,z:0,yaw:0,lean:0,stopped:false}))
    const cloth=new T.PlaneGeometry(1.9,1.27,10,4).translate(.95,0,0)
    ;(cloth.attributes.position as T.BufferAttribute).setUsage(T.DynamicDrawUsage)
    const base=Float32Array.from(cloth.attributes.position.array)
    const wires=buildWire(poleA,poleB,topY,lowY),steam=steamPoints(day)
    const glow=day?undefined:buildGlow(street,halfW)
    return {routes,offsets,poses,initials:poses.map(p=>({...p})),cloth,base,wires,steam,glow}
    // Fixed venue coordinates per mount, all inputs except the freshly allocated tuples are scalar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[street,day,edge,halfW,topY,lowY])
  const frameData=useRef(data)
  const time=useRef(0),lastMesh=useRef(-1),lastReduced=useRef(false)
  useEffect(()=>{frameData.current=data},[data])
  useEffect(()=>()=>{data.cloth.dispose();data.wires.geometry.dispose();data.steam.geometry.dispose();data.steam.material.dispose();data.glow?.geometry.dispose();data.glow?.material.dispose();data.glow?.map.dispose()},[data])
  useFrame((state,delta)=>{
    const paused=match.getState().paused||!!match.getState().special
    if(paused||motionOff.current){lastReduced.current=motionOff.current;return}
    if(lastReduced.current){lastMesh.current=-1;lastReduced.current=false}
    const t=time.current+=Math.min(delta,.075)
    const frame=frameData.current
    for(let i=0;i<2;i++){
      const g=i===0?bikeA.current:bikeB.current;if(!g)continue
      const p=sampleTraffic(frame.routes[i],t+frame.offsets[i],frame.poses[i])
      g.position.set(p.x,.026,p.z);g.rotation.set(0,p.yaw,p.lean)
    }
    frame.steam.material.uniforms.time.value=t
    frame.steam.material.uniforms.pixelScale.value=state.size.height*state.gl.getPixelRatio()*.5
    // Cloth and power wires update at 20 Hz only. Their anchored edge never moves.
    if(t-lastMesh.current<.05)return
    lastMesh.current=t
    const cloth=frame.cloth.attributes.position
    for(let i=0;i<cloth.count;i++){
      const x=frame.base[i*3],y=frame.base[i*3+1],w=x/1.9
      cloth.setXYZ(i,x,y+Math.sin(x*3.7-t*2.4)*.035*w,Math.sin(x*4-t*2.5)*.10*w)
    }
    cloth.needsUpdate=true;frame.cloth.computeVertexNormals()
    const wire=frame.wires.geometry.attributes.position
    for(let i=0;i<wire.count;i++){
      const j=i*3,w=frame.wires.weights[i]
      wire.setXYZ(i,frame.wires.base[j],frame.wires.base[j+1]+.023*w*Math.sin(t*1.7+frame.wires.base[j]*.11),frame.wires.base[j+2]+.062*w*Math.sin(t*1.3+frame.wires.base[j]*.10))
    }
    wire.needsUpdate=true
  })
  // Pot at the cart; steam escapes at the phở storefront's serving area in the market.
  const steamAt:V3=street?[-5.1,1.47,-17.40]:[-9.26,1.88,-halfW-2.08]
  return <group name="living-neighbourhood">
    <TrafficBike groupRef={bikeA} color="teal" second={false} initial={data.initials[0]}/>
    <TrafficBike groupRef={bikeB} color="red" second initial={data.initials[1]}/>
    <mesh name="ambient-flag" position={[flagPole[0]+.03,flagHeight-.78,flagPole[2]]} geometry={data.cloth} material={flag}/>
    <lineSegments name="ambient-wires" geometry={data.wires.geometry} material={MAT.wire} frustumCulled={false}/>
    <points name="ambient-steam" position={steamAt} geometry={data.steam.geometry} material={data.steam.material} frustumCulled={false}/>
    {data.glow&&<mesh name="ambient-shop-glow" geometry={data.glow.geometry} material={data.glow.material}/>}
  </group>
}
