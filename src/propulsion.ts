import { perch, type Box, type Vector } from './arena'
import { firstHit } from './collision'
import { along, approachOpponent, difference, landingPath, settings, vault, type BurstTarget, type Player } from './movement'
import type { Aim } from './spells'

export type Focus = 'opponent' | Box
export const propulsion = { opponentAngle: 14, ledgeAngle: 10, stepDistance: 6 }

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
    const { min, max } = ledge
    if (position.y >= max.y && position.x >= min.x && position.x <= max.x &&
      position.z >= min.z && position.z <= max.z) continue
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

function footwork(player: Player, opponent: Vector, retreat: boolean, side: number): BurstTarget | undefined {
  const { position, arena } = player
  const offset = difference(opponent, position)
  const radius = Math.hypot(offset.x, offset.z)
  if (radius < 0.1) return
  const heading = Math.atan2(offset.x, offset.z)
  const distance = propulsion.stepDistance
  const turn = retreat ? 0 : side * Math.min(distance / radius, 1.4)
  const path: Vector[] = []
  for (let i = 1; i <= 8; i++) {
    const t = i / 8
    const angle = heading + turn * t
    const r = retreat ? radius + distance * t : radius
    path.push({ x: opponent.x + Math.sin(angle) * r, y: position.y, z: opponent.z + Math.cos(angle) * r })
  }
  const end = path.at(-1)!
  const floor = firstHit(end, { x: 0, y: -arena.height, z: 0 }, arena.solids)
  if (!floor || !clearPath(player, path)) return
  if (floor.surface < end.y) {
    const descent = landingPath(position, { ...end, y: floor.surface }, Infinity, arena.obstacles)
    if (!descent) return
    return { kind: retreat ? 'retreat' : 'circle', side, path: descent }
  }
  return { kind: retreat ? 'retreat' : 'circle', side, path }
}

export function propulsionTarget(player: Player, focus: Focus | undefined, opponent: Vector, forward: number, side: number): BurstTarget | undefined {
  if (!player.charges || player.diving) return
  if (focus && focus !== 'opponent') {
    const end = perch(focus)
    const current = player.path.at(-1)
    if (current && end.x === current.x && end.y === current.y && end.z === current.z) return
    const path = landingPath(player.position, end, Infinity, player.arena.obstacles)
    return path && { kind: 'platform', path }
  }
  if (focus && (forward < 0 || (!forward && side))) return footwork(player, opponent, forward < 0, side)
  if (player.approach) return vault(player)
  if (!focus) return
  const flank = forward > 0 ? side : 0
  const path = approachOpponent(player.position, opponent, player.arena, flank)
  if (path) return { kind: 'opponent', opponent, flank, path: liftApproach(player, path) }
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
