import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BufferAttribute, Group, LineSegments, Mesh, Vector3 } from 'three'
import type { KeeperMotion } from '../systems/KeeperMotion'
import { KEEPER_BODY } from '../systems/KeeperConfig'
import type { createKeeper } from './player/KeeperRig'
import { PLAYER_ASSET_CONFIG } from '../core/AssetConfig'

type Props = { motion: KeeperMotion; rig: ReturnType<typeof createKeeper>; team: number }
const colors = ['cyan', 'orange', 'red', 'lime']
const fmt = (n: number) => Number.isFinite(n) ? n.toFixed(2) : '-'

export function KeeperDebug({ motion: m, rig, team }: Props) {
  const label = useRef<HTMLPreElement>(null)
  const anchor = useRef<Group>(null)
  const markers = useRef<Group>(null)
  const proxies = useRef<Group>(null)
  const body = useRef<Mesh>(null)
  const line = useRef<LineSegments>(null)
  const lastLog = useRef('')
  const buffer = useMemo(() => new BufferAttribute(new Float32Array((m.path.samples.length + 2) * 3), 3), [m])
  const velocity = useMemo(() => new Vector3(), [])
  useFrame(() => {
    const { view: v, path: p } = m
    if (!line.current || !markers.current || !proxies.current || !body.current || !anchor.current || !label.current) return
    const world = (out: Vector3, x: number, y: number, z: number) => out.set(team * (x - m.line), y, -team * z)
    anchor.current.position.copy(rig.center).y += 1.55
    body.current.position.copy(rig.center)
    body.current.quaternion.copy(rig.bodyQuaternion)
    rig.proxies.forEach((part, i) => proxies.current!.children[i].position.copy(part.at))
    const [move, base, plane, intercept] = markers.current.children
    world(move.position, m.targetDepth, 0.08, m.targetZ)
    world(base.position, m.targetDepth, 0.08, m.baseZ)
    plane.visible = Number.isFinite(p.plane.time)
    intercept.visible = Number.isFinite(p.target.time)
    world(plane.position, 0, p.plane.y, p.plane.z)
    world(intercept.position, p.target.x, p.target.y, p.target.z)
    velocity.copy(v.ball).addScaledVector(v.velocity, 0.18)
    buffer.setXYZ(0, team * (velocity.x - m.line), velocity.y, -team * velocity.z)
    buffer.setXYZ(1, team * (v.ball.x - m.line), v.ball.y, -team * v.ball.z)
    for (let i = 0; i < p.count; i++) {
      const s = p.samples[i]
      buffer.setXYZ(i + 2, team * (s.x - m.line), s.y, -team * s.z)
    }
    line.current.geometry.attributes.position.needsUpdate = true
    line.current.geometry.setDrawRange(0, p.count + 2)
    const latest = m.transitionLog[m.transitionLog.length - 1]
    if (latest) {
      const key = `${m.transitionLog.length}:${latest.time}:${latest.from}>${latest.to}`
      if (key !== lastLog.current) {
        lastLog.current = key
        console.debug(`[keeper ${team > 0 ? 'home' : 'away'}] ${latest.from} -> ${latest.to} (${latest.reason})`)
      }
    }
    const recent = m.transitionLog.slice(-3).map(t => `${t.from}->${t.to}`).join(' | ')
    const rejected = m.rejectedReasons.slice(0, 2).map(s => s.length > 78 ? s.slice(0, 75) + '...' : s).join(' ; ')
    label.current.textContent = [
      `STATE ${m.state}  clip ${m.animation}  progress ${(m.animationProgress * 100).toFixed(0)}%`,
      `prev ${m.previousState}  phase ${m.savePhase}  lock ${m.locked ? 'ON' : 'off'}  action ${m.selectedAction ?? m.lastSaveAction ?? '-'}`,
      `decision: ${m.decisionReason || '-'}`,
      `rejected: ${rejected || '-'}`,
      `ball v (${fmt(v.velocity.x)}, ${fmt(v.velocity.y)}, ${fmt(v.velocity.z)})  |v| ${fmt(v.velocity.length())}`,
      `predict t ${fmt(p.target.time)}s  plane t ${fmt(p.plane.time)}  onGoal ${p.onGoal}`,
      `intercept (${fmt(p.target.x)}, ${fmt(p.target.y)}, ${fmt(p.target.z)})  reach stand ${fmt(m.reachStanding)} / dive ${fmt(m.reachDiving)} (max ${fmt(m.path.allowedDiveReach)})`,
      `stance ${fmt(m.z)},${fmt(m.y)}  roll ${fmt(m.roll)}  reach ${fmt(m.reach)}  catchable ${Number(m.catchable)}  outcome ${m.outcome ?? '-'}`,
      `transitions: ${recent || '-'}`,
      ...Object.entries(m.choice.scores).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${fmt(n)}`),
    ].join('\n')
  })
  const scale = PLAYER_ASSET_CONFIG.scale
  return <>
    <group ref={anchor}><Html center style={{ pointerEvents: 'none' }}><pre ref={label} style={{ color: 'white', background: '#102031e6', fontSize: 9, lineHeight: 1.3, padding: '6px 8px', margin: 0, width: 330, maxWidth: '44vw', whiteSpace: 'pre-wrap', wordBreak: 'break-word', borderRadius: 6 }} /></Html></group>
    <group ref={markers}>{colors.map(c => <mesh key={c}><sphereGeometry args={[0.09, 8, 6]} /><meshBasicMaterial color={c} /></mesh>)}</group>
    <mesh ref={body}><capsuleGeometry args={[KEEPER_BODY.radius, KEEPER_BODY.halfHeight * 2, 4, 8]} /><meshBasicMaterial color="yellow" wireframe /></mesh>
    <group ref={proxies}>{rig.proxies.map((part, i) => <mesh key={i}><sphereGeometry args={[part.radius * scale, 8, 6]} /><meshBasicMaterial color="cyan" wireframe /></mesh>)}</group>
    <lineSegments frustumCulled={false} ref={line}>
      <bufferGeometry><primitive object={buffer} attach="attributes-position" /></bufferGeometry>
      <lineBasicMaterial color="#ffdf38" />
    </lineSegments>
  </>
}
