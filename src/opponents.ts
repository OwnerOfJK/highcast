import { courtyard, perch, type Vector } from './arena'
import { castManifest, planManifest, shatter, shatterTarget } from './architect'
import { firstHit } from './collision'
import type { Combat, Fighter } from './combat'
import { advanceDash, along, difference, landingPath, movePushed, opponentSupport, scaled, settings, simulate, step, type Mobility } from './movement'
import { propulsionTarget } from './propulsion'
import { chest, forceWave, refraction, slam, type Aim } from './spells'

const centre = { x: 0, y: 0, z: 0 }
const patrol = [
  perch(courtyard.platforms[4]), perch(courtyard.platforms[6]), centre,
  perch(courtyard.platforms[5]), perch(courtyard.platforms[7]), centre,
]

const castWindup = 0.3
const shatterWindup = 0.32
const recovery = 0.14

type Spell = 'Bolt' | 'Refraction' | 'Manifest' | 'Shatter' | 'Force Wave' | 'Propulsion' | 'Ground Slam'
type Cue = { spell: Spell; point: Vector; duration: number; remaining: number }

export function createBot(dueling: boolean) {
  return {
    wait: Math.round((dueling ? 0.45 : 1.4) / step),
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

function predict(player: Fighter, target: Vector, seconds: number) {
  if (!player.grounded || player.pushRemaining || player.rollRemaining) seconds = Math.min(seconds, 0.1)
  const travel = scaled(player.velocity, seconds)
  const block = firstHit(player.position, travel, player.obstacles)
  return along(target, travel, block?.time ?? 1)
}

function leadShot({ player, opponent }: Combat, target: Vector, windup: number) {
  const wave = opponent.role === 'Battlemage'
  const speed = wave ? forceWave.speed : refraction.speed
  const origin = chest(opponent.position)
  let point = target
  for (let i = 0; i < 3; i++) {
    const { x, y, z } = difference(origin, point)
    const flight = Math.hypot(x, y, z) / speed
    point = predict(player, target, windup + Math.min(flight, wave ? 0.95 : 1.55))
  }
  return point
}

function chooseSpell(combat: Combat, distance: number, forward: Vector, visible: boolean, yaw: number, target: Vector) {
  const { bot, player, opponent, walls } = combat
  if (opponent.role === 'Battlemage') {
    if (!opponent.slamCooldown && Math.abs(player.position.y - opponent.position.y) <= 0.5 && distance <= slam.radius && visible) {
      warn(bot, 'Ground Slam', { ...player.position }, 0.23)
    } else if (visible && !opponent.cooldown && distance <= settings.opponentRange) {
      warn(bot, 'Force Wave', leadShot(combat, target, castWindup), castWindup)
    } else if (opponent.charges && opponent.slamCooldown * step < 1 && rush(combat, yaw, visible)) {
      warn(bot, 'Propulsion', { ...player.position }, 0.24)
    }
    return
  }

  for (const wall of walls) {
    if (!wall.hostile) continue
    const travel = Math.hypot(wall.point.x - opponent.position.x, wall.point.z - opponent.position.z) / settings.burst
    const predicted = predict(player, player.position, shatterWindup + travel)
    const { x, y, z } = difference(wall.point, predicted)
    if (Math.hypot(x, y, z) > shatter.radius) continue
    if (shatterTarget(opponent, walls, aimAt(opponent, chest(wall.point)))?.wall !== wall) continue
    warn(bot, 'Shatter', wall.point, shatterWindup)
    return
  }
  if (visible && !opponent.cooldown) {
    warn(bot, 'Refraction', leadShot(combat, target, castWindup), castWindup)
  } else if (opponent.charges && distance < 29) {
    const elevated = player.position.y > opponent.position.y && player.grounded
    const arrival = castWindup + recovery + shatterWindup + distance / settings.burst
    const landing = predict(player, player.position, arrival)
    const point = along(landing, forward, elevated ? -2.2 : 1.4)
    const preview = planManifest(combat, opponent, wallAim(opponent, point))
    if (preview.valid && (visible || (elevated && preview.wall.point.y === player.position.y))) {
      warn(bot, 'Manifest', point, castWindup)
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
    const { spell, remaining } = bot.cue
    if (visible && remaining * step > 0.12 && (spell === 'Force Wave' || spell === 'Refraction')) {
      bot.cue.point = leadShot(combat, target, remaining * step)
    }
    if (--bot.cue.remaining === 0) {
      const { point } = bot.cue
      bot.cue = undefined
      bot.wait = Math.round(recovery / step)
      if (spell === 'Force Wave' || spell === 'Refraction') primary = aimAt(opponent, point)
      if (spell === 'Manifest') castManifest(combat, opponent, wallAim(opponent, point))
      if (spell === 'Shatter') launch = shatterTarget(opponent, combat.walls, aimAt(opponent, chest(point)))
      if (spell === 'Ground Slam') slamNow = true
      if (spell === 'Propulsion') launch = rush(combat, yaw, visible)
      if (launch || slamNow) bot.side *= -1
    }
  } else if (ready && !bot.wait) {
    chooseSpell(combat, distance, forward, visible, yaw, target)
  }

  const brawler = opponent.role === 'Battlemage'
  if (ready && !launch && !slamNow && !opponent.rollCooldown) {
    if (incoming(combat)) roll = side
    else if (brawler && !opponent.slamCooldown && visible && !opponent.charges &&
      distance > slam.radius && distance < slam.radius + 1.75) {
      roll = forward
    }
  }
  const retreatSpeed = player.velocity.x * forward.x + player.velocity.z * forward.z
  let range = brawler ? 1.6 : 12
  if (above) range = 19
  else if (brawler && retreatSpeed > 3) range = 0
  const speed = visible ? 1 : 0.55
  const forwardSpeed = visible || above ? Math.max(-speed, Math.min(speed, (distance - range) / 3)) : speed
  const strafe = visible && brawler ? 0.36 : 0.78
  const sideSpeed = Math.min(strafe, Math.sqrt(1 - forwardSpeed ** 2))
  let walk = along(scaled(forward, forwardSpeed), side, sideSpeed)
  if (!visible && opponent.position.y > player.position.y && opponent.grounded) {
    const { x, z } = opponent.position
    walk = scaled({ x, y: 0, z }, -1 / Math.max(1, Math.hypot(x, z)))
  }
  simulate(opponent, walk, launch, roll)
  if (ready && !bot.cue && Math.hypot(opponent.velocity.x, opponent.velocity.z) < 0.2) bot.side *= -1
  return { primary, slam: slamNow, yaw }
}
