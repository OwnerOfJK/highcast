import type { Box, Vector } from './arena'
import { firstHit } from './collision'
import { step } from './movement'

export type Projectile = {
  position: Vector
  velocity: Vector
  age: number
  kind: 'bolt' | 'enemy' | 'fireball' | 'hostileFire' | 'ember' | 'hostileEmber'
  fanHits?: Set<Vector>
}
type Guard = { center: Vector; radius: number }
type Contact = { time: number; point: Vector; shot: Projectile } & (
  { kind: 'Impact'; surface: Box } | { kind: 'Clash'; other: Projectile } | { kind: 'Blocked' }
)

export function hostile(shot: Projectile) {
  return shot.kind === 'enemy' || shot.kind === 'hostileFire' || shot.kind === 'hostileEmber'
}

function fiery(shot: Projectile) {
  return shot.kind === 'fireball' || shot.kind === 'hostileFire'
}

function inside(point: Vector, bounds: Box) {
  return point.x >= bounds.min.x && point.x <= bounds.max.x &&
    point.y >= bounds.min.y && point.y <= bounds.max.y &&
    point.z >= bounds.min.z && point.z <= bounds.max.z
}

function minus(a: Vector, b: Vector) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }
}

function dot(a: Vector, b: Vector) {
  return a.x * b.x + a.y * b.y + a.z * b.z
}

function at(shot: Projectile, time: number) {
  const { position, velocity } = shot
  return {
    x: position.x + velocity.x * time,
    y: position.y + velocity.y * time,
    z: position.z + velocity.z * time,
  }
}

function contactTime(offset: Vector, velocity: Vector, radius: number) {
  const gap = dot(offset, offset) - radius * radius
  if (gap <= 0) return 0
  const approach = -dot(offset, velocity)
  if (approach <= 0) return
  const speedSquared = dot(velocity, velocity)
  const discriminant = approach * approach - speedSquared * gap
  if (discriminant < 0) return
  const time = (approach - Math.sqrt(discriminant)) / speedSquared
  if (time <= step) return time
}

function block(shot: Projectile, guard: Guard, solids: Box[]): Contact | undefined {
  const offset = minus(shot.position, guard.center)
  if (dot(offset, shot.velocity) >= 0) return
  const time = contactTime(offset, shot.velocity, guard.radius)
  if (time === undefined) return
  const point = at(shot, time)
  if (firstHit(guard.center, minus(point, guard.center), solids)) return
  return { kind: 'Blocked', time, point, shot }
}

function clash(shot: Projectile, other: Projectile, solids: Box[]): Contact | undefined {
  const radius = (fiery(shot) ? 0.32 : 0.2) + (fiery(other) ? 0.32 : 0.2)
  const time = contactTime(minus(shot.position, other.position), minus(shot.velocity, other.velocity), radius)
  if (time === undefined) return
  const point = at(shot, time)
  if (firstHit(point, minus(at(other, time), point), solids)) return
  return { kind: 'Clash', time, point, shot, other }
}

export function advanceProjectiles(shots: Projectile[], solids: Box[], wizard: Box, enemies: Box[], playerGuard?: Guard, rivalGuard?: Guard) {
  const contacts: Contact[] = []
  for (const shot of shots) {
    const guard = hostile(shot) ? playerGuard : rivalGuard
    if (guard) {
      const hit = block(shot, guard, solids)
      if (hit) contacts.push(hit)
    }
    const targets = hostile(shot) ? [wizard] : enemies
    const overlap = targets.find(target => inside(shot.position, target))
    if (overlap) {
      contacts.push({ kind: 'Impact', time: 0, shot, point: shot.position, surface: overlap })
      continue
    }
    const { x, y, z } = shot.velocity
    const hit = firstHit(shot.position, { x: x * step, y: y * step, z: z * step }, [...solids, ...targets])
    if (!hit) continue
    const time = hit.time * step
    const point = at(shot, time)
    point[hit.axis] = hit.surface
    contacts.push({ kind: 'Impact', time, shot, point, surface: hit.box })
  }
  for (const shot of shots) {
    if (hostile(shot)) continue
    for (const other of shots) {
      if (!hostile(other)) continue
      const hit = clash(shot, other, solids)
      if (hit) contacts.push(hit)
    }
  }

  const removed = new Set<Projectile>()
  const resolved: Contact[] = []
  for (const contact of contacts.sort((a, b) => a.time - b.time)) {
    const { shot } = contact
    if (removed.has(shot)) continue
    if (contact.kind === 'Clash') {
      const { other } = contact
      if (removed.has(other)) continue
      if (fiery(shot) === fiery(other)) {
        removed.add(shot)
        removed.add(other)
      } else {
        removed.add(fiery(shot) ? other : shot)
      }
    } else removed.add(shot)
    resolved.push(contact)
  }
  for (let i = shots.length - 1; i >= 0; i--) {
    const shot = shots[i]
    shot.age += step
    if (removed.has(shot) || shot.age >= 5) shots.splice(i, 1)
    else Object.assign(shot.position, at(shot, step))
  }
  return resolved
}
