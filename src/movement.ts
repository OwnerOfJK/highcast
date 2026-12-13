import { platforms, solids, type Box, type Vector } from './arena'
import { expand, firstHit, move } from './collision'

export const step = 1 / 120
export const settings = { speed: 7, burst: 45, range: 26, gravity: 30, assist: 1.25 }
const radius = 0.32
const obstacles = solids.map(box => expand(box, radius, 0, 1.8))

export function createPlayer({ x, y, z }: Vector) {
  return {
    position: { x, y, z },
    velocity: { x: 0, y: 0, z: 0 },
    grounded: true,
    ready: true,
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

function landingPath(start: Vector, platform: Box, aim: Vector) {
  const { min, max } = platform
  const end = {
    x: Math.max(min.x + 1, Math.min(max.x - 1, aim.x)),
    y: max.y,
    z: Math.max(min.z + 1, Math.min(max.z - 1, aim.z)),
  }

  const lower = start.y < end.y ? start : end
  const higher = start.y < end.y ? end : start
  const delta = difference(lower, higher)
  const hit = firstHit(lower, delta, obstacles)
  if (!hit) return length(delta) <= settings.range ? [end] : undefined
  if (hit.box.max.y !== higher.y) return

  const lip = along(lower, delta, hit.time)
  lip[hit.axis] = hit.surface
  lip.y = higher.y
  const approach = difference(lower, lip)
  const finish = difference(lip, higher)
  if (length(approach) + length(finish) > settings.range) return
  const blocker = firstHit(lower, approach, obstacles)
  if (blocker && blocker.time < 1 - 1e-8) return
  if (firstHit(lip, finish, obstacles)) return
  return [lip, end]
}

const down = { x: 0, y: -0.00001, z: 0 }

export function targetPlatform(start: Vector, eye: Vector, direction: Vector) {
  const ray = scaled(direction, settings.range + 6)
  const hit = firstHit(eye, ray, solids, { includeEdges: true })
  if (!hit || !platforms.includes(hit.box)) return

  const { min, max } = hit.box
  const onPlatform = start.y >= max.y &&
    start.x >= min.x - radius && start.x <= max.x + radius &&
    start.z >= min.z - radius && start.z <= max.z + radius
  if (onPlatform) return

  const point = along(eye, ray, hit.time)
  point[hit.axis] = hit.surface
  if (point.y < max.y - settings.assist) return
  return landingPath(start, hit.box, point)
}

function advanceDash(player: Player) {
  const { position, velocity, path } = player
  let remaining = settings.burst * step
  while (path.length && remaining > 0) {
    const delta = difference(position, path[0])
    const distance = length(delta)
    if (distance > remaining + 1e-8) {
      Object.assign(velocity, scaled(delta, settings.burst / distance))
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
    player.ready = player.grounded
  }
}

export function simulate(player: Player, walk: Vector, launch?: Vector[]) {
  const { velocity } = player
  if (launch && player.ready) {
    player.path = [...launch]
    player.ready = false
  }
  if (player.path.length) {
    advanceDash(player)
    return
  }
  if (player.grounded) {
    velocity.x = walk.x * settings.speed
    velocity.z = walk.z * settings.speed
  }
  velocity.y -= settings.gravity * step
  player.grounded = move(player.position, velocity, step, obstacles)
  if (player.grounded) player.ready = true
}
