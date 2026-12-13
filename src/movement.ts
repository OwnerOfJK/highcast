import { platforms, solids, type Box, type Vector } from './arena'
import { expand, firstHit, move } from './collision'

export const step = 1 / 120
export const settings = { speed: 7, burst: 45, range: 15, gravity: 30, assist: 1.25 }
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

export function targetPlatform(start: Vector, eye: Vector, direction: Vector) {
  if (!settings.assist) return
  const ray = scaled(direction, settings.range + 6)
  const visible = firstHit(eye, ray, solids)
  let nearest = visible?.time ?? 1
  let path: Vector[] | undefined
  for (const platform of platforms) {
    const { min, max } = platform
    if (start.x >= min.x - radius && start.x <= max.x + radius &&
        start.z >= min.z - radius && start.z <= max.z + radius && start.y >= max.y) continue

    const hit = firstHit(eye, ray, [expand(platform, 0.3, settings.assist / 2, 0)])
    if (!hit || hit.time > nearest) continue
    const point = along(eye, ray, visible?.box === platform ? visible.time : hit.time)
    if (point.y < max.y - settings.assist) continue
    const candidate = landingPath(start, platform, point)
    if (candidate) {
      nearest = hit.time
      path = candidate
    }
  }
  return path
}

function straightDash(start: Vector, delta: Vector) {
  const hit = firstHit(start, delta, obstacles)
  const end = along(start, delta, hit?.time ?? 1)
  if (hit) end[hit.axis] = hit.surface
  return end
}

const down = { x: 0, y: -0.00001, z: 0 }

export function freeDash(player: Player, direction: Vector) {
  const start = player.position
  const delta = scaled(direction, settings.range)
  if (delta.y >= 0 || !player.grounded) return [straightDash(start, delta)]

  const flat = { ...delta, y: 0 }
  const support = firstHit(start, down, obstacles)
  const beyond = along(start, flat, 1)
  beyond.y -= 0.01
  const edge = support && firstHit(beyond, scaled(flat, -1), [support.box])
  if (!edge) return [straightDash(start, flat)]

  const lip = along(start, flat, 1 - edge.time)
  lip[edge.axis] = edge.surface
  const remaining = settings.range - length(difference(start, lip))
  return [lip, straightDash(lip, scaled(direction, remaining))]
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
