import type { Arena, Vector } from './arena'
import { firstHit } from './collision'
import { step, targetBurst, vault, type Mobility, type Player } from './movement'
import type { Aim, Mage, Wizard } from './spells'

const ticks = (seconds: number) => Math.round(seconds / step)
export const repulsion = { radius: 10, push: 8, windup: ticks(0.25), duration: ticks(0.55), cooldown: ticks(4) }
export const wall = { damage: 16, height: 4.5, windup: ticks(0.3), duration: ticks(4.3), cooldown: ticks(6) }
export const conduit = { damage: 22, resetDistance: 1.5, windup: ticks(0.3), duration: ticks(3.3), cooldown: ticks(5) }
export const runeSpells = { Battlemage: repulsion, Pyromancer: wall, Stormcaller: conduit }
export type Segment = { from: Vector; to: Vector; height: number }

function footprint(arena: Arena, anchor: Vector) {
  const floor = firstHit(anchor, { x: 0, y: -arena.height, z: 0 }, arena.solids)
  return { ...anchor, y: floor?.surface ?? 0 }
}

export function visibleRune(arena: Arena, eye: Vector, anchor: Vector) {
  const ray = { x: anchor.x - eye.x, y: anchor.y + 0.8 - eye.y, z: anchor.z - eye.z }
  return !firstHit(eye, ray, arena.solids)
}

function canReachRune(player: Player, eye: Vector, anchor: Vector) {
  const { arena, position } = player
  const shoulder = { ...position, y: position.y + 1.45 }
  return visibleRune(arena, eye, anchor) && visibleRune(arena, shoulder, anchor)
}

export function targetRune(player: Player, { eye, direction }: Aim) {
  const { arena } = player
  let best: Vector | undefined
  let score = 0.975
  for (const anchor of arena.anchors) {
    const x = anchor.x - eye.x
    const z = anchor.z - eye.z
    const alignment = (y: number) => (x * direction.x + y * direction.y + z * direction.z) / Math.hypot(x, y, z)
    const crystal = alignment(anchor.y + 0.8 - eye.y)
    const base = alignment(footprint(arena, anchor).y + 1 - eye.y) - 0.009
    const value = Math.max(crystal, base)
    if (value <= score || !canReachRune(player, eye, anchor)) continue
    score = value
    best = anchor
  }
  return best
}

export function mobilityTarget(player: Player, mage: Wizard, aim: Aim, opponents: Vector[], strafe: number, linked?: Vector): Mobility | undefined {
  if (mage === 'Architect') return
  if (player.orbit) return { kind: 'release' }
  if (!player.charges) return
  const { position, arena, approach } = player
  const { eye, direction, yaw } = aim
  if (mage === 'Pyromancer') return { kind: 'backdraft', direction: { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) } }
  if (mage === 'Stormcaller') {
    const anchor = targetRune(player, aim) ?? (linked && canReachRune(player, eye, linked) ? linked : undefined)
    if (!anchor) return
    const distance = Math.hypot(anchor.x - position.x, anchor.z - position.z)
    if (distance < 1 || distance > 36) return
    return { kind: 'orbit', anchor, sign: strafe < 0 ? 1 : -1 }
  }
  const lock = targetBurst(position, eye, direction, opponents, arena)
  if (approach && !lock) return vault(player)
  if (approach && lock?.kind === 'opponent' &&
    (opponents.length === 1 || Math.hypot(lock.opponent.x - approach.x, lock.opponent.z - approach.z) < 3)) return vault(player)
  return lock
}

export function distanceToLine(point: Vector, { from, to }: Segment) {
  const dx = to.x - from.x
  const dz = to.z - from.z
  const t = ((point.x - from.x) * dx + (point.z - from.z) * dz) / (dx * dx + dz * dz || 1)
  const fraction = Math.max(0, Math.min(1, t))
  return Math.hypot(point.x - from.x - dx * fraction, point.z - from.z - dz * fraction)
}

function connect(arena: Arena, from: Vector, end: Vector, height: number): Segment {
  const delta = { x: end.x - from.x, y: 0, z: end.z - from.z }
  const blocker = firstHit({ ...from, y: from.y + 0.8 }, delta, arena.solids)
  const t = blocker?.time ?? 1
  const to = { x: from.x + delta.x * t, y: from.y, z: from.z + delta.z * t }
  return { from, to, height }
}

function wallLinks(arena: Arena, anchor: Vector) {
  const distance = (point: Vector) => Math.hypot(point.x - anchor.x, point.z - anchor.z)
  const others = arena.anchors.filter(other => other !== anchor)
  others.sort((a, b) => distance(a) - distance(b))
  const first = others[0]
  const second = others.find(other => {
    const dot = (first.x - anchor.x) * (other.x - anchor.x) + (first.z - anchor.z) * (other.z - anchor.z)
    return dot < distance(first) * distance(other) * 0.45
  })
  return [first, second ?? others[1]]
}

export function runePlan(mage: Mage, caster: Player, anchor: Vector) {
  const { arena } = caster
  const point = footprint(arena, anchor)
  const links = mage === 'Pyromancer' ? wallLinks(arena, anchor) : []
  const lines = links.map(other => connect(arena, point, other, wall.height))
  if (mage === 'Stormcaller') lines.push(connect(arena, point, caster.position, anchor.y + 0.8 - point.y))
  return { mage, anchor, point, links, lines }
}

export type RunePlan = ReturnType<typeof runePlan>

export function canRepel({ point, anchor }: RunePlan, target: Player) {
  const { x, y, z } = target.position
  if (y < point.y - 0.5 || y > anchor.y + 1) return false
  const delta = { x: x - point.x, y: y - point.y, z: z - point.z }
  if (Math.hypot(delta.x, delta.z) > repulsion.radius) return false
  const origin = { ...point, y: point.y + 0.8 }
  return !firstHit(origin, delta, target.arena.solids)
}

export function activateRune(plan: RunePlan) {
  return { ...plan, age: 0, contacts: new Set<Player>() }
}

export type RuneCast = ReturnType<typeof activateRune>

export function followCaster(cast: RuneCast, caster: Player) {
  if (cast.mage !== 'Stormcaller') return
  const height = Math.max(cast.anchor.y + 0.8, caster.position.y + 1.2) - cast.point.y
  cast.lines[0] = connect(caster.arena, cast.point, caster.position, height)
}

export function touchesLine(field: RunePlan, point: Vector, width: number) {
  return field.lines.some(line => point.y >= line.from.y - 0.4 && point.y <= line.from.y + line.height &&
    distanceToLine(point, line) <= width)
}
