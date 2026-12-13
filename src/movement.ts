import { opponentBounds, platforms, solids, type Box, type Vector } from './arena'
import { expand, firstHit, move } from './collision'

export const step = 1 / 120
export const settings = {
  speed: 7, burst: 45, opponentRange: 26, gravity: 30, assist: 1.25,
  arrivalDistance: 2.5, tolerance: 0.25,
}
export const rechargeTicks = Math.round(3 / step)
export const rollTicks = Math.round(0.25 / step)
const rollSpeed = 3.5 / (rollTicks * step)
const invulnerableTicks = Math.round(0.15 / step)
const radius = 0.32
const obstacles = solids.map(box => expand(box, radius, 0, 1.8))

export function createPlayer({ x, y, z }: Vector) {
  return {
    position: { x, y, z },
    velocity: { x: 0, y: 0, z: 0 },
    grounded: true,
    charges: 2,
    recharge: 0,
    rollRemaining: 0,
    rollCooldown: 0,
    rollDirection: { x: 0, y: 0, z: 0 },
    invulnerable: false,
    path: [] as Vector[],
  }
}

export type Player = ReturnType<typeof createPlayer>

function difference(from: Vector, to: Vector) {
  return { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }
}

function along(origin: Vector, direction: Vector, distance: number) {
  return {
    x: origin.x + direction.x * distance,
    y: origin.y + direction.y * distance,
    z: origin.z + direction.z * distance,
  }
}

function scaled(v: Vector, factor: number) {
  return { x: v.x * factor, y: v.y * factor, z: v.z * factor }
}

function length(v: Vector) {
  return Math.hypot(v.x, v.y, v.z)
}

export function landingPath(start: Vector, end: Vector, maxDistance = Infinity) {
  const lower = start.y < end.y ? start : end
  const higher = start.y < end.y ? end : start
  const delta = difference(lower, higher)
  const hit = firstHit(lower, delta, obstacles)
  if (!hit) return length(delta) <= maxDistance ? [end] : undefined
  if (hit.box.max.y !== higher.y) return

  const lip = along(lower, delta, hit.time)
  lip[hit.axis] = hit.surface
  lip.y = higher.y
  const approach = difference(lower, lip)
  const finish = difference(lip, higher)
  if (length(approach) + length(finish) > maxDistance) return
  const blocker = firstHit(lower, approach, obstacles)
  if (blocker && blocker.time < 1 - 1e-8) return
  if (firstHit(lip, finish, obstacles)) return
  return [lip, end]
}

const down = { x: 0, y: -0.00001, z: 0 }

function approachOpponent(start: Vector, opponent: Vector) {
  const offset = difference(opponent, start)
  const horizontal = Math.hypot(offset.x, offset.z)
  if (horizontal <= settings.arrivalDistance + 1e-8 || length(offset) > settings.opponentRange) return

  const end = along(opponent, offset, settings.arrivalDistance / horizontal)
  end.y = opponent.y
  const overlaps = obstacles.some(({ min, max }) =>
    end.x > min.x && end.x < max.x &&
    end.y > min.y && end.y < max.y &&
    end.z > min.z && end.z < max.z)
  if (overlaps) return

  const support = firstHit(end, down, solids)?.box
  if (!support || end.x < support.min.x + radius || end.x > support.max.x - radius ||
      end.z < support.min.z + radius || end.z > support.max.z - radius) return

  const chest = { ...end, y: end.y + 1.1 }
  const toOpponent = { x: opponent.x - end.x, y: 0, z: opponent.z - end.z }
  if (firstHit(chest, toOpponent, solids)) return
  return landingPath(start, end, settings.opponentRange)
}

function approachPlatform(start: Vector, { min, max }: Box, point: Vector) {
  const onPlatform = start.y >= max.y &&
    start.x >= min.x - radius && start.x <= max.x + radius &&
    start.z >= min.z - radius && start.z <= max.z + radius
  if (onPlatform || point.y < max.y - settings.assist) return

  return landingPath(start, {
    x: Math.max(min.x + 1, Math.min(max.x - 1, point.x)),
    y: max.y,
    z: Math.max(min.z + 1, Math.min(max.z - 1, point.z)),
  })
}

type BurstTarget = { kind: 'platform' | 'opponent'; path: Vector[] }

export function targetBurst(start: Vector, eye: Vector, direction: Vector, opponent: Vector): BurstTarget | undefined {
  const ray = scaled(direction, 80)
  const body = opponentBounds(opponent)
  const hit = firstHit(eye, ray, [body, ...solids], { includeEdges: true })

  if (hit && platforms.includes(hit.box)) {
    const point = along(eye, ray, hit.time)
    point[hit.axis] = hit.surface
    const path = approachPlatform(start, hit.box, point)
    if (path) return { kind: 'platform', path }
  }

  if (hit?.box !== body) {
    const margin = expand(body, settings.tolerance, settings.tolerance, 0)
    const near = firstHit(eye, ray, [margin])
    if (!near || (hit && hit.time <= near.time)) return
    const center = { ...opponent, y: opponent.y + 1.1 }
    if (firstHit(eye, difference(eye, center), solids)) return
  }

  const path = approachOpponent(start, opponent)
  return path && { kind: 'opponent', path }
}

export function advanceDash(player: Player, speed: number) {
  const { position, velocity, path } = player
  let remaining = speed * step
  while (path.length && remaining > 0) {
    const delta = difference(position, path[0])
    const distance = length(delta)
    if (distance > remaining + 1e-8) {
      Object.assign(velocity, scaled(delta, speed / distance))
      Object.assign(position, along(position, delta, remaining / distance))
      player.grounded = false
      return
    }
    Object.assign(position, path.shift())
    remaining -= distance
  }
  if (!path.length) {
    velocity.x = velocity.y = velocity.z = 0
    player.grounded = !!firstHit(position, down, obstacles)
  }
}

export function simulate(player: Player, walk: Vector, launch?: Vector[], roll?: Vector) {
  const { velocity } = player
  if (player.charges < 2) player.recharge++
  if (player.recharge === rechargeTicks) {
    player.charges++
    player.recharge = 0
  }
  player.rollCooldown = Math.max(0, player.rollCooldown - 1)
  if (player.rollRemaining === 1) {
    velocity.x = 0
    velocity.z = 0
  }
  player.rollRemaining = Math.max(0, player.rollRemaining - 1)
  player.invulnerable = false

  if (launch && player.charges > 0) {
    player.path = [...launch]
    player.charges--
    player.rollRemaining = 0
  }
  if (player.path.length) {
    advanceDash(player, settings.burst)
    return
  }

  if (roll && (roll.x || roll.z) && player.grounded && !player.rollCooldown) {
    player.rollDirection = roll
    player.rollRemaining = rollTicks
    player.rollCooldown = Math.round(0.75 / step)
  }
  if (player.rollRemaining) {
    player.invulnerable = player.rollRemaining > rollTicks - invulnerableTicks
    velocity.x = player.rollDirection.x * rollSpeed
    velocity.z = player.rollDirection.z * rollSpeed
  } else if (player.grounded) {
    velocity.x = walk.x * settings.speed
    velocity.z = walk.z * settings.speed
  }
  velocity.y -= settings.gravity * step
  player.grounded = move(player.position, velocity, step, obstacles)
}
