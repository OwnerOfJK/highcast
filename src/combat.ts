import { box, opponentBounds, solids, type Box, type Vector } from './arena'
import { expand, firstHit, move } from './collision'
import { advanceDash, createPlayer, landingPath, settings, step, type Player } from './movement'

export const dummy = { x: 5.2, y: 0, z: -6.5 }
export const bolt = { speed: 28, damage: 18, cooldown: 0.45 }
export const rupture = { radius: 3, damage: 24, height: 3.5, delay: Math.round(1 / step), cooldown: Math.round(5 / step) }
export const fireball = { speed: 16, damage: 36, splash: 24, radius: 2.5, windup: Math.round(0.3 / step), cooldown: Math.round(3 / step) }
export const slam = { radius: 3.5, damage: 24, push: 5, duration: Math.round(0.3 / step), cooldown: Math.round(3 / step) }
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
const dummyObstacles = solids.map(box => expand(box, 0.575, 0, 2.2))

type Aim = { eye: Vector; direction: Vector; yaw: number }
export type Projectile = { position: Vector; velocity: Vector; age: number; kind: 'bolt' | 'enemy' | 'fireball' }
export type GroundTarget = { point: Vector; surface: Box }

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
    pendingRupture: undefined as { target: GroundTarget; ticks: number } | undefined,
    mark: undefined as { target: GroundTarget; age: number } | undefined,
    ruptureCooldown: 0,
    fireballBuffer: 0,
    fireballIn: 0,
    fireballCooldown: 0,
    explosion: undefined as Vector | undefined,
    explosionTime: 0,
    pendingSlam: undefined as { ticks: number; yaw: number } | undefined,
    slamCooldown: 0,
    shockwave: undefined as { point: Vector; age: number } | undefined,
    pushRemaining: 0,
    bolts: [] as Projectile[],
    impact: undefined as Vector | undefined,
    impactTime: 0,
  }
}

export type Combat = ReturnType<typeof createCombat>

function hitOpponent(combat: Combat, damage: number) {
  combat.health = Math.max(0, combat.health - damage)
  combat.hitFlash = 0.18
  combat.hits++
}

function hurtPlayer(combat: Combat, damage: number) {
  combat.playerHealth = Math.max(0, combat.playerHealth - damage)
  combat.damageFlash = damageFlashDuration
}

function inBlast(point: Vector, target: Vector) {
  const delta = {
    x: target.x - point.x,
    y: Math.max(target.y + 0.1, Math.min(target.y + 2.1, point.y)) - point.y,
    z: target.z - point.z,
  }
  return Math.hypot(delta.x, delta.y, delta.z) <= fireball.radius && !firstHit(point, delta, solids)
}

function impact(combat: Combat, point: Vector, kind: Projectile['kind'], hitDummy: boolean) {
  if (kind === 'fireball') {
    combat.explosion = point
    combat.explosionTime = impactDuration
    if (hitDummy) hitOpponent(combat, fireball.damage)
    else if (inBlast(point, combat.opponent.position)) hitOpponent(combat, fireball.splash)
    return
  }
  combat.impact = point
  combat.impactTime = impactDuration
  if (hitDummy) hitOpponent(combat, bolt.damage)
}

function fire(combat: Combat, position: Vector, { eye, direction, yaw }: Aim, kind: 'bolt' | 'fireball') {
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
    origin[blocked.axis] = blocked.surface
    impact(combat, origin, kind, blocked.box === target)
    return
  }

  const x = eye.x + ray.x * time - origin.x
  const y = eye.y + ray.y * time - origin.y
  const z = eye.z + ray.z * time - origin.z
  const distance = Math.hypot(x, y, z)
  if (distance < 0.001) {
    impact(combat, origin, kind, aimHit?.box === target)
    return
  }
  const scale = (kind === 'bolt' ? bolt.speed : fireball.speed) / distance
  combat.bolts.push({ kind, age: 0, position: origin, velocity: { x: x * scale, y: y * scale, z: z * scale } })
}

export function canCast(player: Player) {
  return player.grounded || player.path.length > 0
}

export function targetRupture(eye: Vector, direction: Vector): GroundTarget | undefined {
  if (direction.y >= 0) return
  const ray = { x: direction.x * 80, y: direction.y * 80, z: direction.z * 80 }
  const hit = firstHit(eye, ray, solids)
  if (hit?.axis !== 'y' || hit.surface !== hit.box.max.y) return
  const point = { x: eye.x + ray.x * hit.time, y: hit.surface, z: eye.z + ray.z * hit.time }
  return { point, surface: hit.box }
}

export function queueRupture(combat: Combat, target?: GroundTarget) {
  if (target) combat.pendingRupture = { target, ticks: bufferTicks }
}

function withinWave(center: Vector, target: Vector, radius: number) {
  const x = target.x - center.x
  const z = target.z - center.z
  if (Math.abs(target.y - center.y) > 0.5 || Math.hypot(x, z) > radius) return false
  const origin = { ...center, y: center.y + 0.1 }
  return !firstHit(origin, { x, y: 0, z }, solids)
}

function launchUp(target: Player) {
  target.path = []
  target.grounded = false
  target.rollRemaining = 0
  const speed = Math.sqrt(2 * settings.gravity * rupture.height) + settings.gravity * step / 2
  target.velocity = { x: 0, y: speed, z: 0 }
}

function updateRupture(combat: Combat, player: Player) {
  combat.ruptureCooldown = Math.max(0, combat.ruptureCooldown - 1)
  const { mark, pendingRupture } = combat
  if (mark) {
    mark.age++
    if (mark.age === rupture.delay) {
      const { point } = mark.target
      if (withinWave(point, combat.opponent.position, rupture.radius)) {
        hitOpponent(combat, rupture.damage)
        combat.pushRemaining = 0
        launchUp(combat.opponent)
      }
      if (!player.invulnerable && withinWave(point, player.position, rupture.radius)) {
        hurtPlayer(combat, rupture.damage)
        launchUp(player)
      }
    }
    if ((mark.age - rupture.delay) * step >= 0.4) combat.mark = undefined
  }
  if (!pendingRupture) return
  if (!combat.ruptureCooldown && canCast(player)) {
    combat.mark = { target: pendingRupture.target, age: 0 }
    combat.ruptureCooldown = rupture.cooldown
    combat.pendingRupture = undefined
  } else if (--pendingRupture.ticks === 0) combat.pendingRupture = undefined
}

export function queueFireball(combat: Combat) {
  combat.fireballBuffer = bufferTicks
}

function updateFireball(combat: Combat, player: Player, aim?: Aim) {
  combat.fireballCooldown = Math.max(0, combat.fireballCooldown - 1)
  if (combat.fireballIn > 0) {
    combat.fireballIn--
    if (!combat.fireballIn) {
      if (!aim) throw new Error('Fireball needs aim at release')
      fire(combat, player.position, aim, 'fireball')
    }
  }
  if (!combat.fireballBuffer) return
  combat.fireballBuffer--
  if (combat.fireballCooldown || !canCast(player)) return
  combat.fireballBuffer = 0
  combat.fireballIn = fireball.windup
  combat.fireballCooldown = fireball.cooldown
}

export function queueSlam(combat: Combat, yaw: number) {
  combat.pendingSlam = { ticks: bufferTicks, yaw }
}

function updateSlam(combat: Combat, player: Player) {
  combat.slamCooldown = Math.max(0, combat.slamCooldown - 1)
  if (combat.shockwave && ++combat.shockwave.age >= slam.duration) combat.shockwave = undefined
  const { pendingSlam, opponent } = combat
  if (!pendingSlam) return
  if (combat.slamCooldown || !canCast(player)) {
    if (--pendingSlam.ticks === 0) combat.pendingSlam = undefined
    return
  }
  if (player.path.length) return

  combat.pendingSlam = undefined
  combat.slamCooldown = slam.cooldown
  combat.shockwave = { point: { ...player.position }, age: 0 }
  if (!withinWave(player.position, opponent.position, slam.radius)) return
  hitOpponent(combat, slam.damage)
  const x = opponent.position.x - player.position.x
  const z = opponent.position.z - player.position.z
  const distance = Math.hypot(x, z)
  const speed = 2 * slam.push / ((slam.duration + 1) * step)
  if (opponent.path.length) opponent.velocity.y = 0
  opponent.path = []
  opponent.velocity.x = speed * (distance ? x / distance : -Math.sin(pendingSlam.yaw))
  opponent.velocity.z = speed * (distance ? z / distance : -Math.cos(pendingSlam.yaw))
  combat.pushRemaining = slam.duration
}

function moveDummy(combat: Combat) {
  const { opponent } = combat
  if (opponent.path.length) return advanceDash(opponent, 14)
  if (opponent.grounded && !combat.pushRemaining) return
  const { velocity } = opponent
  velocity.y -= settings.gravity * step
  opponent.grounded = move(opponent.position, velocity, step, dummyObstacles)
  if (combat.pushRemaining) {
    const remaining = (combat.pushRemaining - 1) / combat.pushRemaining
    velocity.x *= remaining
    velocity.z *= remaining
    combat.pushRemaining--
  }
}

function updateDummy(combat: Combat, player: Player) {
  const { opponent } = combat
  moveDummy(combat)
  if (combat.mode === 'Passive') return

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
    kind: 'enemy', age: 0, position: origin,
    velocity: { x: x * scale, y: y * scale, z: z * scale },
  })
  combat.attackIn = attackTicks
  combat.lockedAim = undefined
  combat.shotsFired++
  if (combat.mode === 'Mobile' && opponent.grounded && !combat.pushRemaining && combat.shotsFired % 2 === 0) {
    for (let i = 0; i < patrol.length; i++) {
      const path = landingPath(opponent.position, patrol[combat.waypoint])
      combat.waypoint = (combat.waypoint + 1) % patrol.length
      if (path) {
        opponent.path = path
        break
      }
    }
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
    const { position, velocity, kind } = shot
    const target = kind === 'enemy' ? wizard : opponent
    const delta = { x: velocity.x * step, y: velocity.y * step, z: velocity.z * step }
    const hit = inside(position, target) ? { box: target, time: 0 } : firstHit(position, delta, [...solids, target])
    const time = hit?.time ?? 1
    position.x += delta.x * time
    position.y += delta.y * time
    position.z += delta.z * time
    if (!hit && shot.age < 5) continue
    combat.bolts.splice(i, 1)
    if (!hit) continue
    if ('axis' in hit) position[hit.axis] = hit.surface
    if (hit.box === wizard) {
      if (player.invulnerable) continue
      hurtPlayer(combat, 15)
    }
    impact(combat, position, kind, hit.box === opponent)
  }
}

export function updateCombat(combat: Combat, player: Player, aim?: Aim) {
  if (!combat.playerHealth) return false
  combat.hitFlash = Math.max(0, combat.hitFlash - step)
  combat.impactTime = Math.max(0, combat.impactTime - step)
  combat.explosionTime = Math.max(0, combat.explosionTime - step)
  combat.cooldown = Math.max(0, combat.cooldown - 1)
  if (combat.health === 0 && !combat.hitFlash) combat.health = maxHealth

  combat.damageFlash = Math.max(0, combat.damageFlash - step)
  advanceBolts(combat, player)
  if (!combat.playerHealth) return false
  updateDummy(combat, player)
  updateRupture(combat, player)
  if (!combat.playerHealth) return false
  updateFireball(combat, player, aim)
  updateSlam(combat, player)

  if (!combat.buffered) return false
  combat.buffered--
  if (!canCast(player) || combat.cooldown || !aim) return false
  combat.buffered = 0
  combat.cooldown = Math.round(bolt.cooldown / step)
  fire(combat, player.position, aim, 'bolt')
  return true
}

export function queueBolt(combat: Combat) {
  combat.buffered = bufferTicks
}
