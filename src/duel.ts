import { duel, type Vector } from './arena'
import { firstHit } from './collision'
import type { Combat } from './combat'
import { settings, simulate, step, targetBurst, type Player } from './movement'
import { counterTicks, type Enemy } from './opponents'
import { bolt, canDetonate, createMark, rupture, slam, targetRupture } from './spells'

const ticks = (seconds: number) => Math.round(seconds / step)
export const boltCueTicks = ticks(0.25)
const reaction = 0.22
const moveInterval = ticks(2.6)
const idle = { x: 0, y: 0, z: 0 }
const perches = [
  ...duel.platforms.map(({ min, max }) => ({ x: (min.x + max.x) / 2, y: max.y, z: (min.z + max.z) / 2 })),
  ...duel.anchors.map(anchor => ({ ...anchor, y: anchor.y + 0.8 })),
]

export function createDuelist() {
  return {
    walk: idle,
    lastSeen: { ...duel.start } as Vector,
    sight: 0,
    burstSeen: 0,
    strafeTicks: 0,
    strafeSpeed: 0,
    aimingAtMark: false,
    elapsed: 0,
    moveIn: moveInterval,
    ruptureIn: 0,
    rush: undefined as Vector[] | undefined,
    armed: false,
  }
}

type Duelist = ReturnType<typeof createDuelist>

function offset(from: Vector, to: Vector) {
  return { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }
}

function unit({ x, y, z }: Vector) {
  const length = Math.hypot(x, y, z) || 1
  return { x: x / length, y: y / length, z: z / length }
}

function eye(point: Vector) {
  return { ...point, y: point.y + 1.45 }
}

function visible(from: Vector, to: Vector) {
  return !firstHit(eye(from), offset(from, to), duel.solids)
}

function reposition(enemy: Enemy, target: Vector) {
  const origin = eye(enemy.position)
  let best: Vector[] | undefined
  let bestScore = -Infinity
  for (const perch of perches) {
    const direction = unit(offset(origin, perch))
    const lock = targetBurst(enemy.position, origin, direction, [], duel)
    if (!lock) continue
    const end = lock.path.at(-1)!
    const travel = Math.hypot(end.x - enemy.position.x, end.z - enemy.position.z)
    const range = Math.hypot(end.x - target.x, end.z - target.z)
    if (travel < 5 || range < 5) continue
    const repeat = enemy.recent.some(point => Math.hypot(point.x - end.x, point.z - end.z) < 5)
    const score = (visible(end, target) ? 20 : 0) - Math.abs(14 - range) - 0.25 * travel - (repeat ? 25 : 0)
    if (score > bestScore) {
      best = lock.path
      bestScore = score
    }
  }
  if (best) {
    enemy.recent.push(best.at(-1)!)
    if (enemy.recent.length > 3) enemy.recent.shift()
  }
  return best
}

function observeStrafe(enemy: Enemy, player: Player, state: Duelist) {
  const { x, z } = offset(enemy.position, player.position)
  const lateral = (x * player.velocity.z - z * player.velocity.x) / (Math.hypot(x, z) || 1)
  if (state.sight <= 0 || !player.grounded || Math.abs(lateral) < settings.speed * 0.7) {
    state.strafeTicks = 0
    state.strafeSpeed = 0
    return
  }
  if (state.strafeSpeed * lateral < 0) state.strafeTicks = 0
  state.strafeTicks++
  state.strafeSpeed += (lateral - state.strafeSpeed) / Math.min(state.strafeTicks, ticks(1))
}

function circling(state: Duelist) {
  return state.strafeTicks >= ticks(0.45)
}

function incomingRush(enemy: Enemy, player: Player, state: Duelist) {
  if (!enemy.grounded || state.burstSeen < ticks(reaction)) return
  const delta = offset(enemy.position, player.position)
  const forward = unit({ ...delta, y: 0 })
  const closing = -player.velocity.x * forward.x - player.velocity.z * forward.z
  if (closing < settings.burst * 0.75 || Math.abs(delta.y) > 3) return
  const landing = {
    x: enemy.position.x + forward.x * settings.arrivalDistance,
    y: enemy.position.y,
    z: enemy.position.z + forward.z * settings.arrivalDistance,
  }
  return { landing, time: (Math.hypot(delta.x, delta.z) - settings.arrivalDistance) / closing }
}

function predictPosition(enemy: Enemy, player: Player, state: Duelist, lead: number) {
  const { position, velocity } = player
  const incoming = incomingRush(enemy, player, state)
  if (incoming && incoming.time < lead) return incoming.landing
  if (!circling(state)) {
    return { x: position.x + velocity.x * lead, y: position.y, z: position.z + velocity.z * lead }
  }
  const dx = position.x - enemy.position.x
  const dz = position.z - enemy.position.z
  const angle = state.strafeSpeed * lead / Math.max(1, Math.hypot(dx, dz))
  return {
    x: enemy.position.x + dx * Math.cos(angle) - dz * Math.sin(angle),
    y: position.y,
    z: enemy.position.z + dx * Math.sin(angle) + dz * Math.cos(angle),
  }
}

function aimBolt(enemy: Enemy, player: Player, state: Duelist) {
  const { x, y, z } = offset(enemy.position, player.position)
  const travel = Math.hypot(x, y, z) / bolt.speed + boltCueTicks * step
  const lead = circling(state) ? Math.min(1.3, travel) : Math.min(0.8, travel * 0.8)
  const predicted = predictPosition(enemy, player, state, lead)
  const error = 0.032 * Math.sin(enemy.shotsFired * 2.4 + 0.4)
  return {
    x: predicted.x - z * error,
    y: predicted.y + 1.05,
    z: predicted.z + x * error,
  }
}

function detonationTarget(combat: Combat, player: Player, state: Duelist) {
  const origin = eye(combat.opponent.position)
  for (const mark of [combat.mark, combat.hazard]) {
    if (!mark || (mark === combat.mark && mark.age < ticks(reaction))) continue
    const { point, surface } = mark.target
    if (Math.abs(point.y - player.position.y) > 0.5) continue
    const towardCaster = offset(point, origin)
    const range = Math.hypot(towardCaster.x, towardCaster.z)
    if (range < rupture.radius + 1) continue
    const target = { x: point.x + towardCaster.x * 1.7 / range, y: point.y, z: point.z + towardCaster.z * 1.7 / range }
    if (target.x < surface.min.x || target.x > surface.max.x || target.z < surface.min.z || target.z > surface.max.z) continue
    const ray = offset(origin, target)
    const travel = Math.hypot(ray.x, ray.y, ray.z) / bolt.speed
    if (!canDetonate(mark, mark.age + boltCueTicks + ticks(travel))) continue
    const predicted = predictPosition(combat.opponent, player, state, travel + (boltCueTicks + rupture.fuse) * step)
    if (Math.hypot(point.x - predicted.x, point.z - predicted.z) > rupture.radius) continue
    const blocker = firstHit(origin, ray, duel.solids)
    if (blocker && blocker.time < 1 - 1e-6) continue
    return target
  }
}

function castBolt(combat: Combat, player: Player, state: Duelist) {
  const enemy = combat.opponent
  if (enemy.attackIn > 0) enemy.attackIn--
  if (!enemy.lockedAim) {
    if (enemy.attackIn > boltCueTicks || state.sight < ticks(reaction)) return
    const target = detonationTarget(combat, player, state)
    state.aimingAtMark = !!target
    enemy.lockedAim = target ?? aimBolt(enemy, player, state)
    enemy.attackIn = boltCueTicks
    return
  }
  if (enemy.attackIn) return
  const position = eye(enemy.position)
  const { x, y, z } = unit(offset(position, enemy.lockedAim))
  const velocity = { x: x * bolt.speed, y: y * bolt.speed, z: z * bolt.speed }
  combat.bolts.push({ kind: 'enemy', age: 0, position, velocity })
  enemy.shotsFired++
  enemy.lockedAim = undefined
  enemy.attackIn = ticks(bolt.cooldown)
  if (!circling(state)) enemy.attackIn += ticks(enemy.shotsFired % 3 ? 0.23 : 0.56)
}

function predictMark(enemy: Enemy, player: Player, state: Duelist) {
  const origin = eye(enemy.position)
  const { position, velocity } = player
  const speed = Math.hypot(velocity.x, velocity.z)
  if (speed && player.grounded) {
    const lead = circling(state) ? 1.2 : Math.min(0.7, 5 / speed)
    const predicted = predictPosition(enemy, player, state, lead)
    const target = targetRupture(origin, unit(offset(origin, predicted)), duel, [position])
    if (target && Math.hypot(target.point.x - predicted.x, target.point.z - predicted.z) < 1) return target
  }
  return targetRupture(origin, unit(offset(enemy.position, position)), duel, [position])
}

function threatenedByBolt(combat: Combat) {
  const center = { ...combat.opponent.position, y: combat.opponent.position.y + 1 }
  return combat.bolts.some(shot => {
    if (shot.kind !== 'bolt' || shot.age < reaction) return false
    const { x, y, z } = offset(shot.position, center)
    const v = shot.velocity
    const speed = Math.hypot(v.x, v.y, v.z)
    if (!speed) return false
    const time = (x * v.x + y * v.y + z * v.z) / (speed * speed)
    if (time <= 0 || time > slam.radius / speed + 0.1) return false
    if (Math.hypot(x - v.x * time, y - v.y * time, z - v.z * time) > 1.2) return false
    return !firstHit(shot.position, { x, y, z }, duel.solids)
  })
}

function nearbyMark(mark: Combat['mark'], position: Vector) {
  if (!mark || mark.age * step < reaction || mark.age >= mark.eruptsAt) return
  const delta = offset(position, mark.target.point)
  if (Math.abs(delta.y) < 1 && Math.hypot(delta.x, delta.z) <= rupture.radius + 0.2) return mark.target.point
}

function chooseMove(combat: Combat, player: Player, state: Duelist) {
  const enemy = combat.opponent
  const { position } = enemy
  const delta = offset(position, state.lastSeen)
  const range = Math.hypot(delta.x, delta.z)
  const forward = unit({ ...delta, y: 0 })
  const sign = Math.floor(state.elapsed / ticks(1.25)) % 2 ? 1 : -1
  const side = { x: forward.z * sign, y: 0, z: -forward.x * sign }
  state.walk = idle

  const threat = nearbyMark(combat.mark, position) ?? nearbyMark(combat.hazard, position)
  if (threat) {
    const path = enemy.charges && reposition(enemy, state.lastSeen)
    if (path) return { launch: path }
    const away = offset(threat, position)
    state.walk = Math.hypot(away.x, away.z) < 0.1 ? side : unit({ ...away, y: 0 })
    return { roll: state.walk }
  }

  const incoming = incomingRush(enemy, player, state)
  if (incoming && !enemy.rollCooldown) {
    if (incoming.time > 0.22) return
    if (!state.ruptureIn) {
      const origin = eye(position)
      const target = targetRupture(origin, unit(offset(origin, incoming.landing)), duel)
      if (target) {
        combat.hazard = createMark(target)
        state.ruptureIn = rupture.cooldown
      }
    }
    state.moveIn = 0
    return { roll: unit({ x: side.x - forward.x * 0.6, y: 0, z: side.z - forward.z * 0.6 }) }
  }

  if (enemy.grounded && threatenedByBolt(combat)) {
    if (!enemy.counterCooldown) state.armed = true
    else if (!enemy.rollCooldown) return { roll: side }
    if (state.armed) return
  }

  const focused = state.sight >= ticks(reaction)
  if (focused && !state.ruptureIn && state.elapsed >= ticks(1.2) && range > 5) {
    const target = predictMark(enemy, player, state)
    if (target) {
      combat.hazard = createMark(target)
      state.ruptureIn = rupture.cooldown
    }
  }

  const close = range <= slam.radius && Math.abs(delta.y) <= 0.5
  if (focused && enemy.grounded && !enemy.counterCooldown && (close || !state.moveIn)) {
    const origin = eye(position)
    const lock = targetBurst(position, origin, unit(delta), player.position, duel)
    const path = !close && enemy.charges && lock?.kind === 'opponent' ? lock.path : undefined
    const landing = path?.at(-1) ?? position
    const travel = Math.hypot(landing.x - position.x, landing.z - position.z) / settings.burst
    const predicted = predictPosition(enemy, player, state, counterTicks * step + travel)
    if ((close || path) && Math.hypot(predicted.x - landing.x, predicted.z - landing.z) <= slam.radius) {
      state.rush = path
      enemy.counterIn = counterTicks
      return
    }
  }

  if (!state.moveIn && enemy.velocity.y <= 0 && (state.sight < -ticks(reaction) || range > 20 || range < 9)) {
    const path = enemy.charges && reposition(enemy, state.lastSeen)
    if (path) return { launch: path }
  }
  if (state.sight <= 0 || range > 25) state.walk = forward
  else if (range < 6 && enemy.counterCooldown) state.walk = { x: -forward.x, y: 0, z: -forward.z }
  else if (state.elapsed % ticks(1.25) > ticks(0.82)) state.walk = side
}

export function updateDuelist(combat: Combat, player: Player, state: Duelist) {
  const enemy = combat.opponent
  state.elapsed++
  state.ruptureIn = Math.max(0, state.ruptureIn - 1)
  state.moveIn = Math.max(0, state.moveIn - 1)
  enemy.counterCooldown = Math.max(0, enemy.counterCooldown - 1)
  if (visible(enemy.position, player.position)) {
    state.sight = Math.max(state.sight, 0) + 1
    state.lastSeen = { ...player.position }
  } else {
    state.sight = Math.min(state.sight, 0) - 1
  }
  state.burstSeen = state.sight > 0 && player.path.length ? state.burstSeen + 1 : 0
  observeStrafe(enemy, player, state)

  let launch: Vector[] | undefined
  let roll: Vector | undefined
  const ready = !enemy.path.length && !enemy.rollRemaining && !enemy.pushRemaining && !state.armed
  if (enemy.counterIn) {
    if (!enemy.grounded || enemy.pushRemaining) enemy.counterIn = 0
    else if (--enemy.counterIn === 0) {
      launch = state.rush
      state.armed = true
    }
    if (!enemy.counterIn) state.rush = undefined
  } else if (ready && state.elapsed % ticks(0.1) === 0) {
    const action = chooseMove(combat, player, state)
    launch = action?.launch
    roll = action?.roll
  }
  if (launch) state.moveIn = moveInterval
  simulate(enemy, state.walk, launch, roll)
  if (state.armed && enemy.grounded) {
    state.armed = false
    combat.counter = { point: { ...enemy.position }, age: 0 }
    enemy.counterCooldown = slam.cooldown
  }
  castBolt(combat, player, state)
}
