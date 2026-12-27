import GUI from 'lil-gui'
import { arenas, courtyard, courtStarts, duel, type Arena, type Vector } from './arena'
import { beginMove, rechargeTicks, settings, simulate, step, type Mobility, type Player } from './movement'
import { castManifest, manifest, shatterTarget } from './architect'
import { findFocus, inPropulsionRange, propulsion, propulsionTarget, type Focus } from './propulsion'
import { canCounterShatter, createCombat, damageFlashDuration, maxHealth, queuePrimary, queueSlam, reverse, refillPracticeSpells, updateCombat, type Mode } from './combat'
import { createView } from './scene'
import { setupRoster } from './selection'
import { launchScatter, scatterTarget, slam, type Aim } from './spells'
import {
  burstSound, clashSound, duelCueSound, enableSound, hurtSound, impactSound, manifestSound,
  queueSound, refractionSound, scatterSound, shatterSound, slamSound, sound, splitSound, unavailableSound, warningSound,
} from './sound'
import './style.css'

const canvas = document.querySelector('canvas')!
const prompt = document.querySelector<HTMLElement>('#prompt')!
const button = prompt.querySelector('button')!
const choices = prompt.querySelectorAll<HTMLInputElement>('input[name=arena]')
const title = document.querySelector('header small')!
const round = document.querySelector<HTMLElement>('#round')!
const objective = round.querySelector('small')!
const rivalCharges = document.querySelector<HTMLElement>('#rivalCharges')!
const rivalPips = rivalCharges.querySelectorAll('span')
const bearing = document.querySelector<HTMLElement>('#bearing')!
const charge = document.querySelector<HTMLElement>('#charge')!
const crosshair = document.querySelector<HTMLElement>('#crosshair')!
const spellCue = document.querySelector<HTMLElement>('#spellCue')!
const feedback = document.querySelector<HTMLElement>('#feedback')!
const damage = document.querySelector<HTMLElement>('#damage')!
const status = charge.querySelector('b')!
const primaryStatus = document.querySelector<HTMLElement>('#primary b')!
const signatureStatus = document.querySelector<HTMLElement>('#signature b')!
const hits = document.querySelector<HTMLElement>('#hits')!
const health = document.querySelector<HTMLElement>('#health b')!
const life = document.querySelector<HTMLElement>('#health i')!
const reversalStatus = document.querySelector<HTMLElement>('#reversal b')!
const pips = charge.querySelectorAll('span')
const warning = document.querySelector<HTMLElement>('#warning')!
const defeat = document.querySelector<HTMLElement>('#defeat')!
const vignette = document.querySelector<HTMLElement>('#vignette')!
const modeLabel = document.querySelector<HTMLElement>('#shortcuts span')!
const cooldownLabelText = document.querySelector<HTMLElement>('#cooldowns')!
const debug = document.querySelector('output')!
const view = createView(canvas)
const modes: Mode[] = ['Attacking', 'Mobile', 'Passive']
const controls = { sensitivity: 0.002, debug: false, mode: modes[0], cooldowns: true }

const roster = setupRoster(reset)
let arena = courtyard
let spawn = 0
let combat = createCombat(controls.mode, arena, roster.picks.player, roster.picks.rival)
let player = combat.player
let previous = { ...player.position }
let displayedPosition = { ...player.position }
let yaw = arena.start.yaw
let pitch = arena.start.pitch
let launch: Mobility | undefined
let focus: Focus | undefined
const keys = new Set<string>()
let playing = false
let clickAim: ReturnType<typeof view.aim> | undefined
let accumulator = 0

function clearInput() {
  keys.clear()
  player.buffered = 0
  feedback.textContent = ''
  launch = undefined
  focus = undefined
  clickAim = undefined
}

function reset() {
  const { player: mage, rival } = roster.picks
  const start = arena === courtyard ? courtStarts[spawn] : arena.start
  combat = createCombat(controls.mode, arena, mage, rival, start)
  player = combat.player
  view.reset(arena)
  const chargeLabel = mage === 'Architect' ? signatureStatus : status
  chargeLabel.before(...pips)
  title.textContent = arena.name + ' · ' + mage
  roster.show(arena)
  guidesControl.show(mage === 'Architect')
  previous = { ...player.position }
  displayedPosition = { ...player.position }
  accumulator = 0
  yaw = start.yaw
  pitch = start.pitch
  if (!playing) button.textContent = arena === duel ? 'Start duel' : 'Click to enter'
  clearInput()
}

const gui = new GUI({ title: 'Tune practice' })
const modeControl = gui.add(controls, 'mode', modes).name('Dummy').onChange(reset)
const cooldownControl = gui.add(controls, 'cooldowns').name('Spell cooldowns').onChange(() => {
  if (!controls.cooldowns) refillPracticeSpells(combat)
  cooldownLabelText.textContent = controls.cooldowns ? 'Cooldowns on' : 'Cooldowns off'
  if (playing) showFeedback(cooldownLabelText.textContent)
})
gui.add(settings, 'burst', 20, 75, 0.25).name('Burst speed')
gui.add(settings, 'opponentRange', 8, 40, 0.5).name('Opponent range')
gui.add(propulsion, 'opponentAngle', 4, 30, 1).name('Rival assist (°)')
gui.add(propulsion, 'ledgeAngle', 4, 25, 1).name('Ledge assist (°)')
gui.add(settings, 'arrivalDistance', 1.5, 4, 0.1).name('Stop distance (m)')
gui.add(settings, 'gravity', 10, 55, 1).name('Gravity')
gui.add(settings, 'speed', 2, 12, 0.5).name('Ground speed')
const guidesControl = gui.add(view.options, 'wallGuides').name('Wall guides')
gui.add(view.options, 'distance', 2, 5, 0.1).name('Camera distance')
gui.add(view.options, 'fov', 50, 95, 1).name('Field of view').onChange(view.resize)
gui.add(sound, 'volume', 0, 1, 0.05).name('Spell volume')
gui.add(controls, 'sensitivity', 0.0005, 0.005, 0.0001).name('Sensitivity')
gui.add(controls, 'debug').name('Show stats')
gui.add({ defaults: () => gui.reset() }, 'defaults').name('Restore defaults')
gui.close()

function selectArena(next: Arena) {
  arena = next
  spawn = 0
  choices[arenas.indexOf(arena)].checked = true
  modeControl.show(arena === courtyard)
  cooldownControl.show(arena === courtyard)
  modeLabel.parentElement!.hidden = arena !== courtyard
  round.hidden = arena === courtyard
  reset()
}

choices.forEach((choice, index) => {
  choice.onchange = () => selectArena(arenas[index])
})
selectArena(courtyard)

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

function showFeedback(message: string) {
  feedback.textContent = message
  feedback.animate({ opacity: [1, 1, 0], transform: ['translateY(3px)', 'translateY(-5px)'] }, 500)
}

function acknowledge(label: HTMLElement, accepted: boolean, queued = false) {
  const key = label.parentElement!.querySelector('kbd')!
  key.animate({ backgroundColor: [accepted ? '#427f82' : '#a33c46', '#13152aab'] }, 230)
  if (!accepted) unavailableSound()
  else if (queued) queueSound()
}

document.addEventListener('contextmenu', event => {
  if (playing) event.preventDefault()
})

document.addEventListener('mousedown', event => {
  if (!playing || combat.result) return
  if (event.button === 0) {
    const accepted = queuePrimary(player)
    if (accepted && !player.cooldown) clickAim = view.aim(displayedPosition, yaw, pitch, combat.walls)
    acknowledge(primaryStatus, accepted, !!player.cooldown)
  }
  if (event.button !== 2) return
  if (player.role === 'Architect') {
    const accepted = castManifest(combat, player, view.aim(displayedPosition, yaw, pitch, combat.walls))
    acknowledge(signatureStatus, accepted)
    if (accepted) {
      manifestSound()
      if (!controls.cooldowns) refillPracticeSpells(combat)
    } else showFeedback(player.charges ? 'No space for a wall' : 'Manifest recharging')
    return
  }
  const delayed = !player.grounded || !!launch || !!player.slamCooldown
  acknowledge(signatureStatus, queueSlam(player), delayed)
})
document.addEventListener('pointerlockchange', () => {
  playing = document.pointerLockElement === canvas
  prompt.hidden = playing
  if (!playing) button.textContent = combat.result ? 'Click to retry' : 'Click to resume'
  else if (combat.result) reset()
  gui.show(!playing)
  clearInput()
})
window.addEventListener('blur', clearInput)
document.addEventListener('mousemove', event => {
  if (!playing || combat.result) return
  yaw -= event.movementX * controls.sensitivity
  pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, pitch - event.movementY * controls.sensitivity))
})
window.addEventListener('keydown', event => {
  if (event.repeat || (!playing && event.target instanceof Node && gui.domElement.contains(event.target))) return
  if (event.code === 'Digit1') return selectArena(courtyard)
  if (event.code === 'Digit2') return selectArena(duel)
  if (!playing) return
  if (event.code === 'KeyR') return reset()
  if (arena === courtyard && event.code === 'KeyC') return cooldownControl.setValue(!controls.cooldowns)
  if (arena === courtyard && event.code === 'KeyM') return modeControl.setValue(modes[(modes.indexOf(controls.mode) + 1) % modes.length])
  if (arena === courtyard && event.code === 'KeyT') {
    spawn = (spawn + 1) % courtStarts.length
    return reset()
  }
  if (combat.result) return
  keys.add(event.code)
  if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
    const accepted = reverse(player)
    acknowledge(reversalStatus, accepted)
    if (accepted) queueSound()
  }
  if (event.code === 'Space') {
    event.preventDefault()
    if (launch) return
    launch = movementLock(view.aim(displayedPosition, yaw, pitch, combat.walls))
    if (launch) burstSound()
    else if (player.role === 'Architect') {
      showFeedback(combat.walls.some(wall => !wall.hostile) ? 'Aim near your wall' : 'Manifest a wall first')
    } else if (player.charges) showFeedback(opponentHint() ?? 'No clear route')
    acknowledge(status, !!launch)
    if (launch?.kind === 'shatter') {
      beginMove(player, launch)
      launch = undefined
    }
  }
})
window.addEventListener('keyup', event => keys.delete(event.code))

function opponentHint() {
  if (focus !== 'opponent' || player.approach || player.diving) return
  if (!player.mark) return 'Hit to mark'
  if (!inPropulsionRange(player, combat.opponent.position)) return 'Move closer'
}

function movementLock(aim: Aim) {
  if (player.role === 'Architect') return shatterTarget(player, combat.walls, aim)
  const strafe = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
  const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'))
  const opponent = combat.opponent.position
  focus = strafe || forward < 0 ? undefined : findFocus(player, aim, opponent, focus)
  return propulsionTarget(player, focus, opponent, { forward, side: strafe, yaw: aim.yaw })
}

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

function cooldownLabel(ticks: number) {
  return Math.ceil(ticks * step * 10) / 10 + ' s'
}

function directionTo(point: Vector) {
  return Math.atan2(point.x - player.position.x, player.position.z - point.z) + yaw
}

function showCharges(actor: Player, diamonds: NodeListOf<HTMLSpanElement>) {
  diamonds.forEach((pip, index) => {
    const progress = index < actor.charges ? 1 : index === actor.charges ? actor.recharge / rechargeTicks : 0
    pip.style.setProperty('--fill', progress * 100 + '%')
  })
}

function showRound(ledge?: Vector) {
  const { result, opponent, bot } = combat
  const healthLabel = opponent.role + ' · ' + opponent.health + ' HP'
  const threat = opponent.mark ? ' · You’re marked' : ''
  const active = playing && !result
  if (result && defeat.hidden && playing) {
    defeat.querySelector('strong')!.textContent = result
    const detail = opponent.health ? healthLabel : 'You · ' + player.health + ' HP'
    defeat.querySelector('div')!.textContent = arena === duel ? detail : ''
  }
  defeat.hidden = !playing || !result
  if (arena === duel) {
    if (objective.textContent !== healthLabel + threat) objective.textContent = healthLabel + threat
    showCharges(opponent, rivalPips)
  }
  const point = ledge ?? (arena === duel ? opponent.position : undefined)
  const angle = active && point ? view.offscreenDirection(point) : undefined
  bearing.hidden = angle === undefined
  bearing.classList.toggle('ledge', !!ledge)
  if (angle !== undefined) bearing.style.rotate = angle + 'rad'
  const { cue } = bot
  warning.hidden = !active || !cue
  if (!active || !cue) return
  const source = cue.spell === 'Shatter' ? cue.point : opponent.position
  warning.style.setProperty('--progress', String(1 - cue.remaining / cue.duration))
  warning.querySelector('em')!.style.rotate = directionTo(source) + 'rad'
  const label = bot.slamOnArrival ? 'Propulsion + Slam' : cue.spell === 'Bolt' ? 'Incoming bolt' : cue.spell
  const text = warning.querySelector('span')!
  if (text.textContent !== label) text.textContent = label
}

function signatureLabel(slamAtFeet: boolean) {
  if (player.role === 'Architect') {
    if (!player.charges) return cooldownLabel(rechargeTicks - player.recharge)
    return combat.walls.filter(wall => !wall.hostile).length === 2 ? 'Replace oldest' : 'Ready'
  }
  if (player.shockwave && player.shockwave.age < slam.blockTicks) return 'Blocking'
  if (player.diving) return 'Diving'
  if (player.pendingSlam) return 'Armed'
  if (player.slamCooldown) return cooldownLabel(player.slamCooldown)
  if (player.path.length) return slamAtFeet ? 'Ready' : 'Comet'
  return player.grounded ? 'Ready' : 'On landing'
}

function routeLabel(target: Mobility) {
  if (target.kind === 'shatter') return 'Shatter'
  if (target.kind === 'platform') {
    if (!target.side) return 'Ledge'
    if (target.side === 'back') return 'Rear ledge'
    return target.side === 'right' ? 'Right ledge' : 'Left ledge'
  }
  if (target.kind === 'opponent') return 'Approach'
  return 'Vault'
}

function updateHud(aim: ReturnType<typeof view.render>) {
  const { target } = aim
  const kind = target?.kind
  crosshair.classList.toggle('assisted', kind === 'platform')
  crosshair.classList.toggle('opponent', kind === 'opponent' || kind === 'vault' || kind === 'shatter')
  const fan = player.role === 'Battlemage' && !player.cooldown && launchScatter(player, aim, combat.opponent)
  crosshair.classList.toggle('scatter', !!fan && !!scatterTarget(fan, combat.opponent))
  const counter = canCounterShatter(combat)
  let cue = ''
  if (player.role === 'Architect') {
    if (player.shatter) cue = 'Shattering'
    else if (target) cue = 'Space · ' + routeLabel(target)
    else if (aim.manifest && !aim.manifest.valid) cue = 'Placement blocked'
  } else if (player.diving) cue = 'Comet'
  else if (counter) cue = 'RMB · Interrupt'
  else if (aim.inReach) cue = 'RMB · Slam now'
  else if (player.path.length && !player.slamCooldown && !aim.slamAtFeet) cue = 'RMB · Dive'
  else if (target) cue = 'Space · ' + routeLabel(target)
  if (player.reversal) cue = 'Reversal'
  if (player.exposed) cue = 'Exposed'
  spellCue.classList.toggle('ready', !!player.reversal || (!player.exposed && (counter || (aim.inReach && !player.diving))))
  spellCue.hidden = !playing || !!combat.result || !cue
  if (spellCue.textContent !== cue) spellCue.textContent = cue

  crosshair.classList.toggle('hit', combat.opponent.hitFlash > 0)
  const locked = player.exposed ? 'Exposed' : player.reversal ? 'Reversing' : ''
  const primary = locked || (player.buffered ? 'Queued' : player.cooldown ? cooldownLabel(player.cooldown) : 'Ready')
  if (primaryStatus.textContent !== primary) primaryStatus.textContent = primary
  const signature = locked || signatureLabel(aim.slamAtFeet)
  if (signatureStatus.textContent !== signature) signatureStatus.textContent = signature
  const count = combat.hits + (combat.hits === 1 ? ' hit' : ' hits')
  if (hits.textContent !== count) hits.textContent = count
  damage.hidden = !playing || !!combat.result || !combat.recentHits.length
  const report = combat.recentHits.slice(0, 3).map(hit => hit.damage + ' · ' + hit.spell).join('\n')
  if (damage.textContent !== report) damage.textContent = report
  let label = 'Aim to lock'
  if (player.role === 'Architect') {
    if (player.shatter) label = 'In flight'
    else if (target) label = 'Wall locked'
    else label = combat.walls.some(wall => !wall.hostile) ? 'Aim at wall' : 'Build a wall'
  } else if (target) label = routeLabel(target)
  else if (!player.charges) label = cooldownLabel(rechargeTicks - player.recharge)
  else if (player.diving) label = 'Diving'
  else label = opponentHint() ?? label
  if (status.textContent !== label) status.textContent = label
  showCharges(player, pips)
  const guard = player.reversal ? 'Reversing' : player.exposed ? 'Exposed ' + cooldownLabel(player.exposed) : 'Ready'
  if (reversalStatus.textContent !== guard) reversalStatus.textContent = guard
  if (modeLabel.textContent !== combat.mode) modeLabel.textContent = combat.mode
  const hp = player.health + ' HP'
  if (health.textContent !== hp) health.textContent = hp
  life.style.width = player.health / maxHealth * 100 + '%'
  vignette.style.opacity = String(player.hitFlash / damageFlashDuration)
  showRound(target?.kind === 'platform' && target.side ? target.path.at(-1) : undefined)
}

let lastFrame = performance.now()
let frames = 0
let lastStats = lastFrame

function frame(now: number) {
  const dt = Math.min((now - lastFrame) / 1000, 0.1)
  if (playing && !combat.result) accumulator += dt
  lastFrame = now
  const walk = walkDirection()
  while (playing && accumulator >= step && !combat.result) {
    Object.assign(previous, player.position)
    simulate(player, walk, launch)
    const needsAim = player.reversal || (player.buffered && player.cooldown <= 1) || (player.pendingSlam && player.grounded)
    const aim = needsAim ? clickAim ?? view.aim(player.position, yaw, pitch, combat.walls) : undefined
    const lastImpact = combat.impact
    const hitsBefore = combat.hits
    const healthBefore = player.health
    const { opponent, bot } = combat
    const rivalChargesBefore = opponent.charges
    const rivalShatter = opponent.shatter
    updateCombat(combat, aim)
    if (!player.primaryAge) {
      if (player.role === 'Battlemage') scatterSound()
      else refractionSound()
    }
    if (!controls.cooldowns) refillPracticeSpells(combat)
    if (player.shattered?.age === 0 || opponent.shattered?.age === 0) shatterSound()
    if (combat.walls.some(wall => !wall.hostile && wall.flash === manifest.flash)) {
      splitSound()
      showFeedback('Refracted')
    }
    if (player.shockwave?.age === 0 || opponent.shockwave?.age === 0) slamSound()
    const clash = combat.clash?.age === 0 ? combat.clash.kind : undefined
    if (clash || combat.interrupted) {
      clashSound()
      showFeedback(clash ?? 'Interrupted')
    }
    if (bot.cue && bot.cue.remaining === bot.cue.duration) {
      if (arena === duel) duelCueSound()
      else warningSound()
    }
    if (opponent.charges < rivalChargesBefore) {
      if (opponent.role === 'Architect') manifestSound()
      else burstSound()
    }
    if (!rivalShatter && opponent.shatter) burstSound()
    if (player.health < healthBefore) hurtSound()
    else if (combat.hits > hitsBefore || combat.impact !== lastImpact) impactSound(combat.hits > hitsBefore)
    launch = undefined
    clickAim = undefined
    accumulator -= step
  }

  if (combat.result) accumulator = 0
  const { position, velocity } = player
  const alpha = combat.result ? 1 : accumulator / step
  displayedPosition = {
    x: previous.x + (position.x - previous.x) * alpha,
    y: previous.y + (position.y - previous.y) * alpha,
    z: previous.z + (position.z - previous.z) * alpha,
  }
  const aim = view.render(displayedPosition, yaw, pitch, dt, combat, movementLock)

  updateHud(aim)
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
