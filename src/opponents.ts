import { courtyard, perch, type Vector } from './arena'
import { castManifest, planManifest, shatterTarget } from './architect'
import { firstHit } from './collision'
import type { Combat, Fighter } from './combat'
import { advanceDash, along, difference, landingPath, movePushed, opponentSupport, scaled, settings, simulate, step, type Mobility } from './movement'
import { propulsionTarget } from './propulsion'
import { chest, slam, type Aim } from './spells'

const centre = { x: 0, y: 0, z: 0 }
const patrol = [
  perch(courtyard.platforms[4]), perch(courtyard.platforms[6]), centre,
  perch(courtyard.platforms[5]), perch(courtyard.platforms[7]), centre,
]

type Spell = 'Bolt' | 'Refraction' | 'Manifest' | 'Shatter' | 'Force Wave' | 'Propulsion' | 'Ground Slam'
type Cue = { spell: Spell; point: Vector; duration: number; remaining: number }

export function createBot(dueling: boolean) {
  return {
    wait: Math.round((dueling ? 0.7 : 1.4) / step),
    cue: undefined as Cue | undefined,
    shots: 0, waypoint: 0, side: 1,
  }
}

function warn(bot: Combat['bot'], spell: Spell, point: Vector, seconds: number) {
  const duration = Math.round(seconds / step)
  bot.cue = { spell, point, duration, remaining: duration }
}

function updateDummy({ opponent, bot, mode, player, bolts }: Combat) {
  if (opponent.path.length) advanceDash(opponent, 14)
  else if (!opponent.grounded || opponent.pushRemaining) movePushed(opponent)
  if (mode === 'Passive') return
  if (!bot.cue) {
    if (--bot.wait <= 0) warn(bot, 'Bolt', { ...player.position, y: player.position.y + 0.95 }, 0.6)
    return
  }
  if (--bot.cue.remaining > 0) return
  const origin = { ...opponent.position, y: opponent.position.y + 1.4 }
  const delta = difference(origin, bot.cue.point)
  const velocity = scaled(delta, 17 / Math.max(0.001, Math.hypot(delta.x, delta.y, delta.z)))
  bolts.push({ kind: 'dummy', hostile: true, age: 0, position: origin, velocity })
  bot.cue = undefined
  bot.wait = Math.round(1.4 / step)
  bot.shots++
  if (mode !== 'Mobile' || !opponent.grounded || opponent.pushRemaining || bot.shots % 2) return
  for (let i = 0; i < patrol.length; i++) {
    const dest = patrol[bot.waypoint]
    bot.waypoint = (bot.waypoint + 1) % patrol.length
    const path = landingPath(opponent.position, dest, opponent.obstacles)
    if (path) {
      opponent.path = path
      break
    }
  }
}

function aimAt(actor: Fighter, point: Vector): Aim {
  const eye = chest(actor.position)
  const delta = difference(eye, point)
  const yaw = Math.atan2(-delta.x, -delta.z)
  const distance = Math.hypot(delta.x, delta.y, delta.z)
  return { eye, yaw, direction: distance > 0 ? scaled(delta, 1 / distance) : { x: 0, y: 0, z: -1 } }
}

function rush({ opponent, player, arena }: Combat, yaw: number, visible: boolean) {
  const input = { forward: 1, side: 0, yaw }
  if (visible) {
    const approach = propulsionTarget(opponent, 'opponent', player.position, input)
    if (approach) return approach
  }
  if (!player.grounded || player.position.y <= opponent.position.y) return
  const support = opponentSupport(player.position, arena)
  if (support) return propulsionTarget(opponent, support, player.position, input)
}

function wallAim(actor: Fighter, point: Vector) {
  const { x, z } = difference(actor.position, point)
  return { yaw: Math.atan2(-x, -z), distance: Math.hypot(x, z) }
}

function chooseSpell(combat: Combat, distance: number, forward: Vector, visible: boolean, yaw: number, target: Vector) {
  const { bot, player, opponent, walls } = combat
  const predicted = along(target, player.velocity, player.grounded ? 0.26 : 0.1)
  if (opponent.role === 'Battlemage') {
    if (!opponent.slamCooldown && Math.abs(player.position.y - opponent.position.y) <= 0.5 && distance <= slam.radius && visible) {
      warn(bot, 'Ground Slam', { ...player.position }, 0.32)
    } else if (visible && !opponent.cooldown && distance <= settings.opponentRange) {
      warn(bot, 'Force Wave', predicted, 0.35)
    } else if (opponent.charges && opponent.slamCooldown * step < 1 && rush(combat, yaw, visible)) {
      warn(bot, 'Propulsion', { ...player.position }, 0.3)
    }
    return
  }

  const wall = walls.find(wall => wall.hostile && Math.hypot(wall.point.x - player.position.x, wall.point.z - player.position.z) < 6)
  if (wall && shatterTarget(opponent, walls, aimAt(opponent, chest(wall.point)))?.wall === wall) {
    warn(bot, 'Shatter', wall.point, 0.45)
  } else if (visible && !opponent.cooldown) {
    warn(bot, 'Refraction', predicted, 0.36)
  } else if (opponent.charges && !wall && distance < 29) {
    const elevated = player.position.y > opponent.position.y && player.grounded
    const point = along(player.position, forward, elevated ? -2.2 : 1.8)
    const preview = planManifest(combat, opponent, wallAim(opponent, point))
    if (preview.valid && (visible || (elevated && preview.wall.point.y === player.position.y))) {
      warn(bot, 'Manifest', point, 0.3)
    }
  }
}

function incoming({ opponent, bolts, forceWaves }: Combat) {
  const target = chest(opponent.position)
  function close(point: Vector, reach: number) {
    const { x, y, z } = difference(point, target)
    return Math.hypot(x, y, z) < reach
  }
  return bolts.some(shot => !shot.hostile && close(along(shot.position, shot.velocity, 0.16), 0.8)) ||
    forceWaves.some(wave => !wave.hostile && close(along(wave.origin, wave.direction, wave.distance + 1.4), 1.2))
}

export function updateOpponent(combat: Combat) {
  const { opponent, bot, player } = combat
  if (opponent.role === 'Dummy') {
    updateDummy(combat)
    return
  }
  const { x, z } = difference(opponent.position, player.position)
  const distance = Math.hypot(x, z)
  const yaw = Math.atan2(-x, -z)
  const forward = { x: -Math.sin(yaw), y: 0, z: -Math.cos(yaw) }
  const side = { x: -forward.z * bot.side, y: 0, z: forward.x * bot.side }
  const eye = chest(opponent.position)
  const target = chest(player.position)
  const above = player.position.y > opponent.position.y
  if (above && firstHit(eye, difference(eye, target), opponent.solids)) target.y = player.position.y + 2
  const visible = !firstHit(eye, difference(eye, target), opponent.solids)
  const ready = opponent.grounded && !opponent.pushRemaining && !opponent.rollRemaining
  let launch: Mobility | undefined
  let primary: Aim | undefined
  let slamNow = false
  let roll: Vector | undefined
  if (bot.wait > 0) bot.wait--
  if (bot.cue) {
    if (--bot.cue.remaining === 0) {
      const { spell, point } = bot.cue
      bot.cue = undefined
      bot.wait = Math.round(0.32 / step)
      if (spell === 'Force Wave' || spell === 'Refraction') primary = aimAt(opponent, point)
      if (spell === 'Manifest') castManifest(combat, opponent, wallAim(opponent, point))
      if (spell === 'Shatter') launch = shatterTarget(opponent, combat.walls, aimAt(opponent, chest(point)))
      if (spell === 'Ground Slam') slamNow = true
      if (spell === 'Propulsion') launch = rush(combat, yaw, visible)
      if (launch || slamNow) bot.side *= -1
    }
  } else if (ready && !opponent.rollCooldown && incoming(combat)) {
    roll = side
  } else if (ready && !bot.wait) {
    chooseSpell(combat, distance, forward, visible, yaw, target)
  }

  const range = above ? 19 : opponent.role === 'Battlemage' ? 3 : 14
  const speed = visible ? 0.85 : 0.55
  const forwardSpeed = visible || above ? Math.max(-speed, Math.min(speed, (distance - range) / 5)) : speed
  let walk = along(scaled(forward, forwardSpeed), side, visible ? 0.32 : 0.8)
  if (!visible && opponent.position.y > player.position.y && opponent.grounded) {
    const { x, z } = opponent.position
    walk = scaled({ x, y: 0, z }, -1 / Math.max(1, Math.hypot(x, z)))
  }
  simulate(opponent, bot.cue ? centre : walk, launch, roll)
  if (ready && !bot.cue && Math.hypot(opponent.velocity.x, opponent.velocity.z) < 0.2) bot.side *= -1
  return { primary, slam: slamNow, yaw }
}
