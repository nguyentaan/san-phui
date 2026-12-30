import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { BODY, buildPlayer, disposeSkeletons } from '../../game/entities/player/PlayerRig'
import { CLIP_EVENTS, LOOPING_CLIPS, createPlayerClips, type ClipName } from '../../game/entities/player/PlayerAnimations'
import { REQUIRED_MARKERS, eventsBetween } from '../../game/entities/player/AnimationEvents'
import type { LocomotionClip } from '../../game/entities/player/LocomotionConfig'
import './animationDebug.css'

type ViewMode = 'front' | 'side' | 'threeQuarter'

const debugClips = createPlayerClips()
const CLIP_NAMES = Object.keys(debugClips) as ClipName[]
const LOCOMOTION_PHASE1: readonly LocomotionClip[] = [
  'idle', 'athleticReady', 'walk', 'jog', 'run', 'sprint', 'accelerate', 'decelerate', 'stop',
  'turnLeft90', 'turnRight90', 'turn180', 'strafeLeft', 'strafeRight', 'backpedal',
]

interface DebugController {
  clip: ClipName
  paused: boolean
  speed: number
  time: number
  seek: boolean
  frameSteps: number
  view: ViewMode
  showSkeleton: boolean
  showFootMarkers: boolean
  showBallMarker: boolean
  showRootMotion: boolean
}

const defaultUi = {
  clip: 'athleticReady' as ClipName,
  paused: true,
  speed: 1,
  view: 'threeQuarter' as ViewMode,
  showSkeleton: true,
  showFootMarkers: true,
  showBallMarker: true,
  showRootMotion: true,
}

function DebugStage({ control }: { control: { current: DebugController } }) {
  const { camera } = useThree()
  const actor = useMemo(() => buildPlayer('home', 10), [])
  const mixer = useMemo(() => new THREE.AnimationMixer(actor), [actor])
  const actions = useMemo(() => Object.fromEntries(
    Object.entries(debugClips).map(([name, clip]) => [name, mixer.clipAction(clip)]),
  ) as Record<ClipName, THREE.AnimationAction>, [mixer])
  const helper = useMemo(() => {
    const skeleton = new THREE.SkeletonHelper(actor)
    skeleton.visible = false
    return skeleton
  }, [actor])
  const leftMarker = useRef<THREE.Mesh>(null)
  const rightMarker = useRef<THREE.Mesh>(null)
  const ballMarker = useRef<THREE.Mesh>(null)
  const rootArrow = useRef<THREE.ArrowHelper>(null)
  const activeClip = useRef<ClipName | null>(null)
  const activeAction = useRef<THREE.AnimationAction | null>(null)
  const footPoint = useMemo(() => new THREE.Vector3(), [])
  const shinLocal = useMemo(() => new THREE.Vector3(0, -BODY.field.sole, 0.045), [])
  const viewKey = useRef('')

  useEffect(() => () => {
    mixer.stopAllAction()
    disposeSkeletons(actor)
    helper.geometry.dispose()
    ;(Array.isArray(helper.material) ? helper.material : [helper.material]).forEach(material => material.dispose())
  }, [actor, helper, mixer])

  useFrame((_, delta) => {
    const c = control.current
    const view = `${c.view}`
    if (viewKey.current !== view) {
      viewKey.current = view
      const cam = camera as THREE.PerspectiveCamera
      cam.fov = 35
      cam.near = 0.05
      cam.far = 60
      if (view === 'front') { cam.position.set(0, 1.05, 4.3); cam.lookAt(0, 0.98, 0) }
      else if (view === 'side') { cam.position.set(4.3, 1.05, 0); cam.lookAt(0, 0.98, 0) }
      else { cam.position.set(2.65, 1.5, 3.25); cam.lookAt(0, 0.98, 0) }
      cam.updateProjectionMatrix()
    }

    if (activeClip.current !== c.clip) {
      const next = actions[c.clip]
      if (!next) return
      mixer.stopAllAction()
      next.reset()
      const loop = LOOPING_CLIPS.has(c.clip)
      next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1)
      next.clampWhenFinished = !loop
      next.play()
      activeAction.current = next
      activeClip.current = c.clip
      c.time = 0
      c.seek = true
    }
    const action = activeAction.current
    if (!action) return
    const clip = action.getClip()
    const loop = LOOPING_CLIPS.has(c.clip)
    if (c.frameSteps !== 0) {
      c.time = THREE.MathUtils.clamp(c.time + c.frameSteps / 60, 0, clip.duration)
      c.frameSteps = 0
      c.seek = true
      c.paused = true
    }
    if (c.seek) {
      c.time = THREE.MathUtils.clamp(c.time, 0, clip.duration)
      c.seek = false
    }
    if (!c.paused) {
      c.time += Math.min(delta, 0.05) * c.speed
      if (loop) c.time = ((c.time % clip.duration) + clip.duration) % clip.duration
      else c.time = Math.min(c.time, clip.duration)
    }
    const t = THREE.MathUtils.clamp(c.time, 0, clip.duration)
    action.timeScale = 1
    mixer.setTime(t)
    actor.updateMatrixWorld(true)

    const markerVisible = (c.showFootMarkers || c.showBallMarker || c.showRootMotion)
    if (markerVisible) {
      // Keep the debug scene isolated from the gameplay graph; markers live in the R3F scene.
      if (leftMarker.current && rightMarker.current) {
        const place = (side: 'Left' | 'Right', mesh: THREE.Mesh) => {
          const shin = actor.getObjectByName(`${side}Shin`)
          if (!shin) return
          footPoint.copy(shinLocal).applyMatrix4(shin.matrixWorld)
          mesh.position.copy(footPoint)
          mesh.position.y += 0.015
          const points = [0.045, -0.085, 0.17].map(z => new THREE.Vector3(0, -BODY.field.sole, z).applyMatrix4(shin.matrixWorld))
          const minY = Math.min(...points.map(p => p.y))
          const material = mesh.material as THREE.MeshBasicMaterial
          material.color.set(minY < 0.025 ? '#38f29a' : '#ffb347')
          mesh.visible = c.showFootMarkers
        }
        place('Left', leftMarker.current)
        place('Right', rightMarker.current)
      }
      if (ballMarker.current) {
        const hasBall = CLIP_EVENTS[c.clip].events.some(event => event.kind === 'BallContact')
        const events = eventsBetween(CLIP_EVENTS[c.clip], Math.max(0, c.time - 0.03), c.time + 0.02)
        const contact = events.some(event => event.kind === 'BallContact')
        ballMarker.current.visible = c.showBallMarker && hasBall
        ballMarker.current.position.set(0, 0.17, 0.55)
        const material = ballMarker.current.material as THREE.MeshBasicMaterial
        material.color.set(contact ? '#ffef5a' : '#e6edf5')
        ballMarker.current.scale.setScalar(contact ? 1.35 : 1)
      }
      if (rootArrow.current) {
        rootArrow.current.visible = c.showRootMotion
      }
    } else {
      if (leftMarker.current) leftMarker.current.visible = false
      if (rightMarker.current) rightMarker.current.visible = false
      if (ballMarker.current) ballMarker.current.visible = false
      if (rootArrow.current) rootArrow.current.visible = false
    }
    helper.visible = c.showSkeleton
    if (helper.parent) helper.updateMatrixWorld(true)
  })

  const arrow = useMemo(() => {
    const a = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0.02, 0), 0.75, 0x6ee7ff, 0.16, 0.11)
    a.visible = false
    return a
  }, [])
  useEffect(() => {
    rootArrow.current = arrow
    if (arrow.parent) arrow.updateMatrixWorld(true)
  }, [arrow])

  return (
    <>
      <ambientLight intensity={0.65} />
      <directionalLight position={[-3, 5, 4]} intensity={2.4} color="#fff4e0" castShadow />
      <directionalLight position={[4, 2, -3]} intensity={0.8} color="#b9d9ff" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <circleGeometry args={[4.5, 48]} />
        <meshStandardMaterial color="#26362f" roughness={0.95} />
      </mesh>
      <gridHelper args={[10, 20, '#506f64', '#31463f']} position={[0, 0, 0]} />
      <primitive object={actor} />
      <primitive object={helper} />
      <primitive object={arrow} />
      {/* FootPlant markers: green discs when the shoe is grounded, amber while swinging. */}
      <mesh ref={leftMarker} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.075, 0.115, 24]} />
        <meshBasicMaterial color="#38f29a" transparent opacity={0.95} depthTest={false} />
      </mesh>
      <mesh ref={rightMarker} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.075, 0.115, 24]} />
        <meshBasicMaterial color="#38f29a" transparent opacity={0.95} depthTest={false} />
      </mesh>
      {/* BallContact marker (shown for clips with a BallContact event, e.g. kick/pass). */}
      <mesh ref={ballMarker} visible={false}>
        <sphereGeometry args={[0.12, 16, 12]} />
        <meshBasicMaterial color="#e6edf5" transparent opacity={0.9} wireframe />
      </mesh>
    </>
  )
}

export function AnimationDebugPage() {
  const [ui, setUi] = useState(defaultUi)
  const control = useRef<DebugController>({ ...defaultUi, time: 0, seek: true, frameSteps: 0 })
  const timeRef = useRef<HTMLOutputElement>(null)
  const timelineRef = useRef<HTMLInputElement>(null)
  const eventRef = useRef<HTMLSpanElement>(null)
  const stateRef = useRef<HTMLSpanElement>(null)
  const viewRef = useRef('')

  useLayoutEffect(() => {
    // The inline splash is removed by MatchPage's first-frame hook; this route has its own canvas.
    document.getElementById('loading')?.remove()
  }, [])

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = requestAnimationFrame(update)
      const c = control.current
      const clip = debugClips[c.clip]
      const time = THREE.MathUtils.clamp(c.time, 0, clip.duration)
      if (timeRef.current) timeRef.current.textContent = `${time.toFixed(2)} / ${clip.duration.toFixed(2)} s (${(time / clip.duration * 100).toFixed(0)}%)`
      if (timelineRef.current) timelineRef.current.value = String(time)
      if (stateRef.current && viewRef.current !== `${c.clip}:${c.paused}:${c.speed}`) {
        viewRef.current = `${c.clip}:${c.paused}:${c.speed}`
        stateRef.current.textContent = `${LOOPING_CLIPS.has(c.clip) ? 'loop' : 'one-shot'} · ${c.paused ? 'paused' : 'playing'} · ×${c.speed.toFixed(2)} · fps 60`
      }
      if (eventRef.current) {
        const active = eventsBetween(CLIP_EVENTS[c.clip], Math.max(0, time - 0.04), time + 0.008).map(e => `${e.kind}${e.foot ? `(${e.foot})` : ''}`)
        eventRef.current.textContent = active.length ? active.join(' · ') : '—'
      }
    }
    frame = requestAnimationFrame(update)
    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && /INPUT|SELECT|TEXTAREA|BUTTON/.test(target.tagName)) return
      if (event.code === 'Space') { event.preventDefault(); control.current.paused = !control.current.paused; setUi(s => ({ ...s, paused: control.current.paused })) }
      else if (event.code === 'Comma' || event.code === 'Period') { control.current.frameSteps = event.code === 'Comma' ? -1 : 1; control.current.paused = true; setUi(s => ({ ...s, paused: true })) }
      else if (event.code === 'KeyR') { control.current.time = 0; control.current.seek = true; control.current.paused = true; setUi(s => ({ ...s, paused: true })) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const set = (patch: Partial<typeof defaultUi>) => {
    const c = control.current
    if (patch.clip !== undefined && patch.clip !== c.clip) {
      c.clip = patch.clip
      c.time = 0
      c.seek = true
    }
    if (patch.paused !== undefined) c.paused = patch.paused
    if (patch.speed !== undefined) c.speed = patch.speed
    if (patch.view !== undefined) c.view = patch.view
    if (patch.showSkeleton !== undefined) c.showSkeleton = patch.showSkeleton
    if (patch.showFootMarkers !== undefined) c.showFootMarkers = patch.showFootMarkers
    if (patch.showBallMarker !== undefined) c.showBallMarker = patch.showBallMarker
    if (patch.showRootMotion !== undefined) c.showRootMotion = patch.showRootMotion
    setUi(state => ({ ...state, ...patch }))
  }

  const step = (frames: number) => {
    control.current.frameSteps = frames
    control.current.paused = true
    setUi(state => ({ ...state, paused: true }))
  }

  const clip = debugClips[ui.clip]
  const markers = CLIP_EVENTS[ui.clip].events

  return (
    <main className="anim-debug">
      <div className="anim-debug-canvas">
        <Canvas shadows camera={{ fov: 35, position: [2.65, 1.5, 3.25], near: 0.05, far: 60 }} gl={{ antialias: true }}>
          <color attach="background" args={['#18232a']} />
          <DebugStage control={control} />
        </Canvas>
      </div>
      <aside className="anim-debug-panel" aria-label="Animation debugger">
        <header>
          <p className="anim-debug-eyebrow">SÂN PHỦI · ANIMATION LAB</p>
          <h1>Animation Debug</h1>
          <p className="anim-debug-sub">Phase 1 · Idle &amp; Locomotion</p>
        </header>
        <section className="anim-debug-state">
          <div><span>Current state</span><strong><span ref={stateRef}>{LOOPING_CLIPS.has(ui.clip) ? 'loop' : 'one-shot'} · paused · ×1.00</span></strong></div>
          <div><span>Clip</span><strong>{ui.clip}</strong></div>
          <div><span>Time</span><strong><output ref={timeRef}>0.00 / {clip.duration.toFixed(2)} s</output></strong></div>
          <div><span>Active markers</span><strong><span ref={eventRef}>—</span></strong></div>
          <div><span>Root motion</span><strong>{clip.tracks.some(t => /^Hips\.position\[[xz]\]$/.test(t.name)) ? 'present' : 'stripped (ΔXZ = 0)'}</strong></div>
        </section>
        <section className="anim-debug-controls">
          <label>
            <span>Animation clip</span>
            <select value={ui.clip} onChange={event => set({ clip: event.target.value as ClipName })}>
              <optgroup label="Phase 1 · locomotion">
                {LOCOMOTION_PHASE1.map(name => <option key={name} value={name}>{name}</option>)}
              </optgroup>
              <optgroup label="Existing clips (reference)">
                {CLIP_NAMES.filter(name => !(LOCOMOTION_PHASE1 as readonly string[]).includes(name)).map(name => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </optgroup>
            </select>
          </label>
          <label>
            <span>Playback speed · ×{ui.speed.toFixed(2)}</span>
            <input type="range" min={0.1} max={2} step={0.05} value={ui.speed} onChange={event => set({ speed: Number(event.target.value) })} />
          </label>
          <div className="anim-debug-buttons">
            <button type="button" className={ui.paused ? 'primary' : ''} onClick={() => set({ paused: !ui.paused })}>
              {ui.paused ? '▶ Play' : '❚❚ Pause'}
            </button>
            <button type="button" onClick={() => step(-1)}>◀ Frame</button>
            <button type="button" onClick={() => step(1)}>Frame ▶</button>
            <button type="button" onClick={() => { control.current.time = 0; control.current.seek = true; control.current.paused = true; setUi(s => ({ ...s, paused: true })) }}>↺ Replay</button>
          </div>
          <label>
            <span>Timeline</span>
            <input ref={timelineRef} type="range" min={0} max={clip.duration} step={0.005} defaultValue={0}
              onChange={event => { control.current.time = Number(event.target.value); control.current.seek = true; control.current.paused = true; setUi(s => ({ ...s, paused: true })) }} />
          </label>
          <div className="anim-debug-segment" role="group" aria-label="Camera view">
            <span>Camera</span>
            {([['front', 'Front'], ['side', 'Side'], ['threeQuarter', '3/4']] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={ui.view === id} className={ui.view === id ? 'on' : ''} onClick={() => set({ view: id })}>{label}</button>
            ))}
          </div>
          <div className="anim-debug-toggles">
            <label><input type="checkbox" checked={ui.showSkeleton} onChange={event => set({ showSkeleton: event.target.checked })} /> Skeleton</label>
            <label><input type="checkbox" checked={ui.showFootMarkers} onChange={event => set({ showFootMarkers: event.target.checked })} /> Foot contacts</label>
            <label><input type="checkbox" checked={ui.showBallMarker} onChange={event => set({ showBallMarker: event.target.checked })} /> Ball contact</label>
            <label><input type="checkbox" checked={ui.showRootMotion} onChange={event => set({ showRootMotion: event.target.checked })} /> Root motion</label>
          </div>
        </section>
        <section className="anim-debug-markers">
          <h2>Markers · {ui.clip}</h2>
          <div className="anim-debug-marker-grid">
            {REQUIRED_MARKERS.map(kind => {
              const events = markers.filter(event => event.kind === kind)
              return (
                <div key={kind} data-present={events.length ? 'true' : 'false'}>
                  <span>{kind}</span>
                  <strong>{events.length ? events.map(e => `${e.time.toFixed(2)}s${e.foot ? ` ${e.foot}` : ''}`).join(' · ') : '—'}</strong>
                </div>
              )
            })}
          </div>
          <p className="anim-debug-hint">Space: play/pause · , / .: frame step · R: replay. Add <code>?animDebug=1</code> to reload directly.</p>
        </section>
      </aside>
    </main>
  )
}
