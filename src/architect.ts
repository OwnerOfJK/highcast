import { aimDistance, box, opponentBounds, type Box, type Vector } from './arena'
import { expand, firstHit } from './collision'
import type { Combat } from './combat'
import { along, difference, landingPath, scaled, step, type Player } from './movement'
import type { Projectile } from './projectiles'
import { chest, type Aim } from './spells'

export const manifest = { width: 4, height: 3, thickness: 0.24, duration: Math.round(8 / step), flash: 0.28 }
export const shatter = { radius: 4, damage: 30, push: 5, duration: 0.4 }
export type ManifestWall = Box & { point: Vector; yaw: number; age: number; flash: number }

function overlaps(a: Box, b: Box) {
  if (a.max.y <= b.min.y || a.min.y >= b.max.y) return false
  const dx = (a.max.x + a.min.x - b.max.x - b.min.x) / 2
  const dz = (a.max.z + a.min.z - b.max.z - b.min.z) / 2
  function radius(bounds: Box, angle: number) {
    const turn = angle - (bounds.yaw ?? 0)
    return (Math.abs(Math.cos(turn)) * (bounds.max.x - bounds.min.x) +
      Math.abs(Math.sin(turn)) * (bounds.max.z - bounds.min.z)) / 2
  }
  for (const yaw of [a.yaw ?? 0, b.yaw ?? 0]) {
    for (const angle of [yaw, yaw + Math.PI / 2]) {
      const gap = Math.abs(dx * Math.cos(angle) - dz * Math.sin(angle))
      if (gap > radius(a, angle) + radius(b, angle)) return false
    }
  }
  return true
}

function placementDistance(direction: Vector) {
  const pitch = Math.atan2(direction.y, Math.hypot(direction.x, direction.z)) * 180 / Math.PI
  if (pitch < -18) return Math.max(2, 6 + (pitch + 18) / 8)
  if (pitch < 0) return 12 + pitch / 3
  return Math.min(30, 12 + pitch * 2 / 3)
}

export function planManifest(combat: Combat, player: Player, { direction, yaw }: Aim) {
  const { arena, position } = player
  const distance = placementDistance(direction)
  const x = position.x - Math.sin(yaw) * distance
  const z = position.z - Math.cos(yaw) * distance
  let y = 0
  for (const { min, max } of arena.platforms) {
    if (x >= min.x && x <= max.x && z >= min.z && z <= max.z) y = Math.max(y, max.y)
  }
  const point = { x, y, z }
  const wall: ManifestWall = {
    ...box(x, y, z, manifest.width, manifest.height, manifest.thickness),
    point, yaw, age: 0, flash: 0,
  }
  const solids = [...arena.solids, ...combat.walls]
  const origin = chest(position)
  const top = { x, y: y + manifest.height, z }
  const blocked = Math.abs(x) > arena.width / 2 || Math.abs(z) > arena.depth / 2 ||
    solids.some(solid => overlaps(wall, solid)) || overlaps(wall, opponentBounds(combat.opponent.position)) ||
    firstHit(origin, difference(origin, top), solids)
  if (blocked) return { wall, valid: false }
  let from = position
  for (const end of player.path) {
    if (firstHit(from, difference(from, end), [expand(wall, 0.32, 0, 1.8)])) return { wall, valid: false }
    from = end
  }
  return { wall, valid: true }
}

function syncBarriers(combat: Combat, player: Player) {
  player.barriers = combat.walls.map(wall => expand(wall, 0.32, 0, 1.8))
  const enemy = combat.opponent
  enemy.barriers = combat.walls.map(wall => expand(wall, 0.575, 0, 2.2))
  if (enemy.grounded) {
    const support = [...enemy.arena.enemyObstacles, ...enemy.barriers]
    enemy.grounded = !!firstHit(enemy.position, { x: 0, y: -0.00001, z: 0 }, support)
  }
}

export function castManifest(combat: Combat, player: Player, aim: Aim) {
  if (combat.mage !== 'Architect' || !player.charges) return false
  const { wall, valid } = planManifest(combat, player, aim)
  if (!valid) return false
  if (combat.walls.length === 2) {
    const oldest = combat.walls.findIndex(active => active !== player.shatter)
    combat.walls.splice(oldest, 1)
  }
  combat.walls.push(wall)
  player.charges--
  syncBarriers(combat, player)
  return true
}

export function shatterTarget(player: Player, walls: ManifestWall[], { eye, direction }: Aim) {
  if (player.shatter || !walls.length) return
  const direct = firstHit(eye, scaled(direction, aimDistance), walls)
  const aimPitch = Math.atan2(direction.y, Math.hypot(direction.x, direction.z))
  let best: { kind: 'shatter'; wall: ManifestWall; path: Vector[] } | undefined
  let bestScore = Infinity
  for (const wall of walls) {
    const delta = difference(eye, chest(wall.point))
    const distance = Math.hypot(delta.x, delta.z)
    const forward = delta.x * direction.x + delta.z * direction.z
    const sideways = Math.abs(delta.x * direction.z - delta.z * direction.x)
    const angle = Math.atan2(sideways, forward)
    if (direct?.box !== wall && angle > 0.32 + Math.atan2(manifest.width / 2, distance)) continue
    const pitch = Math.atan2(delta.y, distance)
    const score = direct?.box === wall ? -1 : angle + Math.abs(aimPitch - pitch) * 0.35
    if (score >= bestScore) continue
    const obstacles = [...player.arena.obstacles]
    for (const other of walls) {
      if (other !== wall) obstacles.push(expand(other, 0.32, 0, 1.8))
    }
    const path = landingPath(player.position, wall.point, Infinity, obstacles)
    if (!path) continue
    best = { kind: 'shatter', wall, path }
    bestScore = score
  }
  return best
}

export function updateWalls(combat: Combat, player: Player) {
  if (combat.shattered && ++combat.shattered.age * step >= shatter.duration) combat.shattered = undefined
  if (!combat.walls.length) return
  const arrival = player.path.length ? undefined : player.shatter
  const count = combat.walls.length
  combat.walls = combat.walls.filter(wall => {
    wall.flash = Math.max(0, wall.flash - step)
    if (wall === player.shatter) return !arrival
    return ++wall.age < manifest.duration
  })
  if (count !== combat.walls.length) syncBarriers(combat, player)
  if (arrival) {
    player.shatter = undefined
    combat.shattered = { wall: arrival, age: 0 }
    return arrival
  }
}

export function refract(wall: ManifestWall, incoming: Vector, hit: Vector): Projectile[] {
  const normal = { x: Math.sin(wall.yaw), y: 0, z: Math.cos(wall.yaw) }
  const across = { x: normal.z, y: 0, z: -normal.x }
  const speed = incoming.x * normal.x + incoming.z * normal.z
  const velocity = along(incoming, normal, -2 * speed)
  const face = along(wall.point, normal, -Math.sign(speed) * (manifest.thickness / 2 + 0.02))
  face.y = hit.y
  const fanHits = new Set<Vector>()
  wall.flash = manifest.flash
  return [-1, 1].map(side => ({
    kind: 'refraction', position: along(face, across, side * (manifest.width / 2 - 0.12)),
    velocity, age: 0, fanHits,
  }))
}
