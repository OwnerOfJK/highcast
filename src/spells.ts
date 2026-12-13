import { aimDistance, opponentBounds, practice, type Box, type Vector } from './arena'
import { firstHit } from './collision'
import { step } from './movement'

export const bolt = { speed: 28, damage: 18, cooldown: 0.45 }
export const rupture = {
  radius: 3, damage: 24, height: 3.5, cooldown: Math.round(5 / step),
  arm: Math.round(0.5 / step), fuse: Math.round(0.25 / step), delay: Math.round(2 / step),
}
export const fireball = { speed: 16, damage: 36, splash: 24, radius: 2.5, windup: Math.round(0.3 / step), cooldown: Math.round(3 / step) }
export const slam = { radius: 3.5, damage: 24, push: 5, blockTicks: Math.round(0.15 / step), duration: Math.round(0.3 / step), cooldown: Math.round(3 / step) }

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
