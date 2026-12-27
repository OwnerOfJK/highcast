import { aimDistance, opponentBounds, perch, type Box, type Vector } from './arena'
import { firstHit } from './collision'
import { along, approachOpponent, difference, finishDash, landingPath, scaled, settings, vault, type BurstTarget, type Player } from './movement'
import type { Aim } from './spells'

export type Focus = 'opponent' | Box
export const propulsion = { opponentAngle: 14, ledgeAngle: 10 }
const axes = ['x', 'y', 'z'] as const

function aboveLedge(position: Vector, { min, max }: Box) {
  return position.y >= max.y && position.x >= min.x && position.x <= max.x &&
    position.z >= min.z && position.z <= max.z
}

export function inPropulsionRange(player: Player, opponent: Vector) {
  const { x, y, z } = difference(player.position, opponent)
  return Math.hypot(x, y, z) <= settings.opponentRange
}

export function findFocus(player: Player, { eye, direction }: Aim, opponent: Vector, previous?: Focus): Focus | undefined {
  const { position, arena } = player
  const rival = opponentBounds(opponent)
  const direct = firstHit(eye, scaled(direction, aimDistance), [...player.solids, rival], { includeEdges: true })?.box
  if (direct === rival) return 'opponent'
  if (direct && arena.platforms.includes(direct) && !aboveLedge(position, direct)) return direct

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
    const hit = firstHit(eye, delta, player.solids)
    if (hit && hit.box !== target && hit.time < 1 - 1e-8) return
    best = target
    bestScore = score
  }

  const inRange = inPropulsionRange(player, opponent)
  if (inRange || player.mark) {
    const angle = inRange ? propulsion.opponentAngle : 3
    consider('opponent', { ...opponent, y: opponent.y + 1.1 }, angle)
    if (!best) consider('opponent', { ...opponent, y: opponent.y + 2 }, angle)
    if (bestScore <= 3) return best
  }

  const ledgeAngle = player.approach ? Math.min(5, propulsion.ledgeAngle) : propulsion.ledgeAngle
  function considerFace(ledge: Box, depth: number) {
    if (depth <= 0) return
    const edge = along(eye, direction, depth)
    for (const axis of axes) {
      edge[axis] = Math.max(ledge.min[axis], Math.min(ledge.max[axis], edge[axis]))
    }
    consider(ledge, edge, ledgeAngle)
  }

  for (const ledge of arena.platforms) {
    if (aboveLedge(position, ledge)) continue
    consider(ledge, perch(ledge), ledgeAngle)
    for (const axis of axes) {
      if (!direction[axis]) continue
      considerFace(ledge, (ledge.min[axis] - eye[axis]) / direction[axis])
      considerFace(ledge, (ledge.max[axis] - eye[axis]) / direction[axis])
    }
  }
  return best
}

function clearPath(player: Player, path: Vector[]) {
  let from = player.position
  for (const point of path) {
    const hit = firstHit(from, difference(from, point), player.obstacles)
    if (hit && hit.time < 1 - 1e-8) return false
    from = point
  }
  return true
}

function ledgeRoute(player: Player, end: Vector): BurstTarget | undefined {
  const current = player.path.at(-1)
  if (current && end.x === current.x && end.y === current.y && end.z === current.z) return
  const path = landingPath(player.position, end, player.obstacles)
  if (path) return { kind: 'platform', path }
}

export function propulsionTarget(player: Player, focus: Focus | undefined, opponent: Vector): BurstTarget | undefined {
  if (!player.charges || player.diving) return
  if (focus && focus !== 'opponent') {
    if (player.arena.platforms.includes(focus)) return ledgeRoute(player, perch(focus))
    return
  }
  if (player.approach) return clearPath(player, player.path) ? vault(player) : undefined
  if (!focus || !player.mark || !inPropulsionRange(player, opponent)) return
  const target = player.pursuit ?? opponent
  const path = approachOpponent(player, target)
  if (path) return { kind: 'opponent', opponent: target, path }
}

export function divePoint(player: Player) {
  const { position, arena } = player
  const floor = firstHit(position, { x: 0, y: -arena.height, z: 0 }, player.obstacles)
  if (floor && floor.box.yaw === undefined) return { ...position, y: floor.surface }
}

export function dive(player: Player) {
  const end = divePoint(player)
  if (!end) return
  if (end.y === player.position.y) return finishDash(player)
  player.approach = undefined
  player.path = [end]
  player.diving = true
}
