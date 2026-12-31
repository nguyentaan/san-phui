import { createStore } from 'zustand/vanilla'
import { onGameEvent, type GameEvent } from '../core/GameEvents'

const STORAGE_KEY = 'san-phui-muted'
const VOLUME = 0.5

function readMuted() {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export const sound = createStore(() => ({ muted: readMuted() }))

export function toggleMuted() {
  const muted = !sound.getState().muted
  sound.setState({ muted })
  try {
    localStorage.setItem(STORAGE_KEY, muted ? '1' : '0')
  } catch {
    // Storage can be blocked. The choice then lasts until reload.
  }
}

/** Play game events. Browsers allow sound only after a key press or click. */
export function attachSound(): () => void {
  let context: AudioContext | undefined
  const unlock = () => {
    context ??= new AudioContext()
    // After a call, iOS reports `interrupted` instead of `suspended`.
    if (context.state !== 'running') void context.resume()
  }
  window.addEventListener('keydown', unlock)
  window.addEventListener('pointerdown', unlock)
  // A finger counts as a user gesture only when it lifts.
  window.addEventListener('pointerup', unlock)
  const detach = onGameEvent(event => {
    if (context?.state === 'running' && !sound.getState().muted) playEvent(context, event)
  })
  return () => {
    window.removeEventListener('keydown', unlock)
    window.removeEventListener('pointerdown', unlock)
    window.removeEventListener('pointerup', unlock)
    detach()
    void context?.close()
  }
}

/** Every sound is synthesised, so there are no audio files to load or license. */
export function playEvent(context: BaseAudioContext, event: GameEvent) {
  const now = context.currentTime
  switch (event.kind) {
    case 'kick': return kick(context, now, Math.min(1, event.speed / 20))
    case 'post': return ping(context, now, 740, 0.38, 0.42)
    // The last ten seconds, with the last three higher and louder.
    case 'tick': return event.left <= 3 ? ping(context, now, 1480, 0.09, 0.22) : ping(context, now, 1100, 0.07, 0.14)
    case 'save': return kick(context, now, 0.8)
    case 'special': return stab(context, now)
    case 'goal': return crowd(context, now, event.team > 0)
    case 'whistle': return whistle(context, now, 0.28)
    case 'fullTime':
      whistle(context, now, 0.25)
      whistle(context, now + 0.4, 0.25)
      whistle(context, now + 0.8, 0.9)
  }
}

/** A gain that rises to `peak`, holds until `release`, then fades out by `end`. */
function envelope(context: BaseAudioContext, start: number, attack: number, end: number, peak: number, release = start + attack) {
  const gain = context.createGain()
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(peak * VOLUME, start + attack)
  gain.gain.setValueAtTime(peak * VOLUME, release)
  gain.gain.exponentialRampToValueAtTime(0.0001, end)
  gain.connect(context.destination)
  return gain
}

function ping(context: BaseAudioContext, start: number, frequency: number, length: number, peak: number) {
  const tone = context.createOscillator()
  tone.frequency.value = frequency
  tone.connect(envelope(context, start, 0.002, start + length, peak))
  tone.start(start)
  tone.stop(start + length + 0.02)
}

function kick(context: BaseAudioContext, start: number, strength: number) {
  const thump = context.createOscillator()
  thump.frequency.setValueAtTime(130 + strength * 70, start)
  thump.frequency.exponentialRampToValueAtTime(48, start + 0.12)
  thump.connect(envelope(context, start, 0.004, start + 0.16, 0.35 + strength * 0.5))
  thump.start(start)
  thump.stop(start + 0.17)
}

function whistle(context: BaseAudioContext, start: number, length: number) {
  const tone = context.createOscillator()
  tone.type = 'triangle'
  tone.frequency.value = 2350
  // The pea inside a referee's whistle makes the pitch flutter.
  const flutter = context.createOscillator()
  flutter.frequency.value = 34
  const depth = context.createGain()
  depth.gain.value = 130
  flutter.connect(depth).connect(tone.frequency)
  tone.connect(envelope(context, start, 0.02, start + length, 0.22, start + length - 0.06))
  for (const source of [tone, flutter]) {
    source.start(start)
    source.stop(start + length)
  }
}

/** Two detuned saws sweeping up over the close-up. */
function stab(context: BaseAudioContext, start: number) {
  const out = envelope(context, start, 0.03, start + 0.8, 0.22, start + 0.55)
  for (const detune of [1, 1.5]) {
    const voice = context.createOscillator()
    voice.type = 'sawtooth'
    voice.frequency.setValueAtTime(180 * detune, start)
    voice.frequency.exponentialRampToValueAtTime(720 * detune, start + 0.6)
    voice.connect(out)
    voice.start(start)
    voice.stop(start + 0.8)
  }
}

/** Filtered noise: a rising cheer for red, a low groan for blue. */
function crowd(context: BaseAudioContext, start: number, happy: boolean) {
  const length = happy ? 1.9 : 1.2
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * length), context.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  const noise = context.createBufferSource()
  noise.buffer = buffer
  const voice = context.createBiquadFilter()
  voice.type = 'bandpass'
  voice.Q.value = 1.4
  voice.frequency.setValueAtTime(happy ? 650 : 480, start)
  voice.frequency.linearRampToValueAtTime(happy ? 1150 : 260, start + length * 0.4)
  noise.connect(voice).connect(envelope(context, start, happy ? 0.25 : 0.12, start + length, happy ? 1.8 : 2, start + length * 0.45))
  noise.start(start)
}
