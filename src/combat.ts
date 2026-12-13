import { opponentBounds, solids, type Vector } from './arena'
import { firstHit } from './collision'
import { step, type Player } from './movement'

export const dummy = { x: 5.2, y: 0, z: -6.5 }
export const bolt = { speed: 28, damage: 18, cooldown: 0.45 }
export const maxHealth = 100
export const impactDuration = 0.32
export const staffTip = { x: 0.51, y: 1.82, z: -0.18 }
const target = opponentBounds(dummy)
const surfaces = [...solids, target]
const bufferTicks = Math.round(0.1 / step)

type Aim = { eye: Vector; direction: Vector; yaw: number }
type Projectile = { position: Vector; velocity: Vector; age: number }

export function createCombat() {
  return {
    health: maxHealth,
    hits: 0,
    hitFlash: 0,
    cooldown: 0,
    buffered: 0,
    bolts: [] as Projectile[],
    impact: undefined as Vector | undefined,
    impactTime: 0,
  }
}

export type Combat = ReturnType<typeof createCombat>

function impact(combat: Combat, point: Vector, hitDummy: boolean) {
  combat.impact = point
  combat.impactTime = impactDuration
  if (!hitDummy) return
  combat.health = Math.max(0, combat.health - bolt.damage)
  combat.hitFlash = 0.18
  combat.hits++
}

function fire(combat: Combat, position: Vector, { eye, direction, yaw }: Aim) {
  const ray = { x: direction.x * 80, y: direction.y * 80, z: direction.z * 80 }
  const aimHit = firstHit(eye, ray, surfaces)
  const time = aimHit?.time ?? 1
  const shoulder = { ...position, y: position.y + 1.45 }
  const offset = {
    x: staffTip.x * Math.cos(yaw) + staffTip.z * Math.sin(yaw),
    y: staffTip.y - 1.45,
    z: staffTip.z * Math.cos(yaw) - staffTip.x * Math.sin(yaw),
  }
  const blocked = firstHit(shoulder, offset, surfaces)
  const reach = blocked?.time ?? 1
  const origin = {
    x: shoulder.x + offset.x * reach,
    y: shoulder.y + offset.y * reach,
    z: shoulder.z + offset.z * reach,
  }
  if (blocked) {
    impact(combat, origin, blocked.box === target)
    return
  }

  const x = eye.x + ray.x * time - origin.x
  const y = eye.y + ray.y * time - origin.y
  const z = eye.z + ray.z * time - origin.z
  const distance = Math.hypot(x, y, z)
  if (distance < 0.001) {
    impact(combat, origin, aimHit?.box === target)
    return
  }
  const scale = bolt.speed / distance
  combat.bolts.push({ age: 0, position: origin, velocity: { x: x * scale, y: y * scale, z: z * scale } })
}

export function canCast(player: Player) {
  return player.grounded || player.path.length > 0
}

export function updateCombat(combat: Combat, player: Player, aim?: Aim) {
  combat.hitFlash = Math.max(0, combat.hitFlash - step)
  combat.impactTime = Math.max(0, combat.impactTime - step)
  combat.cooldown = Math.max(0, combat.cooldown - 1)
  if (combat.health === 0 && !combat.hitFlash) combat.health = maxHealth

  for (let i = combat.bolts.length - 1; i >= 0; i--) {
    combat.bolts[i].age += step
    const { position, velocity } = combat.bolts[i]
    const delta = { x: velocity.x * step, y: velocity.y * step, z: velocity.z * step }
    const hit = firstHit(position, delta, surfaces)
    const time = hit?.time ?? 1
    position.x += delta.x * time
    position.y += delta.y * time
    position.z += delta.z * time
    if (hit) {
      impact(combat, position, hit.box === target)
      combat.bolts.splice(i, 1)
    }
  }

  if (!combat.buffered) return false
  combat.buffered--
  if (!canCast(player) || combat.cooldown || !aim) return false
  combat.buffered = 0
  combat.cooldown = Math.round(bolt.cooldown / step)
  fire(combat, player.position, aim)
  return true
}

export function queueBolt(combat: Combat) {
  combat.buffered = bufferTicks
}
