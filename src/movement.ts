import { aimDistance, courtyard, opponentBounds, practice, type Arena, type Box, type Vector } from './arena'
import { expand, firstHit, move } from './collision'
import type { ManifestWall } from './architect'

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
export const orbitTicks = Math.round(1.25 / step)

type Orbit = { anchor: Vector; sign: number; remaining: number }
type Backdraft = { origin: Vector; age: number; boosted: boolean }

export function createPlayer({ x, y, z }: Vector, arena = practice) {
  return {
    arena,
    barriers: [] as Box[],
    shatter: undefined as ManifestWall | undefined,
    hover: 0,
    pushRemaining: 0,
    position: { x, y, z },
    velocity: { x: 0, y: 0, z: 0 },
    grounded: true,
    charges: 2,
    recharge: 0,
    rechargeTicks: arena === courtyard ? Math.round(5 / step) : rechargeTicks,
    rollRemaining: 0,
    rollCooldown: 0,
    rollDirection: { x: 0, y: 0, z: 0 },
    invulnerable: false,
    path: [] as Vector[],
    diving: false,
    approach: undefined as Vector | undefined,
    orbit: undefined as Orbit | undefined,
    backdraft: undefined as Backdraft | undefined,
  }
}

export type Player = ReturnType<typeof createPlayer>

export function difference(from: Vector, to: Vector) {
  return { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }
}

export function along(origin: Vector, direction: Vector, distance: number) {
  return {
    x: origin.x + direction.x * distance,
    y: origin.y + direction.y * distance,
    z: origin.z + direction.z * distance,
  }
}

export function scaled(v: Vector, factor: number) {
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

export function approachOpponent(start: Vector, opponent: Vector, arena: Arena) {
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

export type LedgeDirection = 'left' | 'right' | 'back'

export type BurstTarget =
  | { kind: 'platform'; path: Vector[]; side?: LedgeDirection }
  | { kind: 'anchor' | 'vault'; path: Vector[] }
  | { kind: 'opponent'; path: Vector[]; opponent: Vector }

export type Mobility = BurstTarget
  | { kind: 'shatter'; path: Vector[]; wall: ManifestWall }
  | { kind: 'backdraft'; direction: Vector }
  | { kind: 'orbit'; anchor: Vector; sign: number }
  | { kind: 'release' }

export function targetBurst(start: Vector, eye: Vector, direction: Vector, targets: Vector | Vector[], arena = practice): BurstTarget | undefined {
  const { platforms, solids, margins, anchors, anchorBounds } = arena
  const opponents = Array.isArray(targets) ? targets : [targets]
  const ray = scaled(direction, aimDistance)
  const bodies = opponents.map(opponentBounds)
  const hit = firstHit(eye, ray, [...bodies, ...solids], { includeEdges: true })
  const direct = hit ? bodies.indexOf(hit.box) : -1
  if (direct >= 0) {
    const path = approachOpponent(start, opponents[direct], arena)
    return path && { kind: 'opponent', path, opponent: opponents[direct] }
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
      if (path) return { kind: 'opponent', path, opponent }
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

export function vault(player: Player): BurstTarget | undefined {
  const { approach, arena } = player
  const near = player.path.at(-1)
  if (!approach || !near) return
  const across = difference(near, approach)
  const end = along(near, across, 2)
  if (!firstHit(end, down, arena.solids)) return
  const path = [...player.path]
  for (let i = 1; i <= 12; i++) {
    const t = i / 12
    const point = along(near, across, 2 * t)
    point.y += 11 * t * (1 - t)
    const from = path.at(-1)!
    const hit = firstHit(from, difference(from, point), arena.obstacles)
    if (hit && hit.time < 1 - 1e-8) return
    path.push(point)
  }
  return { kind: 'vault', path }
}

export function advanceDash(player: Player, speed: number) {
  const { position, velocity, path } = player
  let remaining = speed * step
  while (path.length && remaining > 0) {
    const delta = difference(position, path[0])
    const distance = length(delta)
    if (player.barriers.length && !player.shatter) {
      const travel = distance > remaining ? scaled(delta, remaining / distance) : delta
      const hit = firstHit(position, travel, player.barriers)
      if (hit) {
        Object.assign(position, along(position, travel, hit.time))
        path.length = 0
        break
      }
    }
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
    player.approach = undefined
    player.diving = false
    velocity.x = velocity.y = velocity.z = 0
    player.grounded = !!firstHit(position, down, withBarriers(player, player.arena.obstacles))
  }
}

export function cancelMotion(player: Player) {
  player.path = []
  player.shatter = undefined
  player.diving = false
  player.approach = undefined
  player.backdraft = undefined
  player.orbit = undefined
  player.rollRemaining = 0
  player.pushRemaining = 0
  player.hover = 0
}

function releaseOrbit(player: Player) {
  player.orbit = undefined
  player.velocity.x *= 0.6
  player.velocity.z *= 0.6
}

export function beginMove(player: Player, action: Mobility) {
  if (action.kind === 'release') {
    if (player.orbit) releaseOrbit(player)
    return
  }
  if (player.diving || player.shatter || (action.kind !== 'shatter' && !player.charges)) return
  cancelMotion(player)
  if (action.kind === 'shatter') player.shatter = action.wall
  else player.charges--
  player.grounded = false
  if (action.kind === 'backdraft') {
    player.backdraft = { origin: { ...player.position }, age: 0, boosted: false }
    player.velocity = { x: action.direction.x * 13, y: 15, z: action.direction.z * 13 }
  } else if (action.kind === 'orbit') {
    player.orbit = { anchor: action.anchor, sign: action.sign, remaining: orbitTicks }
  } else {
    player.path = [...action.path]
    if (action.kind === 'opponent') player.approach = { ...action.opponent }
  }
}

function swing(player: Player, orbit: Orbit) {
  const { position, velocity, arena } = player
  const { anchor, sign } = orbit
  const dx = position.x - anchor.x
  const dz = position.z - anchor.z
  const distance = Math.hypot(dx, dz)
  const angle = Math.atan2(dz, dx) + sign * step * Math.min(3.2, 20 / Math.max(distance, 1))
  const radius = distance + clamp(8 - distance, -12 * step, 6 * step)
  velocity.x = (anchor.x + Math.cos(angle) * radius - position.x) / step
  velocity.z = (anchor.z + Math.sin(angle) * radius - position.z) / step
  velocity.y = clamp((anchor.y + 1 - position.y) * 2, -4, 10)
  const next = along(position, velocity, step)
  player.grounded = move(position, velocity, step, arena.obstacles)
  if (--orbit.remaining === 0 || length(difference(position, next)) > 1e-6) releaseOrbit(player)
}

export function withBarriers(player: Player, obstacles: Box[]) {
  return player.barriers.length ? [...obstacles, ...player.barriers] : obstacles
}

export function simulate(player: Player, walk: Vector, launch?: Mobility | Vector[], roll?: Vector) {
  const { velocity } = player
  if (player.charges < 2) player.recharge++
  if (player.recharge === player.rechargeTicks) {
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

  if (launch) beginMove(player, Array.isArray(launch) ? { kind: 'platform', path: launch } : launch)
  if (player.orbit) return swing(player, player.orbit)
  if (player.backdraft) {
    player.backdraft.age++
    const v = player.velocity
    v.x += walk.x * 23 * step
    v.z += walk.z * 23 * step
    const limit = Math.max(1, Math.hypot(v.x, v.z) / 17)
    v.x /= limit
    v.z /= limit
    v.y -= settings.gravity * step
    player.grounded = move(player.position, v, step, player.arena.obstacles)
    if (player.grounded) player.backdraft = undefined
    return
  }
  if (player.path.length) {
    advanceDash(player, player.diving ? settings.burst * 1.6 : settings.burst)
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
    player.rollCooldown = Math.round((player.arena === courtyard ? 3 : 0.75) / step)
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
  player.grounded = move(player.position, velocity, step, withBarriers(player, player.arena.obstacles))
}

export function movePushed(player: Player, obstacles: Box[]) {
  obstacles = withBarriers(player, obstacles)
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
