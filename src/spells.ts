import { aimDistance, type Vector } from './arena'
import { firstHit } from './collision'
import { along, difference, scaled, step, type Player } from './movement'

export const slam = {
  radius: 3.5, damage: 32, push: 5, blockTicks: Math.round(0.15 / step),
  duration: Math.round(0.3 / step), cooldown: Math.round(6 / step),
}
export const forceWave = { width: 4, height: 2, speed: 8, maxGap: 14, damage: 12, push: 4, cooldown: 2 }
export const refraction = { speed: 18, damage: 18, cooldown: 1.5 }

export const kits = {
  Architect: { primary: 'Refraction', signature: 'Manifest', mobility: 'Shatter', attack: refraction, color: 0xffda8c },
  Battlemage: { primary: 'Force Wave', signature: 'Ground Slam', mobility: 'Propulsion', attack: forceWave, color: 0x85ffec },
}
export type Wizard = keyof typeof kits
export type Aim = { eye: Vector; direction: Vector; yaw: number }

export function chest(position: Vector) {
  return { ...position, y: position.y + 1.1 }
}

export function launchForceWave(player: Player, aim: Aim, opponent: Player, hostile = false) {
  const origin = chest(player.position)
  const { eye, direction: ray } = aim
  function depth(point: Vector) {
    const { x, y, z } = difference(eye, point)
    return x * ray.x + y * ray.y + z * ray.z
  }
  const end = along(eye, ray, Math.max(depth(origin) + forceWave.maxGap, depth(chest(opponent.position))))
  const delta = difference(origin, end)
  const direction = scaled(delta, 1 / Math.hypot(delta.x, delta.y, delta.z))
  const horizontal = Math.hypot(direction.x, direction.z)
  const heading = horizontal > 1e-8
    ? { x: direction.x / horizontal, z: direction.z / horizontal }
    : { x: -Math.sin(aim.yaw), z: -Math.cos(aim.yaw) }
  const hit = firstHit(origin, scaled(direction, aimDistance), player.arena.solids)
  return { origin, direction, heading, hostile, blocked: false, distance: 0, gap: 0, limit: hit ? aimDistance * hit.time : Infinity }
}

export type ForceWave = ReturnType<typeof launchForceWave>

export function waveGap(caster: Player, center: Vector) {
  const { x, y, z } = difference(chest(caster.position), center)
  return Math.hypot(x, y, z)
}

export function waveDepth(wave: ForceWave, point: Vector) {
  const { origin, direction, heading, limit } = wave
  const offset = difference(origin, point)
  const depth = offset.x * direction.x + offset.y * direction.y + offset.z * direction.z
  if (depth < 0 || depth > limit) return
  const side = offset.x * heading.z - offset.z * heading.x
  if (Math.abs(side) > forceWave.width / 2) return
  const forward = offset.x * heading.x + offset.z * heading.z
  const height = offset.y * Math.hypot(direction.x, direction.z) - forward * direction.y
  if (Math.abs(height) <= forceWave.height / 2) return depth
}

export function waveTargetDepth(wave: ForceWave, opponent: Player) {
  if (opponent.invulnerable) return
  const point = chest(opponent.position)
  const depth = waveDepth(wave, point)
  if (depth === undefined || firstHit(wave.origin, difference(wave.origin, point), opponent.arena.solids)) return
  const front = along(wave.origin, wave.direction, wave.distance)
  if (!firstHit(front, difference(front, point), opponent.solids)) return depth
}
