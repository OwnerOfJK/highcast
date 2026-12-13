import { box, gauntlet, hunt, opponentBounds, practice, type Box, type Vector } from './arena'
import { firstHit } from './collision'
import { createPlayer, settings, step, type Player } from './movement'
import { advanceProjectiles, type Projectile } from './projectiles'
import { disableTicks, interruptCast, maxHealth, opponents, updateOpponents, type Enemy } from './opponents'

export { dummy, maxHealth, windupTicks } from './opponents'
export const bolt = { speed: 28, damage: 18, cooldown: 0.45 }
export const rupture = { radius: 3, damage: 24, height: 3.5, delay: Math.round(1 / step), cooldown: Math.round(5 / step) }
export const fireball = { speed: 16, damage: 36, splash: 24, radius: 2.5, windup: Math.round(0.3 / step), cooldown: Math.round(3 / step) }
export const slam = { radius: 3.5, damage: 24, push: 5, blockTicks: Math.round(0.15 / step), duration: Math.round(0.3 / step), cooldown: Math.round(3 / step) }
export const impactDuration = 0.32
export const damageFlashDuration = 0.35
export const staffTip = { x: 0.51, y: 1.82, z: -0.18 }
export type Mode = 'Passive' | 'Attacking' | 'Mobile'
const bufferTicks = Math.round(0.1 / step)

type Aim = { eye: Vector; direction: Vector; yaw: number }
export type { Projectile } from './projectiles'
export type GroundTarget = { point: Vector; surface: Box; snapped?: boolean }

type Mark = { target: GroundTarget; age: number }
type Wave = { point: Vector; age: number }

export function createCombat(mode: Mode = 'Attacking', arena = practice) {
  const enemies = opponents(arena)
  return {
    mode,
    arena,
    enemies,
    opponent: enemies[0],
    result: '' as '' | 'Captured' | 'Defeated',
    hazard: undefined as Mark | undefined,
    counter: undefined as Wave | undefined,
    playerHealth: maxHealth,
    damageFlash: 0,
    hits: 0,
    hitFlash: 0,
    cooldown: 0,
    buffered: 0,
    pendingRupture: undefined as GroundTarget | 'buffered' | undefined,
    mark: undefined as Mark | undefined,
    ruptureCooldown: 0,
    fireballBuffer: 0,
    fireballIn: 0,
    fireballCooldown: 0,
    explosion: undefined as Vector | undefined,
    explosionTime: 0,
    pendingSlam: false,
    slamCooldown: 0,
    shockwave: undefined as Wave | undefined,
    interrupted: false,
    clash: undefined as { point: Vector; kind: 'Clash' | 'Blocked' | 'Fireball incoming'; age: number } | undefined,
    bolts: [] as Projectile[],
    impact: undefined as Vector | undefined,
    impactTime: 0,
  }
}

export type Combat = ReturnType<typeof createCombat>

export function activeEnemies(combat: Combat) {
  return combat.enemies.filter(enemy => !enemy.disabled)
}

function hitOpponent(combat: Combat, enemy: Enemy, damage: number) {
  enemy.health = Math.max(0, enemy.health - damage)
  if (combat.arena === gauntlet && !enemy.health) {
    Object.assign(enemy, createPlayer(enemy.spawn, combat.arena))
    enemy.disabled = disableTicks
    enemy.lockedAim = undefined
    enemy.attackIn = Math.max(enemy.attackIn, Math.round(1 / step))
  }
  enemy.hitFlash = 0.18
  combat.hitFlash = 0.18
  combat.hits++
}

function hurtPlayer(combat: Combat, damage: number) {
  combat.playerHealth = Math.max(0, combat.playerHealth - damage)
  combat.damageFlash = damageFlashDuration
}

function inBlast(point: Vector, target: Vector, solids: Box[]) {
  const delta = {
    x: target.x - point.x,
    y: Math.max(target.y + 0.1, Math.min(target.y + 2.1, point.y)) - point.y,
    z: target.z - point.z,
  }
  return Math.hypot(delta.x, delta.y, delta.z) <= fireball.radius && !firstHit(point, delta, solids)
}

function impact(combat: Combat, point: Vector, kind: Projectile['kind'], direct?: Enemy) {
  if (kind === 'fireball' || kind === 'hostileFire') {
    combat.explosion = point
    combat.explosionTime = impactDuration
    if (kind === 'fireball') {
      for (const enemy of combat.enemies) {
        if (enemy.disabled) continue
        if (enemy === direct) hitOpponent(combat, enemy, fireball.damage)
        else if (inBlast(point, enemy.position, combat.arena.solids)) hitOpponent(combat, enemy, fireball.splash)
      }
    }
    return
  }
  combat.impact = point
  combat.impactTime = impactDuration
  if (direct) hitOpponent(combat, direct, bolt.damage)
}

function fire(combat: Combat, position: Vector, { eye, direction, yaw }: Aim, kind: 'bolt' | 'fireball') {
  const enemies = activeEnemies(combat)
  const bodies = enemies.map(enemy => opponentBounds(enemy.position))
  const surfaces = [...combat.arena.solids, ...bodies]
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
    impact(combat, origin, kind, enemies[bodies.indexOf(blocked.box)])
    return
  }

  const x = eye.x + ray.x * time - origin.x
  const y = eye.y + ray.y * time - origin.y
  const z = eye.z + ray.z * time - origin.z
  const distance = Math.hypot(x, y, z)
  if (distance < 0.001) {
    impact(combat, origin, kind, aimHit && enemies[bodies.indexOf(aimHit.box)])
    return
  }
  const scale = (kind === 'bolt' ? bolt.speed : fireball.speed) / distance
  combat.bolts.push({ kind, age: 0, position: origin, velocity: { x: x * scale, y: y * scale, z: z * scale } })
}

export function targetRupture(eye: Vector, direction: Vector, arena = practice, opponents: Vector[] = []): GroundTarget | undefined {
  const ray = { x: direction.x * 80, y: direction.y * 80, z: direction.z * 80 }
  const hit = firstHit(eye, ray, arena.solids)
  const bodies = opponents.map(opponentBounds)
  const body = firstHit(eye, ray, bodies)
  if (body && (!hit || body.time < hit.time)) {
    const opponent = opponents[bodies.indexOf(body.box)]
    const height = eye.y + ray.y * body.time - opponent.y
    if (height >= 0.6) {
      const origin = { ...opponent, y: opponent.y + 0.01 }
      const floor = firstHit(origin, { x: 0, y: -arena.height, z: 0 }, arena.solids)
      if (floor) return { point: { ...opponent, y: floor.surface }, surface: floor.box, snapped: true }
    }
  }
  if (direction.y >= 0 || hit?.axis !== 'y' || hit.surface !== hit.box.max.y) return
  const point = { x: eye.x + ray.x * hit.time, y: hit.surface, z: eye.z + ray.z * hit.time }
  return { point, surface: hit.box }
}

export function aimRupture(combat: Combat, { eye, direction }: Aim) {
  return targetRupture(eye, direction, combat.arena, activeEnemies(combat).map(enemy => enemy.position))
}

export function queueRupture(combat: Combat, target?: GroundTarget) {
  if (!target || combat.ruptureCooldown > bufferTicks || combat.pendingRupture) return false
  combat.pendingRupture = combat.ruptureCooldown ? 'buffered' : target
  return true
}

function withinWave(center: Vector, actor: Player, radius: number) {
  const { position: target, arena: { solids } } = actor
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
  target.pushRemaining = 0
  target.hover = 0
  const speed = Math.sqrt(2 * settings.gravity * rupture.height) + settings.gravity * step / 2
  target.velocity = { x: 0, y: speed, z: 0 }
}

function updateRupture(combat: Combat, player: Player, aim?: Aim) {
  combat.ruptureCooldown = Math.max(0, combat.ruptureCooldown - 1)
  const { mark, pendingRupture } = combat
  if (mark) {
    mark.age++
    if (mark.age === rupture.delay) {
      const { point } = mark.target
      for (const enemy of combat.enemies) {
        if (enemy.disabled || !withinWave(point, enemy, rupture.radius)) continue
        hitOpponent(combat, enemy, rupture.damage)
        if (!enemy.disabled) launchUp(enemy)
      }
      if (!player.invulnerable && withinWave(point, player, rupture.radius)) {
        hurtPlayer(combat, rupture.damage)
        launchUp(player)
      }
    }
    if ((mark.age - rupture.delay) * step >= 0.4) combat.mark = undefined
  }
  if (!pendingRupture || combat.ruptureCooldown) return
  combat.pendingRupture = undefined
  const target = pendingRupture === 'buffered' ? aim && aimRupture(combat, aim) : pendingRupture
  if (!target) return
  combat.mark = { target, age: 0 }
  combat.ruptureCooldown = rupture.cooldown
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
  if (combat.fireballCooldown) return
  combat.fireballBuffer = 0
  combat.fireballIn = fireball.windup
  combat.fireballCooldown = fireball.cooldown
}

export function queueSlam(combat: Combat) {
  if (combat.pendingSlam || combat.slamCooldown > bufferTicks) return false
  combat.pendingSlam = true
  return true
}

function updateSlam(combat: Combat, player: Player, yaw: number) {
  combat.slamCooldown = Math.max(0, combat.slamCooldown - 1)
  if (combat.shockwave && ++combat.shockwave.age >= slam.duration) combat.shockwave = undefined
  if (!combat.pendingSlam || combat.slamCooldown || !player.grounded) return

  combat.pendingSlam = false
  combat.slamCooldown = slam.cooldown
  combat.shockwave = { point: { ...player.position }, age: 0 }
  for (const enemy of combat.enemies) {
    if (enemy.disabled || !withinWave(player.position, enemy, slam.radius)) continue
    if (interruptCast(enemy)) combat.interrupted = true
    hitOpponent(combat, enemy, slam.damage)
    if (!enemy.disabled) pushAway(enemy, player.position, yaw)
  }
}

function pushAway(target: Player, center: Vector, yaw: number) {
  const x = target.position.x - center.x
  const z = target.position.z - center.z
  const distance = Math.hypot(x, z)
  const speed = 2 * slam.push / ((slam.duration + 1) * step)
  if (target.path.length) target.velocity.y = 0
  target.path = []
  target.hover = 0
  target.rollRemaining = 0
  target.velocity.x = speed * (distance ? x / distance : -Math.sin(yaw))
  target.velocity.z = speed * (distance ? z / distance : -Math.cos(yaw))
  target.pushRemaining = slam.duration
}

function updateDefenses(combat: Combat, player: Player) {
  const { counter, hazard } = combat
  if (counter && ++counter.age >= slam.duration) combat.counter = undefined
  if (hazard && (++hazard.age - rupture.delay) * step >= 0.4) combat.hazard = undefined
  updateOpponents(combat, player)
  if (player.invulnerable) return
  if (combat.counter?.age === 0 && withinWave(combat.counter.point, player, slam.radius)) {
    hurtPlayer(combat, 14)
    pushAway(player, combat.counter.point, 0)
  }
  if (hazard?.age === rupture.delay && withinWave(hazard.target.point, player, rupture.radius)) {
    hurtPlayer(combat, 20)
    launchUp(player)
  }
}

function advanceBolts(combat: Combat, player: Player) {
  if (!combat.bolts.length) return
  const { x, y, z } = player.position
  const wizard = box(x, y, z, 0.9, 1.8, 0.9)
  const enemies = activeEnemies(combat)
  const bodies = enemies.map(enemy => opponentBounds(enemy.position))
  const { solids } = combat.arena
  const wave = combat.shockwave
  const guard = wave && wave.age < slam.blockTicks
    ? { center: { ...wave.point, y: wave.point.y + 0.9 }, radius: slam.radius }
    : undefined
  for (const contact of advanceProjectiles(combat.bolts, solids, wizard, bodies, guard)) {
    const { point, shot } = contact
    if (contact.kind !== 'Impact') {
      const incoming = contact.kind === 'Clash' && contact.other.kind === 'hostileFire' && combat.bolts.includes(contact.other)
      combat.clash = { point, kind: incoming ? 'Fireball incoming' : contact.kind, age: 0 }
      continue
    }
    if (shot.kind === 'hostileFire') {
      if (!player.invulnerable && (contact.surface === wizard || inBlast(point, player.position, solids))) hurtPlayer(combat, 25)
    } else if (contact.surface === wizard) {
      if (player.invulnerable) continue
      hurtPlayer(combat, 15)
    }
    const enemy = enemies[bodies.indexOf(contact.surface)]
    if (!enemy?.disabled) impact(combat, point, shot.kind, enemy)
  }
}

export function updateCombat(combat: Combat, player: Player, aim?: Aim) {
  if (combat.result) return false
  const fired = advanceCombat(combat, player, aim)
  if (!combat.playerHealth) combat.result = 'Defeated'
  else if (combat.arena === hunt && combat.opponent.health === 0) combat.result = 'Captured'
  return fired
}

function advanceCombat(combat: Combat, player: Player, aim?: Aim) {
  if (!combat.playerHealth) return false
  combat.hitFlash = Math.max(0, combat.hitFlash - step)
  combat.impactTime = Math.max(0, combat.impactTime - step)
  combat.explosionTime = Math.max(0, combat.explosionTime - step)
  combat.cooldown = Math.max(0, combat.cooldown - 1)
  for (const enemy of combat.enemies) enemy.hitFlash = Math.max(0, enemy.hitFlash - step)
  if (combat.arena === practice && combat.opponent.health === 0 && !combat.hitFlash) combat.opponent.health = maxHealth

  combat.damageFlash = Math.max(0, combat.damageFlash - step)
  combat.interrupted = false
  if (combat.clash && ++combat.clash.age * step >= impactDuration) combat.clash = undefined
  updateSlam(combat, player, aim?.yaw ?? 0)
  advanceBolts(combat, player)
  if (!combat.playerHealth) return false
  updateDefenses(combat, player)
  updateRupture(combat, player, aim)
  if (!combat.playerHealth) return false
  updateFireball(combat, player, aim)

  if (!combat.buffered) return false
  combat.buffered--
  if (combat.cooldown || !aim) return false
  combat.buffered = 0
  combat.cooldown = Math.round(bolt.cooldown / step)
  fire(combat, player.position, aim, 'bolt')
  return true
}

export function queueBolt(combat: Combat) {
  if (combat.cooldown > bufferTicks || combat.buffered) return false
  combat.buffered = bufferTicks
  return true
}
