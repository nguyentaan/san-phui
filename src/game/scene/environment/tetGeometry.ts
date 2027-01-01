import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type V3 = [number, number, number]
const RED = '#b43c35'
const RED_LIGHT = '#d65a44'
const GOLD = '#e7b456'
const CREAM = '#f9e2b4'
const WOOD = '#81563c'
const DARK = '#513f3c'
const BLOSSOM = '#f3c758'
const LEAF = '#66954c'

/** Batched, texture-free seasonal geometry. Every prop is decorative: no colliders, lights or frame hooks. */
class TetGeometry {
  private parts: THREE.BufferGeometry[] = []

  add(geometry: THREE.BufferGeometry, pos: V3, color: string, scale: V3 = [1, 1, 1], rotation: V3 = [0, 0, 0]) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    if (g !== geometry) geometry.dispose()
    const transform = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(...scale),
    )
    g.applyMatrix4(transform)
    for (const key of Object.keys(g.attributes)) if (key !== 'position' && key !== 'normal') g.deleteAttribute(key)
    const c = new THREE.Color(color)
    const colors = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) { colors[i] = c.r; colors[i + 1] = c.g; colors[i + 2] = c.b }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    this.parts.push(g)
  }

  box(pos: V3, size: V3, color: string, rotation?: V3) {
    this.add(new THREE.BoxGeometry(1, 1, 1), pos, color, size, rotation)
  }

  ball(pos: V3, size: V3, color: string, rotation?: V3, segments = 10) {
    this.add(new THREE.SphereGeometry(1, segments, 6), pos, color, size, rotation)
  }

  tube(a: V3, b: V3, radius: number, color: string, rTop = radius) {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b)
    const delta = to.clone().sub(from)
    const centre = from.add(to).multiplyScalar(0.5)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.clone().normalize())
    const e = new THREE.Euler().setFromQuaternion(q)
    this.add(new THREE.CylinderGeometry(rTop, radius, delta.length(), 6, 1), [centre.x,centre.y,centre.z], color, [1,1,1], [e.x,e.y,e.z])
  }

  finish() {
    const merged = mergeGeometries(this.parts)
    this.parts.forEach(part => part.dispose())
    this.parts = []
    if (!merged) throw new Error('Could not merge Tet scenery')
    merged.computeBoundingSphere()
    return merged
  }
}

function lantern(builder: TetGeometry, x: number, top: number, z: number, scale = 1) {
  const s = scale
  builder.tube([x,top,z], [x,top-.15*s,z], .022*s, GOLD)
  const cy = top-.53*s
  const points = [[.1,-.29],[.26,-.23],[.34,-.07],[.36,.02],[.29,.19],[.13,.28]].map(([r,y]) => new THREE.Vector2(r*s,y*s))
  builder.add(new THREE.LatheGeometry(points, 10), [x,cy,z], RED)
  // Five slim ribs and gold rings read at the broadcast distance, without any emissive light.
  for (let i=0;i<4;i++) {
    const a = 2*Math.PI*i/4
    const px = x+Math.sin(a)*.351*s, pz=z+Math.cos(a)*.351*s
    builder.tube([px,cy-.1*s,pz], [px,cy+.1*s,pz], .014*s, RED_LIGHT)
  }
  for (const y of [cy+.29*s,cy-.29*s]) builder.add(new THREE.CylinderGeometry(.14*s,.14*s,.075*s,10), [x,y,z], GOLD)
  builder.tube([x,cy-.32*s,z],[x,cy-.52*s,z],.024*s,GOLD)
  builder.add(new THREE.CylinderGeometry(.035*s,.065*s,.20*s,6), [x,cy-.64*s,z], GOLD)
  // A small gold diamond on the outward-facing face of the lantern.
  builder.box([x,cy,z+.355*s],[.115*s,.115*s,.018],GOLD,[0,0,Math.PI/4])
}

function garland(b: TetGeometry, x0: number, x1: number, z: number) {
  const top = 4.1, sag = .40
  const y = (t: number) => top - 4*sag*t*(1-t)
  for (const x of [x0,x1]) {
    b.tube([x,0,z],[x,top+.10,z],.035,DARK)
    b.add(new THREE.CylinderGeometry(.15,.19,.10,10),[x,.05,z],WOOD)
  }
  for (let i=0;i<10;i++) {
    const a=i/10,c=(i+1)/10
    b.tube([x0+(x1-x0)*a,y(a),z],[x0+(x1-x0)*c,y(c),z],.018,DARK)
  }
  for (let i=1;i<=5;i++) {
    const t=i/6
    lantern(b,x0+(x1-x0)*t,y(t),z,.82)
  }
}

function blossom(b: TetGeometry, x: number, y: number, z: number, radius: number, twist: number) {
  for (let i=0;i<5;i++) {
    const a=i*2*Math.PI/5+twist
    // Flattened petals are oriented toward the camera (+Z); the centres have orange dots.
    b.add(new THREE.CircleGeometry(1, 8),[x+Math.cos(a)*radius*.52,y+Math.sin(a)*radius*.52,z],BLOSSOM,[radius*.40,radius*.57,1],[0,0,a-Math.PI/2])
  }
  b.add(new THREE.CircleGeometry(radius*.28, 8),[x,y,z+.012],'#b67e31')
}

function maiTree(b: TetGeometry, x: number, z: number, s=1) {
  const p=(a:number,c:number,d:number): V3=>[x+a*s,c*s,z+d*s]
  b.add(new THREE.CylinderGeometry(.43*s,.31*s,.39*s,12),p(0,.195,0),RED)
  b.add(new THREE.CylinderGeometry(.46*s,.46*s,.075*s,10),p(0,.39,0),GOLD)
  b.add(new THREE.CylinderGeometry(.40*s,.40*s,.055*s,12),p(0,.43,0),WOOD)
  const joints: V3[] = [[0,.43,0],[-.04,.92,-.03],[.055,1.45,0],[-.06,1.94,-.02]]
  for(let i=0;i<joints.length-1;i++) {
    const [a,c,d]=joints[i], [e,f,g]=joints[i+1]
    b.tube(p(a,c,d),p(e,f,g),(.077-i*.014)*s,WOOD,(.064-i*.014)*s)
  }
  const branches: Array<[V3,V3,V3]> = [
    [[-.04,.92,-.03],[-.41,1.26,.05],[-.75,1.56,.05]],
    [[.055,1.45,0],[.45,1.62,.045],[.78,1.91,.01]],
    [[.02,1.18,0],[.46,1.26,.04],[.66,1.45,.12]],
    [[-.06,1.62,0],[-.48,1.83,-.03],[-.60,2.08,.02]],
    [[-.06,1.94,-.02],[.04,2.17,0],[.15,2.32,.04]],
  ]
  branches.forEach(([a,c,d],i) => {
    b.tube(p(...a),p(...c),.043*s,WOOD,.030*s)
    b.tube(p(...c),p(...d),.029*s,WOOD,.014*s)
    for(const [k, t] of [.48,.82,1].entries()) {
      const fx=c[0]+(d[0]-c[0])*t,fy=c[1]+(d[1]-c[1])*t,fz=c[2]+(d[2]-c[2])*t
      const q=p(fx,fy+.025,fz+.15)
      blossom(b,...q,.125*s,i*.6+k*.4)
      if(k===1) b.add(new THREE.CircleGeometry(1, 8),p(fx+.10,fy-.05,fz+.03),LEAF,[.12*s,.06*s,1],[0,0,.6])
    }
  })
}

/** A hand-built goat statue with swept horns, beard and red ao dai silhouette. */
function goat(b: TetGeometry, x: number,z:number) {
  // Raise the mascot above the far fence; the wide plinth is purely decorative.
  const lift = 1.04
  const p=(a:number,c:number,d:number):V3=>[x+a,c+lift,z+d]
  b.add(new THREE.CylinderGeometry(.51,.63,lift,12),[x,lift/2,z],RED)
  b.add(new THREE.CylinderGeometry(.57,.57,.08,16),[x,lift-.04,z],GOLD)
  b.add(new THREE.CylinderGeometry(.54,.64,.20,16),p(0,.10,0),RED)
  b.add(new THREE.CylinderGeometry(.57,.57,.05,16),p(0,.21,0),GOLD)
  const fur='#e8cfad', horn='#a47b52', ink='#48372f'
  for(const a of [-.17,.17]) for(const d of [-.25,.25]) {
    b.ball(p(a,.48,d),[.12,.28,.12],fur)
    b.ball(p(a,.27,d+.04),[.13,.085,.15],ink)
  }
  b.ball(p(0,.88,-.075),[.36,.37,.46],RED)
  b.ball(p(0,.95,.24),[.25,.31,.24],fur)
  b.ball(p(0,1.32,.33),[.33,.36,.30],CREAM)
  b.ball(p(0,1.15,.54),[.22,.14,.16],fur)
  b.ball(p(0,1.08,.48),[.085,.17,.075],CREAM)
  for(const side of [-1,1]) {
    b.ball(p(side*.32,1.43,.29),[.23,.10,.10],fur,[0,0,side*.35])
    b.ball(p(side*.16,1.39,.59),[.045,.062,.025],ink)
    b.ball(p(side*.076,1.17,.686),[.035,.025,.015],ink)
    b.tube(p(side*.19,1.57,.29),p(side*.29,1.77,.20),.08,horn,.055)
    b.tube(p(side*.29,1.77,.20),p(side*.28,1.92,.10),.055,horn,.016)
  }
  b.ball(p(0,1.035,.36),[.268,.078,.27],GOLD)
  b.box(p(0,.86,.36),[.31,.44,.055],RED)
  b.box(p(0,.98,.398),[.14,.14,.02],GOLD,[0,0,Math.PI/4])
  b.ball(p(0,.93,-.51),[.13,.16,.19],fur,[.5,0,0])
}

export function createTetGeometry(fenceHalfL: number, fenceHalfW: number, street = false) {
  const b = new TetGeometry()
  const farZ=(d:number)=>-(fenceHalfW+d)
  const left=-fenceHalfL+.8,right=fenceHalfL-.8
  garland(b,left,-7.2,farZ(.62))
  garland(b,7.2,right,farZ(.62))
  // On the new alley map the old spectator awning is gone; the centre lanterns hang
  // from a cable between the two existing garland posts instead of floating.
  if (street) {
    const z = farZ(.62), y = (t: number) => 4.1 - 4 * .65 * t * (1 - t)
    for (let i=0;i<10;i++) b.tube([-7.2+14.4*i/10,y(i/10),z],[-7.2+14.4*(i+1)/10,y((i+1)/10),z],.018,DARK)
    for (const t of [.2,.4,.6,.8]) lantern(b,-7.2+14.4*t,y(t),z,.52)
  } else {
    for(const x of [-3.2,-1.1,1.1,3.2]) lantern(b,x,2.63,farZ(1.17),.52)
  }
  maiTree(b,-14.6,farZ(5),.90)
  maiTree(b,17.1,farZ(3.15),.95)
  maiTree(b,-5.65,farZ(1.55),.90)
  goat(b,6.02,farZ(2.55))
  // Two square banh chung packages tied with pale bamboo strips by the mascot.
  for(const [x,z,s] of [[5.25,farZ(2.45),.35],[6.83,farZ(2.45),.29]]) {
    b.box([x,s*.25,z],[s,s*.5,s],'#608049')
    b.box([x,s*.5+.01,z],[s*.10,.025,s*1.01],CREAM)
    b.box([x,s*.5+.025,z],[s*1.01,.025,s*.10],CREAM)
  }
  return b.finish()
}

