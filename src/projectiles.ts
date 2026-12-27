import type { Box, Vector } from './arena'
import { firstHit, inside } from './collision'
import type { Combat } from './combat'
import { along, step } from './movement'
import { crescentDepth, scatter, type Crescent, type Scatter } from './spells'

export type Projectile = {
  position: Vector
  velocity: Vector
  age: number
  kind: 'refraction' | 'dummy'
  hostile: boolean
  pair?: { hit: boolean }
}
type Guard = { center: Vector; radius: number }
type Contact = { time: number; point: Vector; shot: Projectile } & (
  { kind: 'Impact'; surface: Box } | { kind: 'Clash'; other: Projectile } | { kind: 'Blocked'; cast?: Scatter }
)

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

function scatterBlock(shot: Projectile, cast: Scatter, crescent: Crescent, combat: Combat): Contact | undefined {
  const { direction } = crescent
  const speed = dot(shot.velocity, direction)
  if (speed >= 0) return
  const front = along(cast.origin, direction, cast.distance)
  const time = dot(minus(shot.position, front), direction) / (scatter.speed - speed)
  if (time < 0 || time > step) return
  const point = at(shot, time)
  const depth = crescentDepth(cast, crescent, point)
  if (depth === undefined) return
  const center = along(cast.origin, direction, depth)
  if (combat.walls.some(wall => inside(front, wall)) || firstHit(front, minus(center, front), combat.walls)) return
  if (firstHit(center, minus(point, center), combat.player.solids)) return
  return { kind: 'Blocked', time, point, shot, cast }
}

function clash(shot: Projectile, other: Projectile, solids: Box[]): Contact | undefined {
  const time = contactTime(minus(shot.position, other.position), minus(shot.velocity, other.velocity), 0.4)
  if (time === undefined) return
  const point = at(shot, time)
  if (firstHit(point, minus(at(other, time), point), solids)) return
  return { kind: 'Clash', time, point, shot, other }
}

export function advanceProjectiles(combat: Combat, wizard: Box, opponent: Box, playerGuard?: Guard, rivalGuard?: Guard) {
  const shots = combat.bolts
  const solids = combat.player.solids
  const contacts: Contact[] = []
  for (const shot of shots) {
    const guard = shot.hostile ? playerGuard : rivalGuard
    if (guard) {
      const hit = block(shot, guard, solids)
      if (hit) contacts.push(hit)
    }
    for (const cast of combat.scatters) {
      if (cast.blocked || cast.hostile === shot.hostile) continue
      for (const crescent of cast.crescents) {
        const hit = scatterBlock(shot, cast, crescent, combat)
        if (hit) contacts.push(hit)
      }
    }
    const target = shot.hostile ? wizard : opponent
    const overlap = inside(shot.position, target) ? target : solids.find(solid => solid.yaw !== undefined && inside(shot.position, solid))
    if (overlap) {
      contacts.push({ kind: 'Impact', time: 0, shot, point: shot.position, surface: overlap })
      continue
    }
    const { x, y, z } = shot.velocity
    const hit = firstHit(shot.position, { x: x * step, y: y * step, z: z * step }, [...solids, target])
    if (!hit) continue
    const time = hit.time * step
    const point = at(shot, time)
    point[hit.axis] = hit.surface
    contacts.push({ kind: 'Impact', time, shot, point, surface: hit.box })
  }
  for (const shot of shots) {
    if (shot.hostile) continue
    for (const other of shots) {
      if (!other.hostile) continue
      const hit = clash(shot, other, solids)
      if (hit) contacts.push(hit)
    }
  }

  const removed = new Set<Projectile>()
  const resolved: Contact[] = []
  for (const contact of contacts.sort((a, b) => a.time - b.time)) {
    const { shot } = contact
    if (removed.has(shot)) continue
    if (contact.kind === 'Blocked' && contact.cast) {
      if (contact.cast.blocked) continue
      contact.cast.blocked = true
    }
    if (contact.kind === 'Clash') {
      const { other } = contact
      if (removed.has(other)) continue
      removed.add(other)
    }
    removed.add(shot)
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
