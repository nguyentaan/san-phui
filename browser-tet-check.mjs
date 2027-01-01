// Targeted seasonal-theme browser check; reuses the existing CDP harness style.
// Usage: node browser-check.mjs [--url http://127.0.0.1:5173/] [--out <screenshot dir>] [--no-serve]
// Checks desktop and mobile lobby, rendered 5v5, seasonal mesh budget and opt-out.
// Screenshots and summary.json are written to the output folder; --poster captures clean game art.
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
const timeOfDay = option('--time', 'night')
const mapId = option('--map', 'saigon-night')
const street = mapId === 'saigon-street'
if (!['saigon-night', 'saigon-street'].includes(mapId)) throw new Error('Unknown map')
if (!['day', 'night'].includes(timeOfDay)) throw new Error('Use --time day or --time night')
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
  serverProcess = spawn('npm', ['run', 'dev', '--', '--host', '127.0.0.1', '--port', new URL(url).port || '5173', '--strictPort'], {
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
  on('Log.entryAdded', event => { if (event.entry?.level === 'error') summary.errors.push({text:event.entry.text,url:event.entry.url,source:event.entry.source}) })
  // Changing mode after the clock has started asks window.confirm(); accept it.
  on('Page.javascriptDialogOpening', () => { void send('Page.handleJavaScriptDialog', { accept: true }) })
  await send('Runtime.enable')
  await send('Page.enable')
  await send('Log.enable')
  if (args.includes('--touch')) await send('Emulation.setTouchEmulationEnabled', {enabled:true,maxTouchPoints:1})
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

  const waitFor = async (check, timeout=50000) => {
    const end=Date.now()+timeout
    while(Date.now()<end){ if(await check())return true; await sleep(200) }
    throw new Error('Timed out waiting for browser readiness')
  }
  const setUrl = async (flags) => {
    const target=new URL(url)
    Object.entries(flags).forEach(([k,v])=>target.searchParams.set(k,v))
    await send('Page.navigate',{url:target.toString()})
  }
  step('Tet lobby desktop / phone')
  await setUrl({tet:'1',intro:'0',skipLobby:'0',time:timeOfDay === 'day' ? 'night' : 'day'})
  await waitFor(()=>evaluate("!!document.querySelector('.street-lobby[data-tet=true]')"))
  await evaluate(`(()=>{const select=document.querySelector('.lobby-map-select select');select.value='${mapId}';select.dispatchEvent(new Event('change',{bubbles:true}));return true})()`)
  await waitFor(()=>evaluate(`document.querySelector('.street-lobby')?.dataset.map==='${mapId}'`))
  summary.selectedMap=await evaluate(`localStorage.getItem('san-phui-map')`)
  await evaluate(`document.querySelector('.lobby-time-select button:${timeOfDay==='day'?'first':'last'}-child').click()`)
  await waitFor(()=>evaluate(`document.querySelector('.street-lobby').dataset.time==='${timeOfDay}'`))
  summary.selected=await evaluate(`localStorage.getItem('san-phui-time-of-day')`)
  // Reload without the preview override to verify storage actually drives the choice.
  await setUrl({tet:'1',intro:'0',skipLobby:'0'})
  await waitFor(()=>evaluate(`document.querySelector('.street-lobby')?.dataset.time==='${timeOfDay}'`))
  await evaluate(`Promise.all([document.fonts.load('700 italic 24px "Tet Display"'),document.fonts.load('700 24px "Tet Serif"'),document.fonts.load('700 24px "Tet Body"')]).then(()=>true)`)
  await sleep(240)
  if (street) await evaluate(`(async()=>{const img=new Image();img.src='/maps/saigon-street/poster-${timeOfDay}.webp';await img.decode();return img.naturalWidth>0})()`)
  await shot('tet-lobby.png')
  const inspectLobby=()=>evaluate(`(()=>{const root=document.querySelector('.street-lobby'),cta=root?.querySelector('.lobby-cta'),r=cta?.getBoundingClientRect(),mr=root?.querySelector('.lobby-map-select select')?.getBoundingClientRect();return {theme:root?.dataset.tet,map:root?.dataset.map,mapValue:root?.querySelector('.lobby-map-select select')?.value,mapControl:!!mr&&mr.left>=0&&mr.right<=innerWidth&&mr.bottom<=innerHeight,height:mr?.height,coarse:matchMedia('(pointer:coarse)').matches,glbs:performance.getEntriesByType('resource').filter(e=>e.name.endsWith('.glb')).length,time:root?.dataset.time,active:root?.querySelector('.lobby-time-select button[aria-pressed=true]')?.textContent.trim(),mascot:!!root?.querySelector('.tet-goat'),canvas:!!document.querySelector('canvas'),cta:!!r&&r.right<=innerWidth+2&&r.left>=-2&&r.bottom<=innerHeight+2,scrollWidth:root?.scrollWidth,viewport:innerWidth,displayFont:Array.from(document.fonts).some(f=>f.family.includes('Tet Display')&&f.status==='loaded'), poster:getComputedStyle(root.querySelector('.lobby-scene')).backgroundImage.includes('${street ? (timeOfDay === 'day' ? 'poster-day.webp' : 'poster-night.webp') : (timeOfDay === 'day' ? 'saigon-poster-day.webp' : 'saigon-poster.webp')}')}})()`)
  summary.lobby.desktop=await inspectLobby()
  await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:false})
  await shot('tet-lobby-landscape.png');summary.lobby.landscape=await inspectLobby()
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false})
  await shot('tet-lobby-portrait.png');summary.lobby.portrait=await inspectLobby()
  await send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false})
  if (args.includes('--lobby-only')) {
    const desktop = summary.lobby.desktop
    summary.checks = {
      selected: desktop.map === mapId && desktop.mapValue === mapId && desktop.time === timeOfDay,
      poster: desktop.poster && desktop.glbs === 0 && !desktop.canvas,
      phone: [summary.lobby.landscape,summary.lobby.portrait].every(l=>l.cta&&l.mapControl&&(!args.includes('--touch')||(l.coarse&&l.height>=44))),
    }
    summary.pass = Object.values(summary.checks).every(Boolean)
    writeFileSync(join(outDir,'summary.json'),JSON.stringify(summary,null,2))
    console.log(JSON.stringify(summary.checks))
    if (!summary.pass) process.exitCode=1
    return
  }
  step('5v5 Tet kickoff')
  await evaluate("document.querySelector('.lobby-cta').click()")
  await waitFor(()=>evaluate("!!document.querySelector('canvas') && !!window.__sanPhuiRuntime && !document.getElementById('loading')"))
  // Entering from the lobby removes the old loading card before the canvas mounts.
  // Wait for the actual WebGL scene and a composed 5v5 frame, not only the canvas DOM.
  await waitFor(()=>evaluate(`(async()=>{
    const {getDevScene}=await import('/src/game/core/DevInspector.ts')
    const b=getDevScene()
    return !!b?.scene.getObjectByName('tet-dinh-mui-decor')&&b.gl.info.render.triangles>100000&&(!${street}||!!b.scene.getObjectByName('saigon-street-buildings'))
  })()`), 90000)
  await sleep(450)
  summary.rendered=await evaluate(`(async()=>{
    const {getDevScene}=await import('/src/game/core/DevInspector.ts')
    const b=getDevScene();if(!b)return null
    const m=b.scene.getObjectByName('tet-dinh-mui-decor')
    const streetMesh=b.scene.getObjectByName('saigon-street-buildings')
    return {streetTriangles:streetMesh?.geometry.index.count/3||0,glbs:performance.getEntriesByType('resource').filter(e=>e.name.endsWith('.glb')).length,background:m?.material?.color ? b.gl.getClearColor(m.material.color.clone()).getHexString() : null,drawCalls:b.gl.info.render.calls,triangles:b.gl.info.render.triangles,decorTriangles:m?.geometry.attributes.position.count/3, name:m?.name, webgl:!b.gl.getContext().isContextLost()}
  })()`)
  await shot('tet-match.png')
  if(args.includes('--poster')){
    step('render clean poster from existing 3D scene')
    const data=await evaluate(`(async()=>{
      const {getDevScene}=await import('/src/game/core/DevInspector.ts')
      const b=getDevScene(), c=b.camera.clone()
      if (${street}) { c.position.set(-4.6,4.7,-.5);c.lookAt(-3.2,3.4,-21);c.fov=47 }
      else { c.position.set(-9,5.4,21);c.lookAt(-1.5,2.4,-10);c.fov=48 }
      c.updateProjectionMatrix()
      const hidden=[]
      b.scene.traverse(o=>{ if((o.isSprite || (${street} && o.name==='tet-dinh-mui-decor')) && o.visible){hidden.push(o);o.visible=false} })
      b.gl.render(b.scene,c)
      const png=b.gl.domElement.toDataURL('image/png')
      hidden.forEach(o=>o.visible=true)
      return png.split(',')[1]
    })()`)
    writeFileSync(join(outDir,'tet-poster.png'),Buffer.from(data,'base64'))
    summary.screenshots.push(join(outDir,'tet-poster.png'))
  }
  step('theme opt-out')
  await setUrl({tet:'0',skipLobby:'0',intro:'0'})
  await waitFor(()=>evaluate("!!document.querySelector('.street-lobby[data-tet=false]')"))
  summary.lobby.off=await inspectLobby()
  summary.checks={time:summary.selected===timeOfDay&&summary.lobby.desktop.time===timeOfDay&&summary.lobby.desktop.active===(timeOfDay==='day'?'Ngày':'Đêm')&&summary.rendered?.background===(timeOfDay==='day'?'8fd0f5':'151c3b'),match:!!summary.rendered?.webgl&&summary.rendered?.decorTriangles>0&&summary.rendered?.decorTriangles<13000&&summary.rendered?.drawCalls>0&&summary.rendered?.drawCalls<=200&&summary.rendered?.triangles>100000&&summary.rendered?.triangles<=200000,lobby:summary.lobby.desktop.mascot&&summary.lobby.desktop.cta&&!summary.lobby.desktop.canvas&&summary.lobby.desktop.displayFont&&summary.lobby.desktop.poster,phone:[summary.lobby.landscape,summary.lobby.portrait].every(l=>l.cta&&l.mapControl&&(!args.includes('--touch')||(l.coarse&&l.height>=44))),off:summary.lobby.off.theme==='false'&&!summary.lobby.off.mascot&&(!street||summary.lobby.off.poster)&& (street||!summary.lobby.off.poster)}
  summary.checks.map=summary.lobby.desktop.map===mapId&&summary.lobby.desktop.mapValue===mapId&&summary.lobby.desktop.glbs===0&&(street?summary.selectedMap===mapId&&summary.rendered.streetTriangles>10000&&summary.rendered.glbs===4:summary.rendered.streetTriangles===0&&summary.rendered.glbs===0)
  summary.checks.noAppErrors=summary.errors.every(e=>typeof e==='object'&&typeof e.url==='string'&&/fonts\.(googleapis|gstatic)\.com/.test(e.url))
  summary.pass=Object.values(summary.checks).every(Boolean)
  writeFileSync(join(outDir,'summary.json'),JSON.stringify(summary,null,2))
  console.log(JSON.stringify({checks:summary.checks,rendered:summary.rendered,lobby:summary.lobby,errors:summary.errors},null,2))
  if(!summary.pass)process.exitCode=1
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
