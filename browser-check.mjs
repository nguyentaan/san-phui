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
const summary = { url, chrome: chromePath, screenshots: [], keeper: {}, modes: {}, lobby: {}, dev: {}, errors: [], checks: {} }
const browserTrace = process.env.BROWSER_CHECK_TRACE === '1'
const step = name => {
  lastStep = name
  if (browserTrace) console.error(`[browser-check] ${name}`)
}
let lastStep = 'starting'
let chromeExit = null
let chromeStderr = ''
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
  ], { stdio: ['ignore', 'ignore', 'pipe'] })
  chromeProcess.on('exit', (code, signal) => { chromeExit = signal ? `${code ?? 'null'} (${signal})` : code })
  chromeProcess.stderr?.on('data', chunk => { chromeStderr = (chromeStderr + chunk).slice(-4000) })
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
const commandTimeout = 120000
const pendingFailure = message => {
  const error = new Error(message)
  for (const entry of pending.values()) {
    clearTimeout(entry.timer)
    entry.reject(error)
  }
  pending.clear()
}
function send(method, params = {}, timeoutMs = commandTimeout) {
  return new Promise((resolvePromise, reject) => {
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      reject(new Error(`CDP ${method} failed: socket is not open at step "${lastStep}"`))
      return
    }
    const id = nextId++
    const detail = method === 'Runtime.evaluate' ? ` expression=${JSON.stringify(String(params.expression ?? '').slice(0, 160))}` : ''
    const timer = setTimeout(() => {
      const entry = pending.get(id)
      if (!entry) return
      pending.delete(id)
      const chrome = `chromeExit=${chromeExit ?? 'running'}${chromeStderr ? ` stderr=${JSON.stringify(chromeStderr.slice(-800))}` : ''}`
      reject(new Error(`CDP ${method} timed out after ${timeoutMs} ms at step "${lastStep}"${detail} (${chrome})`))
    }, timeoutMs)
    pending.set(id, { resolve: resolvePromise, reject, timer })
    try {
      socket.send(JSON.stringify({ id, method, params }))
    } catch (error) {
      clearTimeout(timer)
      pending.delete(id)
      reject(error)
    }
  })
}
function on(method, listener) {
  if (!listeners.has(method)) listeners.set(method, [])
  listeners.get(method).push(listener)
}

async function main() {
  await serveIfNeeded()
  step('launch chrome')
  const target = await startChrome()
  step('connect CDP')
  socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolvePromise, reject) => {
    const timer = setTimeout(() => reject(new Error(`CDP WebSocket did not open at step "${lastStep}"`)), 15000)
    socket.onopen = () => { clearTimeout(timer); resolvePromise() }
    socket.onerror = event => { clearTimeout(timer); reject(new Error(`CDP WebSocket error at step "${lastStep}": ${event.message ?? 'connection failed'}`)) }
  })
  socket.onclose = event => {
    const detail = `CDP socket closed (code ${event.code}${event.reason ? `, ${event.reason}` : ''}) at step "${lastStep}" (chromeExit=${chromeExit ?? 'running'}${chromeStderr ? ` stderr=${JSON.stringify(chromeStderr.slice(-800))}` : ''})`
    if (browserTrace) console.error(`[browser-check] ${detail}`)
    pendingFailure(detail)
  }
  socket.onerror = event => {
    const detail = `CDP socket error at step "${lastStep}": ${event.message ?? 'connection failed'}`
    if (browserTrace) console.error(`[browser-check] ${detail}`)
  }
  socket.onmessage = event => {
    const message = JSON.parse(event.data)
    if (message.id) {
      const entry = pending.get(message.id)
      pending.delete(message.id)
      if (entry) clearTimeout(entry.timer)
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
            const end = animation.effect?.getComputedTiming?.().endTime ?? 900
            // Settled hold frame: sheets are gone, card/title are readable, skip button is visible.
            animation.currentTime = Math.min(900, end * 0.4)
          }
          pausedAnimations = animations.length
        }
        const card = el.querySelector('.match-intro-card')
        const wipe = el.querySelector('.match-intro-wipe')
        const skipButton = el.querySelector('.match-intro-skip-btn')
        const rect = card?.getBoundingClientRect()
        const cardStyle = card ? getComputedStyle(card) : null
        const rootStyle = getComputedStyle(el)
        return resolve({
          role: el.getAttribute('role'), text: el.textContent, serial: el.dataset.serial, reduced: el.dataset.reduced,
          duration: el.dataset.duration, animationName: rootStyle.animationName, animationDuration: rootStyle.animationDuration, pausedAnimations,
          cardOpacity: cardStyle?.opacity ?? null, cardAnimationName: cardStyle?.animationName ?? null,
          wipeDisplay: wipe ? getComputedStyle(wipe).display : null,
          skipButton: !!skipButton, skipText: skipButton?.textContent?.trim() ?? null,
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

  const fullUrl = extra => {
    const target = new URL(url)
    for (const [name, value] of Object.entries(extra)) target.searchParams.set(name, value)
    return target.toString()
  }
  const click = label => evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find(b => b.textContent.includes(${JSON.stringify(label)}))
    button?.click()
    return !!button
  })()`)
  const lobbyUrl = (() => { const target = new URL(url); target.searchParams.delete('skipLobby'); return target.toString() })()

  // F5-05: the initial load waits in the street-football lobby. No canvas, runtime or match clock runs yet.
  step('lobby load')
  await send('Page.navigate', { url: lobbyUrl })
  const lobbyShown = await waitFor(() => evaluate(`!!document.querySelector('.street-lobby') && !document.getElementById('loading')`), 12000)
  const readLobby = () => evaluate(`(() => {
    const root = document.querySelector('.street-lobby')
    if (!root) return null
    const cta = root.querySelector('.lobby-cta')
    const panel = root.querySelector('.lobby-panel')
    const introToggle = root.querySelector('.intro-toggle input')
    const rect = cta ? cta.getBoundingClientRect() : null
    const panelRect = panel ? panel.getBoundingClientRect() : null
    return {
      text: root.textContent,
      introChecked: introToggle ? introToggle.checked : null,
      football: !!root.querySelector('.lobby-ball, .lobby-crest svg'),
      canvas: !!document.querySelector('canvas'),
      runtime: !!window.__sanPhuiRuntime,
      fieldPlayers: window.__sanPhuiRuntime?.fieldPlayers?.length ?? 0,
      loading: !!document.getElementById('loading'),
      intro: !!document.querySelector('.match-intro'),
      goalMoment: !!document.querySelector('.goal-moment'),
      devOverlay: !!document.querySelector('[data-dev-overlay]') || !!document.querySelector('.dev-chip'),
      cta: !!cta,
      ctaRect: rect ? [rect.x, rect.y, rect.width, rect.height] : null,
      panelRect: panelRect ? [panelRect.x, panelRect.y, panelRect.width, panelRect.height] : null,
      viewport: [innerWidth, innerHeight],
      focused: typeof cta !== 'undefined' && document.activeElement === cta,
      reduced: root.dataset.reduced,
      heading: root.querySelector('h1')?.textContent ?? null,
      role: root.getAttribute('aria-labelledby'),
    }
  })()`)
  summary.lobby.initial = await readLobby()
  await shot('00-lobby.png')
  // Dynamic-import the same Match module the page uses: the clock must not advance while waiting.
  summary.lobby.bridge = await evaluate(`(async () => {
    const entry = performance.getEntriesByType('resource').map(e => e.name).find(name => name.includes('/systems/Match.ts'))
    if (!entry) return null
    window.__sanPhuiLobbyMatch = await import(entry)
    return entry
  })()`)
  const clockBefore = await evaluate(`window.__sanPhuiLobbyMatch?.match.getState().clock ?? null`)
  await sleep(650)
  const clockAfter = await evaluate(`window.__sanPhuiLobbyMatch?.match.getState().clock ?? null`)
  summary.lobby.noSim = { clockBefore, clockAfter }
  // Mode chips work before entering and never mount the canvas.
  const lobbyMode3 = await click('3v3')
  const lobbyModeState = await evaluate(`({ size: window.__sanPhuiLobbyMatch?.match.getState().size ?? null, current: document.querySelector('.lobby-current')?.textContent ?? '', canvas: !!document.querySelector('canvas'), fieldPlayers: window.__sanPhuiRuntime?.fieldPlayers?.length ?? 0 })`)
  const lobbyMode5 = await click('5v5')
  const lobbyModeRestored = await evaluate(`window.__sanPhuiLobbyMatch?.match.getState().size ?? null`)
  summary.lobby.modes = { clicked3: lobbyMode3, state3: lobbyModeState, clicked5: lobbyMode5, restored: lobbyModeRestored }
  // Phone viewports: phone landscape and portrait must keep the lobby usable.
  await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false })
  await sleep(220)
  summary.lobby.phoneLandscape = await readLobby()
  await shot('00-lobby-phone.png')
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false })
  await sleep(220)
  summary.lobby.phonePortrait = await readLobby()
  await shot('00-lobby-portrait.png')
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
  await sleep(220)
  // Reduced motion: the scene goes calm (no animations) yet the lobby stays complete.
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  const lobbyReducedActive = await waitFor(() => evaluate(`window.matchMedia('(prefers-reduced-motion: reduce)').matches && document.querySelector('.street-lobby')?.dataset.reduced === 'true'`), 3000)
  summary.lobby.reduced = await evaluate(`(() => {
    const root = document.querySelector('.street-lobby')
    const anim = selector => { const node = root?.querySelector(selector); return node ? getComputedStyle(node).animationName : null }
    return { active: ${JSON.stringify(lobbyReducedActive)}, sun: anim('.lobby-sun'), ball: anim('.lobby-ball'), cta: anim('.lobby-cta'), field: anim('.lobby-sign-banhmi') }
  })()`)
  await shot('00-lobby-reduced.png')
  await send('Emulation.setEmulatedMedia', { media: '', features: [] })
  await waitFor(() => evaluate(`window.matchMedia('(prefers-reduced-motion: reduce)').matches === false && document.querySelector('.street-lobby')?.dataset.reduced === 'false'`), 3000)
  // Activate the VÀO SÂN button with a real Enter key press while it has keyboard focus.
  // Start watching for the post-entry match intro first, so a slow first frame cannot hide it before capture.
  const initialIntro = waitIntro({ timeout: 25000, pause: true })
  const ctaFocused = await evaluate(`(() => { const cta = document.querySelector('.lobby-cta'); cta?.focus(); return document.activeElement === cta })()`)
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
  let enteredByKey = await waitFor(() => evaluate(`!document.querySelector('.street-lobby') && !!document.querySelector('canvas') && !!window.__sanPhuiRuntime`), 8000)
  if (!enteredByKey) {
    // Fallback when a synthetic CDP Enter does not activate the focused button.
    await click('VÀO SÂN')
    enteredByKey = await waitFor(() => evaluate(`!document.querySelector('.street-lobby') && !!document.querySelector('canvas') && !!window.__sanPhuiRuntime`), 8000)
  }
  summary.lobby.entered = { keyActivated: enteredByKey, ctaFocused }
  let ready = false
  for (let i = 0; i < 120; i++) {
    await sleep(250)
    ready = await evaluate(`!!document.querySelector('canvas') && !!window.__sanPhuiRuntime && !document.getElementById('loading')`)
    if (ready) break
  }
  summary.checks.rendered = ready
  summary.dev.hiddenByDefault = await evaluate(`!document.querySelector('[data-dev-overlay]') && !document.querySelector('.dev-chip')`)
  summary.page = await evaluate(`(() => {
    const canvas = document.querySelector('canvas')
    const gl = canvas && (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    return { title: document.title, canvas: canvas ? [canvas.width, canvas.height] : null,
      webgl: !!gl, contextLost: gl ? gl.isContextLost() : null, keys: Object.keys(window.__sanPhuiRuntime || {}).length }
  })()`)
  // R2: a new-play match intro appears after the first drawn frame. Freeze its CSS animations so the
  // capture is deterministic on slow SwiftShader, and verify the card is actually painted and fits.
  step('match intro')
  summary.intro = {}
  summary.intro.initial = await initialIntro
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
  summary.modes.oneVsOneClicked = await click('1v1')
  // Do not pause this one: its CSS lifetime must auto-dismiss on its own after the mode change.
  summary.intro.oneVsOne = await waitIntro({ label: '1v1', timeout: 3500 })
  const dismissStart = Date.now()
  summary.intro.oneVsOneAutoDismissed = await waitFor(() => evaluate(`!document.querySelector('.match-intro')`), 8000)
  summary.intro.oneVsOneDismissMs = Date.now() - dismissStart
  await waitFor(() => evaluate(`!window.__sanPhuiRuntime.homeMotion && !window.__sanPhuiRuntime.awayMotion`), 5000)
  summary.modes.oneVsOne = await evaluate(`(() => {
    const pressed = [...document.querySelectorAll('button')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent.trim())
    const runtime = window.__sanPhuiRuntime
    return { pressed, keepers: [!!runtime?.homeMotion, !!runtime?.awayMotion] }
  })()`)
  await shot('03-1v1.png')
  summary.modes.fiveVsFiveClicked = await click('5v5')
  if (!summary.modes.fiveVsFiveClicked) {
    // If the 1v1 centre-drop clock is already running, the top mode bar is hidden. Use the real PauseMenu mode tab instead.
    await key('keydown', 'Escape', 'Escape')
    await key('keyup', 'Escape', 'Escape')
    await waitFor(() => evaluate(`!!document.querySelector('[role="dialog"]')`), 3000)
    await click('Chế độ')
    await waitFor(() => evaluate(`[...document.querySelectorAll('[role="dialog"] button')].some(b => b.textContent.includes('5v5'))`), 2000)
    summary.modes.fiveVsFiveViaPause = await click('5v5')
    summary.modes.fiveVsFiveClicked = summary.modes.fiveVsFiveViaPause
  }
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
  // Wait for game frames/charge instead of wall-clock sleeps so slow SwiftShader runs stay deterministic.
  step('charged shot')
  const waitForCharge = (minPower, timeout = 12000) => waitFor(() => evaluate(`(() => {
    const g = window.__sanPhuiRuntime
    return !!g && g.charging === true && g.shotPower >= ${minPower}
  })()`), timeout)
  await sleep(350)
  const before = await keeper()
  summary.keeper.before = before
  await key('keydown', 'KeyD', 'd')
  const shotCharged = await waitForCharge(0.5, 15000)
  const shotPower = await evaluate(`window.__sanPhuiRuntime?.shotPower ?? null`)
  await key('keyup', 'KeyD', 'd')
  summary.keeper.shotCharge = { charged: shotCharged, power: shotPower }
  const states = []
  let captured = 0
  const committedState = entry => !['READY', 'TRACKING', 'POSITIONING', 'HOLDING_BALL'].includes(entry.state)
  const shotDeadline = Date.now() + 15000
  while (Date.now() < shotDeadline) {
    await sleep(40)
    const now = await keeper()
    if (!now) break
    const previous = states[states.length - 1]
    if (!previous || previous.state !== now.state) states.push({ state: now.state, delay: now.delay, attempts: now.attempts, events: now.events })
    if (committedState(now)) {
      if (captured < 2) {
        await shot(`02-keeper-${captured++}.png`)
        continue
      }
      break
    }
    if (captured >= 2 && states.some(committedState)) break
  }
  summary.keeper.after = await keeper()
  summary.keeper.states = states
  summary.checks.shotReacted = states.some(committedState)
  summary.checks.keeperCommitted = states.some(entry => ['PREPARE_SAVE', 'STANDING_CATCH', 'JUMP_CATCH', 'SPREAD_BLOCK', 'PARRY',
    'DIVING_LOW_LEFT', 'DIVING_LOW_RIGHT', 'DIVING_HIGH_LEFT', 'DIVING_HIGH_RIGHT'].includes(entry.state))

  // F2: stage a red keeper hold, move the keeper with ArrowRight, keep the ball in hand, then release with S.
  step('keeper hold')
  if (summary.devBridge) {
    const readHold = () => evaluate(`(() => {
      const runtime = window.__sanPhuiRuntime, motion = runtime.homeMotion
      const ball = runtime.ballPosition, hands = runtime.homeHands
      return motion ? { state: motion.state, advance: motion.advance, z: motion.z,
        ball: [ball.x, ball.y, ball.z], keeperX: runtime.homeKeeperPosition.x, keeperZ: runtime.homeKeeperPosition.z,
        handDistance: Math.hypot(ball.x - hands.x, ball.y - hands.y, ball.z - hands.z) } : null
    })()`)
    await evaluate(`(async () => {
      const M = window.__sanPhuiCheckMatch
      const { DEFAULT_PITCH: pitch } = await import('/src/game/core/GameConfig.ts')
      const { getFieldBounds } = await import('/src/game/core/FieldBounds.ts')
      M.resetPlay(); M.resumePlay()
      M.beginRestart({ kind: 'keeper', team: 1, x: 1.85 - getFieldBounds(pitch).halfLength, z: 0 })
    })()`)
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
    const holdCharged = await waitFor(() => evaluate(`(() => {
      const g = window.__sanPhuiRuntime
      return !!g && g.charging === true && g.passPower >= 0.15
    })()`), 10000)
    const holdChargeState = await evaluate(`(() => {
      const g = window.__sanPhuiRuntime, M = window.__sanPhuiCheckMatch
      return { charging: g?.charging ?? null, passPower: g?.passPower ?? null, action: g?.action ?? null,
        phase: M.match.getState().phase.kind, keeper: g?.homeMotion?.state ?? null }
    })()`)
    await key('keyup', 'KeyS', 's')
    const releasedOk = await waitFor(() => evaluate(`window.__sanPhuiCheckMatch.match.getState().phase.kind === 'playing'`), 15000)
    const released = await evaluate(`(() => { const M = window.__sanPhuiCheckMatch; return { phase: M.match.getState().phase.kind,
      keeper: window.__sanPhuiRuntime.homeMotion?.state } })()`)
    summary.keeperHold = { before: holdBefore, after: holdAfter, charge: { charged: holdCharged, state: holdChargeState }, released, releasedOk, keeperHud }
    summary.checks.keeperHoldMoved = !!holdAfter && !!holdBefore && Math.abs(holdAfter.advance - holdBefore.advance) > 0.5
    summary.checks.keeperHoldBallInHand = !!holdAfter && holdAfter.handDistance <= 0.15
    summary.checks.keeperHoldReleased = released.phase === 'playing'
    summary.checks.keeperHudName = !!keeperHud
  }

  // Pause / resume through the real keyboard path.
  step('pause resume')
  await sleep(200)
  await key('keydown', 'Escape', 'Escape')
  await key('keyup', 'Escape', 'Escape')
  summary.checks.pauseShown = await waitFor(() => evaluate(`!!document.querySelector('[role="dialog"]')`), 4000)
  await shot('05-paused.png')
  // UI1: responsive pause panel, real keyboard focus wrapping, and readable help/settings.
  summary.pauseMenu = { layouts: [], focus: null }
  for (const [width, height, name] of [[1280, 800, 'desktop'], [844, 390, 'landscape'], [390, 844, 'portrait']]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    await sleep(200)
    summary.pauseMenu.layouts.push(await evaluate(`(() => {
      const root = document.querySelector('[role="dialog"]')
      const panel = root?.querySelector('.pause-panel')
      if (!root || !panel) return null
      const r = panel.getBoundingClientRect()
      const buttons = [...root.querySelectorAll('button')]
      const resume = buttons.find(b => b.textContent.includes('Tiếp tục'))
      resume?.scrollIntoView({ block: 'nearest' })
      return { name: ${JSON.stringify(name)}, rect: [r.x, r.y, r.width, r.height], viewport: [innerWidth, innerHeight],
        overflow: panel.scrollWidth > panel.clientWidth + 2, resume: !!resume,
        labelled: !!document.getElementById(root.getAttribute('aria-labelledby')), text: root.textContent }
    })()`))
    await shot(`05-paused-${name}.png`)
  }
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
  await evaluate(`document.querySelector('[role="dialog"] button')?.focus()`)
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
  const reverseWrapped = await evaluate(`(() => { const b = [...document.querySelectorAll('[role="dialog"] button:not([disabled]), [role="dialog"] [tabindex="0"]')]; return b.length > 0 && document.activeElement === b.at(-1) })()`)
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
  const forwardWrapped = await evaluate(`document.activeElement === document.querySelector('[role="dialog"] button')`)
  summary.pauseMenu.focus = { reverseWrapped, forwardWrapped }
  summary.checks.pauseResponsive = summary.pauseMenu.layouts.every(layout => layout && fitsRect(layout.rect, layout.viewport) && !layout.overflow && layout.resume && layout.labelled)
  summary.checks.pauseFocusContained = reverseWrapped && forwardWrapped
  await key('keydown', 'Escape', 'Escape')
  await key('keyup', 'Escape', 'Escape')
  summary.checks.pauseResumed = await waitFor(() => evaluate(`!document.querySelector('[role="dialog"]')`), 4000)

  // F4: a real-physics match goal drives the impact/hero cinematic, the rendered ball sits in the net,
  // standard HUD/nameplates hide, pause freezes everything, reduced motion is respected live and state is restored.
  step('goal cinematic')
  if (summary.devBridge) {
    // Reduced-motion intro on a phone-landscape viewport: calm static card, no wipe panels, still fits.
    step('goal cinematic: reduced-motion phone intro')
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
    step('goal cinematic: restore desktop after reduced-motion intro')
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
    // Place the real Rapier ball at a close-range corner of the active pitch and let real physics/BallStep/judgeBall score it.
    // Coordinates come from GameConfig/FieldBounds so they follow the 40x22 m pitch (old 28x18 constants missed the goal).
    step('goal cinematic: stage helpers')
    const stageRealGoal = async (side = 1, minElapsed = 0.2) => {
      const staged = await evaluate(`(async () => {
        const M = window.__sanPhuiCheckMatch, g = window.__sanPhuiRuntime, body = window.__sanPhuiBallBody
        if (!body) return { ok: false, reason: 'no ball body' }
        const { DEFAULT_PITCH: pitch } = await import('/src/game/core/GameConfig.ts')
        const { getFieldBounds } = await import('/src/game/core/FieldBounds.ts')
        const bounds = getFieldBounds(pitch)
        if (M.match.getState().paused) M.togglePause()
        if (M.match.getState().phase.kind === 'result' || M.match.getState().phase.kind === 'fullTime') M.resetPlay()
        if (M.match.getState().phase.kind === 'restart') M.resumePlay()
        if (M.match.getState().phase.kind !== 'playing') return { ok: false, reason: M.match.getState().phase.kind }
        const side = ${side}
        const stageX = bounds.halfLength - 0.75
        body.setEnabled(true)
        body.setTranslation({ x: side * stageX, y: 0.9, z: side * 1.45 }, true)
        body.setLinvel({ x: side * 5, y: 0.45, z: side * 0.4 }, true)
        body.setAngvel({ x: 0, y: 0, z: 0 }, true)
        g.netImpact.speed = 0; g.netImpact.y = 0; g.netImpact.z = 0; g.netImpact.delay = 0
        return { ok: true, phase: M.match.getState().phase.kind, stageX, pitch: {
          halfLength: bounds.halfLength, halfWidth: bounds.halfWidth,
          goalWidth: pitch.goalWidth, goalHeight: pitch.goalHeight, goalDepth: pitch.goalDepth, lineWidth: pitch.lineWidth,
        } }
      })()`)
      if (!staged.ok) return { staged, seen: false }
      const capture = await evaluate(`(async () => {
        const M = window.__sanPhuiCheckMatch, g = window.__sanPhuiRuntime, body = window.__sanPhuiBallBody
        const raf = () => new Promise(resolve => requestAnimationFrame(() => resolve()))
        // Fall back to a timer if rAF stalls so a missed goal returns diagnostics instead of hanging the harness.
        const tick = () => Promise.race([raf(), new Promise(resolve => setTimeout(resolve, 250))])
        let seen = false
        const started = performance.now()
        for (let i = 0; i < 1500 && performance.now() - started < 20000; i++) {
          const phase = M.match.getState().phase
          if (phase.kind === 'result' && (phase.result === 'goal' || phase.result === 'away')) { seen = true; break }
          await tick()
        }
        if (!seen) {
          const st = M.match.getState(), bt = body ? body.translation() : null
          return { seen: false, reason: 'goal result not reached within 20 s', phase: st.phase.kind,
            result: st.phase.kind === 'result' ? st.phase.result : null, paused: st.paused,
            ball: bt ? [bt.x, bt.y, bt.z] : null, elapsedMs: Math.round(performance.now() - started) }
        }
        const waited = performance.now()
        for (let i = 0; i < 1500 && performance.now() - waited < 10000; i++) {
          if (M.celebrationElapsed() >= ${minElapsed}) break
          await tick()
        }
        if (!M.match.getState().paused) M.togglePause()
        await tick(); await tick()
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
    step('goal cinematic: stage impact')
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
    const stagedPitch = impactCapture.staged?.pitch
    const ballOk = !!(impactCapture.seen && impactCapture.staged?.ok && impactCapture.hasOwnProperty('ball') && stagedPitch &&
      ball && ball[0] > stagedPitch.halfLength && ball[0] < stagedPitch.halfLength + stagedPitch.goalDepth + 1 &&
      Math.abs(ball[2]) < 2.8 && ball[1] < 2.5 &&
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

  // F5-06: dev inspection overlay opened by ?dev=1, together with the ?skipLobby=1 escape hatch.
  step('dev overlay')
  const devUrl = fullUrl({ skipLobby: '1', dev: '1' })
  await send('Page.navigate', { url: devUrl })
  const devReady = await waitFor(() => evaluate(`location.search.includes('skipLobby=1') && !!document.querySelector('canvas') && !!window.__sanPhuiRuntime && !document.getElementById('loading')`), 30000)
  summary.dev.ready = devReady
  summary.dev.skipLobby = await evaluate(`!document.querySelector('.street-lobby')`)
  summary.dev.intro = await waitIntro({ timeout: 12000, pause: true })
  summary.dev.introSkipped = await skipIntro()
  await waitFor(() => evaluate(`(document.querySelector('.dev-lines')?.textContent?.length ?? 0) > 80`), 5000)
  const readDev = () => evaluate(`(() => {
    const el = document.querySelector('[data-dev-overlay]')
    if (!el) return null
    const pre = el.querySelector('.dev-lines')
    const style = getComputedStyle(el)
    return { text: pre?.textContent ?? '', pointerEvents: style.pointerEvents, zIndex: style.zIndex,
      role: el.getAttribute('role'), aria: el.getAttribute('aria-label'),
      buttons: [...el.querySelectorAll('button')].map(b => b.textContent.trim()) }
  })()`)
  summary.dev.bridge = await evaluate(`(async () => {
    const entry = performance.getEntriesByType('resource').map(e => e.name).find(name => name.includes('/systems/Match.ts'))
    if (!entry) return null
    window.__sanPhuiDevCheckMatch = await import(entry)
    return entry
  })()`)
  summary.dev.overlay = await readDev()
  // Headless SwiftShader can render a frame every few seconds; wait until a later DOM paint changes the text.
  await waitFor(async () => {
    const current = await evaluate(`document.querySelector('.dev-lines')?.textContent ?? ''`)
    return current !== (summary.dev.overlay?.text ?? '')
  }, 9000)
  summary.dev.overlayLater = await readDev()
  await shot('09-dev-overlay.png')
  // Movement keys still reach the game with the overlay open.
  await evaluate(`(() => {
    const M = window.__sanPhuiDevCheckMatch
    if (M?.match.getState().phase.kind === 'restart') M.resumePlay()
  })()`)
  await waitFor(() => evaluate(`window.__sanPhuiDevCheckMatch?.match.getState().phase.kind === 'playing'`), 3000)
  const humanBefore = await evaluate(`window.__sanPhuiRuntime.playerPosition.x`)
  await key('keydown', 'ArrowRight', 'ArrowRight')
  await waitFor(async () => (await evaluate(`window.__sanPhuiRuntime.playerPosition.x`)) > humanBefore + 0.06, 5000)
  await key('keyup', 'ArrowRight', 'ArrowRight')
  const humanAfter = await evaluate(`window.__sanPhuiRuntime.playerPosition.x`)
  // Pause and resume with the overlay open: values keep updating and paused=true shows.
  await key('keydown', 'Escape', 'Escape')
  await key('keyup', 'Escape', 'Escape')
  const pausedShown = await waitFor(() => evaluate(`!!document.querySelector('[role="dialog"]')`), 4000)
  // Wait for the next DOM paint of the overlay so the paused snapshot is captured on slow renderers.
  await waitFor(() => evaluate(`(document.querySelector('.dev-lines')?.textContent ?? '').includes('paused=true')`), 9000)
  const pausedOverlay = await readDev()
  await key('keydown', 'Escape', 'Escape')
  await key('keyup', 'Escape', 'Escape')
  const resumed = await waitFor(() => evaluate(`!document.querySelector('[role="dialog"]')`), 4000)
  // Backquote hides the overlay into the DEV chip; chip, close button and Backquote toggle it back.
  await key('keydown', 'Backquote', '`')
  await key('keyup', 'Backquote', '`')
  const hiddenByKey = await waitFor(() => evaluate(`!document.querySelector('[data-dev-overlay]') && !!document.querySelector('.dev-chip')`), 2500)
  await shot('10-dev-chip.png')
  const chipText = await evaluate(`document.querySelector('.dev-chip')?.textContent?.trim() ?? null`)
  await evaluate(`document.querySelector('.dev-chip')?.click()`)
  const shownByChip = await waitFor(() => evaluate(`!!document.querySelector('[data-dev-overlay]') && !document.querySelector('.dev-chip')`), 2500)
  await evaluate(`document.querySelector('.dev-close')?.click()`)
  const hiddenByClose = await waitFor(() => evaluate(`!document.querySelector('[data-dev-overlay]') && !!document.querySelector('.dev-chip')`), 2500)
  await key('keydown', 'Backquote', '`')
  await key('keyup', 'Backquote', '`')
  const shownByKey = await waitFor(() => evaluate(`!!document.querySelector('[data-dev-overlay]')`), 2500)
  await waitFor(() => evaluate(`(document.querySelector('.dev-lines')?.textContent?.length ?? 0) > 80`), 3000)
  const copyClicked = await evaluate(`(() => {
    const button = [...document.querySelectorAll('.dev-overlay button')].find(b => b.textContent.includes('Copy JSON'))
    button?.click()
    return !!button
  })()`)
  const copyStatus = await waitFor(() => evaluate(`!!document.querySelector('.dev-status')?.textContent`), 2000)
    ? await evaluate(`document.querySelector('.dev-status')?.textContent ?? ''`) : ''
  await sleep(80)
  summary.dev.toggle = {
    hiddenByKey, chipText, shownByChip, hiddenByClose, shownByKey, copyClicked, copyStatus,
    pausedShown, pausedOverlay: pausedOverlay?.text ?? '', resumed,
  }
  summary.dev.movement = { before: humanBefore, after: humanAfter, moved: humanAfter - humanBefore }

  // Pause menu actions: Chơi lại, Về màn hình chính and the shared Dev mode toggle.
  await key('keydown', 'Escape', 'Escape')
  await key('keyup', 'Escape', 'Escape')
  const menuOpen = await waitFor(() => evaluate(`!!document.querySelector('[role="dialog"]')`), 5000)
  await sleep(140)
  summary.dev.pauseMenu = await evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]')
    if (!dialog) return null
    const buttons = [...dialog.querySelectorAll('button')]
    const labels = buttons.map(b => b.textContent.replace(/\\s+/g, ' ').trim())
    const devButton = buttons.find(b => b.textContent.includes('Dev mode'))
    const introButton = buttons.find(b => b.textContent.includes('Hiện màn giới thiệu'))
    return { labels, hasRestart: labels.includes('Chơi lại'), hasHome: labels.includes('Về màn hình chính'),
      hasDev: !!devButton, devPressed: devButton?.getAttribute('aria-pressed') === 'true',
      hasIntro: !!introButton, introPressed: introButton?.getAttribute('aria-pressed') === 'true',
      resumeFocused: document.activeElement?.textContent?.includes('Tiếp tục') ?? false }
  })()`)
  await shot('11-pause-menu.png')
  // Phone landscape layout of the pause dialog.
  await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false })
  await sleep(240)
  summary.dev.pausePhone = await evaluate(`(() => {
    const panel = document.querySelector('.pause-panel')
    if (!panel) return null
    const r = panel.getBoundingClientRect()
    return { rect: [r.x, r.y, r.width, r.height], viewport: [innerWidth, innerHeight] }
  })()`)
  await shot('12-pause-phone.png')
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
  await sleep(240)
  // Pause menu Dev mode button drives the same overlay state as ` and ?dev=1.
  const clickDevButton = () => evaluate(`(() => {
    const button = [...document.querySelectorAll('[role="dialog"] button')].find(b => b.textContent.includes('Dev mode'))
    button?.click()
    return !!button
  })()`)
  const devOffClicked = await clickDevButton()
  const devHiddenByPause = await waitFor(() => evaluate(`!document.querySelector('[data-dev-overlay]') && !!document.querySelector('.dev-chip')`), 3000)
  const devOnClicked = await clickDevButton()
  const devShownByPause = await waitFor(() => evaluate(`!!document.querySelector('[data-dev-overlay]') && !document.querySelector('.dev-chip')`), 3000)
  summary.dev.devButton = { devOffClicked, devHiddenByPause, devOnClicked, devShownByPause }
  // Chơi lại: fresh 5v5 kickoff, canvas remounted, pause cleared and the match intro replays.
  const restartBefore = await evaluate(`(() => {
    const M = window.__sanPhuiDevCheckMatch
    const canvas = document.querySelector('canvas')
    if (canvas) canvas.dataset.devCheck = 'old'
    return { serial: M.match.getState().matchSerial, paused: M.match.getState().paused }
  })()`)
  const restartIntro = waitIntro({ timeout: 25000, pause: true })
  const restartClicked = await evaluate(`(() => {
    const button = [...document.querySelectorAll('[role="dialog"] button')].find(b => b.textContent.trim() === 'Chơi lại')
    button?.click()
    return !!button
  })()`)
  const restartSettled = await waitFor(() => evaluate(`(() => {
    const M = window.__sanPhuiDevCheckMatch
    const st = M.match.getState()
    const canvas = document.querySelector('canvas')
    return !document.querySelector('[role="dialog"]') && !!canvas && canvas.dataset.devCheck !== 'old' &&
      st.paused === false && st.matchSerial > ${restartBefore.serial} && st.goals === 0 && st.away === 0 && st.size === 5
  })()`), 25000)
  summary.dev.restart = { before: restartBefore, clicked: restartClicked, settled: restartSettled }
  summary.dev.restartIntro = await restartIntro
  const restartSkipClicked = await evaluate(`(() => {
    const button = document.querySelector('.match-intro-skip-btn')
    button?.click()
    return !!button
  })()`)
  summary.dev.restartIntroSkipped = await waitFor(() => evaluate(`!document.querySelector('.match-intro')`), 2500)
  summary.dev.restartSkip = {
    clicked: restartSkipClicked,
    charging: await evaluate(`window.__sanPhuiRuntime?.charging ?? null`),
    power: await evaluate(`window.__sanPhuiDevCheckMatch?.match.getState().power ?? null`),
  }
  // Về màn hình chính: returns to the lobby, unmounts the scene, resets the match; re-entry starts fresh.
  await key('keydown', 'Escape', 'Escape')
  await key('keyup', 'Escape', 'Escape')
  const menuAgain = await waitFor(() => evaluate(`!!document.querySelector('[role="dialog"]')`), 5000)
  const homeClicked = await evaluate(`(() => {
    const button = [...document.querySelectorAll('[role="dialog"] button')].find(b => b.textContent.trim() === 'Về màn hình chính')
    button?.click()
    return !!button
  })()`)
  const lobbyBack = await waitFor(() => evaluate(`!!document.querySelector('.street-lobby') && !document.querySelector('canvas') && !document.querySelector('[role="dialog"]') && !document.querySelector('[data-dev-overlay]')`), 6000)
  const homeClock1 = await evaluate(`window.__sanPhuiDevCheckMatch.match.getState().clock`)
  await sleep(500)
  const homeState = await evaluate(`(() => {
    const s = window.__sanPhuiDevCheckMatch.match.getState()
    return { clock: s.clock, paused: s.paused, goals: s.goals, away: s.away, size: s.size, phase: s.phase.kind, serial: s.matchSerial }
  })()`)
  summary.dev.home = { menuAgain, clicked: homeClicked, lobbyBack, clock1: homeClock1, state: homeState }
  const reenterIntro = waitIntro({ timeout: 25000, pause: true })
  const reenterClicked = await click('VÀO SÂN')
  const reentered = await waitFor(() => evaluate(`!document.querySelector('.street-lobby') && !!document.querySelector('canvas') && !!window.__sanPhuiRuntime`), 30000)
  summary.dev.reenter = { clicked: reenterClicked, ready: reentered, intro: await reenterIntro }
  summary.dev.reenterIntroSkipped = await skipIntro()

  // No-keeper modes must not crash the overlay: 1v1 has no keepers in the scene.
  await evaluate(`window.__sanPhuiDevCheckMatch?.setMode(1)`)
  summary.dev.noKeeper = await waitFor(() => evaluate(`(document.querySelector('.dev-lines')?.textContent ?? '').includes('keeper home none') && (document.querySelector('.dev-lines')?.textContent ?? '').includes('mode=1v1')`), 12000)
  await shot('09-dev-no-keeper.png')

  // Rival challenge link (?keo=): the lobby still appears. Turning the intro option off suppresses it;
  // pausing, turning it back on and pressing Chơi lại brings the intro back with a working Bỏ qua button.
  const rivalUrl = new URL(url)
  rivalUrl.searchParams.delete('skipLobby')
  rivalUrl.searchParams.delete('dev')
  rivalUrl.searchParams.set('keo', '5')
  await send('Page.navigate', { url: rivalUrl.toString() })
  const rivalLobby = await waitFor(() => evaluate(`!!document.querySelector('.street-lobby') && !document.getElementById('loading')`), 30000)
  summary.dev.rivalLobby = await evaluate(`(() => {
    const root = document.querySelector('.street-lobby')
    if (!root) return null
    const chip = [...root.querySelectorAll('button')].find(b => b.textContent.includes('5 cú sút'))
    const introToggle = root.querySelector('.intro-toggle input')
    return { canvas: !!document.querySelector('canvas'), current: root.querySelector('.lobby-current')?.textContent ?? '',
      challengePressed: chip?.getAttribute('aria-pressed') === 'true',
      introChecked: introToggle ? introToggle.checked : null }
  })()`)
  const introOffClicked = await evaluate(`(() => {
    const input = document.querySelector('.intro-toggle input')
    if (!input) return null
    input.click()
    return input.checked === false
  })()`)
  const introStoredOff = await waitFor(() => evaluate(`localStorage.getItem('san-phui-match-intro') === '0'`), 2500)
  await evaluate(`(() => {
    window.__introSeen = 0
    window.__introObserver = new MutationObserver(() => { if (document.querySelector('.match-intro')) window.__introSeen++ })
    window.__introObserver.observe(document.body, { childList: true, subtree: true })
  })()`)
  const rivalEntered = await click('VÀO SÂN')
  const rivalReady = await waitFor(() => evaluate(`!document.querySelector('.street-lobby') && !!document.querySelector('canvas') && !!window.__sanPhuiRuntime`), 30000)
  await waitFor(() => evaluate(`(window.__sanPhuiRuntime?.nameTags ?? 0) >= 1`), 20000)
  await sleep(1000)
  summary.dev.introSuppressed = await evaluate(`(() => {
    const seen = window.__introSeen
    window.__introObserver?.disconnect()
    delete window.__introObserver
    return { seen, intro: !!document.querySelector('.match-intro') }
  })()`)
  summary.dev.rivalChallenge = await evaluate(`(async () => {
    const entry = performance.getEntriesByType('resource').map(e => e.name).find(name => name.includes('/systems/Match.ts'))
    if (!entry) return null
    const M = await import(entry)
    window.__sanPhuiRivalMatch = M
    const state = M.match.getState()
    return { size: state.size, challenge: state.challenge ? { attempt: state.challenge.attempt, points: state.challenge.points } : null }
  })()`)
  summary.dev.rival = { lobbyShown: rivalLobby, entered: rivalEntered, ready: rivalReady }
  // Pause: the toggle shows off; turn it on, Chơi lại shows the intro and Bỏ qua skips without charging a shot.
  await key('keydown', 'Escape', 'Escape')
  await key('keyup', 'Escape', 'Escape')
  const rivalPaused = await waitFor(() => evaluate(`!!document.querySelector('[role="dialog"]')`), 5000)
  summary.dev.rivalPause = await evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]')
    const button = [...(dialog?.querySelectorAll('button') ?? [])].find(b => b.textContent.includes('Hiện màn giới thiệu'))
    return { paused: !!dialog, hasIntro: !!button, pressed: button?.getAttribute('aria-pressed') === 'true' }
  })()`)
  const introOnClicked = await evaluate(`(() => {
    const button = [...document.querySelectorAll('[role="dialog"] button')].find(b => b.textContent.includes('Hiện màn giới thiệu'))
    button?.click()
    return !!button
  })()`)
  const introStoredOn = await waitFor(() => evaluate(`localStorage.getItem('san-phui-match-intro') === '1'`), 2500)
  const rivalRestartIntro = waitIntro({ timeout: 25000, pause: true })
  const rivalRestartClicked = await evaluate(`(() => {
    const button = [...document.querySelectorAll('[role="dialog"] button')].find(b => b.textContent.trim() === 'Chơi lại')
    button?.click()
    return !!button
  })()`)
  const rivalRestartReady = await waitFor(() => evaluate(`!document.querySelector('[role="dialog"]') && window.__sanPhuiRivalMatch?.match.getState().paused === false`), 8000)
  summary.dev.rivalRestartIntro = await rivalRestartIntro
  const rivalSkipClicked = await evaluate(`(() => {
    const button = document.querySelector('.match-intro-skip-btn')
    button?.click()
    return !!button
  })()`)
  const rivalIntroSkipped = await waitFor(() => evaluate(`!document.querySelector('.match-intro')`), 2500)
  const rivalSkipState = await evaluate(`({ charging: window.__sanPhuiRuntime?.charging ?? null, power: window.__sanPhuiRivalMatch?.match.getState().power ?? null })`)
  summary.dev.rivalIntro = {
    offClicked: introOffClicked, storedOff: introStoredOff, paused: rivalPaused ? summary.dev.rivalPause : null,
    onClicked: introOnClicked, storedOn: introStoredOn, restartClicked: rivalRestartClicked, restartReady: rivalRestartReady,
    skipClicked: rivalSkipClicked, skipped: rivalIntroSkipped, skipState: rivalSkipState,
  }

  // Touch pause menu parity on a coarse-pointer phone viewport (390x844).
  step('touch pause menu')
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  const touchUrl = new URL(url)
  touchUrl.searchParams.delete('dev')
  touchUrl.searchParams.set('skipLobby', '1')
  await send('Page.navigate', { url: touchUrl.toString() })
  await waitFor(() => evaluate(`location.search.includes('skipLobby=1') && !!document.querySelector('canvas') && !!window.__sanPhuiRuntime`), 30000)
  await waitFor(() => evaluate(`(window.__sanPhuiRuntime?.nameTags ?? 0) >= 1`), 20000)
  await waitFor(() => evaluate(`!!document.querySelector('.match-intro')`), 8000)
  await skipIntro()
  await key('keydown', 'Escape', 'Escape')
  await key('keyup', 'Escape', 'Escape')
  const touchPaused = await waitFor(() => evaluate(`!!document.querySelector('.touch-pause')`), 6000)
  await sleep(200)
  summary.dev.touchPause = await evaluate(`(() => {
    const dialog = document.querySelector('.touch-pause')
    if (!dialog) return null
    const labels = [...dialog.querySelectorAll('button')].map(b => b.textContent.replace(/\\s+/g, ' ').trim())
    const panel = dialog.querySelector('.touch-pause-panel')
    const r = panel?.getBoundingClientRect()
    return { labels, hasResume: labels.some(l => l.includes('Tiếp tục')), hasRestart: labels.some(l => l.includes('Chơi lại')),
      hasHome: labels.some(l => l.includes('Về màn hình chính')), hasIntro: labels.some(l => l.includes('Hiện màn giới thiệu')),
      hasDev: labels.some(l => l.includes('Dev mode')), rect: r ? [r.x, r.y, r.width, r.height] : null,
      viewport: [innerWidth, innerHeight] }
  })()`)
  await shot('14-pause-touch.png')
  summary.dev.touchPaused = touchPaused
  const touchHomeClicked = await evaluate(`(() => {
    const button = [...document.querySelectorAll('.touch-pause button')].find(b => b.textContent.trim() === 'Về màn hình chính')
    button?.click()
    return !!button
  })()`)
  const touchHomeLobby = await waitFor(() => evaluate(`!!document.querySelector('.street-lobby') && !document.querySelector('canvas') && !document.querySelector('.touch-pause')`), 6000)
  summary.dev.touchHome = { clicked: touchHomeClicked, lobby: touchHomeLobby }
  await send('Emulation.setTouchEmulationEnabled', { enabled: false })
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })

  const intro = summary.intro || {}
  const introFits = record => fitsRect(record?.cardRect, record?.viewport)
  const cssSeconds = value => { const text = String(value ?? ''); const number = parseFloat(text); return text.includes('ms') ? number / 1000 : number }
  summary.checks.matchIntro = !!(
    intro.initial && intro.initial.role === 'status' && String(intro.initial.text).includes('SÂN PHỦI') &&
    intro.initial.pausedAnimations > 0 && Number(intro.initial.cardOpacity) > 0.5 && introFits(intro.initial) &&
    String(intro.initial.animationName).includes('match-intro-lifetime') &&
    Number(intro.initial.duration) >= 2400 && cssSeconds(intro.initial.animationDuration) >= 2.4 &&
    intro.initial.skipButton && String(intro.initial.skipText).includes('Bỏ qua') && intro.initialSkipped &&
    intro.oneVsOne && String(intro.oneVsOne.text).includes('1v1') &&
    String(intro.oneVsOne.animationName).includes('match-intro-lifetime') && Number(intro.oneVsOne.duration) >= 2400 &&
    intro.oneVsOneAutoDismissed && Number.isFinite(intro.oneVsOneDismissMs) && intro.oneVsOneDismissMs >= 2000 &&
    intro.fiveVsFive && String(intro.fiveVsFive.text).includes('5v5') &&
    intro.fiveVsFivePhone && Number(intro.fiveVsFivePhone.cardOpacity) > 0.5 && introFits(intro.fiveVsFivePhone) &&
    intro.keySkipped && intro.reduced && intro.reduced.reduced === 'true' &&
    String(intro.reduced.animationName).includes('match-intro-reduced') && Number(intro.reduced.duration) === 1400 &&
    cssSeconds(intro.reduced.animationDuration) <= 1.5 && intro.reduced.skipButton &&
    intro.reduced.wipeDisplay === 'none' && intro.reduced.cardAnimationName === 'none' &&
    Number(intro.reduced.cardOpacity) > 0.5 && introFits(intro.reduced) &&
    intro.reducedSkipped && intro.mediaRestored
  )

  const lobby = summary.lobby
  const lobbyText = lobby.initial?.text ?? ''
  summary.checks.lobbyShown = !!(lobbyShown && lobby.initial && lobby.initial.heading === 'SÂN PHỦI' && lobby.initial.cta &&
    lobby.initial.role === 'lobby-title' && lobby.initial.focused && lobby.initial.football && lobby.initial.introChecked === true &&
    ['Sân phủi Sài Gòn', 'VÀO SÂN', 'BÁNH MÌ', 'XE ÔM', 'TRÀ ĐÁ', 'Kèo hôm nay', 'Mẹo sân phủi', 'Phím nhanh', 'Hiện màn giới thiệu'].every(token => lobbyText.includes(token)))
  summary.checks.lobbyNoSim = !!(lobbyShown && lobby.initial && !lobby.initial.canvas && lobby.initial.fieldPlayers === 0 && !lobby.initial.loading &&
    !lobby.initial.intro && !lobby.initial.goalMoment && !lobby.initial.devOverlay &&
    lobby.bridge && clockBefore === 180 && clockAfter === 180)
  summary.checks.lobbyModeSelect = !!(lobby.modes?.clicked3 && lobby.modes.state3?.size === 3 && !lobby.modes.state3?.canvas && lobby.modes.state3?.fieldPlayers === 0 &&
    String(lobby.modes.state3?.current).includes('3v3') && lobby.modes.clicked5 && lobby.modes.restored === 5)
  summary.checks.lobbyPhone = !!(lobby.phoneLandscape?.cta && fitsRect(lobby.phoneLandscape.ctaRect, lobby.phoneLandscape.viewport) &&
    fitsRect(lobby.phoneLandscape.panelRect, lobby.phoneLandscape.viewport) && lobby.phoneLandscape.text?.includes('VÀO SÂN') &&
    lobby.phonePortrait?.cta && fitsRect(lobby.phonePortrait.ctaRect, lobby.phonePortrait.viewport) &&
    fitsRect(lobby.phonePortrait.panelRect, lobby.phonePortrait.viewport) && !!lobby.phonePortrait?.heading && lobby.phonePortrait.text?.includes('VÀO SÂN'))
  summary.checks.lobbyReduced = !!(lobbyReducedActive && lobby.reduced?.active &&
    lobby.reduced.sun === 'none' && lobby.reduced.ball === 'none' && lobby.reduced.cta === 'none' && lobby.reduced.field === 'none')
  summary.checks.lobbyEntered = !!(lobby.entered?.keyActivated && lobby.entered?.ctaFocused && ready && summary.page?.webgl)

  const dev = summary.dev
  const overlayText = dev.overlay?.text ?? ''
  const devTokens = ['fps', 'ms', 'phase=', 'mode=5v5', 'size=5', 'difficulty=', 'clock=', 'number=#10', 'paused=', 'special=',
    'ball', 'human', 'controllingBall=', 'strikeKind=', 'charging=', 'shotAim=', 'restart kind=', 'kickoffTeam=', 'squad',
    'keeper home', 'keeper away', 'renderer calls=', 'tris=', 'geom=', 'tex=', 'programs=']
  const devCalls = Number(/renderer calls=(\d+)/.exec(overlayText)?.[1] ?? 0)
  const devTris = Number(/tris=(\d+)/.exec(overlayText)?.[1] ?? 0)
  summary.checks.devOverlay = !!(dev.overlay && dev.overlay.role === 'complementary' && dev.overlay.pointerEvents === 'none' &&
    overlayText !== (dev.overlayLater?.text ?? '') && devTokens.every(token => overlayText.includes(token)) &&
    devCalls > 0 && devTris > 0 && dev.overlay.buttons.some(label => label.includes('Copy JSON')))
  summary.checks.devHiddenByDefault = dev.hiddenByDefault === true
  summary.checks.devSkipLobby = !!(dev.ready && dev.skipLobby && dev.intro && dev.introSkipped && dev.bridge)
  summary.checks.devToggle = !!(dev.toggle?.hiddenByKey && dev.toggle?.chipText === 'DEV' && dev.toggle?.shownByChip &&
    dev.toggle?.hiddenByClose && dev.toggle?.shownByKey)
  summary.checks.devCopy = !!(dev.toggle?.copyClicked && /copy/i.test(dev.toggle?.copyStatus ?? ''))
  summary.checks.devInputSafe = !!(dev.movement && dev.movement.moved > 0.05 && dev.toggle?.pausedShown &&
    String(dev.toggle?.pausedOverlay).includes('paused=true') && dev.toggle?.resumed)
  summary.checks.devNoKeeper = dev.noKeeper === true
  summary.checks.pauseMenuButtons = !!(menuOpen && dev.pauseMenu && dev.pauseMenu.hasRestart && dev.pauseMenu.hasHome && dev.pauseMenu.hasDev &&
    dev.pauseMenu.hasIntro && dev.pauseMenu.introPressed && dev.pauseMenu.resumeFocused && dev.pauseMenu.devPressed &&
    dev.pauseMenu.labels.some(label => label.includes('Tiếp tục')) &&
    dev.pauseMenu.labels.some(label => label.includes('Chế độ')))
  summary.checks.pausePhone = !!(dev.pausePhone && fitsRect(dev.pausePhone.rect, dev.pausePhone.viewport))
  summary.checks.pauseDevToggle = !!(dev.devButton?.devOffClicked && dev.devButton?.devHiddenByPause &&
    dev.devButton?.devOnClicked && dev.devButton?.devShownByPause)
  summary.checks.pauseRestart = !!(dev.restart?.clicked && dev.restart?.settled && dev.restartIntro && dev.restartSkip?.clicked &&
    dev.restartIntroSkipped && dev.restartSkip?.charging === false && dev.restartSkip?.power === 0)
  summary.checks.introOption = !!(dev.rivalLobby?.introChecked === true && dev.rivalIntro?.offClicked && dev.rivalIntro?.storedOff &&
    dev.introSuppressed && dev.introSuppressed.seen === 0 && !dev.introSuppressed.intro &&
    dev.rivalIntro?.paused?.paused && dev.rivalIntro?.paused?.hasIntro && dev.rivalIntro?.paused?.pressed === false &&
    dev.rivalIntro?.onClicked && dev.rivalIntro?.storedOn && dev.rivalIntro?.restartClicked && dev.rivalIntro?.restartReady &&
    dev.rivalRestartIntro && dev.rivalRestartIntro.skipButton && dev.rivalIntro?.skipClicked && dev.rivalIntro?.skipped &&
    dev.rivalIntro?.skipState?.charging === false && dev.rivalIntro?.skipState?.power === 0)
  summary.checks.touchPause = !!(dev.touchPaused && dev.touchPause && dev.touchPause.hasResume && dev.touchPause.hasRestart &&
    dev.touchPause.hasHome && dev.touchPause.hasIntro && dev.touchPause.hasDev &&
    fitsRect(dev.touchPause.rect, dev.touchPause.viewport) &&
    dev.touchHome?.clicked && dev.touchHome?.lobby)
  summary.checks.pauseHomeLobby = !!(dev.home?.menuAgain && dev.home?.clicked && dev.home?.lobbyBack && dev.home?.clock1 === 180 &&
    dev.home?.state?.clock === 180 && dev.home?.state?.paused === false && dev.home?.state?.goals === 0 &&
    dev.home?.state?.away === 0 && dev.home?.state?.size === 5)
  summary.checks.pauseReenter = !!(dev.reenter?.clicked && dev.reenter?.ready && dev.reenter?.intro && dev.reenterIntroSkipped)
  summary.checks.devRivalChallenge = !!(dev.rival?.lobbyShown && dev.rivalLobby && !dev.rivalLobby.canvas &&
    String(dev.rivalLobby.current).includes('5 cú sút') && dev.rivalLobby.challengePressed &&
    dev.rival?.entered && dev.rival?.ready && dev.rivalChallenge?.size === 0 && dev.rivalChallenge?.challenge?.attempt === 0)
  summary.checks.webgl = summary.page.webgl && summary.page.contextLost === false
  // Render the actual cached Three.js player meshes for close-up visual review.
  step('character lineup')
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
  summary.characters = await evaluate(`(async () => {
    const THREE = await import('/node_modules/.vite/deps/three.js')
    const { buildPlayer, disposeSkeletons } = await import('/src/game/entities/player/PlayerRig.ts')
    const { pauseMatch } = await import('/src/game/systems/Match.ts')
    pauseMatch()
    const host = document.createElement('div')
    host.id = 'character-review'
    host.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#e8e5d8'
    document.body.append(host)
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    renderer.setSize(1280, 800)
    renderer.setPixelRatio(1)
    host.append(renderer.domElement)
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#e8e5d8')
    scene.add(new THREE.HemisphereLight('#fff7e1', '#66776b', 2.3))
    const sun = new THREE.DirectionalLight('#fff0d4', 2.6)
    sun.position.set(-3, 6, 5)
    scene.add(sun)
    const specs = [['home',4],['home',7],['home',9],['home',10],['goalkeeper',1],['away',4],['away',7],['away',9],['away',10],['goalkeeper',1,'#38A9C2']]
    const models = specs.map(([team, number, color]) => buildPlayer(team, number, color))
    const counts = models.map((model, i) => {
      let triangles = 0, meshes = 0
      model.traverse(object => {
        if (!object.isMesh) return
        meshes++
        triangles += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3
      })
      return { team: specs[i][0], number: specs[i][1], triangles, meshes }
    })
    for (let i = 0; i < specs.length; i++) {
      const label = document.createElement('span')
      label.textContent = (i < 5 ? 'ĐỘI ĐỎ' : 'ĐỘI XANH') + ' · #' + specs[i][1]
      label.style.cssText = 'position:absolute;color:#243c32;font:700 14px sans-serif;left:' + (i % 5 * 256 + 18) + 'px;top:' + (Math.floor(i / 5) * 400 + 18) + 'px'
      host.append(label)
    }
    const render = close => {
      renderer.setScissorTest(true)
      for (let i = 0; i < models.length; i++) {
        const model = models[i]
        scene.add(model)
        const halfHeight = close ? 0.34 : 1.07
        const camera = new THREE.OrthographicCamera(-halfHeight * .64, halfHeight * .64, halfHeight, -halfHeight, .1, 20)
        camera.position.set(close ? .35 : .8, close ? 1.61 : 1.2, 4)
        camera.lookAt(0, close ? 1.61 : .91, 0)
        renderer.setViewport(i % 5 * 256, (1 - Math.floor(i / 5)) * 400, 256, 400)
        renderer.setScissor(i % 5 * 256, (1 - Math.floor(i / 5)) * 400, 256, 400)
        renderer.render(scene, camera)
        scene.remove(model)
      }
    }
    window.__characterReview = { render, cleanup: () => { models.forEach(disposeSkeletons); renderer.dispose(); host.remove() } }
    render(false)
    return counts
  })()`)
  await shot('20-character-lineup.png')
  await evaluate(`window.__characterReview.render(true)`)
  await shot('21-character-hair-faces.png')
  await evaluate(`window.__characterReview.cleanup(); delete window.__characterReview`)
  summary.checks.characterMeshBudget = summary.characters.length === 10 && summary.characters.every(model => model.triangles <= 8000 && model.meshes <= 2)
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
  summary.fatal = { step: lastStep, message: String(error), chromeExit, chromeStderr: chromeStderr.slice(-800) }
  summary.pass = false
  try { writeFileSync(join(outDir, 'summary.json'), JSON.stringify(summary, null, 2)) } catch { /* best effort */ }
  console.error(`browser-check failed at step "${lastStep}":`, error)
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
