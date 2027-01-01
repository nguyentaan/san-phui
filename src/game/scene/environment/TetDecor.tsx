import { useEffect, useMemo } from 'react'
import { toon } from '../toon'
import { createTetGeometry } from './tetGeometry'

export function TetDecor({ fenceHalfL, fenceHalfW, street = false }: { fenceHalfL: number; fenceHalfW: number; street?: boolean }) {
  const geometry = useMemo(() => createTetGeometry(fenceHalfL, fenceHalfW, street),[fenceHalfL,fenceHalfW,street])
  const material = useMemo(() => toon({vertexColors:true}), [])
  useEffect(() => () => geometry.dispose(),[geometry])
  useEffect(() => () => material.dispose(),[material])
  return <mesh name="tet-dinh-mui-decor" geometry={geometry} material={material} />
}
