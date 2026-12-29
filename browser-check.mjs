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
  await shot('01-initial.png')

  const waitFor = async (check, timeout = 6000) => {
    const end = Date.now() + timeout
    while (Date.now() < end) {
      if (await check()) return true
      await sleep(100)
    }
    return false
  }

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
  await waitFor(() => evaluate(`!window.__sanPhuiRuntime.homeMotion && !window.__sanPhuiRuntime.awayMotion`), 5000)
  summary.modes.oneVsOne = await evaluate(`(() => {
    const pressed = [...document.querySelectorAll('button')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent.trim())
    const runtime = window.__sanPhuiRuntime
    return { pressed, keepers: [!!runtime?.homeMotion, !!runtime?.awayMotion] }
  })()`)
  await shot('03-1v1.png')
  summary.modes.fiveVsFiveClicked = await click('5v5')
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

  // F3: a scored goal puts the roster scorer name on the goal banner/card.
  if (summary.devBridge) {
    summary.scorer = await evaluate(`(() => {
      const M = window.__sanPhuiCheckMatch
      M.resumePlay()
      M.score('goal', 0, 10)
      const state = M.match.getState()
      return { result: state.phase.kind === 'result' ? state.phase.result : null, scorer: state.scorer }
    })()`)
    await sleep(320)
    // Freeze the result phase so the overlay stays visible while the screenshot is captured.
    await evaluate(`window.__sanPhuiCheckMatch.togglePause()`)
    await evaluate(`(() => {
      const dialog = document.querySelector('[role="dialog"]')
      if (dialog) dialog.style.display = 'none'
      // F4 owns the goal animation; keep the existing banner steady for this F3 screenshot.
      const moment = document.querySelector('.goal-moment')
      if (moment) moment.style.animation = 'none'
    })()`)
    await sleep(80)
    summary.scorer.banner = await evaluate(`document.querySelector('.goal-moment')?.textContent?.includes('#10 TUẤN') ?? false`)
    summary.scorer.moment = await evaluate(`(() => {
      const el = document.querySelector('.goal-moment')
      if (!el) return null
      const cs = getComputedStyle(el), rect = el.getBoundingClientRect()
      return { text: el.textContent, opacity: cs.opacity, display: cs.display, visibility: cs.visibility, animation: cs.animationName, playState: cs.animationPlayState, rect: [rect.x, rect.y, rect.width, rect.height], zIndex: cs.zIndex }
    })()`)
    await shot('07-goal-scorer.png')
    await evaluate(`window.__sanPhuiCheckMatch.togglePause()`)
    summary.checks.scorerName = summary.scorer.result === 'goal' && summary.scorer.scorer?.name === 'Tuấn' && summary.scorer.scorer?.ownGoal === false && summary.scorer.banner === true
  }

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
