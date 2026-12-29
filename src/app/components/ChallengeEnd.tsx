import { useState } from 'react'
import { useStore } from 'zustand'
import { inputManager } from '../../game/controls/InputManager'
import { match, setMode } from '../../game/systems/Match'
import { challengeUrl, readRival, shareText } from './challengeLink'
import { endText } from './challengeText'
import { FOCUS, isTouch } from './touch'

const BUTTON = `btn pointer-events-auto h-14 text-base ${FOCUS}`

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
  // A short keyboard window puts the result and the buttons side by side.
  return (<div className={isTouch ? 'contents' : 'end-stage'}>
    <div aria-live="polite" className={`panel sheet py-4 pr-5 pl-7 text-center text-sm font-semibold w-[300px] wide:w-[340px] ${isTouch ?
      'absolute! left-1/2 top-1/2 -translate-1/2' : 'low:grid low:w-[600px] low:max-w-[95vw] low:grid-cols-[3fr_2fr] low:items-center low:gap-x-5'}`}>
      <div>
      <p className="pop"><span className="strip px-5! font-comic text-lg font-black text-balance text-paper!">{title}</span></p>
      <p className="my-1 font-comic text-4xl/12 font-black"><span className="circled text-team-red">{score}</span></p>
      <p>{detail}</p>
      <p>{note}</p>
      </div>
      <div>
      <div className={`mt-4 grid gap-2 wide:grid-cols-2 ${isTouch ? '' : 'low:mt-0 low:grid-cols-1'}`}>
        <button type="button" autoFocus={isTouch} onClick={() => inputManager.press('KeyR')}
          className={`${BUTTON} btn-main`}>Thử lại{!isTouch && ' (R)'}</button>
        <button type="button" onClick={share} className={BUTTON}>THÁCH BẠN BÈ</button>
        {isTouch && <button type="button" onClick={() => setMode(3)}
          className={`pointer-events-auto col-span-full h-12 rounded-xl font-comic font-black text-team-blue underline underline-offset-4 ${FOCUS}`}>Đá trận 3v3</button>}
      </div>
      {shared === 'copied' && <p className="mt-3 text-xs">Đã chép. Dán vào tin nhắn cho bạn bè nhé!</p>}
      {shared === 'link' && <label className="mt-3 block text-xs">Chép đường dẫn này gửi bạn bè:
        <input readOnly value={url} onFocus={event => event.currentTarget.select()}
          // The touch screen blocks long-press menus, but here that menu is how you copy.
          onContextMenu={event => event.stopPropagation()}
          className="pointer-events-auto mt-1 h-12 w-full touch-auto select-text rounded-lg border-2 border-ink bg-white px-3 text-base [-webkit-touch-callout:default]" />
      </label>}
      </div>
    </div>
  </div>)
}
