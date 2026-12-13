import { box, duel, gauntlet, hunt, opponentBounds, practice, type Box, type Vector } from './arena'
import { firstHit } from './collision'
import { createPlayer, settings, step, type Player } from './movement'
import { advanceProjectiles, type Projectile } from './projectiles'
import { disableTicks, interruptCast, maxHealth, opponents, updateOpponents, type Enemy } from './opponents'
import { createDuelist, updateDuelist } from './duel'
import { bolt, fireball, rupture, slam, targetRupture, type GroundTarget } from './spells'

export { dummy, maxHealth, windupTicks } from './opponents'
export { bolt, fireball, rupture, slam, targetRupture, type GroundTarget } from './spells'
export const impactDuration = 0.32
export const damageFlashDuration = 0.35
export const staffTip = { x: 0.51, y: 1.82, z: -0.18 }
export type Mode = 'Passive' | 'Attacking' | 'Mobile'
const bufferTicks = Math.round(0.1 / step)

type Aim = { eye: Vector; direction: Vector; yaw: number }
export type { Projectile } from './projectiles'

type Mark = { target: GroundTarget; age: number }
type Wave = { point: Vector; age: number }
type ClashKind = 'Clash' | 'Blocked' | 'Rival blocked' | 'Fireball incoming'

export function createCombat(mode: Mode = 'Attacking', arena = practice) {
  const enemies = opponents(arena)
  return {
    mode,
    arena,
    enemies,
    opponent: enemies[0],
    duelist: arena === duel ? createDuelist() : undefined,
    result: '' as '' | 'Captured' | 'Defeated' | 'Victory' | 'Draw',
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
    clash: undefined as { point: Vector; kind: ClashKind; age: number } | undefined,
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
  if (enemy.invulnerable) return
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

export function aimRupture(combat: Combat, { eye, direction }: Aim) {
  return targetRupture(eye, direction, combat.arena, activeEnemies(combat).map(enemy => enemy.position))
}

export function queueRupture(combat: Combat, target?: GroundTarget) {
  if (!target || combat.ruptureCooldown > bufferTicks || combat.pendingRupture) return false
  combat.pendingRupture = combat.ruptureCooldown ? 'buffered' : target
  return true
}

function withinWave(center: Vector, actor: Player, radius: number) {
  if (actor.invulnerable) return false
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
      if (withinWave(point, player, rupture.radius)) {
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
    if (interruptCast(enemy, combat.duelist)) combat.interrupted = true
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

function ageDefenses(combat: Combat) {
  const { counter, hazard } = combat
  if (counter && ++counter.age >= slam.duration) combat.counter = undefined
  if (hazard && (++hazard.age - rupture.delay) * step >= 0.4) combat.hazard = undefined
}

function applyEnemySpells(combat: Combat, player: Player) {
  const { counter, hazard, duelist, opponent } = combat
  if (counter?.age === 0 && withinWave(counter.point, player, slam.radius)) {
    hurtPlayer(combat, duelist ? slam.damage : 14)
    pushAway(player, counter.point, 0)
  }
  if (hazard?.age !== rupture.delay) return
  if (withinWave(hazard.target.point, player, rupture.radius)) {
    hurtPlayer(combat, duelist ? rupture.damage : 20)
    launchUp(player)
  }
  if (duelist && withinWave(hazard.target.point, opponent, rupture.radius)) {
    opponent.health = Math.max(0, opponent.health - rupture.damage)
    opponent.hitFlash = 0.18
    launchUp(opponent)
  }
}

function slamGuard(wave?: Wave) {
  if (!wave || wave.age >= slam.blockTicks) return
  return { center: { ...wave.point, y: wave.point.y + 0.9 }, radius: slam.radius }
}

function advanceBolts(combat: Combat, player: Player) {
  if (!combat.bolts.length) return
  const { x, y, z } = player.position
  const wizard = combat.duelist ? opponentBounds(player.position) : box(x, y, z, 0.9, 1.8, 0.9)
  const enemies = activeEnemies(combat)
  const bodies = enemies.map(enemy => opponentBounds(enemy.position))
  const { solids } = combat.arena
  const guard = slamGuard(combat.shockwave)
  const rivalGuard = combat.duelist && slamGuard(combat.counter)
  for (const contact of advanceProjectiles(combat.bolts, solids, wizard, bodies, guard, rivalGuard)) {
    const { point, shot } = contact
    if (contact.kind !== 'Impact') {
      let kind: ClashKind = contact.kind
      if (contact.kind === 'Clash' && contact.other.kind === 'hostileFire' && combat.bolts.includes(contact.other)) kind = 'Fireball incoming'
      if (contact.kind === 'Blocked' && (shot.kind === 'bolt' || shot.kind === 'fireball')) kind = 'Rival blocked'
      combat.clash = { point, kind, age: 0 }
      continue
    }
    if (shot.kind === 'hostileFire') {
      if (!player.invulnerable && (contact.surface === wizard || inBlast(point, player.position, solids))) hurtPlayer(combat, 25)
    } else if (contact.surface === wizard) {
      if (player.invulnerable) continue
      hurtPlayer(combat, combat.duelist ? bolt.damage : 15)
    }
    const enemy = enemies[bodies.indexOf(contact.surface)]
    if (!enemy?.disabled && !enemy?.invulnerable) impact(combat, point, shot.kind, enemy)
  }
}

export function updateCombat(combat: Combat, player: Player, aim?: Aim) {
  if (combat.result) return false
  const fired = advanceCombat(combat, player, aim)
  if (combat.duelist && !combat.opponent.health) combat.result = combat.playerHealth ? 'Victory' : 'Draw'
  else if (!combat.playerHealth) combat.result = 'Defeated'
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
  ageDefenses(combat)
  updateSlam(combat, player, aim?.yaw ?? 0)
  if (combat.duelist && combat.opponent.health) updateDuelist(combat, player, combat.duelist)
  advanceBolts(combat, player)
  if (!combat.playerHealth && !combat.duelist) return false
  if (!combat.duelist) updateOpponents(combat, player)
  applyEnemySpells(combat, player)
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
