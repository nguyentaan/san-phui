import { useEffect, useState } from 'react'
import { percentile } from '../../shared/utils/math'

/** Frame times for phones without developer tools. Shown only with `?fps` in the address. */
export function FrameMeter() {
  const [text, setText] = useState('')
  useEffect(() => {
    let frame = 0, last = 0, shown = 0
    const gaps: number[] = []
    const measure = (now: number) => {
      frame = requestAnimationFrame(measure)
      if (last) gaps.push(now - last)
      last = now
      if (gaps.length > 300) gaps.shift()
      if (now - shown < 1000 || !gaps.length) return
      shown = now
      setText(`Trung vị ${percentile(gaps, 0.5).toFixed(1)} ms · 95% ${percentile(gaps, 0.95).toFixed(1)} ms · ${innerWidth}×${innerHeight} · DPR ${devicePixelRatio}`)
    }
    // Time spent hidden is not a slow frame.
    const skip = () => { last = 0 }
    document.addEventListener('visibilitychange', skip)
    frame = requestAnimationFrame(measure)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', skip)
    }
  }, [])
  return <div className="pointer-events-none absolute bottom-0.5 left-1 rounded bg-ink/90 px-1.5 text-[10px] tabular-nums text-paper">{text}</div>
}
