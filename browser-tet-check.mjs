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
const matchOnly = args.includes('--match-only')
const livingCheck = args.includes('--living-check')
const keeperRecoveryCheck = args.includes('--keeper-recovery-check')
const keeperNaturalCheck = args.includes('--keeper-natural-check')
const passAnimationCheck = args.includes('--pass-animation-check')
const tetEnabled = !args.includes('--tet-off')
if (!tetEnabled && !matchOnly) throw new Error('--tet-off requires --match-only')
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
    passAnimationCheck ? '--window-size=800,450' : '--window-size=1280,800', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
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
  const inspectLobby=()=>evaluate(`(()=>{const root=document.querySelector('.street-lobby'),cta=root?.querySelector('.lobby-cta'),r=cta?.getBoundingClientRect(),mr=root?.querySelector('.lobby-map-select select')?.getBoundingClientRect();return {theme:root?.dataset.tet,map:root?.dataset.map,mapValue:root?.querySelector('.lobby-map-select select')?.value,mapControl:!!mr&&mr.left>=0&&mr.right<=innerWidth&&mr.bottom<=innerHeight,height:mr?.height,coarse:matchMedia('(pointer:coarse)').matches,glbs:performance.getEntriesByType('resource').filter(e=>e.name.endsWith('.glb')).length,time:root?.dataset.time,active:root?.querySelector('.lobby-time-select button[aria-pressed=true]')?.textContent.trim(),mascot:!!root?.querySelector('.tet-goat'),canvas:!!document.querySelector('canvas'),cta:!!r&&r.right<=innerWidth+2&&r.left>=-2&&r.bottom<=innerHeight+2,scrollWidth:root?.scrollWidth,viewport:innerWidth,displayFont:Array.from(document.fonts).some(f=>f.family.includes('Tet Display')&&f.status==='loaded'), poster:getComputedStyle(root.querySelector('.lobby-scene')).backgroundImage.includes('${street ? (timeOfDay === 'day' ? 'poster-day.webp' : 'poster-night.webp') : (timeOfDay === 'day' ? 'saigon-poster-day.webp' : 'saigon-poster.webp')}')}})()`)
  if (!matchOnly) {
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
  }
  step('5v5 Tet kickoff')
  if (matchOnly) await setUrl({tet:tetEnabled?'1':'0',intro:'0',skipLobby:'1',map:mapId,time:timeOfDay})
  else await evaluate("document.querySelector('.lobby-cta').click()")
  await waitFor(()=>evaluate("!!document.querySelector('canvas') && !!window.__sanPhuiRuntime && !document.getElementById('loading')"))
  // Entering from the lobby removes the old loading card before the canvas mounts.
  // Wait for the actual WebGL scene and a composed 5v5 frame, not only the canvas DOM.
  await waitFor(()=>evaluate(`(async()=>{
    const {getDevScene}=await import('/src/game/core/DevInspector.ts')
    const b=getDevScene()
    return !!b&&!!b.scene.getObjectByName('tet-dinh-mui-decor')===${tetEnabled}&&!!b.scene.getObjectByName('neighbourhood-wrap')&&b.gl.info.render.triangles>100000&&(!${street}||!!b.scene.getObjectByName('saigon-street-buildings'))
  })()`), 90000)
  await sleep(450)
  summary.rendered=await evaluate(`(async()=>{
    const {getDevScene}=await import('/src/game/core/DevInspector.ts')
    const b=getDevScene();if(!b)return null
    const m=b.scene.getObjectByName('tet-dinh-mui-decor')
    const streetMesh=b.scene.getObjectByName('saigon-street-buildings')
    return {wrapTriangles:b.scene.getObjectByName('neighbourhood-wrap')?.geometry.index.count/3||0,streetTriangles:streetMesh?.geometry.index.count/3||0,glbs:performance.getEntriesByType('resource').filter(e=>e.name.endsWith('.glb')).length,background:b.gl.getClearColor(b.scene.getObjectByName('neighbourhood-wrap').material.color.clone()).getHexString(),drawCalls:b.gl.info.render.calls,triangles:b.gl.info.render.triangles,decorTriangles:m?m.geometry.attributes.position.count/3:0, name:m?.name, webgl:!b.gl.getContext().isContextLost()}
  })()`)
  await shot('tet-match.png')
  if(livingCheck){
    step('living neighbourhood movement and performance')
    // Hold the imported module handles in the page. Subsequent CDP evaluations
    // return synchronous values, avoiding async promise collection at pause/remount.
    await evaluate(`(async()=>{
      const {getDevScene}=await import('/src/game/core/DevInspector.ts')
      const M=await import('/src/game/systems/Match.ts')
      const snapshot=()=>{
        const b=getDevScene(),s=b.scene
        const a=s.getObjectByName('ambient-scooter-a'),d=s.getObjectByName('ambient-scooter-b'),f=s.getObjectByName('ambient-flag'),w=s.getObjectByName('ambient-wires'),p=s.getObjectByName('ambient-steam')
        const arm=s.getObjectByName('npc-4-arm-1'),glass=s.getObjectByName('npc-8-arm-1'),vendor=s.getObjectByName('npc-14-arm-1')
        if(!a||!d||!f||!w||!p||!arm||!glass||!vendor)return null
        return {a:a.position.toArray(),b:d.position.toArray(),flag:f.geometry.attributes.position.getZ(10),
          wire:w.geometry.attributes.position.getZ(18),steam:p.material.uniforms.time.value,glow:!!s.getObjectByName('ambient-shop-glow'),
          clap:arm.rotation.x,drink:glass.rotation.x,vendor:vendor.rotation.x,pose:arm.rotation.z}
      }
      window.__livingCheck={
        snapshot,
        pause:value=>{if(M.match.getState().paused!==value)M.togglePause();return M.match.getState().paused},
        score:()=>{M.resumePlay();M.score('goal');return M.match.getState().phase.kind},
        reset:()=>{M.resetPlay();return true},
        closeUp:()=>{
          const b=getDevScene(),c=b.camera.clone(),p=b.scene.getObjectByName('ambient-scooter-a')
          const pos=p.position
          c.position.set(pos.x+(pos.x<0?5.5:-5.5),3.8,pos.z+6);c.lookAt(pos.x,1.0,pos.z);c.fov=42;c.zoom=1;c.updateProjectionMatrix()
          b.gl.render(b.scene,c);return b.gl.domElement.toDataURL('image/png').split(',')[1]
        },
        geometry:()=>{
          const b=getDevScene(),root=b.scene.getObjectByName('living-neighbourhood')
          let meshes=0,triangleCount=0,points=0,shadow=0
          root.traverseVisible(o=>{if(o.isMesh){meshes++;triangleCount+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;if(o.castShadow)shadow++}else if(o.isPoints)points+=o.geometry.attributes.position.count})
          return {meshes,triangleCount,points,shadow}
        }
      }
      return true
    })()`)
    const snapshot=()=>evaluate('window.__livingCheck.snapshot()',false)
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
    const distance=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2])
    const first=await snapshot()
    if(!first)throw new Error('Missing living scenery or crowd joints')
    let moving
    await waitFor(async()=>{moving=await snapshot();return !!moving&&moving.steam>first.steam+.18&&distance(first.a,moving.a)>.18&&Math.abs(first.flag-moving.flag)>.0001&&Math.abs(first.wire-moving.wire)>.0001&&Math.abs(first.vendor-moving.vendor)>.0001},35000)
    summary.living={first,moving,traffic:distance(first.a,moving.a),wind:Math.abs(first.flag-moving.flag),nightGlow:moving.glow}
    const pause=value=>evaluate(`window.__livingCheck.pause(${value})`,false)
    await pause(true);await sleep(350)
    const frozen=await snapshot();await sleep(750);const frozen2=await snapshot()
    summary.living.paused=same(frozen,frozen2)
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
    await sleep(300);await pause(false);await sleep(350)
    const reduced=await snapshot();await sleep(700);summary.living.reduced=same(reduced,await snapshot())
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]})
    await waitFor(async()=>{const v=await snapshot();return v.steam>reduced.steam+.10},25000)
    await evaluate('window.__livingCheck.score()',false)
    let cheer
    await waitFor(async()=>{cheer=await snapshot();return cheer.clap<-.65},30000)
    summary.living.clap=cheer.clap
    await evaluate('window.__livingCheck.reset()',false)
    await sleep(400)
    // Actual WebGL close view follows a moving scooter for visual review.
    summary.living.geometry=await evaluate('window.__livingCheck.geometry()',false)
    const data=await evaluate('window.__livingCheck.closeUp()',false)
    const f=join(outDir,'ambient-scooter.png');writeFileSync(f,Buffer.from(data,'base64'));summary.screenshots.push(f)
  }
  if(passAnimationCheck){
    step('moving dribble, real pass and return to stride')
    await evaluate(`(async()=>{
      const M=await import('/src/game/systems/Match.ts')
      const {inputManager}=await import('/src/game/controls/InputManager.ts')
      const {BALL_CONFIG}=await import('/src/game/core/AssetConfig.ts')
      const {getDevScene}=await import('/src/game/core/DevInspector.ts')
      const g=window.__sanPhuiRuntime,ball=window.__sanPhuiBallBody,squad=window.__sanPhuiSquad
      const test={state:'idle',trace:[],result:null}
      window.__passAnimationTest=test
      const motionState=()=>{
        const human=window.__sanPhuiAnimation?.human
        const controlled=M.match.getState().number
        const oldBot=squad.players.find(p=>p.side===1&&p.number===test.passer)
        const passer=controlled===test.passer?human:oldBot?.playback
        const actor=controlled===test.passer?g.playerPosition:oldBot
        const speed=controlled===test.passer?Math.hypot(g.playerVelocity.x,g.playerVelocity.z):Math.hypot(oldBot?.vx??0,oldBot?.vz??0)
        let joint=null,renderedSource=null
        getDevScene().scene.traverse(o=>{
          if(!o.userData.animationState)return
          let a=o
          while(a&&!['human-player',String(test.passer)].includes(a.name))a=a.parent
          if(a?.name===(controlled===test.passer?'human-player':String(test.passer))){joint=o.getObjectByName('LeftThigh')?.quaternion.toArray();renderedSource=o.userData.animationState.source}
        })
        return {controlled,passer:test.passer,kind:M.match.getState().phase.kind,held:g.controllingBall,action:g.action,actionTime:g.actionTime,
          consumed:g.ballActionConsumed,id:g.strikeId,strikeKind:g.strikeKind,clip:passer?.clip,source:passer?.source??renderedSource,time:passer?.time,duration:passer?.duration,
          strikeBy:g.humanPassStrikeNumber,strikeById:g.humanPassStrikeId,
          requested:passer?.requested,speed,x:actor?.x,z:actor?.z,joint,humanClip:human?.clip,botRequest:oldBot?.animation.current}
      }
      test.start=()=>{
        if(M.match.getState().paused)M.togglePause()
        M.resumePlay();inputManager.clearHeld()
        const p=g.playerPosition
        ball.setEnabled(true);ball.setTranslation({x:p.x+.75,y:BALL_CONFIG.radius+.01,z:p.z},true)
        ball.setLinvel({x:0,y:0,z:0},true);ball.setAngvel({x:0,y:0,z:0},true)
        g.ballPosition.copy(ball.translation());g.ballVelocity.set(0,0,0)
        g.controllingBall=true;g.resetBall=false;g.curveTime=0
        for(const actor of squad.players){
          actor.cooldown=actor.side<0?100:0
          if(actor.side<0){actor.x=p.x+12;actor.z=actor.number}
        }
        const mate=squad.players.find(p=>p.side===1)
        if(mate){mate.x=p.x+4.8;mate.z=p.z}
        test.passer=M.match.getState().number;test.initialId=g.strikeId
        inputManager.hold('ArrowRight');inputManager.hold('KeyZ');test.state='dribble'
        let sinceStrike=0,warm=0,receivedFrames=0,arrivalStaged=false
        const started=performance.now()
        const end=(reason)=>{inputManager.clearHeld();test.result={reason,passer:test.passer,trace:test.trace};test.state=reason==='done'?'done':'failed'}
        const tick=()=>{
          try{
            const a=motionState();test.trace.push(a)
            if(test.state==='dribble'){
              if(a.held&&a.speed>1.0){warm++;if(warm>=2){inputManager.hold('KeyS');test.state='charge'}}
            } else if(test.state==='charge'&&g.charging&&g.shotPower>.12){inputManager.release('KeyS');test.state='release'}
            else if(test.state==='release'&&a.id!==test.initialId&&a.strikeKind==='pass'){
              test.state='afterPass'
              // Slow headless renderers can simulate seconds of ball travel between
              // game frames. Preserve the actual release sample, then stage an
              // in-play waiting spot so the animation timer can be observed.
              const waiting={x:Math.max(-8,Math.min(8,g.playerPosition.x-4)),y:BALL_CONFIG.radius+.01,z:g.playerPosition.z+3}
              ball.setTranslation(waiting,true);ball.setLinvel({x:0,y:0,z:0},true);ball.setAngvel({x:0,y:0,z:0},true)
              g.ballPosition.copy(waiting);g.ballVelocity.set(0,0,0);g.controllingBall=false;squad.locked=1
            }
            if(test.state==='afterPass'){
              sinceStrike++
              if(a.controlled!==test.passer){
                receivedFrames++
                if(receivedFrames>=5){end('done');return}
              } else if(!a.action&&!arrivalStaged&&sinceStrike>3){
                // Stage the arrival of the already released pass at its real
                // selected teammate. The normal Squad.update / handoff consumes it.
                const mate=squad.receiver??squad.players.find(p=>p.side===1)
                if(mate){
                  arrivalStaged=true;mate.cooldown=0;squad.receiver=mate;squad.receiveTime=1.4;squad.locked=0
                  const spot={x:mate.x+.35,y:BALL_CONFIG.radius+.01,z:mate.z}
                  ball.setTranslation(spot,true);ball.setLinvel({x:0,y:0,z:0},true);ball.setAngvel({x:0,y:0,z:0},true)
                  g.ballPosition.copy(spot);g.ballVelocity.set(0,0,0);g.controllingBall=false
                }
              }
              if(sinceStrike>=26||a.kind!=='playing'){end('done');return}
            }
            if(test.state!=='afterPass'){
              // Keep only the staged initial dribble in reach while the actual
              // input/charge/contact loop runs; never move the released ball.
              const p=g.playerPosition,f=g.playerFacing
              const spot={x:p.x+Math.sin(f)*.66,y:BALL_CONFIG.radius+.01,z:p.z+Math.cos(f)*.66}
              if(M.match.getState().phase.kind!=='playing')M.resumePlay()
              ball.setEnabled(true);ball.setTranslation(spot,true);ball.setLinvel({x:g.playerVelocity.x,y:0,z:g.playerVelocity.z},true)
              g.ballPosition.copy(spot);g.ballVelocity.copy(ball.linvel());g.controllingBall=true;g.resetBall=false
            }
            if(performance.now()-started>65000){end('timeout '+test.state);return}
            requestAnimationFrame(tick)
          }catch(e){end(String(e))}
        }
        requestAnimationFrame(tick);return true
      }
      return true
    })()`)
    await evaluate('window.__passAnimationTest.start()',false)
    await waitFor(()=>evaluate("['done','failed'].includes(window.__passAnimationTest.state)",false),80000)
    summary.passAnimation=await evaluate('window.__passAnimationTest.result',false)
    writeFileSync(join(outDir,'pass-trace.json'),JSON.stringify(summary.passAnimation,null,2))
    const trace=summary.passAnimation.trace
    const strike=trace.find((a,i,all)=>i&&a.id!==all[i-1].id&&a.strikeKind==='pass')
    const exit=trace.find(a=>a.id===strike?.id&&a.action==='pass'&&a.consumed&&a.actionTime>=.27&&a.speed>.35&&a.clip!=='pass')
    const oldBot=trace.filter(a=>a.controlled!==a.passer&&a.speed>.35&&a.clip&&a.kind==='playing')
    const stale=trace.filter(a=>a.id===strike?.id&&a.action==='pass'&&a.consumed&&a.actionTime>=.27&&a.speed>.35&&a.clip==='pass')
    summary.passAnimation={reason:summary.passAnimation.reason,frames:trace.length,
      strikes:trace.filter((a,i,all)=>i&&a.id!==all[i-1].id).length,
      contact: strike ? {time:strike.actionTime,passer:strike.passer,credited:strike.strikeBy,id:strike.id,creditedId:strike.strikeById} : null,
      visualExit:exit?{time:exit.actionTime,clip:exit.clip,source:exit.source,speed:exit.speed}:null,
      handoff:oldBot.length,oldBotClips:[...new Set(oldBot.map(a=>a.clip))],staleFrames:stale.length,
      pass:summary.passAnimation.reason==='done'&&!!strike&&strike.strikeById===strike.id&&strike.strikeBy===strike.passer&&!!exit&&stale.length===0&&oldBot.length>=2&&oldBot.every(a=>a.clip!=='pass'&&a.source!=='mocap:Live_Dribble')}
  }
  if(keeperNaturalCheck){
    step('real keeper walk and catch presentation')
    await evaluate(`(async()=>{
      const {getDevScene}=await import('/src/game/core/DevInspector.ts')
      const M=await import('/src/game/systems/Match.ts')
      const {strikeBall}=await import('/src/game/systems/BallControlSystem.ts')
      const {getFieldBounds}=await import('/src/game/core/FieldBounds.ts')
      const {DEFAULT_PITCH}=await import('/src/game/core/GameConfig.ts')
      const {BALL_CONFIG}=await import('/src/game/core/AssetConfig.ts')
      const g=window.__sanPhuiRuntime,ball=window.__sanPhuiBallBody
      const line=getFieldBounds(DEFAULT_PITCH).halfLength
      const test={state:'idle',result:{},frames:{}}
      window.__keeperNaturalTest=test
      const root=()=>getDevScene().scene.getObjectByName('away-keeper-visual')
      const sample=()=>{
        const r=root(),m=g.awayMotion,a=r.getObjectByName('LeftAnkle'),b=r.getObjectByName('RightAnkle')
        const l=a.position.clone().set(0,-.072,.04),p=b.position.clone().set(0,-.072,.04)
        a.localToWorld(l);b.localToWorld(p)
        const speed=Math.hypot(m.forward,m.lateral)
        const heading=Math.abs((-m.forward*Math.sin(r.rotation.y)+m.lateral*Math.cos(r.rotation.y))/Math.max(.001,speed))
        return {speed,heading,width:(p.x-l.x)*Math.cos(r.rotation.y)-(p.z-l.z)*Math.sin(r.rotation.y),
          wrists:['LeftWrist','RightWrist'].map(n=>2*Math.acos(Math.min(1,Math.abs(r.getObjectByName(n).quaternion.w)))),
          state:m.state,reach:m.reach,action:m.selectedAction,z:m.z}
      }
      const capture=name=>{
        const b=getDevScene(),r=root(),c=b.camera.clone(),p=r.position
        c.position.set(p.x-4.4,2.0,p.z+4);c.lookAt(p.x,.90,p.z);c.fov=34;c.zoom=1;c.updateProjectionMatrix()
        b.gl.render(b.scene,c)
        test.frames[name]=b.gl.domElement.toDataURL('image/png').split(',')[1]
      }
      test.start=()=>{
        if(M.match.getState().paused)M.togglePause()
        M.resumePlay()
        const m=g.awayMotion
        m.resetForKickoff()
        ball.setEnabled(false);ball.setTranslation({x:line-8,y:.17,z:0},true)
        g.ballPosition.set(line-8,.17,0);g.ballVelocity.set(0,0,0);g.controllingBall=false;g.resetBall=false
        m.advance=.7;m.z=-1.4;m.targetDepth=1.7;m.targetZ=1.7;m.scan=999
        test.state='walk'
        const started=performance.now()
        const tick=()=>{
          try {
            const a=sample()
            if(test.state==='walk'&&a.speed>1.8&&a.heading>.75&&a.width<.42){
              test.result.walk=a; capture('walk')
              // Reset the test actor, then launch a real physics ball exactly
              // as the existing deterministic chest-catch case does.
              m.resetForKickoff();m.seed=1729
              const p={x:line-10,y:BALL_CONFIG.radius+.01,z:0}
              ball.setEnabled(true);ball.setTranslation(p,true);ball.setAngvel({x:0,y:0,z:0},true)
              g.controllingBall=false;g.resetBall=false;g.curveTime=0;g.playerPosition.set(-line,0,0)
              strikeBall(ball,'kick',{x:14,y:5,z:0},1);g.ballPosition.copy(p);g.ballVelocity.set(14,5,0)
              test.state='shot'
            }else if(test.state==='shot'&&m.locked&&m.reach>.68){
              test.result.catch=a;capture('catch');test.state='done';return
            }
            if(performance.now()-started>60000){test.state='failed';test.result.reason='Timeout';test.result.last=a;return}
            requestAnimationFrame(tick)
          }catch(e){test.state='failed';test.result.reason=String(e)}
        }
        requestAnimationFrame(tick);return true
      }
      return true
    })()`)
    await evaluate('window.__keeperNaturalTest.start()',false)
    await waitFor(()=>evaluate("['done','failed'].includes(window.__keeperNaturalTest.state)",false),75000)
    summary.keeperNatural=await evaluate('window.__keeperNaturalTest.result',false)
    const frames=await evaluate('window.__keeperNaturalTest.frames',false)
    for(const [name,data] of Object.entries(frames)){
      const f=join(outDir,'keeper-'+name+'.png');writeFileSync(f,Buffer.from(data,'base64'));summary.screenshots.push(f)
    }
    summary.keeperNatural.pass=!!summary.keeperNatural.walk&&!!summary.keeperNatural.catch&&summary.keeperNatural.catch.wrists.every(a=>a<=.82)
  }
  if(keeperRecoveryCheck){
    step('real dive and independent result recovery')
    await evaluate(`(async()=>{
      const {getDevScene}=await import('/src/game/core/DevInspector.ts')
      const M=await import('/src/game/systems/Match.ts')
      const {strikeBall}=await import('/src/game/systems/BallControlSystem.ts')
      const {getFieldBounds}=await import('/src/game/core/FieldBounds.ts')
      const {DEFAULT_PITCH}=await import('/src/game/core/GameConfig.ts')
      const {BALL_CONFIG}=await import('/src/game/core/AssetConfig.ts')
      const g=window.__sanPhuiRuntime, ball=window.__sanPhuiBallBody
      const line=getFieldBounds(DEFAULT_PITCH).halfLength
      const holder={state:'idle',result:null,frames:[]}
      window.__keeperRecoveryTest=holder
      function sample(){
        const m=g.awayMotion,r=getDevScene().scene.getObjectByName('away-keeper-visual')
        return {physical:[m.state,m.locked,m.z,m.y,m.reach,m.attempts,m.fatigue,...g.keeperPosition.toArray(),...g.awayHands.toArray()],
          visual:r.position.toArray(),joint:r.getObjectByName('RightArm').quaternion.toArray(),animation:m.animation,action:m.selectedAction,phase:m.savePhase,match:M.match.getState().phase.kind}
      }
      function capture(){
        const b=getDevScene(),c=b.camera.clone()
        c.position.set(line-6.6,3.1,5.5);c.lookAt(line-1.0,.9,.55);c.fov=39;c.zoom=1;c.updateProjectionMatrix()
        b.gl.render(b.scene,c)
        holder.frames.push(b.gl.domElement.toDataURL('image/jpeg',.82).split(',')[1])
      }
      holder.start=()=>{
        if(M.match.getState().paused)M.togglePause()
        M.resumePlay()
        const d=4,z=1.65,ground=BALL_CONFIG.radius+.01,l=BALL_CONFIG.linearDamping,T=Math.hypot(d,z)/(14*.92),D=Math.hypot(d,z),damp=1-Math.exp(-l*T)
        const vH=D*l/damp
        const vy=(((.25-ground)+9.81*T/l)*l/damp)-9.81/l
        const v={x:d/D*vH,y:vy,z:z/D*vH}
        const p={x:line-d,y:ground,z:0}
        g.controllingBall=false;g.resetBall=false;g.curveTime=0
        ball.setEnabled(true);ball.setTranslation(p,true);ball.setAngvel({x:0,y:0,z:0},true)
        strikeBall(ball,'kick',v,1);g.ballPosition.copy(p);g.ballVelocity.copy(v)
        holder.state='shot';let initial=null,frozen=null,last=-1,peak=0,heldAction=null,started=performance.now(),advance=0
        const tick=()=>{
          try {
            const a=sample(),m=g.awayMotion
            if(holder.state==='shot' && m.locked && m.selectedAction?.startsWith('dive')){
              if(holder.frames.length<3)capture()
              if(m.reach>.16||M.match.getState().phase.kind==='result'){
                heldAction=m.selectedAction
                if(M.match.getState().phase.kind==='playing'){M.score('goal')}
                if(M.match.getState().phase.kind==='result'){holder.state='result';initial=sample();frozen=JSON.stringify(initial.physical)}
              }
            }
            if(holder.state==='result'){
              const elapsed=M.celebrationElapsed()
              const now=sample()
              if(JSON.stringify(now.physical)!==frozen)throw new Error('Physical keeper moved during stopped play')
              peak=Math.max(peak,Math.hypot(now.visual[0]-initial.visual[0],now.visual[1]-initial.visual[1],now.visual[2]-initial.visual[2]))
              if(elapsed-last>=.065 && elapsed<1.5){capture();last=elapsed}
              if(elapsed>=1.50){
                holder.result={action:heldAction,elapsed,peak,initial:initial.visual,final:now.visual,frozen:true,frames:holder.frames.length}
                holder.state='done';return
              }
            }
            if(performance.now()-started>60000){holder.state='failed';holder.result={reason:'Timed out',sample:a,frames:holder.frames.length};return}
            requestAnimationFrame(tick)
          }catch(e){holder.state='failed';holder.result={reason:String(e)}}
        }
        requestAnimationFrame(tick);return true
      }
      return true
    })()`)
    await evaluate('window.__keeperRecoveryTest.start()',false)
    await waitFor(()=>evaluate("['done','failed'].includes(window.__keeperRecoveryTest.state)",false),85000)
    summary.keeperRecovery=await evaluate('window.__keeperRecoveryTest.result',false)
    const frames=await evaluate('window.__keeperRecoveryTest.frames',false)
    const dir=join(outDir,'keeper-frames');mkdirSync(dir,{recursive:true})
    for(let i=0;i<frames.length;i++)writeFileSync(join(dir,String(i).padStart(3,'0')+'.jpg'),Buffer.from(frames[i],'base64'))
    if(frames.length>0)summary.screenshots.push(join(dir,'000.jpg'))
    summary.keeperRecovery.pass=!!summary.keeperRecovery.frozen&&summary.keeperRecovery.peak>.18&&frames.length>=6
  }
  if (args.includes('--venue-views') || args.includes('--road-views')) {
    step('render real venue from the sidelines and ends')
    const views=args.includes('--road-views')?[
      ['left-end',-16.5,18,-16.5,2,5.4,48],
      ['road-corner',-23,14,-30,-21,15,65],
      ['venue-layout',0,42,0,-6,35,65],
    ]:[['left-end',-16.5,18,-16.5,2,5.4,48],['right-end',16.5,18,16.5,2,5.4,48],
      ['reverse',0,-10.5,0,3,5.4,48],['venue-wide',0,21,0,-4,9,65]]
    for (const [name,x,z,tx,tz,y,fov] of views) {
      const data=await evaluate(`(async()=>{
        const {getDevScene}=await import('/src/game/core/DevInspector.ts')
        const b=getDevScene(),c=b.camera.clone()
        c.position.set(${x},${y},${z});c.lookAt(${tx},1.5,${tz});c.fov=${fov};c.zoom=1;c.updateProjectionMatrix()
        b.gl.render(b.scene,c);return b.gl.domElement.toDataURL('image/png').split(',')[1]
      })()`)
      const file=join(outDir,name+'.png')
      writeFileSync(file,Buffer.from(data,'base64'));summary.screenshots.push(file)
    }
  }
  if(args.includes('--poster')){
    step('render clean poster from existing 3D scene')
    const data=await evaluate(`(async()=>{
      const {getDevScene}=await import('/src/game/core/DevInspector.ts')
      const b=getDevScene(), c=b.camera.clone()
      if (${street}) { c.position.set(-7,7.7,19.5);c.lookAt(-2,2.2,-12);c.fov=62 }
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
  if(matchOnly){
    const r=summary.rendered
    summary.checks={match:r?.webgl&&r.triangles>100000&&r.triangles<=200000&&r.drawCalls<=200,
      wrap:r.wrapTriangles>600&&r.wrapTriangles<=1200,
      map:street?r.streetTriangles===10905&&r.glbs===4:r.streetTriangles===0&&r.glbs===0,
      time:r.background===(timeOfDay==='day'?'8fd0f5':'151c3b'),
      tet:tetEnabled?r.decorTriangles>0&&r.decorTriangles<13000:r.decorTriangles===0,
      noAppErrors:summary.errors.every(e=>typeof e==='object'&&typeof e.url==='string'&&/fonts\.(googleapis|gstatic)\.com/.test(e.url))}
    if(passAnimationCheck) summary.checks.passAnimation=summary.passAnimation.pass
    if(keeperNaturalCheck) summary.checks.keeperNatural=summary.keeperNatural.pass
    if(keeperRecoveryCheck) summary.checks.keeperRecovery=summary.keeperRecovery.pass
    if(livingCheck) summary.checks.living=summary.living.traffic>.18&&summary.living.wind>0&&summary.living.paused&&summary.living.reduced&&summary.living.clap<-.65&&summary.living.nightGlow===(timeOfDay==='night')&&summary.living.geometry.triangleCount<4500&&summary.living.geometry.shadow===0
    summary.pass=Object.values(summary.checks).every(Boolean)
    writeFileSync(join(outDir,'summary.json'),JSON.stringify(summary,null,2))
    console.log(JSON.stringify({checks:summary.checks,rendered:r,living:summary.living,keeperRecovery:summary.keeperRecovery,keeperNatural:summary.keeperNatural,passAnimation:summary.passAnimation,errors:summary.errors},null,2))
    if(!summary.pass)process.exitCode=1
    return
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
