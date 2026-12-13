import { box, gauntlet, hunt, opponentBounds, practice, type Box, type Vector } from './arena'
import { firstHit } from './collision'
import { settings, step, type Player } from './movement'
import { disableTicks, maxHealth, opponents, updateOpponents, type Enemy } from './opponents'

export { dummy, maxHealth, windupTicks } from './opponents'
export const roundTicks = Math.round(30 / step)
export const bolt = { speed: 28, damage: 18, cooldown: 0.45 }
export const rupture = { radius: 3, damage: 24, height: 3.5, delay: Math.round(1 / step), cooldown: Math.round(5 / step) }
export const fireball = { speed: 16, damage: 36, splash: 24, radius: 2.5, windup: Math.round(0.3 / step), cooldown: Math.round(3 / step) }
export const slam = { radius: 3.5, damage: 24, push: 5, duration: Math.round(0.3 / step), cooldown: Math.round(3 / step) }
export const impactDuration = 0.32
export const damageFlashDuration = 0.35
export const staffTip = { x: 0.51, y: 1.82, z: -0.18 }
export type Mode = 'Passive' | 'Attacking' | 'Mobile'
const bufferTicks = Math.round(0.1 / step)

type Aim = { eye: Vector; direction: Vector; yaw: number }
export type Projectile = { position: Vector; velocity: Vector; age: number; kind: 'bolt' | 'enemy' | 'fireball' | 'hostileFire' }
export type GroundTarget = { point: Vector; surface: Box }

type Mark = { target: GroundTarget; age: number }
type Wave = { point: Vector; age: number }

export function createCombat(mode: Mode = 'Attacking', arena = practice) {
  const enemies = opponents(arena)
  return {
    mode,
    arena,
    enemies,
    opponent: enemies[0],
    ticksLeft: roundTicks,
    result: '' as '' | 'Survived' | 'Captured' | 'Time expired' | 'Defeated',
    hazard: undefined as Mark | undefined,
    counter: undefined as Wave | undefined,
    playerHealth: maxHealth,
    damageFlash: 0,
    hits: 0,
    hitFlash: 0,
    cooldown: 0,
    buffered: 0,
    pendingRupture: undefined as { target: GroundTarget; ticks: number } | undefined,
    mark: undefined as Mark | undefined,
    ruptureCooldown: 0,
    fireballBuffer: 0,
    fireballIn: 0,
    fireballCooldown: 0,
    explosion: undefined as Vector | undefined,
    explosionTime: 0,
    pendingSlam: undefined as { ticks: number; yaw: number; armed: boolean } | undefined,
    slamCooldown: 0,
    shockwave: undefined as Wave | undefined,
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

export function canCast(player: Player) {
  return player.grounded || player.path.length > 0 || player.hover > 0
}

export function targetRupture(eye: Vector, direction: Vector, arena = practice): GroundTarget | undefined {
  if (direction.y >= 0) return
  const ray = { x: direction.x * 80, y: direction.y * 80, z: direction.z * 80 }
  const hit = firstHit(eye, ray, arena.solids)
  if (hit?.axis !== 'y' || hit.surface !== hit.box.max.y) return
  const point = { x: eye.x + ray.x * hit.time, y: hit.surface, z: eye.z + ray.z * hit.time }
  return { point, surface: hit.box }
}

export function queueRupture(combat: Combat, target?: GroundTarget) {
  if (target) combat.pendingRupture = { target, ticks: bufferTicks }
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

function updateRupture(combat: Combat, player: Player) {
  combat.ruptureCooldown = Math.max(0, combat.ruptureCooldown - 1)
  const { mark, pendingRupture } = combat
  if (mark) {
    mark.age++
    if (mark.age === rupture.delay) {
      const { point } = mark.target
      for (const enemy of combat.enemies) {
        if (enemy.disabled || !withinWave(point, enemy, rupture.radius)) continue
        hitOpponent(combat, enemy, rupture.damage)
        if (combat.arena !== gauntlet) launchUp(enemy)
      }
      if (!player.invulnerable && withinWave(point, player, rupture.radius)) {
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
  combat.pendingSlam = { ticks: bufferTicks, yaw, armed: false }
}

function updateSlam(combat: Combat, player: Player) {
  combat.slamCooldown = Math.max(0, combat.slamCooldown - 1)
  if (combat.shockwave && ++combat.shockwave.age >= slam.duration) combat.shockwave = undefined
  const { pendingSlam } = combat
  if (!pendingSlam) return
  if (!combat.slamCooldown && canCast(player)) pendingSlam.armed = true
  if (!pendingSlam.armed) {
    if (--pendingSlam.ticks === 0) combat.pendingSlam = undefined
    return
  }
  if (!player.grounded) return

  combat.pendingSlam = undefined
  combat.slamCooldown = slam.cooldown
  combat.shockwave = { point: { ...player.position }, age: 0 }
  for (const enemy of combat.enemies) {
    if (enemy.disabled || !withinWave(player.position, enemy, slam.radius)) continue
    hitOpponent(combat, enemy, slam.damage)
    if (combat.arena !== gauntlet) pushAway(enemy, player.position, pendingSlam.yaw)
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

function inside(point: Vector, bounds: Box) {
  return point.x >= bounds.min.x && point.x <= bounds.max.x &&
    point.y >= bounds.min.y && point.y <= bounds.max.y &&
    point.z >= bounds.min.z && point.z <= bounds.max.z
}

function advanceBolts(combat: Combat, player: Player) {
  if (!combat.bolts.length) return
  const { x, y, z } = player.position
  const wizard = box(x, y, z, 0.9, 1.8, 0.9)
  const enemies = activeEnemies(combat)
  const bodies = enemies.map(enemy => opponentBounds(enemy.position))
  const { solids } = combat.arena
  for (let i = combat.bolts.length - 1; i >= 0; i--) {
    const shot = combat.bolts[i]
    shot.age += step
    const { position, velocity, kind } = shot
    const hostile = kind === 'enemy' || kind === 'hostileFire'
    const targets = hostile ? [wizard] : bodies
    const delta = { x: velocity.x * step, y: velocity.y * step, z: velocity.z * step }
    const overlap = targets.find(target => inside(position, target))
    const hit = overlap ? { box: overlap, time: 0 } : firstHit(position, delta, [...solids, ...targets])
    const time = hit?.time ?? 1
    position.x += delta.x * time
    position.y += delta.y * time
    position.z += delta.z * time
    if (!hit && shot.age < 5) continue
    combat.bolts.splice(i, 1)
    if (!hit) continue
    if ('axis' in hit) position[hit.axis] = hit.surface
    if (kind === 'hostileFire') {
      if (!player.invulnerable && (hit.box === wizard || inBlast(position, player.position, solids))) hurtPlayer(combat, 25)
    } else if (hit.box === wizard) {
      if (player.invulnerable) continue
      hurtPlayer(combat, 15)
    }
    const enemy = enemies[bodies.indexOf(hit.box)]
    if (!enemy?.disabled) impact(combat, position, kind, enemy)
  }
}

export function updateCombat(combat: Combat, player: Player, aim?: Aim) {
  if (combat.result) return false
  const fired = advanceCombat(combat, player, aim)
  if (combat.arena !== practice) combat.ticksLeft--
  if (!combat.playerHealth) combat.result = 'Defeated'
  else if (combat.arena === hunt && combat.opponent.health === 0) combat.result = 'Captured'
  else if (combat.ticksLeft === 0) combat.result = combat.arena === gauntlet ? 'Survived' : 'Time expired'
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
  advanceBolts(combat, player)
  if (!combat.playerHealth) return false
  updateDefenses(combat, player)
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
