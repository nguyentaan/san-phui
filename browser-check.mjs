// Real-browser smoke test for SÂN PHỦI using the Chrome DevTools Protocol (no extra dependencies).
// Usage: node browser-check.mjs [--url http://127.0.0.1:5173/] [--out <screenshot dir>] [--no-serve]
// Exits 0 only when the page renders in WebGL, a shot reaches the keeper, mode switching and pause work,
// and no uncaught page errors were logged. Screenshots and summary.json are written to the output folder.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const option = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const url = option('--url', process.env.SAN_PHUI_URL || 'http://127.0.0.1:5173/')
const outDir = resolve(option('--out', join(tmpdir(), 'san-phui-browser')))
const autoServe = !args.includes('--no-serve')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean)
const chromePath = chromeCandidates.find(path => existsSync(path))
if (!chromePath) {
  console.error('browser-check: Chrome or Edge was not found. Set CHROME_PATH.')
  process.exit(2)
}

mkdirSync(outDir, { recursive: true })
const summary = { url, chrome: chromePath, screenshots: [], keeper: {}, modes: {}, errors: [], checks: {} }
let serverProcess, chromeProcess, socket
const profile = mkdtempSync(join(tmpdir(), 'san-phui-browser-profile-'))

async function reachable() {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1500) })
    return response.ok
  } catch {
    return false
  }
}

async function serveIfNeeded() {
  if (await reachable()) return
  if (!autoServe) throw new Error(`No dev server at ${url}`)
  serverProcess = spawn('npm', ['run', 'dev', '--', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], {
    cwd: root, shell: true, stdio: 'ignore',
  })
  for (let i = 0; i < 80; i++) {
    await sleep(250)
    if (await reachable()) return
  }
  throw new Error('Vite dev server did not start in time')
}

async function freePort(start) {
  for (let port = start; port < start + 40; port++) {
    try {
      await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(200) })
    } catch {
      return port
    }
  }
  return start + 41
}

async function startChrome() {
  const port = await freePort(9333)
  chromeProcess = spawn(chromePath, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--window-size=1280,800', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--hide-scrollbars', 'about:blank',
  ], { stdio: 'ignore' })
  for (let i = 0; i < 80; i++) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(500) })
      if (response.ok) return (await response.json()).find(target => target.type === 'page')
    } catch { /* still starting */ }
    await sleep(150)
  }
  throw new Error('Chrome DevTools endpoint did not start')
}

let nextId = 1
const pending = new Map()
const listeners = new Map()
function send(method, params = {}) {
  return new Promise((resolvePromise, reject) => {
    const id = nextId++
    pending.set(id, { resolve: resolvePromise, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
}
function on(method, listener) {
  if (!listeners.has(method)) listeners.set(method, [])
  listeners.get(method).push(listener)
}

async function main() {
  await serveIfNeeded()
  const target = await startChrome()
  socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolvePromise, reject) => { socket.onopen = resolvePromise; socket.onerror = reject })
  socket.onmessage = event => {
    const message = JSON.parse(event.data)
    if (message.id) {
      const entry = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) entry?.reject(new Error(JSON.stringify(message.error)))
      else entry?.resolve(message.result)
    } else if (message.method) {
      for (const listener of listeners.get(message.method) ?? []) listener(message.params)
    }
  }
  on('Runtime.exceptionThrown', event => summary.errors.push(event.exceptionDetails?.exception?.description || event.exceptionDetails?.text || 'exception'))
  on('Runtime.consoleAPICalled', event => {
    if (event.type === 'error') summary.errors.push(event.args.map(arg => arg.value ?? arg.description ?? '').join(' '))
  })
  on('Log.entryAdded', event => { if (event.entry?.level === 'error') summary.errors.push(event.entry.text) })
  // Changing mode after the clock has started asks window.confirm(); accept it.
  on('Page.javascriptDialogOpening', () => { void send('Page.handleJavaScriptDialog', { accept: true }) })
  await send('Runtime.enable')
  await send('Page.enable')
  await send('Log.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
  const evaluate = async (expression, awaitPromise = true) => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true })
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text || 'evaluation failed')
    }
    return result.result?.value
  }
  const shot = async name => {
    const result = await send('Page.captureScreenshot', { format: 'png' })
    const file = join(outDir, name)
    writeFileSync(file, Buffer.from(result.data, 'base64'))
    summary.screenshots.push(file)
  }
  const key = (type, code, keyName) => evaluate(`window.dispatchEvent(new KeyboardEvent('${type}', { code: '${code}', key: '${keyName}', bubbles: true }))`)
  const waitFor = async (check, timeout = 6000) => {
    const end = Date.now() + timeout
    while (Date.now() < end) {
      if (await check()) return true
      await sleep(100)
    }
    return false
  }
  const skipIntro = async () => {
    await evaluate(`(() => {
      const el = document.querySelector('.match-intro')
      if (el) el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      return !!el
    })()`)
    return waitFor(() => evaluate(`!document.querySelector('.match-intro')`), 2500)
  }
  const fitsRect = (rect, viewport) => !!rect && !!viewport && rect[0] >= -2 && rect[1] >= -2 &&
    rect[0] + rect[2] <= viewport[0] + 2 && rect[1] + rect[3] <= viewport[1] + 2
  // Poll inside the page so detection and optional animation freezing happen in one task on slow renderers.
  const waitIntro = ({ label = '', timeout = 4000, pause = false } = {}) => evaluate(`new Promise(resolve => {
    const started = performance.now()
    const label = ${JSON.stringify(label)}
    const look = () => {
      const el = document.querySelector('.match-intro')
      if (el && (!label || el.textContent.includes(label))) {
        let pausedAnimations = 0
        if (${pause ? 'true' : 'false'}) {
          const animations = document.getAnimations()
          for (const animation of animations) {
            animation.pause()
            const end = animation.effect?.getComputedTiming?.().endTime ?? 420
            animation.currentTime = Math.min(420, end * 0.35)
          }
          pausedAnimations = animations.length
        }
        const card = el.querySelector('.match-intro-card')
        const wipe = el.querySelector('.match-intro-wipe')
        const rect = card?.getBoundingClientRect()
        const cardStyle = card ? getComputedStyle(card) : null
        const rootStyle = getComputedStyle(el)
        return resolve({
          role: el.getAttribute('role'), text: el.textContent, serial: el.dataset.serial, reduced: el.dataset.reduced,
          animationName: rootStyle.animationName, animationDuration: rootStyle.animationDuration, pausedAnimations,
          cardOpacity: cardStyle?.opacity ?? null, cardAnimationName: cardStyle?.animationName ?? null,
          wipeDisplay: wipe ? getComputedStyle(wipe).display : null,
          cardRect: rect ? [rect.x, rect.y, rect.width, rect.height] : null, viewport: [innerWidth, innerHeight],
        })
      }
      if (performance.now() - started > ${timeout}) return resolve(null)
      setTimeout(look, 16)
    }
    look()
  })`)
  const keeper = () => evaluate(`(() => {
    const runtime = window.__sanPhuiRuntime, blue = runtime?.awayMotion
    return blue ? { state: blue.state, events: blue.events, attempts: blue.attempts, delay: blue.delay,
      reaction: blue.reaction, lastSave: blue.lastSaveAction, z: blue.z, advance: blue.advance, time: blue.saveElapsed } : null
  })()`)

  await send('Page.navigate', { url })
  let ready = false
  for (let i = 0; i < 120; i++) {
    await sleep(250)
    ready = await evaluate(`!!document.querySelector('canvas') && !!window.__sanPhuiRuntime && !document.getElementById('loading')`)
    if (ready) break
  }
  summary.checks.rendered = ready
  summary.page = await evaluate(`(() => {
    const canvas = document.querySelector('canvas')
    const gl = canvas && (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    return { title: document.title, canvas: canvas ? [canvas.width, canvas.height] : null,
      webgl: !!gl, contextLost: gl ? gl.isContextLost() : null, keys: Object.keys(window.__sanPhuiRuntime || {}).length }
  })()`)
  // R2: a new-play match intro appears after the first drawn frame. Freeze its CSS animations so the
  // capture is deterministic on slow SwiftShader, and verify the card is actually painted and fits.
  summary.intro = {}
  summary.intro.initial = await waitIntro({ timeout: 6000, pause: true })
  await shot('00-match-intro.png')
  summary.intro.initialSkipped = await skipIntro()
  await shot('01-initial.png')

  // F3: HUD controlled card and on-pitch nameplates are present at kickoff.
  await waitFor(() => evaluate(`(window.__sanPhuiRuntime?.nameTags ?? 0) >= 10`), 4000)
  summary.hud = await evaluate(`(() => {
    const text = document.body.innerText
    const runtime = window.__sanPhuiRuntime
    return { controlled: text.includes('#10 · TUẤN'), keeper: text.includes('#1 · BẢO'), nameTags: runtime?.nameTags ?? 0 }
  })()`)
  summary.checks.hudName = !!summary.hud?.controlled
  summary.checks.nameplates = (summary.hud?.nameTags ?? 0) >= 10
  await shot('06-nameplates.png')
  // Phone landscape viewport: the same nameplate sprites scale for the smaller screen.
  await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false })
  await sleep(450)
  summary.phone = await evaluate(`({ nameTags: window.__sanPhuiRuntime?.nameTags ?? 0, size: [window.innerWidth, window.innerHeight] })`)
  summary.checks.phoneNameplates = (summary.phone?.nameTags ?? 0) >= 10 && summary.phone?.size?.[0] === 844
  await shot('06-nameplates-phone.png')
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
  await sleep(300)

  // Dev-only module bridge: import the same Match module the app loaded so we can stage a keeper hold.
  summary.devBridge = await evaluate(`(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).find(name => name.includes('/systems/Match.ts'))
    if (!url) return null
    window.__sanPhuiCheckMatch = await import(url)
    return url
  })()`)

  // Switch to 1v1 through the real UI while the mode buttons are visible, then return for 5v5.
  const click = label => evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find(b => b.textContent.includes(${JSON.stringify(label)}))
    button?.click()
    return !!button
  })()`)
  summary.modes.oneVsOneClicked = await click('1v1')
  // Do not pause this one: its CSS lifetime must auto-dismiss on its own after the mode change.
  summary.intro.oneVsOne = await waitIntro({ label: '1v1', timeout: 3500 })
  const dismissStart = Date.now()
  summary.intro.oneVsOneAutoDismissed = await waitFor(() => evaluate(`!document.querySelector('.match-intro')`), 5000)
  summary.intro.oneVsOneDismissMs = Date.now() - dismissStart
  await waitFor(() => evaluate(`!window.__sanPhuiRuntime.homeMotion && !window.__sanPhuiRuntime.awayMotion`), 5000)
  summary.modes.oneVsOne = await evaluate(`(() => {
    const pressed = [...document.querySelectorAll('button')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent.trim())
    const runtime = window.__sanPhuiRuntime
    return { pressed, keepers: [!!runtime?.homeMotion, !!runtime?.awayMotion] }
  })()`)
  await shot('03-1v1.png')
  summary.modes.fiveVsFiveClicked = await click('5v5')
  // Pause the 5v5 intro, verify the phone-landscape card fits, then skip it with a key press.
  summary.intro.fiveVsFive = await waitIntro({ label: '5v5', timeout: 3500, pause: true })
  await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false })
  await sleep(80)
  summary.intro.fiveVsFivePhone = await evaluate(`(() => {
    const el = document.querySelector('.match-intro')
    const card = el?.querySelector('.match-intro-card')
    const rect = card?.getBoundingClientRect()
    return el ? { animationName: getComputedStyle(el).animationName, cardOpacity: card ? getComputedStyle(card).opacity : null,
      cardRect: rect ? [rect.x, rect.y, rect.width, rect.height] : null, viewport: [innerWidth, innerHeight] } : null
  })()`)
  await shot('04-intro-phone.png')
  await key('keydown', 'Enter', 'Enter')
  summary.intro.keySkipped = await waitFor(() => evaluate(`!document.querySelector('.match-intro')`), 2500)
  await key('keyup', 'Enter', 'Enter')
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
  await waitFor(() => evaluate(`!!window.__sanPhuiRuntime.homeMotion && !!window.__sanPhuiRuntime.awayMotion`), 5000)
  summary.modes.fiveVsFive = await evaluate(`(() => {
    const pressed = [...document.querySelectorAll('button')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent.trim())
    const runtime = window.__sanPhuiRuntime
    return { pressed, keepers: [!!runtime?.homeMotion, !!runtime?.awayMotion] }
  })()`)
  await shot('04-5v5-again.png')
  summary.checks.modeSwitch = summary.modes.oneVsOne.keepers.every(value => !value) && summary.modes.fiveVsFive.keepers.some(Boolean)

  // A charged normal shot from the kickoff should make the blue keeper react and commit.
  await sleep(350)
  const before = await keeper()
  summary.keeper.before = before
  await key('keydown', 'KeyD', 'd')
  await sleep(450)
  await key('keyup', 'KeyD', 'd')
  const states = []
  let captured = 0
  for (let i = 0; i < 45; i++) {
    await sleep(30)
    const now = await keeper()
    if (!now) break
    if (!states.length || states[states.length - 1].state !== now.state) states.push({ state: now.state, delay: now.delay, attempts: now.attempts, events: now.events })
    const committed = now.state !== 'READY' && now.state !== 'TRACKING' && now.state !== 'POSITIONING' && now.state !== 'HOLDING_BALL'
    if (committed && captured < 2) {
      await shot(`02-keeper-${captured++}.png`)
      continue
    }
    if (captured >= 2 && states.some(entry => !['READY', 'TRACKING', 'POSITIONING', 'HOLDING_BALL'].includes(entry.state))) break
  }
  summary.keeper.after = await keeper()
  summary.keeper.states = states
  summary.checks.shotReacted = states.some(entry => !['READY', 'TRACKING', 'POSITIONING', 'HOLDING_BALL'].includes(entry.state))
  summary.checks.keeperCommitted = states.some(entry => ['PREPARE_SAVE', 'STANDING_CATCH', 'JUMP_CATCH', 'SPREAD_BLOCK', 'PARRY',
    'DIVING_LOW_LEFT', 'DIVING_LOW_RIGHT', 'DIVING_HIGH_LEFT', 'DIVING_HIGH_RIGHT'].includes(entry.state))

  // F2: stage a red keeper hold, move the keeper with ArrowRight, keep the ball in hand, then release with S.
  if (summary.devBridge) {
    const readHold = () => evaluate(`(() => {
      const runtime = window.__sanPhuiRuntime, motion = runtime.homeMotion
      const ball = runtime.ballPosition, hands = runtime.homeHands
      return motion ? { state: motion.state, advance: motion.advance, z: motion.z,
        ball: [ball.x, ball.y, ball.z], keeperX: runtime.homeKeeperPosition.x, keeperZ: runtime.homeKeeperPosition.z,
        handDistance: Math.hypot(ball.x - hands.x, ball.y - hands.y, ball.z - hands.z) } : null
    })()`)
    await evaluate(`(() => { const M = window.__sanPhuiCheckMatch; M.resetPlay(); M.resumePlay(); M.beginRestart({ kind: 'keeper', team: 1, x: -12, z: 0 }) })()`)
    await waitFor(async () => (await readHold())?.state === 'HOLDING_BALL', 4000)
    const keeperHud = await waitFor(() => evaluate(`document.body.innerText.includes('#1 · BẢO')`), 2500)
    await shot('06-keeper-hold-name.png')
    const holdBefore = await readHold()
    await key('keydown', 'ArrowRight', 'ArrowRight')
    await waitFor(async () => {
      const current = await readHold()
      return !!current && !!holdBefore && Math.abs(current.advance - holdBefore.advance) > 1
    }, 3000)
    await key('keyup', 'ArrowRight', 'ArrowRight')
    await sleep(120)
    const holdAfter = await readHold()
    await key('keydown', 'KeyS', 's')
    await sleep(350)
    await key('keyup', 'KeyS', 's')
    const releasedOk = await waitFor(() => evaluate(`window.__sanPhuiCheckMatch.match.getState().phase.kind === 'playing'`), 8000)
    const released = await evaluate(`(() => { const M = window.__sanPhuiCheckMatch; return { phase: M.match.getState().phase.kind,
      keeper: window.__sanPhuiRuntime.homeMotion?.state } })()`)
    summary.keeperHold = { before: holdBefore, after: holdAfter, released, releasedOk, keeperHud }
    summary.checks.keeperHoldMoved = !!holdAfter && !!holdBefore && Math.abs(holdAfter.advance - holdBefore.advance) > 0.5
    summary.checks.keeperHoldBallInHand = !!holdAfter && holdAfter.handDistance <= 0.15
    summary.checks.keeperHoldReleased = released.phase === 'playing'
    summary.checks.keeperHudName = !!keeperHud
  }

  // Pause / resume through the real keyboard path.
  await sleep(200)
  await key('keydown', 'Escape', 'Escape')
  await key('keyup', 'Escape', 'Escape')
  summary.checks.pauseShown = await waitFor(() => evaluate(`!!document.querySelector('[role="dialog"]')`), 4000)
  await shot('05-paused.png')
  await key('keydown', 'Escape', 'Escape')
  await key('keyup', 'Escape', 'Escape')
  summary.checks.pauseResumed = await waitFor(() => evaluate(`!document.querySelector('[role="dialog"]')`), 4000)

  // F4: a real-physics match goal drives the impact/hero cinematic, the rendered ball sits in the net,
  // standard HUD/nameplates hide, pause freezes everything, reduced motion is respected live and state is restored.
  if (summary.devBridge) {
    // Reduced-motion intro on a phone-landscape viewport: calm static card, no wipe panels, still fits.
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
    await waitFor(() => evaluate(`window.matchMedia('(prefers-reduced-motion: reduce)').matches === true`), 2500)
    await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false })
    await sleep(150)
    // Clean 5v5 scene so the human #10 is on the pitch and the ball body handle exists.
    await evaluate(`(async () => {
      const M = window.__sanPhuiCheckMatch
      M.setMode(4)
      await new Promise(resolve => setTimeout(resolve, 140))
      M.setMode(5)
    })()`)
    summary.intro.reduced = await waitIntro({ label: '5v5', timeout: 5000, pause: true })
    if (summary.intro.reduced) await shot('07-intro-reduced-phone.png')
    summary.intro.reducedSkipped = await skipIntro()
    await send('Emulation.setEmulatedMedia', { media: '', features: [] })
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
    summary.intro.mediaRestored = await waitFor(() => evaluate(`window.matchMedia('(prefers-reduced-motion: reduce)').matches === false`), 2500)
    await waitFor(() => evaluate(`(window.__sanPhuiRuntime?.nameTags ?? 0) >= 10 && !!window.__sanPhuiRuntime?.homeMotion && !!window.__sanPhuiBallBody`), 6000)
    await sleep(350)

    const nextFrames = () => evaluate(`new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))`)
    const hideDialog = () => evaluate(`(() => { const d = document.querySelector('[role="dialog"]'); if (d) d.style.display = 'none' })()`)
    const fits = (rect, viewport) => !!rect && !!viewport && rect[0] >= -2 && rect[1] >= -2 && rect[0] + rect[2] <= viewport[0] + 2 && rect[1] + rect[3] <= viewport[1] + 2
    const cleanScore = value => (value ?? '').replace(/\s/g, '')
    const readMoment = () => evaluate(`(() => {
      const el = document.querySelector('.goal-moment')
      if (!el) return null
      const q = selector => el.querySelector(selector)
      const cs = selector => q(selector) ? getComputedStyle(q(selector)) : null
      const rect = selector => { const node = q(selector); if (!node) return null; const r = node.getBoundingClientRect(); return [r.x, r.y, r.width, r.height] }
      const runtime = window.__sanPhuiRuntime
      const rootStyle = getComputedStyle(el)
      return {
        side: el.dataset.side, phase: el.dataset.phase, paused: el.dataset.paused, reduced: el.dataset.reduced,
        role: el.getAttribute('role'), aria: el.getAttribute('aria-label'), text: el.textContent,
        title: q('.goal-title')?.textContent ?? null, number: q('.goal-number')?.textContent ?? null,
        player: q('.goal-identity strong')?.textContent ?? null, roleLine: q('.goal-identity span')?.textContent ?? null,
        score: q('.goal-score')?.textContent ?? null,
        impactOpacity: cs('.goal-impact')?.opacity ?? null, heroOpacity: cs('.goal-hero')?.opacity ?? null,
        impactDisplay: cs('.goal-impact')?.display ?? null,
        linesPlayState: cs('.goal-impact-lines')?.animationPlayState ?? null,
        halftoneAnim: cs('.goal-halftone')?.animationName ?? null,
        ballAnim: cs('.goal-ball')?.animationName ?? null,
        shakeX: rootStyle.getPropertyValue('--shake-x').trim(),
        burst: [rootStyle.getPropertyValue('--burst-x').trim(), rootStyle.getPropertyValue('--burst-y').trim()],
        titleRect: rect('.goal-ribbon'), cardRect: rect('.goal-card'), viewport: [innerWidth, innerHeight],
        hudButtonsVisible: [...document.querySelectorAll('button')].some(b => {
          const r = b.getBoundingClientRect()
          return r.width > 0 && r.height > 0 && /Tạm dừng|Âm thanh/.test(b.textContent)
        }),
        chromeTextVisible: /Tạm dừng|Góc sút|↑↓←→ Di chuyển/.test(document.body.innerText),
        nameTagsHidden: runtime?.nameTagsHidden === true,
      }
    })()`)
    const readBall = () => evaluate(`(() => {
      const M = window.__sanPhuiCheckMatch, g = window.__sanPhuiRuntime, body = window.__sanPhuiBallBody
      const st = M.match.getState(), bt = body ? body.translation() : null
      return {
        hasBody: !!body, ball: bt ? [bt.x, bt.y, bt.z] : null,
        runtimeBall: [g.ballPosition.x, g.ballPosition.y, g.ballPosition.z],
        netImpact: { ...g.netImpact }, focus: [g.goalFocusX, g.goalFocusY],
        nameTagsHidden: g.nameTagsHidden === true,
        phase: st.phase.kind, result: st.phase.kind === 'result' ? st.phase.result : null,
        elapsed: M.celebrationElapsed(), duration: M.celebrationDuration(),
        goals: st.goals, away: st.away, scorer: st.scorer,
      }
    })()`)
    // Place the real Rapier ball at a close-range corner and let real physics/BallStep/judgeBall score it.
    const stageRealGoal = async (side = 1, minElapsed = 0.2) => {
      const staged = await evaluate(`(() => {
        const M = window.__sanPhuiCheckMatch, g = window.__sanPhuiRuntime, body = window.__sanPhuiBallBody
        if (!body) return { ok: false, reason: 'no ball body' }
        if (M.match.getState().paused) M.togglePause()
        if (M.match.getState().phase.kind === 'result' || M.match.getState().phase.kind === 'fullTime') M.resetPlay()
        if (M.match.getState().phase.kind === 'restart') M.resumePlay()
        if (M.match.getState().phase.kind !== 'playing') return { ok: false, reason: M.match.getState().phase.kind }
        const side = ${side}
        body.setEnabled(true)
        body.setTranslation({ x: side * 13.25, y: 0.9, z: side * 1.45 }, true)
        body.setLinvel({ x: side * 5, y: 0.45, z: side * 0.4 }, true)
        body.setAngvel({ x: 0, y: 0, z: 0 }, true)
        g.netImpact.speed = 0; g.netImpact.y = 0; g.netImpact.z = 0; g.netImpact.delay = 0
        return { ok: true, phase: M.match.getState().phase.kind }
      })()`)
      if (!staged.ok) return { staged, seen: false }
      const capture = await evaluate(`(async () => {
        const M = window.__sanPhuiCheckMatch, g = window.__sanPhuiRuntime, body = window.__sanPhuiBallBody
        const raf = () => new Promise(resolve => requestAnimationFrame(() => resolve()))
        let seen = false
        for (let i = 0; i < 1500; i++) {
          const phase = M.match.getState().phase
          if (phase.kind === 'result' && (phase.result === 'goal' || phase.result === 'away')) { seen = true; break }
          await raf()
        }
        if (!seen) return { seen: false }
        for (let i = 0; i < 1500; i++) {
          if (M.celebrationElapsed() >= ${minElapsed}) break
          await raf()
        }
        if (!M.match.getState().paused) M.togglePause()
        await raf(); await raf()
        const st = M.match.getState(), bt = body.translation(), bv = body.linvel()
        return { seen: true, paused: st.paused, result: st.phase.kind === 'result' ? st.phase.result : null,
          elapsed: M.celebrationElapsed(), duration: M.celebrationDuration(), scorer: st.scorer,
          goals: st.goals, away: st.away, ball: [bt.x, bt.y, bt.z], ballVel: [bv.x, bv.y, bv.z],
          runtimeBall: [g.ballPosition.x, g.ballPosition.y, g.ballPosition.z],
          netImpact: { ...g.netImpact }, focus: [g.goalFocusX, g.goalFocusY], nameTagsHidden: g.nameTagsHidden === true }
      })()`)
      // The pause dialog appears after pausing; hide it so screenshots show the cinematic, then read the overlay.
      await hideDialog()
      await sleep(70)
      return { staged, ...capture }
    }

    // 1) Impact beat at ~0.3 s driven by a real physics goal (ball rendered in the net).
    const impactCapture = await stageRealGoal(1, 0.2)
    const impactArrived = await waitFor(() => evaluate(`(() => {
      const el = document.querySelector('.goal-moment')
      if (!el) return false
      const impact = el.querySelector('.goal-impact'), hero = el.querySelector('.goal-hero')
      return el.dataset.paused === 'true' && el.dataset.phase === 'impact' &&
        parseFloat(getComputedStyle(impact).opacity) > 0.4 && parseFloat(getComputedStyle(hero).opacity) < 0.1
    })()`), 8000)
    await hideDialog()
    await sleep(80)
    const impact = { elapsed: await evaluate(`window.__sanPhuiCheckMatch.celebrationElapsed()`), state: await readMoment() }
    await sleep(240)
    const impactLater = { elapsed: await evaluate(`window.__sanPhuiCheckMatch.celebrationElapsed()`), state: await readMoment() }
    await shot('08-goal-impact.png')
    const impactFrozen = Math.abs(impactLater.elapsed - impact.elapsed) < 1e-6 &&
      impactLater.state?.phase === impact.state?.phase && impactLater.state?.impactOpacity === impact.state?.impactOpacity &&
      impact.state?.linesPlayState === 'paused'
    // The rendered ball must physically be inside the goal, with real net-impact data (catches missing-ball staging).
    const ball = impactCapture.ball ?? null
    const ballOk = !!(impactCapture.seen && impactCapture.staged?.ok && impactCapture.hasOwnProperty('ball') &&
      ball && ball[0] > 13.7 && ball[0] < 17 && Math.abs(ball[2]) < 2.8 && ball[1] < 2.5 &&
      Math.hypot(impactCapture.runtimeBall[0] - ball[0], impactCapture.runtimeBall[2] - ball[2]) < 0.7 &&
      impactCapture.netImpact.speed > 3 && Math.abs(impactCapture.netImpact.z) < 2.6 && impactCapture.netImpact.y < 2.4 &&
      impactCapture.nameTagsHidden === true)
    const impactFocus = impactCapture.focus ?? [0, 0]
    const burstParsed = (impact.state?.burst ?? []).map(value => parseFloat(value))
    const focusAligned = impactFocus.every(value => value >= 0 && value <= 100) &&
      burstParsed.length === 2 && burstParsed.every(Number.isFinite) &&
      Math.abs(burstParsed[0] - impactFocus[0]) < 0.6 && Math.abs(burstParsed[1] - impactFocus[1]) < 0.6
    const impactOk = impactCapture.seen && impactArrived && impact.state?.side === 'red' && impact.state?.phase === 'impact' &&
      impact.state?.title === 'VÀO!!!' && impact.state?.number === '10' && impact.state?.player === 'TUẤN' &&
      cleanScore(impact.state?.score) === '1–0' && Number(impact.state?.impactOpacity) > 0.4 &&
      impact.state?.role === 'status' && String(impact.state?.aria).includes('#10 TUẤN') && String(impact.state?.aria).includes('1 – 0') &&
      focusAligned && impactFrozen

    // 2) Hero beat at ~1.4 s: clean frame (HUD and nameplates hidden) plus settled scorer card.
    await evaluate(`(() => {
      const M = window.__sanPhuiCheckMatch
      const current = M.celebrationElapsed()
      M.togglePause()
      M.tick(Math.max(0.01, 1.4 - current))
    })()`)
    await nextFrames()
    await evaluate(`window.__sanPhuiCheckMatch.togglePause()`)
    const heroArrived = await waitFor(() => evaluate(`(() => {
      const el = document.querySelector('.goal-moment')
      if (!el) return false
      const impact = el.querySelector('.goal-impact'), hero = el.querySelector('.goal-hero')
      return el.dataset.paused === 'true' && el.dataset.phase === 'hero' &&
        parseFloat(getComputedStyle(hero).opacity) > 0.85 && parseFloat(getComputedStyle(impact).opacity) < 0.05
    })()`), 8000)
    await sleep(80)
    await hideDialog()
    await sleep(50)
    const hero = { elapsed: await evaluate(`window.__sanPhuiCheckMatch.celebrationElapsed()`), state: await readMoment() }
    const heroBall = await readBall()
    await sleep(200)
    const heroLater = await readMoment()
    await shot('08-goal-hero.png')
    const heroFrozen = hero.state?.heroOpacity === heroLater?.heroOpacity && hero.state?.paused === 'true' && heroLater?.linesPlayState === 'paused'
    const heroClean = hero.state && !hero.state.hudButtonsVisible && !hero.state.chromeTextVisible && hero.state.nameTagsHidden === true
    // Phone landscape layout at the hero phase.
    await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false })
    await sleep(380)
    const phoneHero = await readMoment()
    await shot('08-goal-hero-phone.png')
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
    await sleep(200)
    const phoneOk = phoneHero?.phase === 'hero' && fits(phoneHero?.titleRect, phoneHero?.viewport) &&
      fits(phoneHero?.cardRect, phoneHero?.viewport) && cleanScore(phoneHero?.score) === '1–0' &&
      !phoneHero?.hudButtonsVisible && !phoneHero?.chromeTextVisible && phoneHero?.nameTagsHidden === true

    const heroOk = heroArrived && hero.state?.side === 'red' && hero.state?.phase === 'hero' &&
      hero.state?.title === 'VÀO!!!' && hero.state?.number === '10' && hero.state?.player === 'TUẤN' &&
      String(hero.state?.roleLine).includes('Ghi bàn') && String(hero.state?.roleLine).includes('Đội đỏ') &&
      cleanScore(hero.state?.score) === '1–0' && Number(hero.state?.heroOpacity) > 0.85 && Number(hero.state?.impactOpacity) < 0.05 &&
      fits(hero.state?.titleRect, hero.state?.viewport) && fits(hero.state?.cardRect, hero.state?.viewport) && heroClean

    // 3) Own-goal copy check (blue scores from a red #4 touch) while paused at impact.
    await evaluate(`(() => {
      const M = window.__sanPhuiCheckMatch
      if (M.match.getState().paused) M.togglePause()
      M.resetPlay()
      M.score('away', 0, 4)
      M.tick(0.3)
    })()`)
    await nextFrames()
    await evaluate(`(() => { const M = window.__sanPhuiCheckMatch; if (!M.match.getState().paused) M.togglePause() })()`)
    const ownGoalArrived = await waitFor(() => evaluate(`document.querySelector('.goal-moment')?.dataset.side === 'blue' && document.querySelector('.goal-moment')?.dataset.paused === 'true'`), 5000)
    await hideDialog()
    await sleep(90)
    const ownGoalState = await readMoment()
    // Advance the pause to the hero card so the blue/own-goal styling is captured too.
    await evaluate(`(() => {
      const M = window.__sanPhuiCheckMatch
      if (M.match.getState().paused) M.togglePause()
      M.tick(Math.max(0.01, 1.4 - M.celebrationElapsed()))
    })()`)
    await nextFrames()
    await evaluate(`(() => { const M = window.__sanPhuiCheckMatch; if (!M.match.getState().paused) M.togglePause() })()`)
    await hideDialog()
    await waitFor(() => evaluate(`document.querySelector('.goal-moment')?.dataset.phase === 'hero' && document.querySelector('.goal-moment')?.dataset.paused === 'true'`), 5000)
    await sleep(80)
    const ownGoalHero = await readMoment()
    await shot('08-goal-own-goal.png')
    const ownGoalOk = ownGoalArrived && ownGoalState?.side === 'blue' && ownGoalState?.number === '4' && ownGoalState?.player === 'HÙNG' &&
      String(ownGoalState?.roleLine).includes('Phản lưới') && cleanScore(ownGoalState?.score) === '1–1' &&
      String(ownGoalState?.aria).includes('Phản lưới') && String(ownGoalState?.aria).includes('#4 HÙNG') &&
      ownGoalHero?.side === 'blue' && ownGoalHero?.phase === 'hero' && String(ownGoalHero?.roleLine).includes('Phản lưới')

    // 4) Reduced motion: emulate the feature live, stage a real goal, verify calm title/card and broadcast camera.
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
    const reducedActive = await waitFor(() => evaluate(`window.matchMedia('(prefers-reduced-motion: reduce)').matches === true`), 2500)
    await sleep(120)
    const reducedGoal = await stageRealGoal(1, 0.5)
    await waitFor(() => evaluate(`document.querySelector('.goal-moment')?.dataset.reduced === 'true'`), 3000)
    await sleep(70)
    await hideDialog()
    await sleep(50)
    const reducedMoment = await readMoment()
    const reducedBall = await readBall()
    await shot('08-goal-reduced.png')
    const reducedOk = reducedActive && reducedGoal.seen && reducedGoal.paused && reducedMoment?.reduced === 'true' &&
      reducedMoment?.side === 'red' && reducedMoment?.impactDisplay === 'none' &&
      Number(reducedMoment?.heroOpacity) > 0.85 && reducedMoment?.halftoneAnim === 'none' && reducedMoment?.ballAnim === 'none' &&
      Math.abs(parseFloat(reducedMoment?.shakeX || '0')) < 1e-6 &&
      reducedBall?.focus?.[0] === 50 && reducedBall?.focus?.[1] === 42 &&
      reducedMoment?.title === 'VÀO!!!' && reducedMoment?.player === 'TUẤN' && cleanScore(reducedMoment?.score) === '2–1'
    // Clearing the emulated feature must update the live matchMedia listener while the result is still open.
    await send('Emulation.setEmulatedMedia', { media: '', features: [] })
    const reducedCleared = await waitFor(() => evaluate(
      `window.matchMedia('(prefers-reduced-motion: reduce)').matches === false && document.querySelector('.goal-moment')?.dataset.reduced === 'false'`
    ), 3000)

    // 5) Restore a clean unpaused 5v5 state and default media/viewport for the next run.
    await send('Emulation.setEmulatedMedia', { media: '', features: [] })
    await evaluate(`(() => {
      const M = window.__sanPhuiCheckMatch, g = window.__sanPhuiRuntime
      if (M.match.getState().paused) M.togglePause()
      M.resetPlay()
      g.kickoffTeam = 1
      g.resetBall = true
    })()`)
    await nextFrames()
    await evaluate(`(() => { const M = window.__sanPhuiCheckMatch; if (M.match.getState().phase.kind === 'restart') M.resumePlay() })()`)
    await nextFrames()
    await hideDialog()
    await sleep(80)
    const cleaned = await evaluate(`(() => {
      const M = window.__sanPhuiCheckMatch
      const st = M.match.getState()
      return { paused: st.paused, phase: st.phase.kind, goalMoment: !!document.querySelector('.goal-moment'),
        dialog: !!document.querySelector('[role="dialog"]') }
    })()`)

    summary.goalCinematic = {
      staged: impactCapture.staged, result: impactCapture.result, scorer: impactCapture.scorer,
      duration: impactCapture.duration, elapsed: impactCapture.elapsed,
      impactArrived, heroArrived, impactFrozen, heroFrozen,
      impact: { elapsed: impact.elapsed, ball, runtimeBall: impactCapture.runtimeBall, netImpact: impactCapture.netImpact,
        focus: impactCapture.focus, state: impact.state },
      hero: { elapsed: hero.elapsed, state: hero.state, ball: heroBall },
      phoneHero, ownGoal: ownGoalState, ownGoalHero,
      reduced: { activated: reducedActive, goal: reducedGoal, moment: reducedMoment, ball: reducedBall, cleared: reducedCleared },
      cleaned,
    }
    summary.checks.goalCinematicBall = !!ballOk
    summary.checks.goalCinematicImpact = !!impactOk
    summary.checks.goalCinematicHero = !!heroOk
    summary.checks.goalCinematicHud = !!(heroClean && phoneHero?.nameTagsHidden && !phoneHero?.hudButtonsVisible)
    summary.checks.goalCinematicPaused = !!(impactFrozen && heroFrozen)
    summary.checks.goalCinematicPhone = !!phoneOk
    summary.checks.goalCinematicOwnGoal = !!ownGoalOk
    summary.checks.goalCinematicReduced = !!reducedOk
    summary.checks.goalCinematicReducedLive = !!reducedCleared
    summary.checks.goalCinematicCleanup = !!(cleaned.paused === false && cleaned.phase !== 'result' && cleaned.goalMoment === false)
    summary.checks.scorerName = !!(summary.goalCinematic.result === 'goal' && summary.goalCinematic.scorer?.name === 'Tuấn' &&
      summary.goalCinematic.scorer?.ownGoal === false && impactOk && heroOk && ballOk)
  }

  const intro = summary.intro || {}
  const introFits = record => fitsRect(record?.cardRect, record?.viewport)
  summary.checks.matchIntro = !!(
    intro.initial && intro.initial.role === 'status' && String(intro.initial.text).includes('SÂN PHỦI') &&
    intro.initial.pausedAnimations > 0 && Number(intro.initial.cardOpacity) > 0.5 && introFits(intro.initial) &&
    String(intro.initial.animationName).includes('match-intro-lifetime') && intro.initialSkipped &&
    intro.oneVsOne && String(intro.oneVsOne.text).includes('1v1') &&
    String(intro.oneVsOne.animationName).includes('match-intro-lifetime') &&
    intro.oneVsOneAutoDismissed && Number.isFinite(intro.oneVsOneDismissMs) &&
    intro.fiveVsFive && String(intro.fiveVsFive.text).includes('5v5') &&
    intro.fiveVsFivePhone && Number(intro.fiveVsFivePhone.cardOpacity) > 0.5 && introFits(intro.fiveVsFivePhone) &&
    intro.keySkipped && intro.reduced && intro.reduced.reduced === 'true' &&
    String(intro.reduced.animationName).includes('match-intro-reduced') &&
    intro.reduced.wipeDisplay === 'none' && intro.reduced.cardAnimationName === 'none' &&
    Number(intro.reduced.cardOpacity) > 0.5 && introFits(intro.reduced) &&
    intro.reducedSkipped && intro.mediaRestored
  )
  summary.checks.webgl = summary.page.webgl && summary.page.contextLost === false
  summary.checks.noErrors = summary.errors.length === 0
  summary.pass = Object.values(summary.checks).every(Boolean)
  writeFileSync(join(outDir, 'summary.json'), JSON.stringify(summary, null, 2))
  console.log(JSON.stringify({ pass: summary.pass, outDir, checks: summary.checks, keeper: summary.keeper, modes: summary.modes, errors: summary.errors }, null, 2))
  if (!summary.pass) process.exitCode = 1
}

try {
  await main()
} catch (error) {
  summary.errors.push(String(error))
  console.error('browser-check failed:', error)
  process.exitCode = 1
} finally {
  try { socket?.close() } catch { /* already closed */ }
  try { chromeProcess?.kill() } catch { /* already exited */ }
  if (serverProcess && process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(serverProcess.pid), '/T', '/F'], { stdio: 'ignore' })
  } else {
    try { serverProcess?.kill() } catch { /* already exited */ }
  }
  await sleep(250)
  try { rmSync(profile, { recursive: true, force: true }) } catch { /* best effort */ }
}
