import GUI from 'lil-gui'
import { starts, type Vector } from './arena'
import { createPlayer, settings, simulate, step, targetBurst } from './movement'
import { bolt, canCast, createCombat, dummy, queueBolt, updateCombat } from './combat'
import { createView } from './scene'
import { castSound, enableSound, impactSound, sound } from './sound'
import './style.css'

const canvas = document.querySelector('canvas')!
const prompt = document.querySelector<HTMLElement>('#prompt')!
const button = document.querySelector('button')!
const charge = document.querySelector<HTMLElement>('#charge')!
const crosshair = document.querySelector<HTMLElement>('#crosshair')!
const status = charge.querySelector('b')!
const boltStatus = document.querySelector<HTMLElement>('#bolt b')!
const hits = document.querySelector<HTMLElement>('#hits')!
const debug = document.querySelector('output')!
const view = createView(canvas)
const controls = { sensitivity: 0.002, debug: false }

let start = starts[0]
let player = createPlayer(start)
let combat = createCombat()
let previous = { ...player.position }
let yaw = start.yaw
let pitch = -0.12
let launch: Vector[] | undefined
const keys = new Set<string>()
let playing = false
let clickAim: ReturnType<typeof view.aim> | undefined

function clearInput() {
  keys.clear()
  combat.buffered = 0
  launch = undefined
  clickAim = undefined
}

function reset() {
  player = createPlayer(start)
  combat = createCombat()
  previous = { ...player.position }
  yaw = start.yaw
  pitch = -0.12
  clearInput()
}

const gui = new GUI({ title: 'Tune practice' })
gui.add(settings, 'burst', 20, 75, 1).name('Burst speed')
gui.add(settings, 'opponentRange', 8, 40, 0.5).name('Opponent range')
gui.add(settings, 'assist', 0, 3, 0.05).name('Edge assist (m)')
gui.add(settings, 'arrivalDistance', 1.5, 4, 0.1).name('Stop distance (m)')
gui.add(settings, 'tolerance', 0, 0.6, 0.05).name('Opponent margin (m)')
gui.add(settings, 'gravity', 10, 55, 1).name('Gravity')
gui.add(settings, 'speed', 2, 12, 0.5).name('Ground speed')
gui.add(view.options, 'distance', 2, 5, 0.1).name('Camera distance')
gui.add(view.options, 'fov', 50, 95, 1).name('Field of view').onChange(view.resize)
gui.add(bolt, 'speed', 15, 60, 1).name('Bolt speed')
gui.add(bolt, 'cooldown', 0.1, 0.6, 0.05).name('Bolt cooldown')
gui.add(sound, 'volume', 0, 1, 0.05).name('Spell volume')
gui.add(controls, 'sensitivity', 0.0005, 0.005, 0.0001).name('Sensitivity')
gui.add(controls, 'debug').name('Show stats')
gui.add({ defaults: () => gui.reset() }, 'defaults').name('Restore defaults')
gui.close()

function enter() {
  enableSound()
  canvas.requestPointerLock()?.catch(() => {
    button.textContent = 'Click to retry'
  })
}

button.onclick = enter
canvas.onclick = () => {
  if (!playing) enter()
}
document.addEventListener('mousedown', event => {
  if (!playing || event.button !== 0) return
  if (canCast(player) && !combat.cooldown) clickAim = view.aim(player.position, yaw, pitch)
  queueBolt(combat)
})
document.addEventListener('pointerlockchange', () => {
  playing = document.pointerLockElement === canvas
  prompt.hidden = playing
  gui.show(!playing)
  clearInput()
})
window.addEventListener('blur', clearInput)
document.addEventListener('mousemove', event => {
  if (!playing) return
  yaw -= event.movementX * controls.sensitivity
  pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, pitch - event.movementY * controls.sensitivity))
})
window.addEventListener('keydown', event => {
  if (!playing || event.repeat) return
  keys.add(event.code)
  if (event.code === 'Space') {
    event.preventDefault()
    if (player.ready && !launch) {
      const { eye, direction } = view.aim(player.position, yaw, pitch)
      launch = targetBurst(player.position, eye, direction, dummy)?.path
    }
  }
  if (event.code === 'KeyR') reset()
  if (['Digit1', 'Digit2', 'Digit3'].includes(event.code)) {
    start = starts[Number(event.code.at(-1)) - 1]
    reset()
  }
})
window.addEventListener('keyup', event => keys.delete(event.code))

function walkDirection() {
  const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'))
  const right = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
  const length = Math.hypot(forward, right) || 1
  return {
    x: (right * Math.cos(yaw) - forward * Math.sin(yaw)) / length,
    y: 0,
    z: (-right * Math.sin(yaw) - forward * Math.cos(yaw)) / length,
  }
}

let lastFrame = performance.now()
let accumulator = 0
let frames = 0
let lastStats = lastFrame

function frame(now: number) {
  const dt = Math.min((now - lastFrame) / 1000, 0.1)
  accumulator += dt
  lastFrame = now
  const walk = walkDirection()
  while (accumulator >= step) {
    Object.assign(previous, player.position)
    simulate(player, walk, launch)
    const aim = combat.buffered && canCast(player) ? clickAim ?? view.aim(player.position, yaw, pitch) : undefined
    const lastImpact = combat.impact
    const hitsBefore = combat.hits
    if (updateCombat(combat, player, aim)) castSound()
    if (combat.impact !== lastImpact) impactSound(combat.hits > hitsBefore)
    launch = undefined
    clickAim = undefined
    accumulator -= step
  }

  const { position, velocity, ready } = player
  const alpha = accumulator / step
  const { eye, direction } = view.render({
    x: previous.x + (position.x - previous.x) * alpha,
    y: previous.y + (position.y - previous.y) * alpha,
    z: previous.z + (position.z - previous.z) * alpha,
  }, yaw, pitch, player.path.length > 0, dt, combat)

  const target = ready ? targetBurst(position, eye, direction, dummy) : undefined
  crosshair.classList.toggle('assisted', target?.kind === 'platform')
  crosshair.classList.toggle('opponent', target?.kind === 'opponent')

  crosshair.classList.toggle('hit', combat.hitFlash > 0)
  const boltLabel = combat.buffered ? 'Queued' : combat.cooldown ? 'Charging' : canCast(player) ? 'Ready' : 'Airborne'
  if (boltStatus.textContent !== boltLabel) boltStatus.textContent = boltLabel
  const count = combat.hits + (combat.hits === 1 ? ' hit' : ' hits')
  if (hits.textContent !== count) hits.textContent = count
  charge.classList.toggle('spent', !ready)
  const label = target?.kind ?? (ready ? 'Aim to lock' : 'Spent')
  if (status.textContent !== label) status.textContent = label
  frames++
  if (now - lastStats > 250) {
    debug.hidden = !controls.debug
    debug.textContent = [
      Math.round(frames * 1000 / (now - lastStats)) + ' fps',
      (pitch * 180 / Math.PI).toFixed(1) + '° aim',
      position.y.toFixed(2) + ' m high',
      Math.hypot(velocity.x, velocity.y, velocity.z).toFixed(1) + ' m/s',
      player.path.length ? 'Bursting' : player.grounded ? 'Grounded' : 'Airborne',
    ].join('\n')
    frames = 0
    lastStats = now
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
