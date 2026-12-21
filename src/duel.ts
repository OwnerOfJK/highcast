import type { Vector } from './arena'
import { firstHit } from './collision'
import type { Combat, Fighter } from './combat'
import { along, difference, scaled, settings, step, type Mobility } from './movement'
import { propulsionTarget } from './propulsion'
import { chest, forceWave, slam, waveTargetDepth } from './spells'

const ticks = (seconds: number) => Math.round(seconds / step)
const reaction = 0.22
const moveInterval = ticks(2.6)

export function createDuelist(start: Vector) {
  return {
    lastSeen: { ...start },
    sight: 0,
    burstSeen: 0,
    side: 1,
    strafeTicks: 0,
    strafeSpeed: 0,
    elapsed: 0,
    lastRangedHit: 0,
    flankAt: 0,
    recent: [] as Vector[],
    moveIn: ticks(1.6),
    rushes: 0,
    slamOnArrival: false,
  }
}

type Duelist = ReturnType<typeof createDuelist>

export function recordRangedHit(state: Duelist) {
  if (state.flankAt) return
  if (state.lastRangedHit && state.elapsed - state.lastRangedHit <= ticks(4)) {
    state.flankAt = state.elapsed + ticks(reaction)
    state.lastRangedHit = 0
  } else state.lastRangedHit = state.elapsed
}

function observeStrafe(enemy: Fighter, player: Fighter, state: Duelist) {
  const { x, z } = difference(enemy.position, player.position)
  const distance = Math.hypot(x, z) || 1
  const lateral = (x * player.velocity.z - z * player.velocity.x) / distance
  const radial = (x * player.velocity.x + z * player.velocity.z) / distance
  const circling = Math.abs(lateral) > settings.speed * 0.7 && Math.abs(radial) < 0.75
  if (state.sight <= 0 || !player.grounded || player.rollRemaining || player.pushRemaining || !circling) {
    state.strafeTicks = 0
    state.strafeSpeed = 0
    return
  }
  if (state.strafeSpeed * lateral < 0) state.strafeTicks = 0
  state.strafeTicks++
  state.strafeSpeed += (lateral - state.strafeSpeed) / Math.min(state.strafeTicks, ticks(1))
}

export function observe({ bot, opponent, player }: Combat) {
  bot.elapsed++
  if (bot.moveIn) bot.moveIn--
  if (bot.elapsed % ticks(1.25) === 0) bot.side *= -1
  const eye = chest(opponent.position)
  const target = chest(player.position)
  if (player.position.y > opponent.position.y && firstHit(eye, difference(eye, target), opponent.solids)) {
    target.y = player.position.y + 2
  }
  if (!firstHit(eye, difference(eye, target), opponent.solids)) {
    bot.sight = Math.max(bot.sight, 0) + 1
    bot.lastSeen = { ...player.position }
  } else {
    bot.sight = Math.min(bot.sight, 0) - 1
  }
  bot.burstSeen = bot.sight > 0 && player.path.length ? bot.burstSeen + 1 : 0
  observeStrafe(opponent, player, bot)
  const { x, z } = difference(opponent.position, bot.lastSeen)
  const distance = Math.hypot(x, z)
  const yaw = Math.atan2(-x, -z)
  const forward = { x: -Math.sin(yaw), y: 0, z: -Math.cos(yaw) }
  const side = { x: -forward.z * bot.side, y: 0, z: forward.x * bot.side }
  return { distance, yaw, forward, side, target, visible: bot.sight > 0, focused: bot.sight >= ticks(reaction) }
}

export type Sight = ReturnType<typeof observe>

function incomingRush({ opponent: enemy, player, bot: state }: Combat) {
  if (!enemy.grounded || state.burstSeen < ticks(reaction)) return
  const delta = difference(enemy.position, player.position)
  const distance = Math.hypot(delta.x, delta.z)
  const forward = scaled(delta, 1 / (distance || 1))
  const closing = -player.velocity.x * forward.x - player.velocity.z * forward.z
  if (closing < settings.burst * 0.75 || Math.abs(delta.y) > 3) return
  const landing = {
    x: enemy.position.x + forward.x * settings.arrivalDistance,
    y: enemy.position.y,
    z: enemy.position.z + forward.z * settings.arrivalDistance,
  }
  return { landing, time: (distance - settings.arrivalDistance) / closing }
}

export function predict(combat: Combat, target: Vector, seconds: number) {
  const { player, opponent, bot } = combat
  if (bot.sight <= 0) return bot.lastSeen
  const incoming = incomingRush(combat)
  if (incoming && incoming.time >= 0 && incoming.time < seconds) return { ...incoming.landing, y: target.y }
  if (!player.grounded || player.pushRemaining || player.rollRemaining) seconds = Math.min(seconds, 0.1)
  let travel = scaled(player.velocity, seconds)
  if (bot.strafeTicks >= ticks(0.45)) {
    const { x, z } = difference(opponent.position, player.position)
    const angle = bot.strafeSpeed * seconds / Math.max(1, Math.hypot(x, z))
    travel = {
      x: x * (Math.cos(angle) - 1) - z * Math.sin(angle),
      y: 0,
      z: x * Math.sin(angle) + z * (Math.cos(angle) - 1),
    }
  }
  const block = firstHit(player.position, travel, player.obstacles)
  return along(target, travel, block?.time ?? 1)
}

function threatenedByBolt(combat: Combat) {
  const center = { ...combat.opponent.position, y: combat.opponent.position.y + 1 }
  return combat.bolts.some(shot => {
    if (shot.hostile || shot.age < reaction) return false
    const { x, y, z } = difference(shot.position, center)
    const v = shot.velocity
    const speed = Math.hypot(v.x, v.y, v.z)
    if (!speed) return false
    const time = (x * v.x + y * v.y + z * v.z) / (speed * speed)
    if (time <= 0 || time > slam.radius / speed + 0.1) return false
    if (Math.hypot(x - v.x * time, y - v.y * time, z - v.z * time) > 1.2) return false
    return !firstHit(shot.position, { x, y, z }, combat.opponent.solids)
  })
}

export function defend(combat: Combat, { forward, side, distance }: Sight) {
  const { opponent, forceWaves, bot } = combat
  const incoming = incomingRush(combat)
  if (!opponent.rollCooldown && incoming && incoming.time > 0 && incoming.time <= reaction &&
      bot.burstSeen * step + incoming.time >= 2 * reaction) {
    return { roll: scaled(along(side, forward, -0.6), 1 / Math.hypot(1, 0.6)) }
  }
  const blocking = opponent.shockwave && opponent.shockwave.age < slam.blockTicks
  if (!blocking && threatenedByBolt(combat)) {
    if (opponent.role === 'Battlemage' && !opponent.slamCooldown && (opponent.rollCooldown || distance <= slam.radius)) {
      return { slam: true }
    }
    if (!opponent.rollCooldown) return { roll: side }
  }
  if (opponent.rollCooldown) return
  for (const wave of forceWaves) {
    if (wave.hostile || wave.distance < forceWave.speed * reaction) continue
    const depth = waveTargetDepth(wave, opponent)
    if (depth !== undefined && depth > wave.distance && depth - wave.distance <= forceWave.speed * 0.18) {
      return { roll: side }
    }
  }
}

export function reposition({ opponent, bot, arena }: Combat, flank: boolean) {
  const target = bot.lastSeen
  const origin = opponent.position
  const approach = difference(origin, target)
  const distance = Math.hypot(approach.x, approach.z)
  let best: Mobility | undefined
  let bestScore = -Infinity
  for (const platform of arena.platforms) {
    const lock = propulsionTarget(opponent, platform, target, { forward: 1, side: 0, yaw: 0 })
    if (!lock) continue
    const end = lock.path.at(-1)!
    const travel = Math.hypot(end.x - origin.x, end.z - origin.z)
    const range = Math.hypot(end.x - target.x, end.z - target.z)
    if (bot.sight > 0 && !flank && range >= distance) continue
    if (flank) {
      const side = (end.x - origin.x) * approach.z - (end.z - origin.z) * approach.x
      if (Math.abs(side) < 5 * distance || range > settings.opponentRange) continue
    }
    const occupiedGallery = target.y > 0 && end.y === target.y && range < 6
    if (travel < 5 || range < 5 && !occupiedGallery) continue
    const repeat = bot.recent.some(point => Math.hypot(point.x - end.x, point.z - end.z) < 5)
    const visible = !firstHit(chest(end), difference(end, target), opponent.solids)
    const score = (occupiedGallery ? 60 : 0) + (visible ? 20 : 0)
      - Math.abs((flank ? 9 : 14) - range) - 0.25 * travel - (repeat ? 25 : 0)
    if (score > bestScore) {
      best = lock
      bestScore = score
    }
  }
  if (best) {
    bot.recent.push(best.path.at(-1)!)
    if (bot.recent.length > 3) bot.recent.shift()
  }
  return best
}

export function footwork({ bot, opponent, player }: Combat, { visible, distance, forward, side }: Sight) {
  const brawler = opponent.role === 'Battlemage'
  if (bot.sight < -ticks(2)) {
    const angle = Math.floor(-bot.sight / ticks(5)) * Math.PI / 2
    const x = Math.cos(angle) * 40 - opponent.position.x
    const z = Math.sin(angle) * 40 - opponent.position.z
    return scaled({ x, y: 0, z }, 1 / Math.max(1, Math.hypot(x, z)))
  }
  if (!visible && opponent.position.y > bot.lastSeen.y && opponent.grounded) {
    const { x, z } = opponent.position
    return scaled({ x, y: 0, z }, -1 / Math.max(1, Math.hypot(x, z)))
  }
  const above = bot.lastSeen.y > opponent.position.y + 1 && (!visible || player.grounded)
  const retreatSpeed = player.velocity.x * forward.x + player.velocity.z * forward.z
  let range = brawler ? 1.6 : 12
  if (brawler && opponent.slamCooldown * step > 1 && opponent.cooldown * step > 1) range = 6
  if (above) range = 19
  else if (visible && brawler && retreatSpeed > 3) range = 0
  const speed = visible ? 1 : 0.55
  const forwardSpeed = visible || above ? Math.max(-speed, Math.min(speed, (distance - range) / 3)) : speed
  const strafe = visible && brawler ? 0.36 : 0.78
  const sideSpeed = Math.min(strafe, Math.sqrt(1 - forwardSpeed ** 2))
  return along(scaled(forward, forwardSpeed), side, sideSpeed)
}

export function launched({ bot, opponent }: Combat, launch: Mobility) {
  bot.moveIn = moveInterval
  if (launch.kind !== 'opponent') return
  bot.rushes++
  if (!bot.slamOnArrival && !opponent.slamCooldown) bot.moveIn = 0
}

export function shouldVault({ bot, opponent }: Combat) {
  return opponent.approach && opponent.approach.remaining > 0 && opponent.charges && bot.rushes % 2 === 0 && bot.moveIn === moveInterval - ticks(0.25)
}
