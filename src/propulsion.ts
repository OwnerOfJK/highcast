import { perch, type Box, type Vector } from './arena'
import { firstHit } from './collision'
import { along, approachOpponent, difference, landingPath, settings, vault, type BurstTarget, type Player } from './movement'
import type { Aim } from './spells'

export type Focus = 'opponent' | Box
export const propulsion = { opponentAngle: 14, ledgeAngle: 10, retreatDistance: 6 }

function aboveLedge(position: Vector, { min, max }: Box) {
  return position.y >= max.y && position.x >= min.x && position.x <= max.x &&
    position.z >= min.z && position.z <= max.z
}

export function findFocus(player: Player, { eye, direction }: Aim, opponent: Vector, previous?: Focus): Focus | undefined {
  const { position, arena } = player
  let best: Focus | undefined
  let bestScore = Infinity

  function consider(target: Focus, point: Vector, angle: number) {
    const delta = difference(eye, point)
    const dot = delta.x * direction.x + delta.y * direction.y + delta.z * direction.z
    if (dot <= 0) return
    const alignment = Math.min(1, dot / Math.hypot(delta.x, delta.y, delta.z))
    const offset = Math.acos(alignment) * 180 / Math.PI
    const score = offset - (previous === target ? 3 : 0)
    if (score > angle || score >= bestScore) return
    const hit = firstHit(eye, delta, arena.solids)
    if (hit && hit.box !== target) return
    best = target
    bestScore = score
  }

  const gap = difference(position, opponent)
  if (Math.hypot(gap.x, gap.y, gap.z) <= settings.opponentRange) {
    consider('opponent', { ...opponent, y: opponent.y + 1.1 }, propulsion.opponentAngle)
    if (!best) consider('opponent', { ...opponent, y: opponent.y + 2 }, propulsion.opponentAngle)
    if (bestScore <= 3) return best
  }
  const ledgeAngle = player.approach ? Math.min(5, propulsion.ledgeAngle) : propulsion.ledgeAngle
  for (const ledge of arena.platforms) {
    if (aboveLedge(position, ledge)) continue
    consider(ledge, perch(ledge), ledgeAngle)
  }
  return best
}

function clearPath(player: Player, path: Vector[]) {
  let from = player.position
  for (const point of path) {
    const hit = firstHit(from, difference(from, point), player.arena.obstacles)
    if (hit && hit.time < 1 - 1e-8) return false
    from = point
  }
  return true
}

function liftApproach(player: Player, path: Vector[]) {
  const start = player.position
  const end = path[0]
  if (path.length > 1 || start.y !== end.y) return path
  const delta = difference(start, end)
  const height = Math.min(2.6, Math.hypot(delta.x, delta.z) * 0.2)
  const arc: Vector[] = []
  for (let i = 1; i < 12; i++) {
    const t = i / 12
    const point = along(start, delta, t)
    point.y += 4 * height * t * (1 - t)
    arc.push(point)
  }
  arc.push(end)
  return clearPath(player, arc) ? arc : path
}

function ledgeRoute(player: Player, end: Vector, side = 0): BurstTarget | undefined {
  const current = player.path.at(-1)
  if (current && end.x === current.x && end.y === current.y && end.z === current.z) return
  const path = landingPath(player.position, end, Infinity, player.arena.obstacles)
  if (path) return { kind: 'platform', path, side }
}

function nearestSideLedge(player: Player, yaw: number, side: number) {
  const rightX = Math.cos(yaw)
  const rightZ = -Math.sin(yaw)
  let nearest: BurstTarget | undefined
  let bestDistance = Infinity
  for (const ledge of player.arena.platforms) {
    if (aboveLedge(player.position, ledge)) continue
    const end = perch(ledge)
    const { x, y, z } = difference(player.position, end)
    const lateral = side * (x * rightX + z * rightZ)
    if (lateral <= Math.hypot(x, z) * 0.5) continue
    const distance = Math.hypot(x, y, z)
    if (distance >= bestDistance) continue
    const route = ledgeRoute(player, end, side)
    if (!route) continue
    nearest = route
    bestDistance = distance
  }
  return nearest
}

function retreat(player: Player, opponent: Vector): BurstTarget | undefined {
  const { position, arena } = player
  const offset = difference(opponent, position)
  const radius = Math.hypot(offset.x, offset.z)
  if (radius < 0.1) return
  const end = along(position, { ...offset, y: 0 }, propulsion.retreatDistance / radius)
  if (!clearPath(player, [end])) return
  const floor = firstHit(end, { x: 0, y: -arena.height, z: 0 }, arena.solids)
  if (!floor) return
  const path = landingPath(position, { ...end, y: floor.surface }, Infinity, arena.obstacles)
  if (path) return { kind: 'retreat', path }
}

type MovementInput = { forward: number; side: number; yaw: number }

export function propulsionTarget(player: Player, focus: Focus | undefined, opponent: Vector, input: MovementInput): BurstTarget | undefined {
  if (!player.charges || player.diving) return
  if (input.side) return nearestSideLedge(player, input.yaw, input.side)
  if (focus && focus !== 'opponent') return ledgeRoute(player, perch(focus))
  if (focus && input.forward < 0) return retreat(player, opponent)
  if (player.approach) return vault(player)
  if (!focus) return
  const path = approachOpponent(player.position, opponent, player.arena)
  if (path) return { kind: 'opponent', opponent, path: liftApproach(player, path) }
}

export function divePoint(player: Player) {
  const { position, arena } = player
  const floor = firstHit(position, { x: 0, y: -arena.height, z: 0 }, arena.obstacles)
  if (floor) return { ...position, y: floor.surface }
}

export function dive(player: Player) {
  const end = divePoint(player)
  if (!end) return
  player.approach = undefined
  player.path = [end]
  player.diving = true
}
