import { CELLS, SIZE, type CutName } from './cutouts'
import { cellPlane, CUT } from './paint'

/** A painted cut-out card facing the camera, which only ever looks towards -z. */
export function Card({
  cell,
  position,
  width,
  height,
  rotation = [0, 0, 0],
  flip = false,
  shadow = false,
}: {
  cell: CutName
  position: [number, number, number]
  width: number
  height: number
  rotation?: [number, number, number]
  flip?: boolean
  shadow?: boolean
}) {
  return <mesh geometry={cellPlane(CELLS[cell], SIZE)} material={CUT} position={position} rotation={rotation} scale={[flip ? -width : width, height, 1]} castShadow={shadow} />
}
