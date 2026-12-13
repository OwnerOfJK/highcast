import GUI from 'lil-gui'
import { starts, type Vector } from './arena'
import { createPlayer, rechargeTicks, rollTicks, settings, simulate, step, targetBurst } from './movement'
import { bolt, canCast, createCombat, damageFlashDuration, maxHealth, queueBolt, updateCombat, windupTicks, type Mode } from './combat'
import { createView } from './scene'
import { castSound, enableSound, hurtSound, impactSound, rollSound, sound, warningSound } from './sound'
import './style.css'

const canvas = document.querySelector('canvas')!
const prompt = document.querySelector<HTMLElement>('#prompt')!
const button = document.querySelector('button')!
const charge = document.querySelector<HTMLElement>('#charge')!
const crosshair = document.querySelector<HTMLElement>('#crosshair')!
const status = charge.querySelector('b')!
const boltStatus = document.querySelector<HTMLElement>('#bolt b')!
const hits = document.querySelector<HTMLElement>('#hits')!
const health = document.querySelector<HTMLElement>('#health b')!
const life = document.querySelector<HTMLElement>('#health i')!
const rollStatus = document.querySelector<HTMLElement>('#roll b')!
const pips = charge.querySelectorAll('span')
const warning = document.querySelector<HTMLElement>('#warning')!
const defeat = document.querySelector<HTMLElement>('#defeat')!
const vignette = document.querySelector<HTMLElement>('#vignette')!
const modeLabel = document.querySelector<HTMLElement>('#shortcuts span')!
const debug = document.querySelector('output')!
const view = createView(canvas)
const modes: Mode[] = ['Attacking', 'Mobile', 'Passive']
const controls = { sensitivity: 0.002, debug: false, mode: modes[0] }

let start = starts[0]
let player = createPlayer(start)
let combat = createCombat(controls.mode)
let previous = { ...player.position }
let displayedPosition = { ...player.position }
let yaw = start.yaw
let pitch = -0.12
let launch: Vector[] | undefined
let roll: Vector | undefined
const keys = new Set<string>()
let playing = false
let clickAim: ReturnType<typeof view.aim> | undefined
let accumulator = 0

function clearInput() {
  keys.clear()
  combat.buffered = 0
  launch = undefined
  roll = undefined
  clickAim = undefined
}

function reset() {
  player = createPlayer(start)
  combat = createCombat(controls.mode)
  previous = { ...player.position }
  displayedPosition = { ...player.position }
  accumulator = 0
  yaw = start.yaw
  pitch = -0.12
  clearInput()
}

const gui = new GUI({ title: 'Tune practice' })
const modeControl = gui.add(controls, 'mode', modes).name('Dummy').onChange(reset)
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
  if (!playing || !combat.playerHealth || event.button !== 0) return
  if (canCast(player) && !combat.cooldown) clickAim = view.aim(displayedPosition, yaw, pitch)
  queueBolt(combat)
})
document.addEventListener('pointerlockchange', () => {
  playing = document.pointerLockElement === canvas
  prompt.hidden = playing
  if (!playing) button.textContent = 'Click to resume'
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
  if (event.code === 'KeyR') return reset()
  if (event.code === 'KeyM') return modeControl.setValue(modes[(modes.indexOf(controls.mode) + 1) % modes.length])
  if (['Digit1', 'Digit2', 'Digit3'].includes(event.code)) {
    start = starts[Number(event.code.at(-1)) - 1]
    return reset()
  }
  if (!combat.playerHealth) return
  keys.add(event.code)
  if (event.code === 'ShiftLeft' || event.code === 'ShiftRight' ||
      (event.shiftKey && ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code))) {
    roll = walkDirection()
  }
  if (event.code === 'Space') {
    event.preventDefault()
    if (player.charges && !launch) {
      const { eye, direction } = view.aim(displayedPosition, yaw, pitch)
      launch = targetBurst(player.position, eye, direction, combat.opponent.position)?.path
    }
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

function updateHud(eye: Vector, direction: Vector) {
  const { charges } = player
  const target = charges ? targetBurst(player.position, eye, direction, combat.opponent.position) : undefined
  crosshair.classList.toggle('assisted', target?.kind === 'platform')
  crosshair.classList.toggle('opponent', target?.kind === 'opponent')

  crosshair.classList.toggle('hit', combat.hitFlash > 0)
  const boltLabel = combat.buffered ? 'Queued' : combat.cooldown ? 'Charging' : canCast(player) ? 'Ready' : 'Airborne'
  if (boltStatus.textContent !== boltLabel) boltStatus.textContent = boltLabel
  const count = combat.hits + (combat.hits === 1 ? ' hit' : ' hits')
  if (hits.textContent !== count) hits.textContent = count
  const label = target?.kind ?? (charges ? 'Aim to lock' : 'Recharging')
  if (status.textContent !== label) status.textContent = label
  pips.forEach((pip, index) => {
    const progress = index < charges ? 1 : index === charges ? player.recharge / rechargeTicks : 0
    pip.style.setProperty('--fill', progress * 100 + '%')
  })
  let rollLabel = player.grounded ? 'Ready' : 'Ground only'
  if (player.invulnerable) rollLabel = 'Evading'
  else if (player.rollCooldown) rollLabel = Math.ceil(player.rollCooldown * step * 10) / 10 + ' s'
  if (rollStatus.textContent !== rollLabel) rollStatus.textContent = rollLabel
  if (modeLabel.textContent !== combat.mode) modeLabel.textContent = combat.mode
  const hp = combat.playerHealth + ' HP'
  if (health.textContent !== hp) health.textContent = hp
  life.style.width = combat.playerHealth / maxHealth * 100 + '%'
  vignette.style.opacity = String(combat.damageFlash / damageFlashDuration)
  warning.hidden = !combat.lockedAim || !combat.playerHealth || !playing
  warning.style.setProperty('--progress', String(1 - combat.attackIn / windupTicks))
  defeat.hidden = !!combat.playerHealth || !playing
}

let lastFrame = performance.now()
let frames = 0
let lastStats = lastFrame

function frame(now: number) {
  const dt = Math.min((now - lastFrame) / 1000, 0.1)
  if (playing && combat.playerHealth) accumulator += dt
  lastFrame = now
  const walk = walkDirection()
  while (accumulator >= step && combat.playerHealth) {
    Object.assign(previous, player.position)
    simulate(player, walk, launch, roll)
    if (player.rollRemaining === rollTicks) rollSound()
    const aim = combat.buffered && canCast(player) ? clickAim ?? view.aim(player.position, yaw, pitch) : undefined
    const lastImpact = combat.impact
    const hitsBefore = combat.hits
    const healthBefore = combat.playerHealth
    if (updateCombat(combat, player, aim)) castSound()
    if (combat.lockedAim && combat.attackIn === windupTicks) warningSound()
    if (combat.playerHealth < healthBefore) hurtSound()
    else if (combat.impact !== lastImpact) impactSound(combat.hits > hitsBefore)
    launch = undefined
    roll = undefined
    clickAim = undefined
    accumulator -= step
  }

  if (!combat.playerHealth) accumulator = 0
  const { position, velocity } = player
  const alpha = accumulator / step
  displayedPosition = {
    x: previous.x + (position.x - previous.x) * alpha,
    y: previous.y + (position.y - previous.y) * alpha,
    z: previous.z + (position.z - previous.z) * alpha,
  }
  const { eye, direction } = view.render(displayedPosition, yaw, pitch, player, dt, combat)

  updateHud(eye, direction)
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
