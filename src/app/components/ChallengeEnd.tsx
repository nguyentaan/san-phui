import { useState } from 'react'
import { useStore } from 'zustand'
import { inputManager } from '../../game/controls/InputManager'
import { match, setMode } from '../../game/systems/Match'
import { challengeUrl, readRival, shareText } from './challengeLink'
import { endText } from './challengeText'
import { FOCUS, isTouch } from './touch'

const BUTTON = `pointer-events-auto h-14 cursor-pointer rounded-xl font-bold ${FOCUS}`

/** End card of the challenge, for keyboard and touch. */
export function ChallengeEnd() {
  const { challenge, goals } = useStore(match)
  const [shared, setShared] = useState<'copied' | 'link' | null>(null)
  if (!challenge) return null
  const { title, score, detail, note } = endText(challenge, goals, readRival(location.search))
  const url = challengeUrl(location.origin + location.pathname, challenge.points)
  const text = shareText(challenge.points)
  const share = async () => {
    try {
      if (navigator.share) return await navigator.share({ text, url })
    } catch (error) {
      // The player closed the share sheet.
      if (error instanceof DOMException && error.name === 'AbortError') return
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`)
      setShared('copied')
    } catch {
      setShared('link')
    }
  }
  return (
    <div aria-live="polite" className="absolute left-1/2 top-1/2 w-[300px] -translate-1/2 rounded-2xl bg-charcoal p-6 text-center text-sm font-semibold shadow-lg wide:w-[340px]">
      <p className="font-extrabold text-warm-yellow">{title}</p>
      <p className="mt-1 text-4xl font-extrabold">{score}</p>
      <p className="mt-2">{detail}</p>
      <p>{note}</p>
      <div className="mt-4 grid gap-2 wide:grid-cols-2">
        <button type="button" autoFocus={isTouch} onClick={() => inputManager.press('KeyR')}
          className={`${BUTTON} bg-warm-yellow text-charcoal`}>Thử lại{!isTouch && ' (R)'}</button>
        <button type="button" onClick={share} className={`${BUTTON} bg-white/15`}>THÁCH BẠN BÈ</button>
        {isTouch && <button type="button" onClick={() => setMode(3)}
          className={`pointer-events-auto col-span-full h-12 rounded-xl font-bold text-warm-yellow underline underline-offset-4 ${FOCUS}`}>Đá trận 3v3</button>}
      </div>
      {shared === 'copied' && <p className="mt-3 text-xs">Đã chép. Dán vào tin nhắn cho bạn bè nhé!</p>}
      {shared === 'link' && <label className="mt-3 block text-xs">Chép đường dẫn này gửi bạn bè:
        <input readOnly value={url} onFocus={event => event.currentTarget.select()}
          // The touch screen blocks long-press menus, but here that menu is how you copy.
          onContextMenu={event => event.stopPropagation()}
          className="pointer-events-auto mt-1 h-12 w-full touch-auto select-text rounded-lg bg-night px-3 text-base [-webkit-touch-callout:default]" />
      </label>}
    </div>
  )
}
