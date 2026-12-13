import { duel, type Vector } from './arena'
import { firstHit } from './collision'
import type { Combat } from './combat'
import { simulate, step, targetBurst, type Player } from './movement'
import { counterTicks, type Enemy } from './opponents'
import { bolt, rupture, slam, targetRupture } from './spells'

const ticks = (seconds: number) => Math.round(seconds / step)
export const boltCueTicks = ticks(0.25)
const reaction = 0.22
const moveInterval = ticks(2.4)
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
    elapsed: 0,
    moveIn: moveInterval,
    ruptureIn: moveInterval - rupture.delay,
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
    const score = (visible(end, target) ? 20 : 0) - Math.abs(14 - range) - 0.25 * travel
    if (score > bestScore) {
      best = lock.path
      bestScore = score
    }
  }
  return best
}

function aimBolt(enemy: Enemy, player: Player) {
  const { position, velocity } = player
  const dx = position.x - enemy.position.x
  const dz = position.z - enemy.position.z
  const range = Math.hypot(dx, dz)
  const lead = Math.min(0.8, (range / bolt.speed + boltCueTicks * step) * 0.8)
  const error = 0.032 * Math.sin(enemy.shotsFired * 2.4 + 0.4)
  return {
    x: position.x + velocity.x * lead - dz * error,
    y: position.y + 1.05,
    z: position.z + velocity.z * lead + dx * error,
  }
}

function castBolt(combat: Combat, player: Player, inSight: boolean) {
  const enemy = combat.opponent
  if (enemy.attackIn > 0) enemy.attackIn--
  if (!enemy.lockedAim) {
    if (enemy.attackIn > boltCueTicks || !inSight) return
    enemy.lockedAim = aimBolt(enemy, player)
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
  enemy.attackIn = ticks(bolt.cooldown) + ticks(enemy.shotsFired % 3 ? 0.23 : 0.56)
}

function predictMark(enemy: Enemy, player: Player) {
  const origin = eye(enemy.position)
  const { position, velocity } = player
  const speed = Math.hypot(velocity.x, velocity.z)
  if (speed && player.grounded) {
    const lead = Math.min(0.7, 5 / speed)
    const predicted = { x: position.x + velocity.x * lead, y: position.y, z: position.z + velocity.z * lead }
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
  if (!mark || mark.age * step < reaction || mark.age >= rupture.delay) return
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

  if (enemy.grounded && threatenedByBolt(combat)) {
    if (!enemy.counterCooldown) state.armed = true
    else if (!enemy.rollCooldown) return { roll: side }
    if (state.armed) return
  }

  const focused = state.sight >= ticks(reaction)
  if (focused && !state.ruptureIn && range > 5) {
    const target = predictMark(enemy, player)
    if (target) {
      combat.hazard = { target, age: 0 }
      state.ruptureIn = rupture.cooldown
    }
  }

  const close = range <= slam.radius && Math.abs(delta.y) <= 0.5
  if (focused && enemy.grounded && !enemy.counterCooldown && (close || !state.moveIn)) {
    const origin = eye(position)
    const lock = targetBurst(position, origin, unit(delta), player.position, duel)
    if (close || (enemy.charges && lock?.kind === 'opponent')) {
      state.rush = close ? undefined : lock?.path
      enemy.counterIn = counterTicks
      return
    }
  }

  if (!state.moveIn && (state.sight < -ticks(reaction) || range > 20 || range < 6)) {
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
  castBolt(combat, player, state.sight >= ticks(reaction))
}
