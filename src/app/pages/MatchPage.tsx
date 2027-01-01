import { useCallback, useEffect, useMemo, useState } from 'react'
import { attachSound } from '../../game/audio/Sound'
import { inputManager } from '../../game/controls/InputManager'
import { getMapConfig, readMapId, writeMapId } from '../../game/maps/MapRegistry'
import type { TimeOfDay } from '../../shared/types/game'
import { readTimeOfDay, writeTimeOfDay } from '../../shared/utils/timeOfDay'
import { GoalMoment } from '../components/GoalMoment'
import { SpecialCut } from '../components/SpecialCut'
import { MatchIntro } from '../components/MatchIntro'
import { pauseMatch } from '../../game/systems/Match'
import { GameCanvas } from '../components/GameCanvas'
import { FrameMeter } from '../components/FrameMeter'
import { HUD } from '../components/HUD'
import { TouchHUD } from '../components/TouchHUD'
import { isTouch } from '../components/touch'
import { GameLayout } from '../layouts/GameLayout'
import { StreetLobby } from '../components/StreetLobby'
import { DevOverlay } from '../components/DevOverlay'
import {
  SessionContext, clearGameInput, readIntroEnabled, restartCurrentMode, writeIntroEnabled,
  type MatchSessionValue,
} from '../components/matchSession'

const params = new URLSearchParams(location.search)
const showFps = params.has('fps')
/** Query flags: `?skipLobby=1` jumps straight into the match, `?dev=1` opens the inspection overlay. */
const flag = (name: string) => {
  const value = params.get(name)
  return value !== null && value !== '0' && value !== 'false'
}
const skipLobby = flag('skipLobby')
const devByUrl = flag('dev')

export function MatchPage() {
  const [entered, setEntered] = useState(skipLobby)
  const [ready, setReady] = useState(false)
  // Remounting the canvas gives a clean scene (physics, ball, squads, camera) for "Chơi lại" and after the lobby.
  const [runKey, setRunKey] = useState(0)
  // Dev inspection is enabled by `?dev=1` (open by default) or from the pause menu; the pause menu shares this state.
  const [dev, setDev] = useState(() => ({ enabled: devByUrl, open: devByUrl }))
  const [introEnabled, setIntroEnabled] = useState(readIntroEnabled)
  const [timeOfDay, setTimeOfDay] = useState(readTimeOfDay)
  const [mapId, setMapId] = useState(readMapId)
  const mapConfig = getMapConfig(mapId, timeOfDay)
  const chooseMap = useCallback((value: string) => { setMapId(value); writeMapId(value) }, [])
  const chooseTimeOfDay = useCallback((value: TimeOfDay) => {
    setTimeOfDay(value)
    writeTimeOfDay(value)
  }, [])
  const onFirstFrame = useCallback(() => setReady(true), [])

  // Entering the pitch mounts the canvas and attaches gameplay input. Clear anything held during the lobby
  // so the entry key or click cannot leave a stuck move or charge in InputManager.
  const enterGame = useCallback(() => {
    clearGameInput()
    setReady(false)
    setEntered(true)
  }, [])

  // "Chơi lại": fresh match in the current mode through Match commands, then a clean canvas remount.
  const restartCurrent = useCallback(() => {
    clearGameInput()
    setReady(false)
    restartCurrentMode()
    setRunKey(key => key + 1)
  }, [])

  // "Về màn hình chính": unmount the match scene, reset the store to a fresh match in the selected mode,
  // and show the lobby again. The next entry starts from that fresh state (no paused/in-progress carryover).
  const returnToLobby = useCallback(() => {
    clearGameInput()
    setReady(false)
    setEntered(false)
    setRunKey(key => key + 1)
    restartCurrentMode()
  }, [])

  const setDevOpen = useCallback((open: boolean) => {
    setDev(state => state.enabled ? { enabled: true, open } : state)
  }, [])

  const toggleDev = useCallback(() => {
    setDev(state => state.enabled ? { enabled: true, open: !state.open } : { enabled: true, open: true })
  }, [])

  const toggleIntro = useCallback(() => {
    setIntroEnabled(value => {
      const next = !value
      writeIntroEnabled(next)
      return next
    })
  }, [])

  const session = useMemo<MatchSessionValue>(() => ({
    devMode: dev.enabled,
    devOpen: dev.open,
    toggleDev,
    setDevOpen,
    introEnabled,
    toggleIntro,
    restartCurrent,
    returnToLobby,
  }), [dev.enabled, dev.open, toggleDev, setDevOpen, introEnabled, toggleIntro, restartCurrent, returnToLobby])

  // Audio unlocks on the first gesture (including the lobby CTA); it plays no sim events before entry.
  useEffect(() => attachSound(), [])

  // Input listeners only exist once the lobby is gone; gameplay keys do nothing while waiting.
  useEffect(() => {
    if (!entered) return
    return inputManager.attach()
  }, [entered])

  useEffect(() => {
    if (!entered) return
    // Phones may hide the page without a blur.
    const onHide = () => { if (document.hidden) pauseMatch() }
    window.addEventListener('blur', pauseMatch)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('blur', pauseMatch)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [entered])

  return (
    <GameLayout>
      <SessionContext.Provider value={session}>
        {!entered ? <StreetLobby onEnter={enterGame} timeOfDay={timeOfDay} onTimeOfDay={chooseTimeOfDay} mapId={mapId} onMap={chooseMap} /> : <>
          <GameCanvas key={runKey} mapConfig={mapConfig} onFirstFrame={onFirstFrame} />
          {/* Under the HUD, so the splash never runs over the score. */}
          <GoalMoment />
          <SpecialCut />
          {isTouch ? <TouchHUD /> : <HUD mapConfig={mapConfig} />}
          {/* Above the goal cinematic (z-5) and below PauseMenu (z-10); shows on desktop and touch. */}
          <MatchIntro ready={ready} enabled={introEnabled} timeOfDay={timeOfDay} />
          {dev.enabled && <DevOverlay open={dev.open} onOpenChange={setDevOpen} />}
          {showFps && <FrameMeter />}
        </>}
      </SessionContext.Provider>
    </GameLayout>
  )
}
