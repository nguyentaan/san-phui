import { createContext, useContext } from 'react'
import { inputManager } from '../../game/controls/InputManager'
import { match, setMode, startChallenge, startCup, togglePause } from '../../game/systems/Match'

/** UI-only actions shared by the lobby, the pause menus and the dev inspection overlay. */
export interface MatchSessionValue {
  /** Dev inspection is available (opened by `?dev=1` or turned on from the pause menu). */
  devMode: boolean
  /** Whether the dev inspection overlay is currently open. */
  devOpen: boolean
  toggleDev: () => void
  setDevOpen: (open: boolean) => void
  /** Whether new matches show the comic match intro (persisted; on by default). */
  introEnabled: boolean
  toggleIntro: () => void
  /** Start a fresh match in the current mode, unpause and clear held input. */
  restartCurrent: () => void
  /** Stop the running match, reset it to a fresh state and show the street lobby again. */
  returnToLobby: () => void
}

const noop = () => {}
export const NO_SESSION: MatchSessionValue = {
  devMode: false, devOpen: false, toggleDev: noop, setDevOpen: noop,
  introEnabled: true, toggleIntro: noop,
  restartCurrent: noop, returnToLobby: noop,
}

export const SessionContext = createContext<MatchSessionValue>(NO_SESSION)

export function useMatchSession(): MatchSessionValue {
  return useContext(SessionContext)
}

const INTRO_KEY = 'san-phui-match-intro'

/**
 * Whether new matches should show the match intro. `?intro=0` / `?intro=1` override the stored choice;
 * otherwise it is stored in localStorage (safe when storage is blocked) and defaults to on.
 */
export function readIntroEnabled(): boolean {
  try {
    const query = new URLSearchParams(location.search).get('intro')
    if (query === '0' || query === 'false') return false
    if (query === '1' || query === 'true') return true
    return localStorage.getItem(INTRO_KEY) !== '0'
  } catch {
    return true
  }
}

export function writeIntroEnabled(enabled: boolean) {
  try {
    localStorage.setItem(INTRO_KEY, enabled ? '1' : '0')
  } catch {
    // Storage can be blocked; the choice then lasts until reload.
  }
}

/** Clear held keys, stick, queued presses and any pending charge. */
export function clearGameInput() {
  inputManager.clearHeld()
  inputManager.setAim(0)
}

/**
 * Start a fresh match in the current mode through the public Match commands:
 * - 5 cú sút: `startChallenge()` restarts from shot 1 and keeps the saved best score.
 * - Giải khu phố: `startCup()` restarts the saved cup round from 0–0.
 * - Tập sút / 1v1 / 2v2–5v5: `setMode()` starts a same-size match after a temporary mode switch
 *   (the public command ignores a same-size call), keeping the chosen difficulty.
 * The start commands reset score, clock and the pause flag; held input is cleared before and after.
 */
export function restartCurrentMode() {
  clearGameInput()
  const { challenge, cup, size } = match.getState()
  if (challenge) startChallenge()
  else if (cup) startCup()
  else {
    const alternate = size === 0 ? 1 : 0
    setMode(alternate)
    setMode(size)
  }
  // Defensive: the start commands already clear paused, but a paused match must never survive a restart.
  if (match.getState().paused) togglePause()
  clearGameInput()
}
