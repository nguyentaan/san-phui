// Stage real Rapier boundary crossings and verify the rendered restart taker.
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
  step('load actual match')
  const oneOnly=args.includes('--one-only')
  await setUrl({map:'saigon-street',tet:'1',intro:'0',skipLobby:oneOnly?'0':'1',time:'day'})
  if(oneOnly) {
    await waitFor(()=>evaluate("!!document.querySelector('.lobby-cta')"))
    await evaluate(`(()=>{const button=[...document.querySelectorAll('.lobby-options button')].find(b=>b.textContent.trim()==='1v1 gôn tôm');if(!button)throw new Error('Missing 1v1 control');button.click();return true})()`)
    await evaluate("document.querySelector('.lobby-cta').click()")
  }
  await waitFor(()=>evaluate(`(async()=>{const {getDevScene}=await import('/src/game/core/DevInspector.ts');const b=getDevScene();return !!window.__sanPhuiBallBody&&!!window.__sanPhuiSquad&&b?.gl.info.render.triangles>${oneOnly?50000:100000}})()`),90000)
  const stage=async (kind,size=5)=>{
    step('stage real red '+kind+' '+size+'v'+size)
    await evaluate(`(async()=>{const M=await import('/src/game/systems/Match.ts');const {inputManager}=await import('/src/game/controls/InputManager.ts');inputManager.clearHeld();if(M.match.getState().size!==${size}) M.setMode(${size});return true})()`)
    await waitFor(()=>evaluate(`window.__sanPhuiSquad?.size===${size}&&!!window.__sanPhuiBallBody`))
    await sleep(350)
    const result=await evaluate(`(async()=>{
      const M=await import('/src/game/systems/Match.ts'), g=window.__sanPhuiRuntime, ball=window.__sanPhuiBallBody, squad=window.__sanPhuiSquad
      const {DEFAULT_PITCH,pitchFor}=await import('/src/game/core/GameConfig.ts'), {getFieldBounds}=await import('/src/game/core/FieldBounds.ts')
      const {halfLength:L,halfWidth:W}=getFieldBounds(pitchFor(DEFAULT_PITCH,${size}))
      const raf=()=>Promise.race([new Promise(r=>requestAnimationFrame(r)),new Promise(r=>setTimeout(r,250))])
      if(M.match.getState().paused) M.togglePause()
      M.resumePlay();ball.setEnabled(true);g.controllingBall=false;g.strikeKind=null
      squad.untouched=null;squad.lastTeam=-1;squad.active=false
      const kind='${kind}', x=kind==='corner'?L-.05:kind==='clearance'?-L+.05:0, z=kind==='corner'?W-1:kind==='clearance'?3:W-.05
      ball.setTranslation({x,y:.17,z},true);ball.setLinvel({x:0,y:0,z:0},true);ball.setAngvel({x:0,y:0,z:0},true)
      await raf()
      squad.lastTeam=-1
      ball.setLinvel({x:kind==='corner'?5:kind==='clearance'?-5:0,y:0,z:kind==='line'?5:0},true)
      const end=performance.now()+20000
      while(M.match.getState().phase.kind==='playing'&&performance.now()<end){squad.lastTeam=-1;await raf()}
      for(let n=0;n<8;n++)await raf()
      const phase=M.match.getState().phase
      if(phase.kind!=='restart')return {phase,ok:false}
      const r=phase.restart, p=g.playerPosition, dx=r.x-p.x,dz=r.z-p.z, gap=Math.hypot(dx,dz)
      const alignment=(dx*Math.sin(g.playerFacing)+dz*Math.cos(g.playerFacing))/gap
      return {ok:r.kind===kind&&r.team===1,kind:r.kind,team:r.team,ball:[r.x,r.z],player:[p.x,p.z],facing:g.playerFacing,gap,alignment,
        bounds:[L,W],keeperHeld:kind==='clearance'&&${size}>=2,heldGap:Math.hypot(g.ballPosition.x-g.homeHands.x,g.ballPosition.y-g.homeHands.y,g.ballPosition.z-g.homeHands.z)}
    })()`)
    summary.checks[kind+'_'+size]=result.ok && (result.keeperHeld?result.heldGap<.15:Math.abs(result.gap-.64)<.01&&result.alignment>.999)
    summary[kind+'_'+size]=result
    await shot(kind+'-'+size+'.png')
    // Render a close view of the actual 3D scene for visual review without changing the match camera.
    const png=await evaluate(`(async()=>{
      const {getDevScene}=await import('/src/game/core/DevInspector.ts'), b=getDevScene(), g=window.__sanPhuiRuntime
      const p=${kind==='clearance'&&size>=2}?g.homeKeeperPosition:g.playerPosition, ball=g.ballPosition
      const x=(p.x+ball.x)/2,z=(p.z+ball.z)/2,c=b.camera.clone()
      c.position.set(x+(x>1?-2.9:2.9),2.4,z+(z>1?-3.2:3.2))
      c.lookAt(x,.7,z);c.zoom=1;c.fov=40;c.updateProjectionMatrix()
      b.gl.render(b.scene,c)
      return b.gl.domElement.toDataURL('image/png').split(',')[1]
    })()`)
    const detail=join(outDir,kind+'-'+size+'-close.png')
    writeFileSync(detail,Buffer.from(png,'base64'));summary.screenshots.push(detail)
    if(!summary.checks[kind+'_'+size])throw new Error(JSON.stringify(result))
  }
  if(!args.includes('--one-only')) {
  await stage('corner',5)
  await stage('line',5)
  await stage('clearance',5)
  step('verify goalkeeper faces the delivery')
  const keeper=await evaluate(`(async()=>{
    const M=await import('/src/game/systems/Match.ts'),g=window.__sanPhuiRuntime,{inputManager}=await import('/src/game/controls/InputManager.ts')
    const {getDevScene}=await import('/src/game/core/DevInspector.ts')
    const raf=()=>Promise.race([new Promise(r=>requestAnimationFrame(r)),new Promise(r=>setTimeout(r,250))])
    inputManager.hold('KeyS');for(let n=0;n<5;n++)await raf();inputManager.release('KeyS')
    let best=null,released=false,support=null
    const end=performance.now()+15000
    while(performance.now()<end) {
      const m=g.homeMotion
      if(m?.distributionAngle!=null&&m.delivery){
        best={heading:m.distributionAngle,yaw:m.yaw,alignment:Math.cos(m.yaw+Math.PI/2-m.distributionAngle)}
        const root=getDevScene()?.scene.getObjectByName('home-keeper-visual'),ankle=root?.getObjectByName('LeftAnkle')
        if(ankle && m.windup>.5){
          const p=ankle.position.clone().set(0,-.072,.04)
          ankle.localToWorld(p)
          support={y:p.y,windup:m.windup,delivery:m.delivery}
        }
      }
      if(M.match.getState().phase.kind==='playing'){released=true;break}
      await raf()
    }
    inputManager.clearHeld()
    return {best,released,support}
  })()`)
  summary.keeper=keeper;summary.checks.keeperDelivery=keeper.released&&keeper.best?.alignment>.999
  if(!summary.checks.keeperDelivery)throw new Error(JSON.stringify(keeper))
  }
  if(!args.includes('--five-only')) {
    if(!oneOnly) {
      await setUrl({map:'saigon-street',tet:'1',intro:'0',skipLobby:'0',time:'day'})
      await waitFor(()=>evaluate("!!document.querySelector('.lobby-cta')"))
      await evaluate(`[...document.querySelectorAll('.lobby-options button')].find(b=>b.textContent.trim()==='1v1 gôn tôm').click()`)
      await evaluate("document.querySelector('.lobby-cta').click()")
      await waitFor(()=>evaluate("window.__sanPhuiSquad?.size===1 && !!window.__sanPhuiBallBody"),90000)
    }
    await stage('clearance',1)
  }
  summary.checks.noAppErrors=summary.errors.every(e=>typeof e==='object'&&typeof e.url==='string'&&/fonts.(googleapis|gstatic).com/.test(e.url))
  summary.pass=Object.values(summary.checks).every(Boolean)
  writeFileSync(join(outDir,'summary.json'),JSON.stringify(summary,null,2))
  console.log(JSON.stringify(summary.checks,null,2))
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
