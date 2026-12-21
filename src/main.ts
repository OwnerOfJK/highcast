import GUI from 'lil-gui'
import { arenas, courtyard, courtStarts, duel, hunt, practice, starts, type Arena, type Vector } from './arena'
import { beginMove, createPlayer, hoverTicks, orbitTicks, rollTicks, settings, simulate, step, type Mobility, type Player } from './movement'
import { castManifest, manifest, shatterTarget } from './architect'
import { findFocus, propulsion, propulsionTarget, type Focus } from './propulsion'
import {
  activeEnemies, aimDetonation, aimRupture, bolt, canPlaceRupture, createCombat, damageFlashDuration, fireball, maxHealth, queuePrimary, queueRupture,
  queueFireball, queueRune, queueSlam, refillPracticeSpells, rupture, slam, updateCombat, windupTicks, type Mode,
} from './combat'
import { createView, type Placement } from './scene'
import { setupRoster } from './selection'
import { mobilityTarget, runePlan, runeSpells, targetRune } from './runes'
import { counterTicks, escapeCueTicks } from './opponents'
import { attackCue } from './duel'
import { canDetonate, crush, inCrush, kits, launchForceWave, targetCrush, waveTargetDepth, type Aim } from './spells'
import {
  armSound, burstSound, castSound, clashSound, crushSound, detonationSound, duelCueSound, enableSound, eruptionSound, explosionSound, fireSound, hurtSound,
  forceWaveSound, impactSound, manifestSound, markSound, queueSound, rollSound, runeSound, shatterSound, slamSound, sound, unavailableSound, warningSound,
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
const hover = document.querySelector<HTMLElement>('#hover')!
const hoverText = hover.querySelector('span')!
const charge = document.querySelector<HTMLElement>('#charge')!
const crosshair = document.querySelector<HTMLElement>('#crosshair')!
const spellCue = document.querySelector<HTMLElement>('#spellCue')!
const feedback = document.querySelector<HTMLElement>('#feedback')!
const damage = document.querySelector<HTMLElement>('#damage')!
const status = charge.querySelector('b')!
const primaryStatus = document.querySelector<HTMLElement>('#primary b')!
const tacticalStatus = document.querySelector<HTMLElement>('#tactical b')!
const signatureStatus = document.querySelector<HTMLElement>('#signature b')!
const hits = document.querySelector<HTMLElement>('#hits')!
const health = document.querySelector<HTMLElement>('#health b')!
const life = document.querySelector<HTMLElement>('#health i')!
const rollStatus = document.querySelector<HTMLElement>('#roll b')!
const pips = charge.querySelectorAll('span')
const warning = document.querySelector<HTMLElement>('#warning')!
const runeWarning = document.querySelector<HTMLElement>('#runeWarning')!
const defeat = document.querySelector<HTMLElement>('#defeat')!
const vignette = document.querySelector<HTMLElement>('#vignette')!
const modeLabel = document.querySelector<HTMLElement>('#shortcuts span')!
const cooldownLabelText = document.querySelector<HTMLElement>('#cooldowns')!
const debug = document.querySelector('output')!
const view = createView(canvas)
const modes: Mode[] = ['Attacking', 'Mobile', 'Passive']
const controls = { sensitivity: 0.002, debug: false, mode: modes[0], cooldowns: true }

const roster = setupRoster(reset)
let arena = practice
let spawn = 0
let player = createPlayer(arena.start)
let combat = createCombat(controls.mode)
let previous = { ...player.position }
let displayedPosition = { ...player.position }
let yaw = arena.start.yaw
let pitch = arena.start.pitch
let launch: Mobility | undefined
let focus: Focus | undefined
let roll: Vector | undefined
const keys = new Set<string>()
let playing = false
let placing: Placement
let clickAim: ReturnType<typeof view.aim> | undefined
let accumulator = 0

function clearInput() {
  keys.clear()
  placing = undefined
  combat.buffered = 0
  combat.fireballBuffer = 0
  combat.pendingRupture = undefined
  combat.pendingRune = undefined
  feedback.textContent = ''
  launch = undefined
  focus = undefined
  roll = undefined
  clickAim = undefined
}

function reset() {
  const mage = roster.selectedPlayer(arena)
  const layout = arena === practice && (mage === 'Battlemage' || mage === 'Architect') ? courtyard : arena
  const start = layout === courtyard ? courtStarts[spawn] : layout === practice ? { ...layout.start, ...starts[spawn] } : layout.start
  player = createPlayer(start, layout)
  view.reset(layout)
  combat = createCombat(controls.mode, layout, mage, roster.picks.rival)
  const chargeLabel = mage === 'Architect' ? signatureStatus : status
  chargeLabel.before(...pips)
  title.textContent = arena.name + ' · ' + combat.mage
  roster.show(layout, mage)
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
  if (!controls.cooldowns) refillPracticeSpells(combat, player)
  cooldownLabelText.textContent = controls.cooldowns ? 'Cooldowns on' : 'Cooldowns off'
  if (playing) showFeedback(cooldownLabelText.textContent)
})
gui.add(settings, 'burst', 20, 75, 0.25).name('Burst speed')
gui.add(settings, 'opponentRange', 8, 40, 0.5).name('Opponent range')
gui.add(propulsion, 'opponentAngle', 4, 30, 1).name('Court rival (°)')
gui.add(propulsion, 'ledgeAngle', 4, 25, 1).name('Court ledge (°)')
gui.add(settings, 'assist', 0, 3, 0.05).name('Edge assist (m)')
gui.add(settings, 'arrivalDistance', 1.5, 4, 0.1).name('Stop distance (m)')
gui.add(settings, 'tolerance', 0, 0.6, 0.05).name('Opponent margin (m)')
gui.add(settings, 'gravity', 10, 55, 1).name('Gravity')
gui.add(settings, 'speed', 2, 12, 0.5).name('Ground speed')
const guidesControl = gui.add(view.options, 'wallGuides').name('Wall guides')
gui.add(view.options, 'distance', 2, 5, 0.1).name('Camera distance')
gui.add(view.options, 'fov', 50, 95, 1).name('Field of view').onChange(view.resize)
gui.add(bolt, 'speed', 15, 60, 1).name('Lightning speed')
gui.add(bolt, 'cooldown', 0.1, 0.6, 0.05).name('Lightning cooldown')
gui.add(sound, 'volume', 0, 1, 0.05).name('Spell volume')
gui.add(controls, 'sensitivity', 0.0005, 0.005, 0.0001).name('Sensitivity')
gui.add(controls, 'debug').name('Show stats')
gui.add({ defaults: () => gui.reset() }, 'defaults').name('Restore defaults')
gui.close()

function selectArena(next: Arena) {
  arena = next
  spawn = 0
  choices[arenas.indexOf(arena)].checked = true
  modeControl.show(arena === practice)
  cooldownControl.show(arena === practice)
  modeLabel.parentElement!.hidden = arena !== practice
  round.hidden = arena === practice
  rivalCharges.hidden = arena !== duel
  reset()
}

choices.forEach((choice, index) => {
  choice.onchange = () => selectArena(arenas[index])
})
selectArena(practice)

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
function togglePlacement(mode: 'storm' | 'rune') {
  const available = mode === 'storm' ? canPlaceRupture(combat) : combat.runeCooldown * step <= 0.1 && !combat.pendingRune
  if (available) placing = placing === mode ? undefined : mode
  acknowledge(mode === 'storm' ? signatureStatus : tacticalStatus, available, available)
}

function confirmPlacement() {
  const aim = view.aim(displayedPosition, yaw, pitch, combat.walls)
  const anchor = placing === 'rune' && targetRune(player, aim)
  const accepted = placing === 'storm'
    ? queueRupture(combat, aimRupture(combat, aim))
    : queueRune(combat, anchor && combat.mage !== 'Architect' ? runePlan(combat.mage, player, anchor) : undefined)
  acknowledge(placing === 'storm' ? signatureStatus : tacticalStatus, accepted)
  if (accepted) placing = undefined
}

document.addEventListener('mousedown', event => {
  if (!playing || combat.result) return
  if (event.button === 0) {
    if (placing) return confirmPlacement()
    const accepted = queuePrimary(combat)
    if (accepted && !combat.cooldown) clickAim = view.aim(displayedPosition, yaw, pitch, combat.walls)
    acknowledge(primaryStatus, accepted, !!combat.cooldown)
  }
  if (event.button !== 2) return
  if (combat.mage === 'Architect') {
    const accepted = castManifest(combat, player, view.aim(displayedPosition, yaw, pitch, combat.walls))
    acknowledge(signatureStatus, accepted)
    if (accepted) {
      manifestSound()
      if (!controls.cooldowns) refillPracticeSpells(combat, player)
    } else showFeedback(player.charges ? 'No space for a wall' : 'Manifest recharging')
    return
  }
  if (combat.mage === 'Stormcaller') return togglePlacement('storm')
  if (combat.mage === 'Pyromancer') return acknowledge(signatureStatus, queueFireball(combat), !!combat.fireballCooldown)
  const delayed = !player.grounded || !!launch || !!combat.slamCooldown
  acknowledge(signatureStatus, queueSlam(combat), delayed)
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
  if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(event.code)) return selectArena(arenas[Number(event.code.at(-1)) - 1])
  if (!playing) return
  if (event.code === 'KeyR') return reset()
  if (arena === practice && event.code === 'KeyC') return cooldownControl.setValue(!controls.cooldowns)
  if (arena === practice && event.code === 'KeyM') return modeControl.setValue(modes[(modes.indexOf(controls.mode) + 1) % modes.length])
  if (arena === practice && event.code === 'KeyT') {
    spawn = (spawn + 1) % (player.arena === courtyard ? courtStarts : starts).length
    return reset()
  }
  if (combat.result) return
  keys.add(event.code)
  if (event.code === 'KeyQ' && combat.kit.tactical) togglePlacement('rune')
  if (event.code === 'ShiftLeft' || event.code === 'ShiftRight' ||
      (event.shiftKey && ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code))) {
    roll = walkDirection()
  }
  if (event.code === 'Space') {
    event.preventDefault()
    if (launch) return
    launch = movementLock(view.aim(displayedPosition, yaw, pitch, combat.walls))
    if (launch?.kind === 'backdraft') explosionSound()
    else if (launch?.kind === 'release') rollSound()
    else if (launch) burstSound()
    else if (combat.mage === 'Architect') showFeedback(combat.walls.length ? 'Aim near a reachable wall' : 'Manifest a wall first')
    else if (player.charges) showFeedback(combat.mage === 'Stormcaller' ? 'Aim at a nearby rune' : 'No clear route')
    acknowledge(status, !!launch)
    if (launch?.kind === 'shatter') {
      beginMove(player, launch)
      launch = undefined
    }
  }
})
window.addEventListener('keyup', event => keys.delete(event.code))

function movementLock(aim: Aim) {
  if (combat.mage === 'Architect') return shatterTarget(player, combat.walls, aim)
  const strafe = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
  if (player.arena === courtyard) {
    const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'))
    const opponent = combat.opponent.position
    focus = findFocus(player, aim, opponent, focus)
    return propulsionTarget(player, focus, opponent, { forward, side: strafe, yaw: aim.yaw })
  }
  const targets = activeEnemies(combat).map(enemy => enemy.position)
  return mobilityTarget(player, combat.mage, aim, targets, strafe, combat.rune?.anchor)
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

function showWarning(label: string, progress: number, source?: Vector, panel = warning) {
  const arrow = panel.querySelector('em')!
  const warningText = panel.querySelector('span')!
  panel.hidden = false
  panel.style.setProperty('--progress', String(progress))
  arrow.hidden = !source
  if (source) arrow.style.rotate = directionTo(source) + 'rad'
  if (warningText.textContent !== label) warningText.textContent = label
}

function showCharges(actor: Player, diamonds: NodeListOf<HTMLSpanElement>) {
  diamonds.forEach((pip, index) => {
    const progress = index < actor.charges ? 1 : index === actor.charges ? actor.recharge / actor.rechargeTicks : 0
    pip.style.setProperty('--fill', progress * 100 + '%')
  })
}

function showRound(ledge?: Vector) {
  const { result, opponent, hazard, mark, duelist } = combat
  const rival = arena === duel || arena === hunt
  const healthLabel = opponent.role + ' · ' + opponent.health + ' HP'
  const active = playing && !result
  hover.hidden = !active || (!player.hover && !player.orbit)
  if (!hover.hidden) {
    hoverText.textContent = player.orbit ? 'Space · Release' : 'Suspended'
    const progress = player.orbit ? player.orbit.remaining / orbitTicks : player.hover / hoverTicks
    hover.style.setProperty('--progress', String(progress))
  }
  if (result && defeat.hidden && playing) {
    defeat.querySelector('strong')!.textContent = result === 'Captured' ? 'Runner defeated' : result
    const detail = opponent.health ? healthLabel : 'You · ' + combat.playerHealth + ' HP'
    defeat.querySelector('div')!.textContent = rival ? detail : ''
  }
  defeat.hidden = !playing || !result
  if (arena !== practice) {
    const goal = rival ? healthLabel : 'Survive'
    if (objective.textContent !== goal) objective.textContent = goal
  }
  if (duelist) showCharges(opponent, rivalPips)
  const point = rival ? opponent.position : ledge
  const angle = active && point ? view.offscreenDirection(point) : undefined
  bearing.hidden = angle === undefined
  bearing.classList.toggle('ledge', !!ledge)
  if (angle !== undefined) bearing.style.rotate = angle + 'rad'
  warning.hidden = true
  runeWarning.hidden = true
  if (!active) return
  warning.classList.toggle('escape', !!opponent.escape)
  const spell = combat.rivalRune
  if (spell && spell.age < runeSpells[spell.mage].windup) {
    showWarning(kits[spell.mage].tactical, spell.age / runeSpells[spell.mage].windup, spell.point, runeWarning)
  }
  const incoming = combat.rivalCrush
  if (incoming && incoming.age < crush.delay && inCrush(incoming, player.position, arena)) {
    return showWarning('Arcane Crush · dodge', incoming.age / crush.delay, opponent.position)
  }
  for (const field of [hazard, mark]) {
    if (!field || field.age >= field.eruptsAt) continue
    const { x, y, z } = field.target.point
    const here = player.position
    if (Math.hypot(x - here.x, z - here.z) >= rupture.radius + 0.3 || Math.abs(y - here.y) >= 1.8) continue
    if (field.triggeredBy) return showWarning('Detonation · dodge', 1 - (field.eruptsAt - field.age) / rupture.fuse)
    if (field === hazard || field.eruptsAt - field.age < 0.75 / step) return showWarning(duelist || field === mark ? 'Thunderstorm · move' : 'Rupture · move', field.age / field.eruptsAt)
  }
  if (duelist?.armed) return showWarning('Slam · dodge', 1, opponent.position)
  if (opponent.counterIn) {
    const label = duelist?.rush ? 'Incoming rush' : 'Counter slam'
    return showWarning(label, 1 - opponent.counterIn / counterTicks, opponent.position)
  }
  if (opponent.escape) return showWarning('Escaping', 1 - opponent.attackIn / escapeCueTicks, opponent.escape.at(-1))
  const enemy = combat.enemies.find(enemy => enemy.lockedAim)
  const cue = duelist ? attackCue(duelist) : windupTicks
  if (enemy) {
    let label = enemy.role === 'Pyromancer' ? 'Fireball' : 'Incoming bolt'
    if (duelist) label = duelist.aimingAtMark ? 'Igniting storm' : duelist.castingFireball ? 'Fireball' : kits[duelist.mage].primary
    showWarning(label, 1 - enemy.attackIn / cue, enemy.position)
  }
}

function signatureLabel() {
  if (combat.mage === 'Architect') {
    if (!player.charges) return cooldownLabel(player.rechargeTicks - player.recharge)
    return combat.walls.length === 2 ? 'Replace oldest' : 'Ready'
  }
  if (combat.mage === 'Pyromancer') {
    if (combat.fireballIn) return 'Casting'
    return combat.fireballCooldown ? cooldownLabel(combat.fireballCooldown) : 'Ready'
  }
  if (combat.mage === 'Stormcaller') {
    if (placing === 'storm') return 'Aiming'
    if (combat.mark && combat.mark.age < combat.mark.eruptsAt) {
      if (canDetonate(combat.mark)) return 'Armed'
      return combat.mark.age < rupture.arm ? 'Marked' : 'Erupting'
    }
    if (combat.pendingRupture) return 'Queued'
    return combat.ruptureCooldown ? cooldownLabel(combat.ruptureCooldown) : 'Ready'
  }
  if (combat.shockwave && combat.shockwave.age < slam.blockTicks) return 'Blocking'
  if (player.diving) return 'Diving'
  if (combat.pendingSlam) return 'Armed'
  if (combat.slamCooldown) return cooldownLabel(combat.slamCooldown)
  if (player.arena === courtyard && player.path.length) return 'Comet'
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
  const { target, preview, plan } = aim
  const kind = target?.kind
  const court = player.arena === courtyard
  crosshair.classList.toggle('assisted', !placing && kind === 'platform')
  crosshair.classList.toggle('anchor', !placing && (kind === 'anchor' || kind === 'orbit'))
  crosshair.classList.toggle('opponent', !placing && (kind === 'opponent' || kind === 'vault' || kind === 'shatter'))
  crosshair.classList.toggle('snapped', !!preview?.snapped)
  crosshair.classList.toggle('targeting', !!plan || !!preview)
  const crushTarget = !court && combat.mage === 'Battlemage' && !placing && targetCrush(player, aim, activeEnemies(combat))
  const wave = court && combat.mage === 'Battlemage' && !combat.cooldown && launchForceWave(player, aim, combat.opponent)
  const brackets = court ? !!wave && waveTargetDepth(wave, combat.opponent) !== undefined :
    !!crushTarget && combat.enemies.some(enemy => !enemy.disabled && !enemy.invulnerable && inCrush(crushTarget, enemy.position, arena))
  crosshair.classList.toggle('crush', brackets)
  const detonate = combat.mage === 'Stormcaller' && !placing && aimDetonation(combat, player.position, aim)
  crosshair.classList.toggle('detonate', !!detonate)
  let cue = ''
  if (placing === 'rune') cue = (plan ? 'LMB · ' + combat.kit.tactical : 'Aim at a rune') + '   /   Q · Cancel'
  else if (placing === 'storm') cue = (preview ? 'LMB · Place' : 'Aim at ground') + '   /   RMB · Cancel'
  else if (detonate) cue = 'LMB · Detonate'
  else if (combat.mage === 'Architect') {
    if (player.shatter) cue = 'Shattering'
    else if (target) cue = 'Space · ' + routeLabel(target)
    else if (aim.manifest && !aim.manifest.valid) cue = 'Placement blocked'
  } else if (court && player.diving) cue = 'Comet'
  else if (court && player.path.length && !combat.slamCooldown) cue = aim.inReach ? 'RMB · Slam now' : 'RMB · Dive'
  else if (court && target) cue = 'Space · ' + routeLabel(target)
  else if (kind === 'vault') cue = 'Space · Vault'
  spellCue.classList.toggle('ready', aim.inReach && !player.diving)
  spellCue.hidden = !playing || !!combat.result || !cue
  if (spellCue.textContent !== cue) spellCue.textContent = cue

  crosshair.classList.toggle('hit', combat.hitFlash > 0)
  const primary = combat.buffered ? 'Queued' : combat.cooldown ? (court ? cooldownLabel(combat.cooldown) : 'Charging') : 'Ready'
  if (primaryStatus.textContent !== primary) primaryStatus.textContent = primary
  const signature = signatureLabel()
  if (signatureStatus.textContent !== signature) signatureStatus.textContent = signature
  const rune = placing === 'rune' ? 'Aiming' : combat.runeCooldown ? cooldownLabel(combat.runeCooldown) : 'Ready'
  if (tacticalStatus.textContent !== rune) tacticalStatus.textContent = rune
  const count = combat.hits + (combat.hits === 1 ? ' hit' : ' hits')
  if (hits.textContent !== count) hits.textContent = count
  damage.hidden = !playing || !!combat.result || !combat.recentHits.length
  const report = combat.recentHits.slice(0, 3).map(hit => hit.damage + ' · ' + hit.spell).join('\n')
  if (damage.textContent !== report) damage.textContent = report
  let label = combat.mage === 'Stormcaller' ? 'Aim at rune' : 'Aim to lock'
  if (combat.mage === 'Architect') {
    if (player.shatter) label = 'In flight'
    else if (target) label = 'Wall locked'
    else label = combat.walls.length ? 'Aim at wall' : 'Build a wall'
  } else if (court && target) label = routeLabel(target)
  else if (kind) label = kind === 'backdraft' ? 'Ready' : kind === 'orbit' ? 'Rune locked' : kind
  else if (!player.charges) label = cooldownLabel(player.rechargeTicks - player.recharge)
  else if (player.diving) label = 'Diving'
  if (status.textContent !== label) status.textContent = label
  showCharges(player, pips)
  let rollLabel = player.grounded ? 'Ready' : 'Ground only'
  if (player.invulnerable) rollLabel = 'Evading'
  else if (player.rollCooldown) rollLabel = cooldownLabel(player.rollCooldown)
  if (rollStatus.textContent !== rollLabel) rollStatus.textContent = rollLabel
  if (modeLabel.textContent !== combat.mode) modeLabel.textContent = combat.mode
  const hp = combat.playerHealth + ' HP'
  if (health.textContent !== hp) health.textContent = hp
  life.style.width = combat.playerHealth / maxHealth * 100 + '%'
  vignette.style.opacity = String(combat.damageFlash / damageFlashDuration)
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
    simulate(player, walk, launch, roll)
    if (roll) acknowledge(rollStatus, player.rollRemaining === rollTicks)
    if (player.rollRemaining === rollTicks) rollSound()
    const releaseRupture = combat.pendingRupture === 'buffered' && combat.ruptureCooldown <= 1
    const needsAim = combat.fireballIn === 1 || (combat.buffered && combat.cooldown <= 1) ||
      releaseRupture || (combat.pendingSlam && player.grounded)
    const aim = needsAim ? clickAim ?? view.aim(player.position, yaw, pitch, combat.walls) : undefined
    const lastImpact = combat.impact
    const lastExplosion = combat.explosion
    const hitsBefore = combat.hits
    const healthBefore = combat.playerHealth
    const rivalChargesBefore = combat.opponent.charges
    const boosted = player.backdraft?.boosted
    if (updateCombat(combat, player, aim)) {
      if (player.arena === courtyard && combat.mage === 'Battlemage') forceWaveSound()
      else castSound(combat.mage)
    }
    if (!controls.cooldowns) refillPracticeSpells(combat, player)
    if (combat.shattered?.age === 0) shatterSound()
    if (combat.walls.some(wall => wall.flash === manifest.flash)) {
      armSound()
      showFeedback('Refracted')
    }
    if (combat.rune?.age === 0) runeSound(combat.rune.mage)
    if (combat.rivalRune?.age === 0) warningSound()
    if (!boosted && player.backdraft?.boosted) {
      burstSound()
      showFeedback('Backdraft boosted')
    }
    if (combat.rivalCrush?.age === 0) duelCueSound()
    if (combat.crush?.age === crush.delay || combat.rivalCrush?.age === crush.delay) crushSound()
    if (combat.mark?.age === 0) markSound()
    else if (releaseRupture) {
      acknowledge(signatureStatus, false)
      showFeedback('Aim at ground')
    }
    for (const field of [combat.mark, combat.hazard]) {
      if (!field) continue
      if (field.age === rupture.arm) armSound()
      if (field.triggeredBy && field.eruptsAt - field.age === rupture.fuse) {
        detonationSound()
        if (field.triggeredBy === 'player') showFeedback(field === combat.mark ? 'Storm triggered' : 'Mark stolen')
        else showFeedback(field === combat.mark ? 'Rival stole your storm' : 'Rival triggered storm')
      }
      if (field.age === field.eruptsAt) eruptionSound()
    }
    if (combat.fireballIn === fireball.windup) fireSound()
    if (combat.explosion !== lastExplosion) explosionSound()
    if (combat.shockwave?.age === 0) slamSound()
    if (combat.shockwave?.age === slam.blockTicks && combat.slamCooldown > combat.slam.cooldown) {
      showFeedback('Slam missed · ' + cooldownLabel(slam.missCooldown))
    } else if (combat.duelist && combat.counter?.age === slam.blockTicks && combat.opponent.counterCooldown > slam.cooldown) {
      showFeedback('Rival missed Slam · ' + cooldownLabel(slam.missCooldown))
    }
    const clash = combat.clash?.age === 0 ? combat.clash.kind : undefined
    if (clash || combat.interrupted) {
      clashSound()
      showFeedback(clash ?? 'Interrupted')
    }
    if (combat.duelist) {
      if (combat.opponent.lockedAim && combat.opponent.attackIn === attackCue(combat.duelist)) duelCueSound()
      if (combat.opponent.charges < rivalChargesBefore) {
        if (combat.opponent.backdraft) explosionSound()
        else burstSound()
      }
      if (combat.opponent.rollRemaining === rollTicks) rollSound()
    } else if (combat.enemies.some(enemy => enemy.lockedAim && enemy.attackIn === windupTicks)) warningSound()
    if (combat.hazard?.age === 0 || combat.opponent.counterIn === counterTicks) warningSound()
    if (combat.opponent.escape && combat.opponent.attackIn === escapeCueTicks) markSound()
    if (combat.counter?.age === 0) slamSound()
    if (combat.playerHealth < healthBefore) hurtSound()
    else if (combat.hits > hitsBefore || combat.impact !== lastImpact) impactSound(combat.hits > hitsBefore)
    launch = undefined
    roll = undefined
    clickAim = undefined
    accumulator -= step
  }

  if (combat.result) accumulator = 0
  const { position, velocity } = player
  const alpha = accumulator / step
  displayedPosition = {
    x: previous.x + (position.x - previous.x) * alpha,
    y: previous.y + (position.y - previous.y) * alpha,
    z: previous.z + (position.z - previous.z) * alpha,
  }
  const aim = view.render(displayedPosition, yaw, pitch, player, dt, combat, playing && !combat.result ? placing : undefined, movementLock)

  updateHud(aim)
  frames++
  if (now - lastStats > 250) {
    debug.hidden = !controls.debug
    debug.textContent = [
      Math.round(frames * 1000 / (now - lastStats)) + ' fps',
      (pitch * 180 / Math.PI).toFixed(1) + '° aim',
      position.y.toFixed(2) + ' m high',
      Math.hypot(velocity.x, velocity.y, velocity.z).toFixed(1) + ' m/s',
      player.path.length ? 'Bursting' : player.hover ? 'Suspended' : player.grounded ? 'Grounded' : 'Airborne',
    ].join('\n')
    frames = 0
    lastStats = now
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
