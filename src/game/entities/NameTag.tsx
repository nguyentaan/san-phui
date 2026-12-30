import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { playerTag, teamSide } from '../core/Roster'
import { gameRuntime } from '../core/GameRuntime'
import { match } from '../systems/Match'

const FONT = '"Be Vietnam Pro", "Segoe UI", Tahoma, sans-serif'
const CANVAS_HEIGHT = 76
const FONT_SIZE = 58
const PAD_X = 26
const BORDER = 5
const RADIUS = 21
const INK = '#08131f'
const CREAM = '#FFF7E7'
const TEAM_COLOURS = { 1: '#DF2428', [-1]: '#1266CD' } as const

function roundedRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2)
  c.beginPath()
  c.moveTo(x + radius, y)
  c.arcTo(x + w, y, x + w, y + h, radius)
  c.arcTo(x + w, y + h, x, y + h, radius)
  c.arcTo(x, y + h, x, y, radius)
  c.arcTo(x, y, x + w, y, radius)
  c.closePath()
}

function createLabel(team: number, number: number) {
  const text = playerTag(team, number)
  const accent = TEAM_COLOURS[teamSide(team)]
  const canvas = document.createElement('canvas')
  const measure = canvas.getContext('2d')!
  measure.font = `800 ${FONT_SIZE}px ${FONT}`
  const width = Math.max(216, Math.ceil(measure.measureText(text).width) + PAD_X * 2 + BORDER * 2)
  canvas.width = width
  canvas.height = CANVAS_HEIGHT
  const c = canvas.getContext('2d')!
  c.clearRect(0, 0, width, CANVAS_HEIGHT)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = `800 ${FONT_SIZE}px ${FONT}`
  // Dark inked pill with a thick team-coloured rim and warm cream letters.
  c.save()
  c.shadowColor = 'rgba(4, 10, 18, 0.5)'
  c.shadowBlur = 5
  c.shadowOffsetY = 3
  roundedRect(c, BORDER, BORDER, width - BORDER * 2, CANVAS_HEIGHT - BORDER * 2, RADIUS)
  c.fillStyle = INK
  c.fill()
  c.restore()
  roundedRect(c, BORDER, BORDER, width - BORDER * 2, CANVAS_HEIGHT - BORDER * 2, RADIUS)
  c.lineWidth = BORDER
  c.strokeStyle = accent
  c.stroke()
  c.lineWidth = 1.5
  c.strokeStyle = 'rgba(255, 247, 231, 0.28)'
  roundedRect(c, BORDER + 4, BORDER + 4, width - (BORDER + 4) * 2, CANVAS_HEIGHT - (BORDER + 4) * 2, RADIUS - 4)
  c.stroke()
  c.fillStyle = CREAM
  c.shadowColor = 'rgba(0, 0, 0, 0.65)'
  c.shadowBlur = 0
  c.shadowOffsetY = 2
  c.fillText(text, width / 2, CANVAS_HEIGHT / 2 + 2)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = false
  const material = new THREE.SpriteMaterial({
    map: texture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  })
  return { texture, material, aspect: width / CANVAS_HEIGHT }
}

/**
 * Procedural nameplate drawn into a canvas sprite: `#number · NAME` above a player or keeper.
 * `headTop` is the local y where the label should start (just above the hair/head).
 * `anchor` lets the keeper attach the sprite to its imperative rig root.
 */
export function NameTag({ team, number, headTop, anchor }: {
  team: number
  number: number
  headTop: number
  anchor?: THREE.Object3D
}) {
  const sprite = useRef<THREE.Sprite>(null)
  const camera = useThree(state => state.camera)
  const size = useThree(state => state.size)
  const label = useMemo(() => createLabel(team, number), [team, number])
  const world = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => {
    gameRuntime.nameTags++
    return () => { gameRuntime.nameTags = Math.max(0, gameRuntime.nameTags - 1) }
  }, [])

  useEffect(() => () => {
    label.material.dispose()
    label.texture.dispose()
  }, [label])

  useLayoutEffect(() => {
    const object = sprite.current
    if (!anchor || !object) return
    anchor.add(object)
    return () => { anchor.remove(object) }
  }, [anchor])

  useFrame(() => {
    const object = sprite.current
    if (!object) return
    // Keep the goal cinematic and the special shot's close-up clean: in-world nameplates hide.
    const state = match.getState()
    const phase = state.phase
    const hidden = !!state.special || (state.size > 0 && phase.kind === 'result' && (phase.result === 'goal' || phase.result === 'away'))
    gameRuntime.nameTagsHidden = hidden
    object.visible = !hidden
    if (hidden) return
    object.getWorldPosition(world)
    const distance = Math.max(1, camera.position.distanceTo(world))
    const fov = THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov || 44)
    const zoom = (camera as THREE.PerspectiveCamera).zoom || 1
    // Keep the plate readable on desktop and phone screens without growing with distance.
    const screenHeight = size.height < 520 || size.width < 760 ? 19 : 27
    const height = Math.max(0.18, screenHeight * 2 * Math.tan(fov / 2) * distance / (Math.max(1, size.height) * zoom))
    object.position.y = headTop + height / 2 + 0.05
    object.scale.set(height * label.aspect, height, 1)
  })

  return <sprite ref={sprite} position={[0, headTop + 0.3, 0]} material={label.material} renderOrder={12} frustumCulled={false} />
}
