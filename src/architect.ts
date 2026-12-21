import { aimDistance, box, opponentBounds, type Box, type Vector } from './arena'
import { expand, firstHit } from './collision'
import type { Combat, Fighter } from './combat'
import { along, difference, landingPath, scaled, step } from './movement'
import type { Projectile } from './projectiles'
import { chest, type Aim } from './spells'

export const manifest = { width: 4, height: 3, thickness: 0.24, duration: Math.round(8 / step), flash: 0.28 }
export const shatter = { radius: 4, damage: 30, push: 5, duration: 0.4 }
export type ManifestWall = Box & { point: Vector; yaw: number; hostile: boolean; age: number; flash: number }

function overlaps(a: Box, b: Box) {
  if (a.max.y <= b.min.y || a.min.y >= b.max.y) return false
  const dx = (a.max.x + a.min.x - b.max.x - b.min.x) / 2
  const dz = (a.max.z + a.min.z - b.max.z - b.min.z) / 2
  if (b.innerRadius) {
    const cos = Math.cos(a.yaw ?? 0)
    const sin = Math.sin(a.yaw ?? 0)
    const across = Math.abs(dx * cos - dz * sin) + (a.max.x - a.min.x) / 2
    const depth = Math.abs(dx * sin + dz * cos) + (a.max.z - a.min.z) / 2
    return Math.hypot(across, depth) > b.innerRadius
  }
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

type WallAim = Aim | { distance: number; yaw: number }

function placementDistance(direction: Vector) {
  const pitch = Math.atan2(direction.y, Math.hypot(direction.x, direction.z)) * 180 / Math.PI
  if (pitch < -18) return 6 + (pitch + 18) / 8
  if (pitch < 0) return 12 + pitch / 3
  return 12 + pitch * 2 / 3
}

export function planManifest(combat: Combat, player: Fighter, aim: WallAim) {
  const { arena, position, solids, hostile } = player
  const opponent = hostile ? combat.player : combat.opponent
  const { yaw } = aim
  const range = 'distance' in aim ? aim.distance : placementDistance(aim.direction)
  const distance = Math.max(2, Math.min(30, range))
  const x = position.x - Math.sin(yaw) * distance
  const z = position.z - Math.cos(yaw) * distance
  let y = 0
  for (const { min, max } of arena.platforms) {
    if (x >= min.x && x <= max.x && z >= min.z && z <= max.z) y = Math.max(y, max.y)
  }
  const point = { x, y, z }
  const wall: ManifestWall = {
    ...box(x, y, z, manifest.width, manifest.height, manifest.thickness),
    point, yaw, hostile, age: 0, flash: 0,
  }
  const origin = chest(position)
  const top = { x, y: y + manifest.height, z }
  const blocked = Math.abs(x) > arena.width / 2 || Math.abs(z) > arena.depth / 2 ||
    solids.some(solid => overlaps(wall, solid)) || overlaps(wall, opponentBounds(opponent.position)) ||
    firstHit(origin, difference(origin, top), solids)
  if (blocked) return { wall, valid: false }
  let from = position
  for (const end of player.path) {
    if (firstHit(from, difference(from, end), [expand(wall, 0.32, 0, 1.8)])) return { wall, valid: false }
    from = end
  }
  return { wall, valid: true }
}

function syncBarriers({ player, opponent, walls, arena }: Combat) {
  const solids = [...arena.solids, ...walls]
  for (const actor of [player, opponent]) {
    const dummy = actor.role === 'Dummy'
    const base = dummy ? arena.enemyObstacles : arena.obstacles
    actor.solids = solids
    actor.barriers = walls.map(wall => ({
      ...expand(wall, dummy ? 0.575 : 0.32, 0, dummy ? 2.2 : 1.8), wall,
    }))
    actor.obstacles = [...base, ...actor.barriers]
  }
}

export function castManifest(combat: Combat, player: Fighter, aim: WallAim) {
  if (player.role !== 'Architect' || !player.charges || player.exposed || player.reversal) return false
  const { wall, valid } = planManifest(combat, player, aim)
  if (!valid) return false
  const owned = combat.walls.filter(active => active.hostile === player.hostile)
  if (owned.length === 2) {
    const oldest = owned.find(active => active !== player.shatter)!
    combat.walls.splice(combat.walls.indexOf(oldest), 1)
  }
  combat.walls.push(wall)
  player.charges--
  syncBarriers(combat)
  return true
}

export function shatterTarget(player: Fighter, walls: ManifestWall[], { eye, direction }: Aim) {
  if (player.role !== 'Architect' || player.shatter || !walls.length) return
  const direct = firstHit(eye, scaled(direction, aimDistance), walls)
  const aimPitch = Math.atan2(direction.y, Math.hypot(direction.x, direction.z))
  let best: { kind: 'shatter'; wall: ManifestWall; path: Vector[] } | undefined
  let bestScore = Infinity
  for (const wall of walls) {
    if (wall.hostile !== player.hostile) continue
    const delta = difference(eye, chest(wall.point))
    const distance = Math.hypot(delta.x, delta.z)
    const forward = delta.x * direction.x + delta.z * direction.z
    const sideways = Math.abs(delta.x * direction.z - delta.z * direction.x)
    const angle = Math.atan2(sideways, forward)
    if (direct?.box !== wall && angle > 0.32 + Math.atan2(manifest.width / 2, distance)) continue
    const pitch = Math.atan2(delta.y, distance)
    const score = direct?.box === wall ? -1 : angle + Math.abs(aimPitch - pitch) * 0.35
    if (score >= bestScore) continue
    const barriers = player.barriers.filter(box => box.wall !== wall)
    const path = landingPath(player.position, wall.point, [...player.arena.obstacles, ...barriers])
    if (!path) continue
    best = { kind: 'shatter', wall, path }
    bestScore = score
  }
  return best
}

export function consumeWall(combat: Combat, wall: ManifestWall) {
  combat.walls = combat.walls.filter(active => active !== wall)
  syncBarriers(combat)
}

export function updateWalls(combat: Combat) {
  for (const actor of [combat.player, combat.opponent]) {
    if (actor.shattered && ++actor.shattered.age * step >= shatter.duration) actor.shattered = undefined
  }
  if (!combat.walls.length) return
  const count = combat.walls.length
  combat.walls = combat.walls.filter(wall => {
    wall.flash = Math.max(0, wall.flash - step)
    const owner = wall.hostile ? combat.opponent : combat.player
    if (wall !== owner.shatter) return ++wall.age < manifest.duration
    if (owner.path.length) return true
    owner.shatter = undefined
    owner.shattered = { wall, age: 0 }
    return false
  })
  if (count !== combat.walls.length) syncBarriers(combat)
}

export function refract(wall: ManifestWall, incoming: Vector, hit: Vector): Projectile[] {
  const normal = { x: Math.sin(wall.yaw), y: 0, z: Math.cos(wall.yaw) }
  const across = { x: normal.z, y: 0, z: -normal.x }
  const speed = incoming.x * normal.x + incoming.z * normal.z
  const velocity = along(incoming, normal, -2 * speed)
  const face = along(wall.point, normal, -Math.sign(speed) * (manifest.thickness / 2 + 0.02))
  face.y = hit.y
  const pair = { hit: false }
  wall.flash = manifest.flash
  return [-1, 1].map(side => ({
    kind: 'refraction', position: along(face, across, side * (manifest.width / 2 - 0.12)),
    velocity, age: 0, hostile: wall.hostile, pair,
  }))
}
