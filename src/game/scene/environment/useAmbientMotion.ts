import { useEffect, useRef } from 'react'

/** Read the OS setting once, and keep it live without triggering React or per-frame DOM reads. */
export function useAmbientMotion() {
  const reduced=useRef(false)
  useEffect(()=>{
    const media=window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync=()=>{reduced.current=media.matches}
    sync()
    media.addEventListener('change',sync)
    return ()=>media.removeEventListener('change',sync)
  },[])
  return reduced
}
