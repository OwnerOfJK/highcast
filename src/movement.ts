import { courtyard, type Arena, type Box, type Vector } from './arena'
import { firstHit, inside, move } from './collision'
import type { ManifestWall } from './architect'

export const step = 1 / 120
export const settings = { speed: 7, burst: 24, opponentRange: 26, gravity: 30, arrivalDistance: 2.5 }
export const rechargeTicks = Math.round(5 / step)
export const markTicks = Math.round(2.5 / step)
export const rollTicks = Math.round(0.25 / step)
const rollSpeed = 3.5 / (rollTicks * step)
const invulnerableTicks = Math.round(0.15 / step)
const radius = 0.32

export function createPlayer({ x, y, z }: Vector, arena = courtyard, dummy = false) {
  return {
    arena,
    solids: arena.solids,
    obstacles: dummy ? arena.enemyObstacles : arena.obstacles,
    barriers: [] as (Box & { wall: ManifestWall })[],
    shatter: undefined as ManifestWall | undefined,
    pushRemaining: 0,
    position: { x, y, z },
    velocity: { x: 0, y: 0, z: 0 },
    grounded: true,
    charges: 2,
    recharge: 0,
    mark: 0,
    rollRemaining: 0,
    rollCooldown: 0,
    rollDirection: { x: 0, y: 0, z: 0 },
    invulnerable: false,
    path: [] as Vector[],
    diving: false,
    approach: undefined as { target: Vector; remaining: number } | undefined,
    pursuit: undefined as Vector | undefined,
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

export function landingPath(start: Vector, end: Vector, obstacles: Box[], maxDistance = Infinity) {
  const lower = start.y < end.y ? start : end
  const higher = start.y < end.y ? end : start
  const delta = difference(lower, higher)
  let hit = firstHit(lower, delta, obstacles)
  if (!hit) return length(delta) <= maxDistance + 1e-8 ? [end] : undefined
  if (hit.box.yaw !== undefined || hit.box.max.y > higher.y) return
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

export function opponentSupport(position: Vector, arena: Arena) {
  const bounds = arena === courtyard ? arena.enemyObstacles : arena.obstacles
  const support = firstHit(position, down, bounds)
  if (support) return arena.solids[bounds.indexOf(support.box)]
}

export function approachOpponent(player: Player, opponent: Vector, remaining = settings.opponentRange) {
  const { position: start, arena, solids, obstacles } = player
  const offset = difference(opponent, start)
  const horizontal = Math.hypot(offset.x, offset.z)
  if (!horizontal) return
  const support = opponentSupport(opponent, arena)
  if (!support) return
  const elevated = arena.platforms.includes(support)
  if ((!elevated || start.y === opponent.y) && horizontal <= settings.arrivalDistance + 1e-8) return
  const { min, max } = support
  const stopDistance = Math.max(settings.arrivalDistance, horizontal - remaining)

  function approach(angle: number) {
    const x = opponent.x + Math.sin(angle) * stopDistance
    const z = opponent.z + Math.cos(angle) * stopDistance
    const end = {
      x: clamp(x, min.x + radius, max.x - radius),
      y: opponent.y,
      z: clamp(z, min.z + radius, max.z - radius),
    }
    if (Math.hypot(end.x - opponent.x, end.z - opponent.z) < 1.25) return
    const overlaps = obstacles.some(solid => {
      if (solid.innerRadius) return Math.hypot(end.x, end.z) > solid.innerRadius
      return end.y > solid.min.y && end.y < solid.max.y && inside(end, solid)
    })
    if (overlaps) return
    const chest = { ...end, y: end.y + 1.1 }
    if (firstHit(chest, difference(end, opponent), solids)) return
    return landingPath(start, end, obstacles, remaining)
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

export function followApproach(player: Player, opponent: Player) {
  if (!opponent.pushRemaining) player.pursuit = undefined
  const lock = player.approach
  if (!lock || lock.remaining <= 0) return
  lock.remaining -= settings.burst * step
  const target = player.pursuit ?? opponent.position
  const movement = difference(lock.target, target)
  const unexpected = !player.pursuit && (opponent.pushRemaining || length(movement) > settings.speed * step + 1e-8)
  if (opponent.rollRemaining || opponent.path.length || !opponent.grounded || movement.y || unexpected) {
    lock.remaining = 0
    return
  }
  if (!movement.x && !movement.z) return
  const path = approachOpponent(player, target, lock.remaining)
  if (!path) {
    lock.remaining = 0
    return
  }
  player.path = path
  lock.target = { ...target }
}

export type LedgeDirection = 'left' | 'right' | 'back'
export type BurstTarget =
  | { kind: 'platform'; path: Vector[]; side?: LedgeDirection }
  | { kind: 'vault'; path: Vector[] }
  | { kind: 'opponent'; path: Vector[]; opponent: Vector }

export type Mobility = BurstTarget | { kind: 'shatter'; path: Vector[]; wall: ManifestWall }

export function vault(player: Player): BurstTarget | undefined {
  const { approach, arena } = player
  const near = player.path.at(-1)
  if (!approach || !near) return
  const across = difference(near, approach.target)
  const end = along(near, across, 2)
  if (!firstHit(end, down, arena.solids)) return
  const path = [...player.path]
  for (let i = 1; i <= 12; i++) {
    const t = i / 12
    const point = along(near, across, 2 * t)
    point.y += 11 * t * (1 - t)
    const from = path.at(-1)!
    const hit = firstHit(from, difference(from, point), player.obstacles)
    if (hit && hit.time < 1 - 1e-8) return
    path.push(point)
  }
  return { kind: 'vault', path }
}

export function advanceDash(player: Player, speed: number) {
  const { position, velocity, path } = player
  const barriers = player.shatter ? player.barriers.filter(box => box.wall !== player.shatter) : player.barriers
  let remaining = speed * step
  while (path.length && remaining > 0) {
    const delta = difference(position, path[0])
    const distance = length(delta)
    if (barriers.length) {
      const travel = distance > remaining ? scaled(delta, remaining / distance) : delta
      const hit = firstHit(position, travel, barriers)
      if (hit) {
        Object.assign(position, along(position, travel, hit.time))
        player.shatter = undefined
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
    Object.assign(position, path.shift()!)
    remaining -= distance
  }
  if (!path.length) finishDash(player)
}

export function finishDash(player: Player) {
  player.path.length = 0
  player.approach = undefined
  player.diving = false
  player.velocity.x = player.velocity.y = player.velocity.z = 0
  player.grounded = !!firstHit(player.position, down, player.arena.obstacles)
}

export function cancelMotion(player: Player) {
  player.path = []
  player.shatter = undefined
  player.diving = false
  player.approach = undefined
  player.rollRemaining = 0
  player.pushRemaining = 0
}

export function beginMove(player: Player, action: Mobility) {
  if (player.diving || player.shatter || (action.kind !== 'shatter' && !player.charges)) return
  if (action.kind === 'opponent' && !player.mark) return
  cancelMotion(player)
  if (action.kind === 'shatter') player.shatter = action.wall
  else player.charges--
  player.grounded = false
  player.path = [...action.path]
  if (action.kind === 'opponent') {
    player.mark = 0
    player.approach = { target: { ...action.opponent }, remaining: settings.opponentRange }
  }
}

export function simulate(player: Player, walk: Vector, launch?: Mobility, roll?: Vector) {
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

  if (launch) beginMove(player, launch)
  if (player.path.length) {
    advanceDash(player, player.diving ? settings.burst * 1.6 : settings.burst)
    return
  }
  if (player.pushRemaining) return movePushed(player)

  if (roll && (roll.x || roll.z) && player.grounded && !player.rollCooldown) {
    player.rollDirection = roll
    player.rollRemaining = rollTicks
    player.rollCooldown = Math.round(3 / step)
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
  player.grounded = move(player.position, velocity, step, player.obstacles)
}

export function movePushed(player: Player) {
  const { velocity, obstacles } = player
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
