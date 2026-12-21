import { courtyard, perch, type Vector } from './arena'
import { castManifest, planManifest, shatter, shatterTarget } from './architect'
import type { Combat, Fighter } from './combat'
import { createDuelist, defend, footwork, launched, observe, predict, reposition, shouldVault, type Sight } from './duel'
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

export function createBot(dueling: boolean, start: Vector) {
  return {
    ...createDuelist(start),
    wait: Math.round((dueling ? 0.45 : 1.4) / step),
    cue: undefined as Cue | undefined,
    shots: 0, waypoint: 0,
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

function rush({ opponent, bot, arena }: Combat, { yaw, visible }: Sight) {
  const input = { forward: 1, side: 0, yaw }
  if (visible) {
    const approach = propulsionTarget(opponent, 'opponent', bot.lastSeen, input)
    if (approach) return approach
  }
  if (bot.lastSeen.y <= opponent.position.y) return
  const support = opponentSupport(bot.lastSeen, arena)
  if (support) return propulsionTarget(opponent, support, bot.lastSeen, input)
}

function wallAim(actor: Fighter, point: Vector) {
  const { x, z } = difference(actor.position, point)
  return { yaw: Math.atan2(-x, -z), distance: Math.hypot(x, z) }
}

function leadShot(combat: Combat, target: Vector, windup: number) {
  const { opponent } = combat
  const wave = opponent.role === 'Battlemage'
  const speed = wave ? forceWave.speed : refraction.speed
  const origin = chest(opponent.position)
  let point = target
  for (let i = 0; i < 3; i++) {
    const { x, y, z } = difference(origin, point)
    const flight = Math.hypot(x, y, z) / speed
    point = predict(combat, target, windup + Math.min(flight, wave ? 0.95 : 1.55))
  }
  return point
}

function chooseSpell(combat: Combat, sight: Sight) {
  const { distance, forward, focused, target } = sight
  const { bot, player, opponent, walls } = combat
  if (opponent.role === 'Battlemage') {
    if (focused && !opponent.slamCooldown && Math.abs(player.position.y - opponent.position.y) <= 0.5 && distance <= slam.radius) {
      warn(bot, 'Ground Slam', { ...player.position }, 0.23)
    } else if (focused && !opponent.cooldown && distance <= settings.opponentRange) {
      warn(bot, 'Force Wave', leadShot(combat, target, castWindup), castWindup)
    } else if (opponent.charges && !bot.moveIn && (focused || bot.sight < 0) &&
      (distance > slam.radius || bot.lastSeen.y > opponent.position.y)) {
      const route = rush(combat, sight)
      if (route && (route.kind === 'platform' || opponent.slamCooldown * step < 1 || distance > forceWave.maxGap)) {
        warn(bot, 'Propulsion', route.path.at(-1)!, 0.24)
        const expected = predict(combat, player.position, settings.opponentRange / settings.burst)
        const { x, y, z } = difference(opponent.position, expected)
        bot.slamOnArrival = route.kind === 'opponent' && !opponent.slamCooldown && Math.hypot(x, y, z) <= settings.opponentRange + slam.radius
      }
    }
    return
  }

  for (const wall of walls) {
    if (!wall.hostile) continue
    const travel = Math.hypot(wall.point.x - opponent.position.x, wall.point.z - opponent.position.z) / settings.burst
    const predicted = predict(combat, player.position, shatterWindup + travel)
    const { x, y, z } = difference(wall.point, predicted)
    if (Math.hypot(x, y, z) > shatter.radius) continue
    if (shatterTarget(opponent, walls, aimAt(opponent, chest(wall.point)))?.wall !== wall) continue
    warn(bot, 'Shatter', wall.point, shatterWindup)
    return
  }
  if (focused && !opponent.cooldown) {
    warn(bot, 'Refraction', leadShot(combat, target, castWindup), castWindup)
  } else if (opponent.charges && distance < 29) {
    const elevated = bot.lastSeen.y > opponent.position.y
    const arrival = castWindup + recovery + shatterWindup + distance / settings.burst
    const landing = predict(combat, player.position, arrival)
    const point = along(landing, forward, elevated ? -2.2 : 1.4)
    const preview = planManifest(combat, opponent, wallAim(opponent, point))
    if (preview.valid && (focused || (elevated && preview.wall.point.y === bot.lastSeen.y))) {
      warn(bot, 'Manifest', point, castWindup)
    }
  }
}

export function updateOpponent(combat: Combat) {
  const { opponent, bot } = combat
  if (opponent.role === 'Dummy') {
    updateDummy(combat)
    return
  }

  const sight = observe(combat)
  const { distance, forward, side, yaw, visible, focused, target } = sight
  const ready = opponent.grounded && !opponent.pushRemaining && !opponent.rollRemaining
  const brawler = opponent.role === 'Battlemage'
  let launch: Mobility | undefined
  let primary: Aim | undefined
  let slamNow = false
  let roll: Vector | undefined
  if (bot.wait > 0) bot.wait--
  if (opponent.pushRemaining) bot.slamOnArrival = false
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
      if (spell === 'Propulsion') {
        launch = rush(combat, sight)
        bot.slamOnArrival = bot.slamOnArrival && launch?.kind === 'opponent'
      }
    }
  } else if (shouldVault(combat)) {
    launch = rush(combat, sight)
  } else if (ready && !bot.wait && !bot.slamOnArrival) {
    if (bot.flankAt && bot.elapsed >= bot.flankAt) {
      bot.flankAt = 0
      if (focused && distance > slam.radius) {
        if (brawler && opponent.charges) launch = reposition(combat, true)
        if (!launch && !opponent.rollCooldown) roll = side
      }
    }
    if (!launch && !roll) chooseSpell(combat, sight)
    const seek = bot.sight < -0.5 / step || distance > settings.opponentRange
    if (!launch && !roll && brawler && opponent.charges && !bot.cue && !bot.moveIn && seek) {
      launch = reposition(combat, false)
    }
  }

  if (ready && !launch && !roll && !slamNow && !bot.slamOnArrival) {
    const defense = defend(combat, sight)
    if (defense?.slam) slamNow = true
    else if (defense?.roll) roll = defense.roll
    else if (brawler && !opponent.rollCooldown && !opponent.slamCooldown && focused && !opponent.charges &&
      distance > slam.radius && distance < slam.radius + 1.75) {
      roll = forward
    }
  }
  if (launch) launched(combat, launch)
  simulate(opponent, footwork(combat, sight), launch, roll)
  if (bot.slamOnArrival && !bot.cue && opponent.grounded) {
    bot.slamOnArrival = false
    slamNow = true
  }
  if (ready && !bot.cue && Math.hypot(opponent.velocity.x, opponent.velocity.z) < 0.2) bot.side *= -1
  return { primary, slam: slamNow, yaw }
}
