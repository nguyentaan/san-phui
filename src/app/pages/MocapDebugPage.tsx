import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { buildPlayer, disposeSkeletons } from '../../game/entities/player/PlayerRig'
import { MOCAP_CLIPS, MOCAP_CLIP_BY_ID, buildMocapClip } from '../../game/entities/player/mocap/MocapClips'
import type { MocapClipData, MocapClipId } from '../../game/entities/player/mocap/MocapTypes'
import './animationDebug.css'

type ViewMode = 'front' | 'side' | 'threeQuarter'

const mocapClips = Object.fromEntries(MOCAP_CLIPS.map(data => [data.id, buildMocapClip(data)])) as Record<MocapClipId, THREE.AnimationClip>
const FIELD_CLIPS = MOCAP_CLIPS.filter(clip => clip.role === 'field')
const KEEPER_CLIPS = MOCAP_CLIPS.filter(clip => clip.role === 'goalkeeper')

/** True when the built clip actually carries non-zero horizontal Hips travel. */
function hasRootXZ(clip: THREE.AnimationClip): boolean {
  const track = clip.tracks.find(t => t.name === 'Hips.position') as THREE.VectorKeyframeTrack | undefined
  if (!track) return false
  for (let i = 0; i < track.values.length; i += 3) {
    if (Math.abs(track.values[i]) > 1e-6 || Math.abs(track.values[i + 2]) > 1e-6) return true
  }
  return false
}

interface MocapController {
  clip: MocapClipId
  paused: boolean
  time: number
  seek: boolean
  frameSteps: number
  view: ViewMode
}

const defaultUi = {
  clip: 'Goalkeeper_Save_01' as MocapClipId,
  paused: false,
  view: 'front' as ViewMode,
}

function MocapStage({ entry, control }: { entry: MocapClipData; control: { current: MocapController } }) {
  const { camera } = useThree()
  // Existing semi-chibi rig: yellow keeper kit/gloves/cap for saves, red outfield 10 for field clips.
  const actor = useMemo(() => buildPlayer(entry.rig.team, entry.rig.number), [entry.rig.team, entry.rig.number])
  const mixer = useMemo(() => new THREE.AnimationMixer(actor), [actor])
  const actions = useMemo(() => Object.fromEntries(
    MOCAP_CLIPS.map(data => [data.id, mixer.clipAction(mocapClips[data.id])]),
  ) as Record<MocapClipId, THREE.AnimationAction>, [mixer])
  const activeClip = useRef<MocapClipId | null>(null)
  const activeAction = useRef<THREE.AnimationAction | null>(null)
  const viewKey = useRef('')

  useEffect(() => () => {
    mixer.stopAllAction()
    disposeSkeletons(actor)
  }, [actor, mixer])

  useFrame((_, delta) => {
    const c = control.current
    const view = `${c.view}`
    if (viewKey.current !== view) {
      viewKey.current = view
      const cam = camera as THREE.PerspectiveCamera
      cam.fov = 35
      cam.near = 0.05
      cam.far = 60
      if (view === 'front') { cam.position.set(0, 1.05, 4.6); cam.lookAt(0, 0.9, 0) }
      else if (view === 'side') { cam.position.set(4.6, 1.05, 0); cam.lookAt(0, 0.9, 0) }
      else { cam.position.set(2.85, 1.55, 3.55); cam.lookAt(0, 0.9, 0) }
      cam.updateProjectionMatrix()
    }
    if (activeClip.current !== c.clip) {
      const next = actions[c.clip]
      if (!next) return
      mixer.stopAllAction()
      next.reset()
      next.setLoop(THREE.LoopOnce, 1)
      next.clampWhenFinished = true
      next.play()
      activeAction.current = next
      activeClip.current = c.clip
      c.time = 0
      c.seek = true
    }
    const action = activeAction.current
    if (!action) return
    const data = MOCAP_CLIP_BY_ID[c.clip]
    const clip = action.getClip()
    if (c.frameSteps !== 0) {
      c.time = THREE.MathUtils.clamp(c.time + c.frameSteps / data.fps, 0, clip.duration)
      c.frameSteps = 0
      c.seek = true
      c.paused = true
    }
    if (c.seek) {
      c.time = THREE.MathUtils.clamp(c.time, 0, clip.duration)
      c.seek = false
    }
    if (!c.paused) {
      // Fixed 1x real-time playback: timeline seconds advance with wall-clock seconds. The cap only
      // guards against huge jumps after the tab was hidden; it keeps 1x accurate down to ~4 fps.
      c.time += Math.min(delta, 0.25)
      if (c.time >= clip.duration) {
        c.time = clip.duration
        c.paused = true
      }
    }
    action.timeScale = 1
    // LoopOnce + clampWhenFinished marks the action paused when it reaches the end. Mixer.setTime
    // resets action.time but does not clear paused, so re-enable it each frame to evaluate the
    // requested pose (end hold, scrub back, Play from end, Replay).
    action.paused = false
    action.enabled = true
    mixer.setTime(THREE.MathUtils.clamp(c.time, 0, clip.duration))
    actor.updateMatrixWorld(true)
  })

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
    </>
  )
}

export function MocapDebugPage() {
  const [ui, setUi] = useState(defaultUi)
  const control = useRef<MocapController>({ ...defaultUi, paused: false, time: 0, seek: true, frameSteps: 0 })
  const timeRef = useRef<HTMLOutputElement>(null)
  const timelineRef = useRef<HTMLInputElement>(null)
  const stateRef = useRef<HTMLSpanElement>(null)
  const viewRef = useRef('')
  const pausedRef = useRef(defaultUi.paused)

  useLayoutEffect(() => {
    document.getElementById('loading')?.remove()
  }, [])

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = requestAnimationFrame(update)
      const c = control.current
      const data = MOCAP_CLIP_BY_ID[c.clip]
      const time = THREE.MathUtils.clamp(c.time, 0, data.duration)
      if (timeRef.current) timeRef.current.textContent = `${time.toFixed(2)} / ${data.duration.toFixed(2)} s (${Math.round(time / data.duration * 100)}%)`
      if (timelineRef.current) timelineRef.current.value = String(time)
      if (pausedRef.current !== c.paused) {
        pausedRef.current = c.paused
        setUi(state => ({ ...state, paused: c.paused }))
      }
      const key = `${c.clip}:${c.paused}`
      if (stateRef.current && viewRef.current !== key) {
        viewRef.current = key
        stateRef.current.textContent = `${c.paused ? 'paused' : 'playing'} · 1× real-time · ${data.frameCount} frames @ ${data.fps} fps`
      }
    }
    frame = requestAnimationFrame(update)
    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && /INPUT|SELECT|TEXTAREA/.test(target.tagName)) return
      if (event.code === 'Space') {
        event.preventDefault()
        const c = control.current
        if (c.paused && c.time >= MOCAP_CLIP_BY_ID[c.clip].duration) { c.time = 0; c.seek = true }
        c.paused = !c.paused
        pausedRef.current = c.paused
        setUi(s => ({ ...s, paused: c.paused }))
      } else if (event.code === 'Comma' || event.code === 'Period') {
        control.current.frameSteps = event.code === 'Comma' ? -1 : 1
        control.current.paused = true
        pausedRef.current = true
        setUi(s => ({ ...s, paused: true }))
      } else if (event.code === 'KeyR') {
        const c = control.current
        c.time = 0
        c.seek = true
        c.paused = false
        pausedRef.current = false
        setUi(s => ({ ...s, paused: false }))
      }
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
      c.paused = false
      pausedRef.current = false
    }
    if (patch.paused !== undefined) {
      const duration = MOCAP_CLIP_BY_ID[c.clip].duration
      // Resuming from the finished end restarts from 0; pausing mid-clip keeps the playhead.
      if (!patch.paused && c.time >= duration) { c.time = 0; c.seek = true }
      c.paused = patch.paused
      pausedRef.current = patch.paused
    }
    if (patch.view !== undefined) c.view = patch.view
    setUi(state => ({ ...state, ...patch }))
  }

  const step = (frames: number) => {
    control.current.frameSteps = frames
    control.current.paused = true
    pausedRef.current = true
    setUi(state => ({ ...state, paused: true }))
  }

  const replay = () => {
    const c = control.current
    c.time = 0
    c.seek = true
    c.paused = false
    pausedRef.current = false
    setUi(state => ({ ...state, paused: false }))
  }

  const entry = MOCAP_CLIP_BY_ID[ui.clip]
  const clip = mocapClips[ui.clip]

  return (
    <main className="anim-debug">
      <div className="anim-debug-canvas">
        <Canvas shadows camera={{ fov: 35, position: [0, 1.05, 4.6], near: 0.05, far: 60 }} gl={{ antialias: true }}>
          <color attach="background" args={['#18232a']} />
          <MocapStage entry={entry} control={control} />
        </Canvas>
      </div>
      <aside className="anim-debug-panel" aria-label="Mocap preview">
        <header>
          <p className="anim-debug-eyebrow">SÂN PHỦI · MOCAP PREVIEW</p>
          <h1>Mocap Preview</h1>
          <p className="anim-debug-sub">Anderson Rohr pack · retargeted to the semi-chibi rig · 1× real-time preview</p>
        </header>
        <section className="anim-debug-state">
          <div><span>Playback</span><strong><span ref={stateRef}>{ui.paused ? 'paused' : 'playing'} · 1× real-time</span></strong></div>
          <div><span>Clip</span><strong>{entry.label}</strong></div>
          <div><span>Time</span><strong><output ref={timeRef}>0.00 / {entry.duration.toFixed(2)} s</output></strong></div>
          <div><span>Playback time</span><strong>{entry.duration.toFixed(2)} s (1× real-time)</strong></div>
          <div><span>Source clip</span><strong>{entry.sourceEnd !== undefined
            ? `${entry.sourceDuration.toFixed(2)} s (segment ${entry.sourceStart.toFixed(2)}–${entry.sourceEnd.toFixed(2)} s, 1× real-time)`
            : `${entry.sourceDuration.toFixed(2)} s (${entry.sourceStart.toFixed(2)} s bind lead-in trimmed)`}</strong></div>
          <div><span>Samples</span><strong>{entry.frameCount} frames @ {entry.fps} fps</strong></div>
          <div><span>Source</span><strong>{entry.source}</strong></div>
          <div><span>Rig</span><strong>{entry.rig.team === 'goalkeeper' ? 'goalkeeper #1 (yellow kit)' : 'home #10'}</strong></div>
          <div><span>Root motion</span><strong>{hasRootXZ(clip) ? 'present' : 'stripped (ΔXZ = 0), vertical hips kept'}</strong></div>
        </section>
        <section className="anim-debug-controls">
          <label>
            <span>Mocap clip</span>
            <select value={ui.clip} onChange={event => set({ clip: event.target.value as MocapClipId })}>
              <optgroup label="Field · Phase 2–4">
                {FIELD_CLIPS.map(data => <option key={data.id} value={data.id}>{data.label}</option>)}
              </optgroup>
              <optgroup label="Goalkeeper">
                {KEEPER_CLIPS.map(data => <option key={data.id} value={data.id}>{data.label}</option>)}
              </optgroup>
            </select>
          </label>
          <label>
            <span>Playback speed · ×1.00 (locked to real-time)</span>
            <input type="range" min={1} max={1} step={1} value={1} disabled />
          </label>
          <div className="anim-debug-buttons">
            <button type="button" className={ui.paused ? 'primary' : ''} onClick={() => set({ paused: !ui.paused })}>
              {ui.paused ? '▶ Play' : '❚❚ Pause'}
            </button>
            <button type="button" onClick={() => step(-1)}>◀ Frame</button>
            <button type="button" onClick={() => step(1)}>Frame ▶</button>
            <button type="button" onClick={replay}>↺ Replay</button>
          </div>
          <label>
            <span>Timeline</span>
            <input ref={timelineRef} type="range" min={0} max={clip.duration} step={1 / entry.fps} defaultValue={0}
              onChange={event => {
                const c = control.current
                c.time = Number(event.target.value)
                c.seek = true
                c.paused = true
                pausedRef.current = true
                setUi(s => ({ ...s, paused: true }))
              }} />
          </label>
          <div className="anim-debug-segment" role="group" aria-label="Camera view">
            <span>Camera</span>
            {([['front', 'Front'], ['side', 'Side'], ['threeQuarter', '3/4']] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={ui.view === id} className={ui.view === id ? 'on' : ''} onClick={() => set({ view: id })}>{label}</button>
            ))}
          </div>
        </section>
        <section className="anim-debug-markers">
          <h2>Playback contract</h2>
          <p className="anim-debug-hint">
            1× real-time: the timeline runs in source seconds, so the clip takes {entry.duration.toFixed(2)} s to play
            {entry.sourceEnd !== undefined ? ' (a source segment trimmed without time scaling).' : ' (the 1-frame bind lead-in is trimmed).'}
            Horizontal root travel is stripped; vertical hips motion is kept. Rigid two-bone legs
            (no ankle bone) mean foot pitch follows the shin. Space: play/pause · , / .: frame step · R: replay.
            Add <code>?mocapDebug=1</code> to reload directly.
          </p>
        </section>
      </aside>
    </main>
  )
}
