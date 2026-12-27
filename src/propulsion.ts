import { perch, type Box, type Vector } from './arena'
import { firstHit } from './collision'
import { approachOpponent, difference, finishDash, landingPath, settings, vault, type BurstTarget, type LedgeDirection, type Player } from './movement'
import type { Aim } from './spells'

export type Focus = 'opponent' | Box
export const propulsion = { opponentAngle: 14, ledgeAngle: 10 }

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
    if (hit && hit.box !== target) return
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
  for (const ledge of arena.platforms) {
    if (aboveLedge(position, ledge)) continue
    consider(ledge, perch(ledge), ledgeAngle)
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

function ledgeRoute(player: Player, end: Vector, side?: LedgeDirection): BurstTarget | undefined {
  const current = player.path.at(-1)
  if (current && end.x === current.x && end.y === current.y && end.z === current.z) return
  const path = landingPath(player.position, end, player.obstacles)
  if (path) return { kind: 'platform', path, side }
}

function nearestLedge(player: Player, yaw: number, side: LedgeDirection) {
  const sin = Math.sin(yaw)
  const cos = Math.cos(yaw)
  let nearest: BurstTarget | undefined
  let bestDistance = Infinity
  for (const ledge of player.arena.platforms) {
    if (aboveLedge(player.position, ledge)) continue
    const end = perch(ledge)
    const { x, y, z } = difference(player.position, end)
    const forward = -x * sin - z * cos
    const right = x * cos - z * sin
    if (side === 'back') {
      if (forward >= -1e-8) continue
    } else {
      const lateral = side === 'right' ? right : -right
      if (forward < -1e-8 || lateral <= 1e-8) continue
    }
    const distance = Math.hypot(x, y, z)
    if (distance >= bestDistance) continue
    const route = ledgeRoute(player, end, side)
    if (!route) continue
    nearest = route
    bestDistance = distance
  }
  return nearest
}

type MovementInput = { forward: number; side: number; yaw: number }

export function propulsionTarget(player: Player, focus: Focus | undefined, opponent: Vector, input: MovementInput): BurstTarget | undefined {
  if (!player.charges || player.diving) return
  if (input.side) return nearestLedge(player, input.yaw, input.side > 0 ? 'right' : 'left')
  if (input.forward < 0) return nearestLedge(player, input.yaw, 'back')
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
