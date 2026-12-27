import type { Vector } from './arena'
import { firstHit } from './collision'
import { along, difference, scaled, step, type Player } from './movement'

export const slam = {
  radius: 3.5, damage: 32, push: 5, blockTicks: Math.round(0.15 / step),
  duration: Math.round(0.3 / step), cooldown: Math.round(6 / step),
}
export const scatter = {
  width: 2.8, height: 2, spread: 6 * Math.PI / 180,
  speed: 18, range: 26, damage: 12, push: 4, cooldown: 2,
}
export const refraction = { speed: 18, damage: 18, cooldown: 1.5 }

export const kits = {
  Architect: { primary: 'Refraction', signature: 'Manifest', mobility: 'Shatter', attack: refraction, color: 0xffda8c },
  Battlemage: { primary: 'Arcane Scatter', signature: 'Ground Slam', mobility: 'Propulsion', attack: scatter, color: 0x85ffec },
}
export type Wizard = keyof typeof kits
export type Aim = { eye: Vector; direction: Vector; yaw: number }

export function chest(position: Vector) {
  return { ...position, y: position.y + 1.1 }
}

export function launchScatter(player: Player, aim: Aim, opponent: Player, hostile = false) {
  const origin = chest(player.position)
  const { eye, direction: ray } = aim
  function depth(point: Vector) {
    const { x, y, z } = difference(eye, point)
    return x * ray.x + y * ray.y + z * ray.z
  }
  const end = along(eye, ray, Math.max(depth(origin) + 1, depth(chest(opponent.position))))
  const delta = difference(origin, end)
  const center = scaled(delta, 1 / Math.hypot(delta.x, delta.y, delta.z))
  const horizontal = Math.hypot(center.x, center.z)
  const forward = horizontal > 1e-8
    ? { x: center.x / horizontal, z: center.z / horizontal }
    : { x: -Math.sin(aim.yaw), z: -Math.cos(aim.yaw) }
  const right = { x: -forward.z, y: 0, z: forward.x }
  const crescents = [0, -1, 1].map(side => {
    const angle = side * scatter.spread
    const direction = along(scaled(center, Math.cos(angle)), right, Math.sin(angle))
    const push = side ? scaled(right, -side) : forward
    const hit = firstHit(origin, scaled(direction, scatter.range), player.arena.solids)
    return { direction, push, side, limit: scatter.range * (hit?.time ?? 1) }
  })
  return { origin, hostile, crescents, distance: 0, blocked: false }
}

export type Scatter = ReturnType<typeof launchScatter>
export type Crescent = Scatter['crescents'][number]

export function crescentDepth(cast: Scatter, crescent: Crescent, point: Vector) {
  const { direction, limit } = crescent
  const offset = difference(cast.origin, point)
  const depth = offset.x * direction.x + offset.y * direction.y + offset.z * direction.z
  if (depth < 0 || depth > limit) return
  const horizontal = Math.hypot(direction.x, direction.z)
  const side = horizontal ? (offset.x * direction.z - offset.z * direction.x) / horizontal : offset.x
  if (Math.abs(side) > scatter.width / 2) return
  const forward = horizontal ? (offset.x * direction.x + offset.z * direction.z) / horizontal : offset.z
  const height = offset.y * horizontal - forward * direction.y
  if (Math.abs(height) <= scatter.height / 2) return depth
}

export function scatterTarget(cast: Scatter, opponent: Player) {
  if (opponent.invulnerable) return
  const point = chest(opponent.position)
  const delta = difference(cast.origin, point)
  if (Math.hypot(delta.x, delta.y, delta.z) > scatter.range || firstHit(cast.origin, delta, opponent.arena.solids)) return
  let best: { crescent: Crescent; depth: number } | undefined
  for (const crescent of cast.crescents) {
    const depth = crescentDepth(cast, crescent, point)
    if (depth === undefined || (best && depth <= best.depth)) continue
    const front = along(cast.origin, crescent.direction, cast.distance)
    if (!firstHit(front, difference(front, point), opponent.solids)) best = { crescent, depth }
  }
  return best
}
