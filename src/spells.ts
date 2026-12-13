import { aimDistance, opponentBounds, practice, type Arena, type Box, type Vector } from './arena'
import { firstHit } from './collision'
import { step } from './movement'

export const bolt = { speed: 44, damage: 18, cooldown: 0.45 }
export const ember = { speed: 27, damage: 16, cooldown: 0.42 }
export const strike = { reach: 6, damage: 22, cooldown: 0.52, duration: Math.round(0.22 / step) }
export const rupture = {
  radius: 3, damage: 24, height: 3.5, cooldown: Math.round(5 / step),
  arm: Math.round(0.5 / step), fuse: Math.round(0.25 / step), delay: Math.round(2 / step),
}
export const fireball = { speed: 16, damage: 36, splash: 24, radius: 2.5, push: 6, windup: Math.round(0.3 / step), cooldown: Math.round(3 / step) }
export const slam = { radius: 3.5, damage: 24, push: 5, blockTicks: Math.round(0.15 / step), duration: Math.round(0.3 / step), cooldown: Math.round(3 / step) }

export const kits = {
  Battlemage: {
    primary: 'Arcane Strike', signature: 'Ground Slam', tactical: 'Repulsion', mobility: 'Propulsion',
    attack: strike, color: 0x85ffec,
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

export type Mage = keyof typeof kits
export type Aim = { eye: Vector; direction: Vector; yaw: number }
export type Sweep = { point: Vector; direction: Vector; age: number }

export function inStrike(sweep: Sweep, target: Vector, arena: Arena) {
  const { point, direction } = sweep
  const x = target.x - point.x
  const y = target.y + 1.1 - point.y
  const z = target.z - point.z
  const distance = Math.hypot(x, y, z)
  if (distance > strike.reach) return false
  const forward = x * direction.x + y * direction.y + z * direction.z
  if (forward < distance * 0.64 || Math.abs(y - forward * direction.y) > 1.65) return false
  return !firstHit(point, { x, y, z }, arena.solids)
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
