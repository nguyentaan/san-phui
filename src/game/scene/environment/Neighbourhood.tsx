import { useEffect, useMemo } from 'react'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { toon } from '../toon'
import { random } from './Turf'
import { GEO } from './materials'
import { neighbourhoodBlocks, streetLoop, type Block } from './neighbourhoodLayout'
import { Card } from './Card'
import { Motorbike } from './Motorbike'

const CELL_W = 256, CELL_H = 384, ATLAS_W = CELL_W * 4, ATLAS_H = CELL_H * 3

function facadeAtlas(street: boolean, day: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = ATLAS_W; canvas.height = ATLAS_H
  const c = canvas.getContext('2d')!
  const next = random(812)
  const colours = street ? ['#C9B9A5','#C1D3C6','#D9C5AC','#B7C8D0','#D0C2AA','#AFCDD1','#C9B4A4','#D3D0BC']
    : ['#E6CEAA','#B2C9B6','#D7B49D','#B3CCD5','#D0BEA5','#B9C6D2','#C7B7C1','#A4BCB0']
  const distant = day ? ['#B8BCC0','#B9C3BB','#C6BDAF','#B8C3CC'] : ['#758397','#788C8B','#858291','#697E96']
  for (let i = 0; i < 12; i++) {
    c.save()
    c.translate((i % 4) * CELL_W, Math.floor(i / 4) * CELL_H)
    c.fillStyle = i<8?colours[i]:distant[i-8]; c.fillRect(0,0,CELL_W,CELL_H)
    if(i>=8){
      c.globalAlpha=.23
      c.fillStyle=day?'#647b8a':'#273f67'
      for(let floor=0;floor<5;floor++)for(let j=0;j<4;j++){
        if((floor+j+i)%4!==1)c.fillRect(18+j*59,24+floor*65,25+(i%2)*8,32)
      }
      c.restore();continue
    }
    const shade = c.createLinearGradient(0,0,CELL_W,0)
    shade.addColorStop(0,'#00000024'); shade.addColorStop(.2,'#ffffff20'); shade.addColorStop(1,'#0000001e')
    c.fillStyle = shade; c.fillRect(0,0,CELL_W,CELL_H)
    const floors = i < 4 ? 2 : 4
    const ground = 96, storey = (CELL_H-ground-16)/floors
    for(let floor=0;floor<floors;floor++) {
      const y=12+floor*storey
      c.fillStyle='#f0e6d0'; c.fillRect(0,y,CELL_W,5)
      c.fillStyle='#71675d88'; c.fillRect(0,y+5,CELL_W,4)
      for(let j=0;j<3;j++){
        const cols=i%3===0?2:3
        if(j>=cols)continue
        const x=cols===2?35+j*117:21+j*80,w=cols===2?70:54,h=storey*.63
        c.fillStyle='#5c655f'; c.fillRect(x-3,y+12,w+6,h+7)
        c.fillStyle=day ? (next()<.45?'#93ADB8':'#536e7b') : (next()<.48?'#F2C777':'#344967')
        c.fillRect(x,y+15,w,h)
        c.fillStyle='#E5DCCA'; c.fillRect(x+w*.49,y+15,3,h); c.fillRect(x,y+15+h*.49,w,3)
        if((floor+j+i)%3===0){c.fillStyle='#476e67';c.fillRect(x,y+15,w*.37,h)}
        if(i>=4 || (j+floor)%2===0){
          const railY=y+15+h*.68
          c.fillStyle='#51595c'; c.fillRect(x-9,railY,w+18,3)
          for(let k=0;k<8;k++)c.fillRect(x-7+k*10,railY,2,h*.34)
          c.fillStyle='#B6AEA1';c.fillRect(x-9,y+15+h,w+18,6)
          if((j+floor+i)%4===1){c.fillStyle='#8EAB69';c.fillRect(x+4,railY-6,18,11);c.fillStyle='#C6855D';c.fillRect(x+6,railY+4,14,6)}
        }
      }
    }
    const gY=CELL_H-ground
    c.fillStyle='#756a61'; c.fillRect(0,gY,CELL_W,5)
    // Residential entrances, roller shutters and ventilated gates. No repeated business lettering.
    c.fillStyle=i%2?'#8C9B8C':'#A79B85';c.fillRect(0,gY+5,CELL_W,17)
    const doorW=i%3===0?83:52
    c.fillStyle='#435652';c.fillRect(18,gY+24,doorW,67)
    c.fillStyle='#8C9C8D';c.fillRect(21,gY+27,doorW-6,61)
    for(let j=0;j<7;j++) {c.fillStyle='#465A56';c.fillRect(23+j*(doorW-8)/7,gY+29,2,56)}
    c.fillStyle='#CFC6AB';c.fillRect(114,gY+26,124,65)
    if(i%2===0){
      c.fillStyle='#708783';c.fillRect(119,gY+31,114,55)
      for(let j=0;j<10;j++){c.fillStyle='#4E625F';c.fillRect(119,gY+35+j*5,114,1.6)}
    } else {
      c.fillStyle='#47636D';c.fillRect(124,gY+30,104,44)
      c.fillStyle='#D6C9AB';c.fillRect(173,gY+30,4,44)
      c.fillStyle='#6C8271';c.fillRect(124,gY+78,34,10)
    }
    c.fillStyle='#C6B6A1';c.fillRect(0,CELL_H-6,CELL_W,6)
    // Aged painted tones and plaster seams are cheap in a single atlas.
    c.globalAlpha=.09
    for(let j=0;j<85;j++){ c.fillStyle=next()<.5?'#fff':'#614535'; c.fillRect(next()*CELL_W,next()*CELL_H,2+next()*20,1+next()*7) }
    c.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}
function blockMesh(blocks: Block[]) {
  const parts: T.BufferGeometry[] = []
  for (const b of blocks) {
    const geo = new T.BoxGeometry(b.w,b.h,b.d)
    const uv=geo.attributes.uv
    const left=(b.style%4)*CELL_W, top=Math.floor(b.style/4)*CELL_H
    for(let i=0;i<uv.count;i++) {
      // The roof uses a small plaster-only strip; front and sides use the facade tile.
      const roof=Math.floor(i/4)===2 || Math.floor(i/4)===3
      const u=uv.getX(i),v=uv.getY(i)
      uv.setXY(i,(left+2+u*(CELL_W-4))/ATLAS_W,1-(top+(roof?2+(1-v)*6:2+(1-v)*(CELL_H-4)))/ATLAS_H)
    }
    geo.rotateY(b.turn).translate(b.x,b.h/2,b.z)
    parts.push(geo)
  }
  const result=mergeGeometries(parts)!
  parts.forEach(g=>g.dispose())
  return result
}

/** Detailed facades are painted onto actual volumes, not screen-space scenery.
 * The entire district costs only one textured draw and a few hundred triangles. */
export function Neighbourhood({street,day,edge,halfW}:{street:boolean;day:boolean;edge:number;halfW:number}) {
  const {geometry,material}=useMemo(()=>{
    const geometry=blockMesh(neighbourhoodBlocks(street,edge,halfW))
    const material=toon({map:facadeAtlas(street,day)})
    return {geometry,material}
  },[street,day,edge,halfW])
  useEffect(()=>()=>{geometry.dispose();material.map?.dispose();material.dispose()},[geometry,material])
  return <mesh name="neighbourhood-wrap" geometry={geometry} material={material}/>
}

const road=toon({color:'#646C72'}),walk=toon({color:'#B7B2A6'}),curb=toon({color:'#E1D5C0'}),stripe=toon({color:'#E7D8AE'})
const hedge=toon({color:'#5F875B'}), soil=toon({color:'#695547'}), grass=toon({color:'#70945F'})
const brick=toon({color:'#9D6657'}),metal=toon({color:'#3B6265'}),roof=toon({color:'#3A8183'}),seat=toon({color:'#B88A50'}),awning=toon({color:'#D7B16D'})
/** Side access and front street connect the existing yard to the surrounding buildings.
 * Low objects stay behind the physics fence and out of the match camera. Baked by the parent. */
export function ConnectedStreets({street,edge,halfW}:{street:boolean;edge:number;halfW:number}) {
  const loop=streetLoop(street,edge,halfW)
  const {x:roadX,near:roadZ,far,width,r,sideDepth,roads}=loop
  const fullDepth=roadZ-far+width
  const midZ=(roadZ+far)/2
  return <group name="connected-streets">
    {roads.map((p,i)=><mesh key={i} geometry={GEO.box} material={road} position={[p.x,.008,p.z]} scale={[p.w,.016,p.d]} receiveShadow/>)}
    {/* The four exterior sidewalks meet at corners. No centre line continues through a building. */}
    {[far-r-.8,roadZ+r+.8].map(z=><mesh key={z} geometry={GEO.box} material={walk} position={[0,.028,z]} scale={[roadX*2+width+3.2,.054,1.6]} receiveShadow/>)}
    {[-1,1].map(side=><group key={side}>
      <mesh geometry={GEO.box} material={walk} position={[side*(roadX+r+.8),.028,midZ]} scale={[1.6,.054,fullDepth]} receiveShadow/>
      {(street&&side<0?[[far-r,far+6.4],[far+9.6,roadZ+r]]:[[far-r,roadZ+r]]).map(([start,end])=><mesh key={start} geometry={GEO.box} material={curb} position={[side*(roadX+r+.04),.052,(start+end)/2]} scale={[.12,.104,end-start]} />)}
      {(street?[[far+r,-17.2],[-14.4,roadZ-r]]:[[far+r,roadZ-r]]).map(([start,end])=><mesh key={start} geometry={GEO.box} material={curb} position={[side*(roadX-r-.06),.052,(start+end)/2]} scale={[.12,.104,end-start]} />)}
      {Array.from({length:Math.floor((sideDepth-3)/5)},(_,i)=>far+r+3+i*5).filter(z=>!street||Math.abs(z+15.8)>2).map(z=><mesh key={z} geometry={GEO.box} material={stripe} position={[side*roadX,.027,z]} scale={[.10,.012,2.2]} />)}
      {[far+r+2.2,roadZ-r-2.2].flatMap(z=>Array.from({length:6},(_,i)=><mesh key={z+':'+i} geometry={GEO.box} material={stripe} position={[side*roadX+(i-2.5)*.78,.028,z]} scale={[.43,.012,1.6]}/>))}
    </group>)}
    {[far,roadZ].map(z=><group key={z}>
      <mesh geometry={GEO.box} material={curb} position={[0,.052,z+(z===far?-r:r)]} scale={[2*roadX+width,.104,.12]}/>
      {Array.from({length:Math.floor((roadX*2-8)/5)},(_,i)=>-(roadX-5)+i*5).map(x=><mesh key={x} geometry={GEO.box} material={stripe} position={[x,.026,z]} scale={[2.1,.012,.10]}/>)}
    </group>)}
    {/* A narrow pedestrian market lane branches into both streets; the vehicle loop stays clear
        behind the shops. The curb gaps and differing paving show it as an alley, not a dead end. */}
    {street && <mesh geometry={GEO.box} material={road} position={[0,.011,-15.8]} scale={[2*(roadX-r),.02,2.7]} receiveShadow/>}
    {/* The unused corner parcels have a real purpose. One market parking court connects
        to the side road through a curb cut; the remaining parcels are quiet pocket parks. */}
    {[-1,1].map(side=>{
      const px=side*(roadX+10.1),pz=far+8
      const parking=street&&side<0
      return <group key={'parcel'+side} position={[px,0,pz]}>
        <mesh geometry={GEO.box} material={parking?road:grass} position={[0,.026,0]} scale={[9.3,.05,10.6]} receiveShadow/>
        {parking ? <>
          <mesh geometry={GEO.box} material={road} position={[side*(r-10.1+1.8),.044,0]} scale={[3.6,.07,3.2]} receiveShadow/>
          {[-4.1,-2.1,-.1,1.9,3.9].map(z=><mesh key={z} geometry={GEO.box} material={stripe} position={[-3.05,.062,z]} scale={[2.75,.012,.09]}/>)}
          <mesh geometry={GEO.box} material={stripe} position={[-1.68,.062,0]} scale={[.09,.012,8.2]}/>
          <Motorbike position={[-3.08,.05,-3]} color="teal" rotation={Math.PI/2} scale={.9}/>
          <Motorbike position={[-3.08,.05,1]} color="red" rotation={Math.PI/2} scale={.9}/>
        </> : <>
          {/* A deliberate lawn, a path and a bench; no random filler objects. */}
          <mesh geometry={GEO.box} material={walk} position={[0,.044,0]} scale={[9.3,.07,1.65]} receiveShadow/>
          <mesh geometry={GEO.box} material={walk} position={[0,.045,0]} scale={[1.6,.072,10.6]} receiveShadow/>
          {[-1,1].map(s=><group key={s} position={[s*2.8,0,s*3.1]}>
            <mesh geometry={GEO.cylLow} material={seat} position={[0,1.55,0]} scale={[.14,3,.14]}/>
            <Card cell="crownDark" position={[-.6,3.1,-.2]} width={2.6} height={2.2}/>
            <Card cell="crown" position={[0,3.65,0]} width={3.2} height={2.9}/>
            <Card cell="crownLight" position={[.65,3.15,.2]} width={2.25} height={2.1}/>
          </group>)}
          <mesh geometry={GEO.box} material={seat} position={[2.2,.52,1.05]} scale={[2,.12,.6]}/>
          {[-.75,.75].map(x=><mesh key={x} geometry={GEO.box} material={metal} position={[2.2+x,.26,1.05]} scale={[.12,.5,.5]}/>)}
        </>}
      </group>
    })}
    {[-15,-7,7,15].map((x,i)=><group key={x} position={[x,0,roadZ+4.5]}>
      <mesh geometry={GEO.box} material={street ? brick : curb} position={[0,.22,0]} scale={[2.8,.44,1.05]}/>
      <mesh geometry={GEO.box} material={soil} position={[0,.45,0]} scale={[2.56,.03,.88]}/>
      {[-.94,0,.94].map((dx,j)=><Card key={dx} cell="bush" position={[dx,.76,0]} width={1.05} height={.69} flip={(i+j)%2===0}/>)}
      {!street && <><mesh geometry={GEO.cylLow} material={seat} position={[0,1.48,0]} scale={[.12,2.1,.12]}/>
        <Card cell="crown" position={[0,3.1,0]} width={2.6} height={2.4} flip={i%2===0}/>
        <Card cell="crownDark" position={[.5,2.6,-.1]} width={1.65} height={1.6}/></>}
      {street && <mesh geometry={GEO.box} material={hedge} position={[0,.56,0]} scale={[2.3,.26,.65]}/>}
    </group>)}
    {street && [-1,1].map(side=><group key={side} position={[side*(edge+3.8),0,0]} rotation={[0,-side*Math.PI/2,0]}>
      {/* Market-side spectator shelter. The staggered posts and pitched canopy frame
          each goal without clipping play or creating another shadow caster. */}
      <mesh geometry={GEO.box} material={brick} position={[0,.1,0]} scale={[11,.2,5.1]} receiveShadow/>
      <mesh geometry={GEO.box} material={brick} position={[0,.55,-1.95]} scale={[10.8,1.1,.28]}/>
      <mesh geometry={GEO.box} material={curb} position={[0,1.14,-1.95]} scale={[11,.12,.4]}/>
      {[-4.9,-1.65,1.65,4.9].flatMap(x=>[-1.75,1.75].map(z=><mesh key={x+':'+z} geometry={GEO.box} material={metal} position={[x,1.64,z]} scale={[.14,3.28,.14]}/>))}
      {[-1,1].map(s=><mesh key={s} geometry={GEO.box} material={roof} position={[0,3.52,s*1.25]} rotation={[s*.20,0,0]} scale={[11.65,.14,2.7]}/>)}
      <mesh geometry={GEO.box} material={awning} position={[0,3.31,2.56]} scale={[11.7,.33,.10]}/>
      <mesh geometry={GEO.box} material={metal} position={[0,3.81,0]} scale={[11.7,.09,.12]}/>
      {Array.from({length:8},(_,i)=><mesh key={i} geometry={GEO.box} material={metal} position={[-5.15+i*1.47,3.62,1.25]} rotation={[.2,0,0]} scale={[.05,.04,2.62]}/>)}
      {[-3.6,0,3.6].map(x=><group key={x} position={[x,0,0]}>
        <mesh geometry={GEO.box} material={seat} position={[0,.67,-.42]} scale={[2.8,.14,.70]}/>
        <mesh geometry={GEO.box} material={metal} position={[-1.1,.39,-.42]} scale={[.13,.56,.58]}/>
        <mesh geometry={GEO.box} material={metal} position={[1.1,.39,-.42]} scale={[.13,.56,.58]}/>
      </group>)}
    </group>)}
  </group>
}
