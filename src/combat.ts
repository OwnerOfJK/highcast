import { box, opponentBounds, solids, type Box, type Vector } from './arena'
import { firstHit } from './collision'
import { advanceDash, createPlayer, landingPath, step, type Player } from './movement'

export const dummy = { x: 5.2, y: 0, z: -6.5 }
export const bolt = { speed: 28, damage: 18, cooldown: 0.45 }
export const maxHealth = 100
export const impactDuration = 0.32
export const damageFlashDuration = 0.35
export const staffTip = { x: 0.51, y: 1.82, z: -0.18 }
export type Mode = 'Passive' | 'Attacking' | 'Mobile'
export const windupTicks = Math.round(0.6 / step)
const attackTicks = Math.round(2 / step)
const patrol = [
  { x: 1, y: 4, z: 2 },
  { x: 9, y: 6, z: 1 },
  { x: 9, y: 10, z: -11 },
  { x: 8, y: 6, z: 3 },
  dummy,
]
const bufferTicks = Math.round(0.1 / step)

type Aim = { eye: Vector; direction: Vector; yaw: number }
type Projectile = { position: Vector; velocity: Vector; age: number; hostile: boolean }

export function createCombat(mode: Mode = 'Attacking') {
  return {
    mode,
    opponent: createPlayer(dummy),
    playerHealth: maxHealth,
    damageFlash: 0,
    attackIn: attackTicks,
    lockedAim: undefined as Vector | undefined,
    shotsFired: 0,
    waypoint: 0,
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
  const target = opponentBounds(combat.opponent.position)
  const surfaces = [...solids, target]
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
  combat.bolts.push({ hostile: false, age: 0, position: origin, velocity: { x: x * scale, y: y * scale, z: z * scale } })
}

export function canCast(player: Player) {
  return player.grounded || player.path.length > 0
}

function updateDummy(combat: Combat, player: Player) {
  if (combat.mode === 'Passive') return
  const { opponent } = combat
  if (opponent.path.length) advanceDash(opponent, 14)

  combat.attackIn--
  if (combat.attackIn === windupTicks) {
    combat.lockedAim = { ...player.position, y: player.position.y + 0.95 }
  }
  if (combat.attackIn > 0) return

  const origin = { ...opponent.position, y: opponent.position.y + 1.4 }
  const aim = combat.lockedAim
  if (!aim) throw new Error('Dummy fired without a windup')
  const x = aim.x - origin.x
  const y = aim.y - origin.y
  const z = aim.z - origin.z
  const scale = 17 / Math.max(0.001, Math.hypot(x, y, z))
  combat.bolts.push({
    hostile: true, age: 0, position: origin,
    velocity: { x: x * scale, y: y * scale, z: z * scale },
  })
  combat.attackIn = attackTicks
  combat.lockedAim = undefined
  combat.shotsFired++
  if (combat.mode === 'Mobile' && combat.shotsFired % 2 === 0) {
    const path = landingPath(opponent.position, patrol[combat.waypoint])
    if (!path) throw new Error('Blocked dummy patrol route')
    opponent.path = path
    combat.waypoint = (combat.waypoint + 1) % patrol.length
  }
}

function inside(point: Vector, bounds: Box) {
  return point.x >= bounds.min.x && point.x <= bounds.max.x &&
    point.y >= bounds.min.y && point.y <= bounds.max.y &&
    point.z >= bounds.min.z && point.z <= bounds.max.z
}

function advanceBolts(combat: Combat, player: Player) {
  if (!combat.bolts.length) return
  const { x, y, z } = player.position
  const wizard = box(x, y, z, 0.9, 1.8, 0.9)
  const opponent = opponentBounds(combat.opponent.position)
  for (let i = combat.bolts.length - 1; i >= 0; i--) {
    const shot = combat.bolts[i]
    shot.age += step
    const { position, velocity, hostile } = shot
    const target = hostile ? wizard : opponent
    const delta = { x: velocity.x * step, y: velocity.y * step, z: velocity.z * step }
    const hit = inside(position, target) ? { box: target, time: 0 } : firstHit(position, delta, [...solids, target])
    const time = hit?.time ?? 1
    position.x += delta.x * time
    position.y += delta.y * time
    position.z += delta.z * time
    if (!hit && shot.age < 5) continue
    combat.bolts.splice(i, 1)
    if (!hit) continue
    if (hostile && hit.box === wizard) {
      if (player.invulnerable) continue
      combat.playerHealth = Math.max(0, combat.playerHealth - 15)
      combat.damageFlash = damageFlashDuration
    }
    impact(combat, position, !hostile && hit.box === opponent)
  }
}

export function updateCombat(combat: Combat, player: Player, aim?: Aim) {
  if (!combat.playerHealth) return false
  combat.hitFlash = Math.max(0, combat.hitFlash - step)
  combat.impactTime = Math.max(0, combat.impactTime - step)
  combat.cooldown = Math.max(0, combat.cooldown - 1)
  if (combat.health === 0 && !combat.hitFlash) combat.health = maxHealth

  combat.damageFlash = Math.max(0, combat.damageFlash - step)
  advanceBolts(combat, player)
  if (!combat.playerHealth) return false
  updateDummy(combat, player)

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
