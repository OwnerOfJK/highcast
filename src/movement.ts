import { aimDistance, opponentBounds, practice, type Arena, type Box, type Vector } from './arena'
import { expand, firstHit, move } from './collision'

export const step = 1 / 120
export const settings = {
  speed: 7, burst: 24, opponentRange: 26, gravity: 30, assist: 2,
  arrivalDistance: 2.5, tolerance: 0.25,
}
export const rechargeTicks = Math.round(3 / step)
export const rollTicks = Math.round(0.25 / step)
const rollSpeed = 3.5 / (rollTicks * step)
const invulnerableTicks = Math.round(0.15 / step)
const radius = 0.32
export const hoverTicks = Math.round(0.75 / step)

export function createPlayer({ x, y, z }: Vector, arena = practice) {
  return {
    arena,
    hover: 0,
    pushRemaining: 0,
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

export function landingPath(start: Vector, end: Vector, maxDistance = Infinity, obstacles = practice.obstacles) {
  const lower = start.y < end.y ? start : end
  const higher = start.y < end.y ? end : start
  const delta = difference(lower, higher)
  let hit = firstHit(lower, delta, obstacles)
  if (!hit) return length(delta) <= maxDistance ? [end] : undefined
  if (hit.box.max.y > higher.y) return
  if (hit.axis === 'y') {
    const side = { ...hit.box, min: { ...hit.box.min, y: -2 } }
    hit = firstHit(lower, delta, [side])
    if (!hit) return
  }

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

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

function approachOpponent(start: Vector, opponent: Vector, arena: Arena) {
  const { platforms, solids, obstacles } = arena
  const offset = difference(opponent, start)
  const horizontal = Math.hypot(offset.x, offset.z)
  if (!horizontal || length(offset) > settings.opponentRange) return
  const support = firstHit(opponent, down, solids)?.box
  if (!support) return
  const elevated = platforms.includes(support)
  if ((!elevated || start.y === opponent.y) && horizontal <= settings.arrivalDistance + 1e-8) return
  const { min, max } = support

  function approach(angle: number) {
    const x = opponent.x + Math.sin(angle) * settings.arrivalDistance
    const z = opponent.z + Math.cos(angle) * settings.arrivalDistance
    const end = {
      x: clamp(x, min.x + radius, max.x - radius),
      y: opponent.y,
      z: clamp(z, min.z + radius, max.z - radius),
    }
    if (Math.hypot(end.x - opponent.x, end.z - opponent.z) < 1.25) return
    const overlaps = obstacles.some(({ min, max, innerRadius }) => innerRadius
      ? Math.hypot(end.x, end.z) > innerRadius :
      end.x > min.x && end.x < max.x &&
      end.y > min.y && end.y < max.y &&
      end.z > min.z && end.z < max.z)
    if (overlaps) return
    const chest = { ...end, y: end.y + 1.1 }
    if (firstHit(chest, difference(end, opponent), solids)) return
    return landingPath(start, end, settings.opponentRange, obstacles)
  }

  const heading = Math.atan2(offset.x, offset.z)
  const direct = approach(heading)
  if (direct || !elevated) return direct
  for (let degrees = 5; degrees <= 90; degrees += 5) {
    const turn = degrees * Math.PI / 180
    const path = approach(heading + turn) ?? approach(heading - turn)
    if (path) return path
  }
}

function approachPlatform(start: Vector, { min, max }: Box, point: Vector, arena: Arena) {
  const onPlatform = start.y >= max.y &&
    start.x >= min.x - radius && start.x <= max.x + radius &&
    start.z >= min.z - radius && start.z <= max.z + radius
  if (onPlatform || point.y < max.y - settings.assist) return

  return landingPath(start, {
    x: clamp(point.x, min.x + 1, max.x - 1),
    y: max.y,
    z: clamp(point.z, min.z + 1, max.z - 1),
  }, Infinity, arena.obstacles)
}

type BurstTarget = { kind: 'platform' | 'opponent' | 'anchor'; path: Vector[] }

export function targetBurst(start: Vector, eye: Vector, direction: Vector, targets: Vector | Vector[], arena = practice): BurstTarget | undefined {
  const { platforms, solids, margins, anchors, anchorBounds } = arena
  const opponents = Array.isArray(targets) ? targets : [targets]
  const ray = scaled(direction, aimDistance)
  const bodies = opponents.map(opponentBounds)
  const hit = firstHit(eye, ray, [...bodies, ...solids], { includeEdges: true })
  const direct = hit ? bodies.indexOf(hit.box) : -1
  if (direct >= 0) {
    const path = approachOpponent(start, opponents[direct], arena)
    return path && { kind: 'opponent', path }
  }

  const rune = firstHit(eye, ray, anchorBounds)
  if (rune && (!hit || rune.time < hit.time)) {
    const anchor = anchors[anchorBounds.indexOf(rune.box)]
    if (length(difference(start, anchor)) > 1.6) {
      const path = landingPath(start, anchor, Infinity, arena.obstacles)
      if (path) return { kind: 'anchor', path }
    }
  }

  if (hit && platforms.includes(hit.box)) {
    const point = along(eye, ray, hit.time)
    point[hit.axis] = hit.surface
    const path = approachPlatform(start, hit.box, point, arena)
    if (path) return { kind: 'platform', path }
  }

  const assisted = bodies.map(body => expand(body, settings.tolerance, settings.tolerance, 0))
  const near = firstHit(eye, ray, assisted)
  if (near && (!hit || near.time < hit.time)) {
    const opponent = opponents[assisted.indexOf(near.box)]
    const center = { ...opponent, y: opponent.y + 1.1 }
    if (!firstHit(eye, difference(eye, center), solids)) {
      const path = approachOpponent(start, opponent, arena)
      if (path) return { kind: 'opponent', path }
    }
  }

  const edge = firstHit(eye, ray, margins, { includeEdges: true })
  if (!edge || (hit && hit.time <= edge.time)) return
  const platform = platforms[margins.indexOf(edge.box)]
  if (platform === hit?.box) return
  const point = along(eye, ray, edge.time)
  const lip = {
    x: clamp(point.x, platform.min.x, platform.max.x),
    y: platform.max.y,
    z: clamp(point.z, platform.min.z, platform.max.z),
  }
  const blocker = firstHit(eye, difference(eye, lip), solids)
  if (blocker && blocker.box !== platform) return
  const path = approachPlatform(start, platform, point, arena)
  return path && { kind: 'platform', path }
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
    const reached = path.shift()!
    Object.assign(position, reached)
    if (player.arena.anchors.includes(reached)) player.hover = hoverTicks
    remaining -= distance
  }
  if (!path.length) {
    velocity.x = velocity.y = velocity.z = 0
    player.grounded = !!firstHit(position, down, player.arena.obstacles)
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
    player.hover = 0
    player.pushRemaining = 0
    player.charges--
    player.rollRemaining = 0
  }
  if (player.path.length) {
    advanceDash(player, settings.burst)
    return
  }
  if (player.hover > 0) {
    player.hover--
    return
  }
  if (player.pushRemaining) return movePushed(player, player.arena.obstacles)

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
  player.grounded = move(player.position, velocity, step, player.arena.obstacles)
}

export function movePushed(player: Player, obstacles: Box[]) {
  const { velocity } = player
  velocity.y -= settings.gravity * step
  const touchedGround = move(player.position, velocity, step, obstacles)
  player.grounded = touchedGround && !!firstHit(player.position, down, obstacles)
  if (player.pushRemaining) {
    const remaining = (player.pushRemaining - 1) / player.pushRemaining
    velocity.x *= remaining
    velocity.z *= remaining
    player.pushRemaining--
  }
}
