import { aimDistance, opponentBounds, practice, type Arena, type Box, type Vector } from './arena'
import { firstHit } from './collision'
import { along, difference, scaled, step, type Player } from './movement'

export const bolt = { speed: 44, damage: 18, cooldown: 0.45 }
export const ember = { speed: 27, damage: 16, cooldown: 0.42 }
export const crush = {
  reach: 10, radius: 1.35, damage: 20, cooldown: 0.6,
  delay: Math.round(0.2 / step), duration: Math.round(0.42 / step),
}
export const rupture = {
  radius: 3, damage: 24, height: 3.5, cooldown: Math.round(5 / step),
  arm: Math.round(0.5 / step), fuse: Math.round(0.25 / step), delay: Math.round(2 / step),
}
export const fireball = { speed: 16, damage: 36, splash: 24, radius: 2.5, push: 6, windup: Math.round(0.3 / step), cooldown: Math.round(3 / step) }
export const slam = {
  radius: 3.5, damage: 24, push: 5, blockTicks: Math.round(0.15 / step), duration: Math.round(0.3 / step),
  cooldown: Math.round(3 / step), missCooldown: Math.round(4.5 / step),
}
export const forceWave = { width: 4, height: 2, speed: 8, maxGap: 14, damage: 12, push: 4, cooldown: 3 }
export const refraction = { speed: 18, damage: 18, cooldown: 2 }
export const courtSlam = { ...slam, damage: 32, cooldown: Math.round(6 / step), missCooldown: Math.round(6 / step) }

export const kits = {
  Battlemage: {
    primary: 'Arcane Crush', signature: 'Ground Slam', tactical: 'Repulsion', mobility: 'Propulsion',
    attack: crush, color: 0x85ffec,
  },
  Pyromancer: {
    primary: 'Ember', signature: 'Fireball', tactical: 'Flame Wall', mobility: 'Backdraft',
    attack: ember, color: 0xffae5f,
  },
  Stormcaller: {
    primary: 'Lightning Bolt', signature: 'Thunderstorm', tactical: 'Conduit', mobility: 'Orbit',
    attack: bolt, color: 0xa2c8ff,
  },
}

export const courtKit = { ...kits.Battlemage, primary: 'Force Wave', attack: forceWave, tactical: '' }
export const architectKit = {
  primary: 'Refraction', signature: 'Manifest', tactical: '', mobility: 'Shatter',
  attack: refraction, color: 0xffda8c,
}
export type Mage = keyof typeof kits
export type Wizard = Mage | 'Architect'

export function playerKit(mage: Wizard, court: boolean) {
  if (mage === 'Architect') return architectKit
  return court ? courtKit : kits[mage]
}

export type Aim = { eye: Vector; direction: Vector; yaw: number }
export type Crush = { point: Vector; yaw: number; age: number }

export function chest(position: Vector) {
  return { ...position, y: position.y + 1.1 }
}

export function launchForceWave(player: Player, aim: Aim, opponent: Player) {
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
  return { origin, direction, heading, distance: 0, gap: 0, limit: hit ? aimDistance * hit.time : Infinity }
}

export type ForceWave = ReturnType<typeof launchForceWave>

export function waveTargetDepth(wave: ForceWave, opponent: Player) {
  const { origin, direction, heading, limit } = wave
  const offset = difference(origin, chest(opponent.position))
  const depth = offset.x * direction.x + offset.y * direction.y + offset.z * direction.z
  if (opponent.invulnerable || depth < 0 || depth > limit) return
  const side = offset.x * heading.z - offset.z * heading.x
  if (Math.abs(side) > forceWave.width / 2) return
  const forward = offset.x * heading.x + offset.z * heading.z
  const height = offset.y * Math.hypot(direction.x, direction.z) - forward * direction.y
  if (Math.abs(height) > forceWave.height / 2 || firstHit(origin, offset, opponent.arena.solids)) return
  return depth
}

export function placeCrush(caster: Vector, target: Vector, arena: Arena): Crush {
  const origin = chest(caster)
  const delta = difference(origin, target)
  const distance = Math.hypot(delta.x, delta.y, delta.z)
  const hit = firstHit(origin, delta, arena.solids)
  const reach = Math.min(crush.reach, hit ? Math.max(0, distance * hit.time - 0.02) : distance)
  const point = along(origin, delta, reach / (distance || 1))
  return { point, yaw: Math.atan2(delta.x, delta.z), age: 0 }
}

export function targetCrush(player: Player, { eye, direction }: Aim, opponents: Player[]) {
  const { position, arena } = player
  function depth(point: Vector) {
    const { x, y, z } = difference(eye, point)
    return x * direction.x + y * direction.y + z * direction.z
  }
  const origin = chest(position)
  const casterDepth = depth(origin)
  const offset = difference(origin, along(eye, direction, casterDepth))
  const offAxis = Math.hypot(offset.x, offset.y, offset.z)
  const reach = casterDepth + Math.sqrt(Math.max(0, crush.reach ** 2 - offAxis ** 2))
  const hit = firstHit(eye, scaled(direction, reach), arena.solids)
  const limit = hit ? Math.max(0, hit.time * reach - 0.02) : reach
  let distance = limit
  let lead = 0
  for (const opponent of opponents) {
    const body = chest(opponent.position)
    const bodyDepth = depth(body)
    if (bodyDepth < casterDepth || bodyDepth > distance) continue
    const { x, y, z } = difference(body, along(eye, direction, bodyDepth))
    if (Math.hypot(x, y, z) > 2 || firstHit(eye, difference(eye, body), arena.solids)) continue
    distance = bodyDepth
    const v = opponent.velocity
    const radialSpeed = v.x * direction.x + v.y * direction.y + v.z * direction.z
    lead = Math.max(-0.75, Math.min(0.75, radialSpeed * crush.delay * step / 2))
  }
  const focus = Math.min(limit, Math.max(casterDepth, distance + lead))
  const point = along(eye, direction, focus)
  if (distance === limit && hit?.axis === 'y' && direction.y < 0) point.y = hit.surface + 1.1
  return placeCrush(position, point, arena)
}

export function inCrush({ point }: Crush, target: Vector, arena: Arena) {
  const delta = difference(point, chest(target))
  return Math.hypot(delta.x, delta.y, delta.z) <= crush.radius && !firstHit(point, delta, arena.solids)
}

export type GroundTarget = { point: Vector; surface: Box; snapped?: boolean }
export type Mark = { target: GroundTarget; age: number; eruptsAt: number; triggeredBy?: 'player' | 'rival' }

export function createMark(target: GroundTarget): Mark {
  return { target, age: 0, eruptsAt: rupture.delay }
}

export function canDetonate(mark: Mark, age = mark.age) {
  return age >= rupture.arm && age + rupture.fuse < mark.eruptsAt
}

export function targetRupture(eye: Vector, direction: Vector, arena = practice, opponents: Vector[] = []): GroundTarget | undefined {
  const ray = { x: direction.x * aimDistance, y: direction.y * aimDistance, z: direction.z * aimDistance }
  const hit = firstHit(eye, ray, arena.solids)
  const bodies = opponents.map(opponentBounds)
  const body = firstHit(eye, ray, bodies)
  if (body && (!hit || body.time < hit.time)) {
    const opponent = opponents[bodies.indexOf(body.box)]
    const height = eye.y + ray.y * body.time - opponent.y
    if (height >= 0.6) {
      const origin = { ...opponent, y: opponent.y + 0.01 }
      const floor = firstHit(origin, { x: 0, y: -arena.height, z: 0 }, arena.solids)
      if (floor) return { point: { ...opponent, y: floor.surface }, surface: floor.box, snapped: true }
    }
  }
  if (direction.y >= 0 || hit?.axis !== 'y' || hit.surface !== hit.box.max.y) return
  const point = { x: eye.x + ray.x * hit.time, y: hit.surface, z: eye.z + ray.z * hit.time }
  return { point, surface: hit.box }
}
