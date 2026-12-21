import { aimDistance, box, courtyard, duel, gauntlet, hunt, opponentBounds, practice, type Box, type Vector } from './arena'
import { firstHit } from './collision'
import { refract, shatter, updateWalls, type ManifestWall } from './architect'
import { along, cancelMotion, createPlayer, difference, scaled, settings, step, type Player } from './movement'
import { dive } from './propulsion'
import { advanceProjectiles, hostile, type Projectile } from './projectiles'
import { disableTicks, interruptCast, maxHealth, opponents, updateOpponents, type Enemy } from './opponents'
import { createDuelist, recordRangedHit, updateDuelist } from './duel'
import {
  bolt, canDetonate, chest, courtKit, courtSlam, createMark, crush, ember, fireball, forceWave, inCrush, kits,
  launchForceWave, playerKit, refraction, rupture, slam, targetCrush, targetRupture, waveTargetDepth,
  type Aim, type Crush, type ForceWave, type GroundTarget, type Mage, type Mark, type Wizard,
} from './spells'
import { activateRune, canRepel, conduit, followCaster, repulsion, runeSpells, touchesLine, wall, type RuneCast, type RunePlan } from './runes'

export { dummy, maxHealth, windupTicks } from './opponents'
export { bolt, fireball, rupture, slam, targetRupture, type GroundTarget } from './spells'
export const impactDuration = 0.32
export const damageFlashDuration = 0.35
export const staffTip = { x: 0.51, y: 1.82, z: -0.18 }
export type Mode = 'Passive' | 'Attacking' | 'Mobile'
const bufferTicks = Math.round(0.1 / step)

export type { Projectile } from './projectiles'

type Wave = { point: Vector; age: number }
type ClashKind = 'Clash' | 'Blocked' | 'Rival blocked' | 'Fireball incoming'

export function createCombat(mode: Mode = 'Attacking', arena = practice, mage: Wizard = 'Battlemage', rival: Mage = 'Pyromancer') {
  const enemies = opponents(arena, rival)
  return {
    mode,
    arena,
    mage,
    kit: playerKit(mage, arena === courtyard),
    walls: [] as ManifestWall[],
    shattered: undefined as { wall: ManifestWall; age: number } | undefined,
    slam: arena === courtyard ? courtSlam : slam,
    forceWaves: [] as ForceWave[],
    enemies,
    opponent: enemies[0],
    duelist: arena === duel ? createDuelist(rival) : undefined,
    rune: undefined as RuneCast | undefined,
    rivalRune: undefined as RuneCast | undefined,
    runeCooldown: 0,
    pendingRune: undefined as RunePlan | undefined,
    crush: undefined as Crush | undefined,
    rivalCrush: undefined as Crush | undefined,
    result: '' as '' | 'Captured' | 'Defeated' | 'Victory' | 'Draw',
    hazard: undefined as Mark | undefined,
    counter: undefined as Wave | undefined,
    playerHealth: maxHealth,
    damageFlash: 0,
    hits: 0,
    recentHits: [] as { spell: string; damage: number; age: number }[],
    hitFlash: 0,
    cooldown: 0,
    primaryAge: Infinity,
    fireballAge: Infinity,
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

export function refillPracticeSpells(combat: Combat, player: Player) {
  if (combat.opponent.role !== 'Dummy') return
  combat.cooldown = 0
  combat.slamCooldown = 0
  combat.runeCooldown = 0
  combat.ruptureCooldown = 0
  combat.fireballCooldown = combat.fireballIn
  player.charges = 2
  player.recharge = 0
}

export function activeEnemies(combat: Combat) {
  return combat.enemies.filter(enemy => !enemy.disabled)
}

function hitOpponent(combat: Combat, enemy: Enemy, damage: number, spell: string | undefined) {
  if (enemy.invulnerable) return
  enemy.health = Math.max(0, enemy.health - damage)
  if (combat.arena === gauntlet && !enemy.health) {
    Object.assign(enemy, createPlayer(enemy.spawn, combat.arena))
    enemy.disabled = disableTicks
    enemy.lockedAim = undefined
    enemy.attackIn = Math.max(enemy.attackIn, Math.round(1 / step))
  }
  enemy.hitFlash = 0.18
  if (!spell) return
  combat.recentHits.unshift({ spell, damage, age: 0 })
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
        if (enemy.disabled || enemy.invulnerable) continue
        if (enemy !== direct && !inBlast(point, enemy.position, combat.arena.solids)) continue
        hitOpponent(combat, enemy, enemy === direct ? fireball.damage : fireball.splash, kits.Pyromancer.signature)
        if (!enemy.disabled) pushAway(enemy, point, 0, fireball.push)
      }
    }
    return
  }
  combat.impact = point
  combat.impactTime = impactDuration
  if (direct) {
    const kit = kind === 'refraction' ? combat.kit : kind === 'ember' ? kits.Pyromancer : kits.Stormcaller
    hitOpponent(combat, direct, kit.attack.damage, kit.primary)
    if (combat.duelist) recordRangedHit(combat.duelist)
  }
}

function projectilePath(combat: Combat, position: Vector, { eye, direction, yaw }: Aim) {
  const enemies = activeEnemies(combat)
  const bodies = enemies.map(enemy => opponentBounds(enemy.position))
  const surfaces = [...combat.arena.solids, ...combat.walls, ...bodies]
  const ray = { x: direction.x * aimDistance, y: direction.y * aimDistance, z: direction.z * aimDistance }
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
  if (blocked) origin[blocked.axis] = blocked.surface
  const hit = blocked ?? aimHit
  const point = blocked ? origin : { x: eye.x + ray.x * time, y: eye.y + ray.y * time, z: eye.z + ray.z * time }
  if (hit) point[hit.axis] = hit.surface
  const delta = { x: point.x - origin.x, y: point.y - origin.y, z: point.z - origin.z }
  const distance = Math.hypot(delta.x, delta.y, delta.z)
  const direct = hit && enemies[bodies.indexOf(hit.box)]
  return { origin, delta, distance, direct, hit, point, surfaces }
}

function fire(combat: Combat, position: Vector, aim: Aim, kind: 'bolt' | 'fireball' | 'ember' | 'refraction') {
  const { origin, delta, distance, direct, hit } = projectilePath(combat, position, aim)
  if (distance < 0.001) {
    const wall = combat.walls.find(wall => wall === hit?.box)
    if (kind === 'refraction' && wall) combat.bolts.push(...refract(wall, scaled(aim.direction, refraction.speed), origin))
    impact(combat, origin, kind, direct)
    return
  }
  const spell = { fireball, ember, bolt, refraction }[kind]
  const velocity = scaled(delta, spell.speed / distance)
  combat.bolts.push({ kind, age: 0, position: origin, velocity })
}

export function aimRupture(combat: Combat, { eye, direction }: Aim) {
  return targetRupture(eye, direction, combat.arena, activeEnemies(combat).map(enemy => enemy.position))
}

export function canPlaceRupture(combat: Combat) {
  return combat.ruptureCooldown <= bufferTicks && !combat.pendingRupture
}

export function queueRupture(combat: Combat, target?: GroundTarget) {
  if (!target || !canPlaceRupture(combat)) return false
  combat.pendingRupture = combat.ruptureCooldown ? 'buffered' : target
  return true
}

export function withinWave(center: Vector, actor: Player, radius: number) {
  if (actor.invulnerable) return false
  const { position: target, arena: { solids } } = actor
  const x = target.x - center.x
  const z = target.z - center.z
  if (Math.abs(target.y - center.y) > 0.5 || Math.hypot(x, z) > radius + 1e-8) return false
  const origin = { ...center, y: center.y + 0.1 }
  return !firstHit(origin, { x, y: 0, z }, solids)
}

function launchUp(target: Player) {
  cancelMotion(target)
  target.grounded = false
  const speed = Math.sqrt(2 * settings.gravity * rupture.height) + settings.gravity * step / 2
  target.velocity = { x: 0, y: speed, z: 0 }
}

function armedMarkAt(combat: Combat, surface: Box, point: Vector) {
  if (point.y !== surface.max.y) return
  let closest: Mark | undefined
  let distance = Infinity
  for (const mark of [combat.mark, combat.hazard]) {
    if (!mark || mark.target.surface !== surface || !canDetonate(mark)) continue
    const x = mark.target.point.x - point.x
    const z = mark.target.point.z - point.z
    const range = Math.hypot(x, z)
    if (range > rupture.radius || range >= distance) continue
    if (firstHit({ ...point, y: point.y + 0.1 }, { x, y: 0, z }, combat.arena.solids)) continue
    closest = mark
    distance = range
  }
  return closest
}

export function aimDetonation(combat: Combat, position: Vector, aim: Aim) {
  if ((!combat.mark && !combat.hazard) || combat.cooldown > bufferTicks || combat.buffered) return
  const { hit, point, origin, delta, distance, surfaces } = projectilePath(combat, position, aim)
  if (hit?.axis !== 'y' || delta.y >= 0) return
  const mark = armedMarkAt(combat, hit.box, point)
  if (!mark) return
  const flight = Math.ceil(distance / (bolt.speed * step))
  if (!canDetonate(mark, mark.age + Math.max(1, combat.cooldown) + flight)) return
  const blocker = firstHit(origin, delta, surfaces)
  if (!blocker || blocker.box === hit.box) return mark
}

function erupt(combat: Combat, player: Player, mark?: Mark) {
  if (!mark || mark.age !== mark.eruptsAt) return
  const { point } = mark.target
  const creditPlayer = mark.triggeredBy ? mark.triggeredBy === 'player' : mark === combat.mark
  if (mark === combat.mark || combat.duelist || mark.triggeredBy) {
    for (const enemy of combat.enemies) {
      if (enemy.disabled || !withinWave(point, enemy, rupture.radius)) continue
      hitOpponent(combat, enemy, rupture.damage, creditPlayer ? kits.Stormcaller.signature : undefined)
      if (!enemy.disabled) launchUp(enemy)
    }
  }
  if (withinWave(point, player, rupture.radius)) {
    hurtPlayer(combat, mark === combat.hazard && !combat.duelist ? 20 : rupture.damage)
    launchUp(player)
  }
}

function updateRupture(combat: Combat, aim?: Aim) {
  combat.ruptureCooldown = Math.max(0, combat.ruptureCooldown - 1)
  const { pendingRupture } = combat
  if (!pendingRupture || combat.ruptureCooldown) return
  combat.pendingRupture = undefined
  const target = pendingRupture === 'buffered' ? aim && aimRupture(combat, aim) : pendingRupture
  if (!target) return
  combat.mark = createMark(target)
  combat.ruptureCooldown = rupture.cooldown
}

export function queueFireball(combat: Combat) {
  if (combat.fireballBuffer || combat.fireballCooldown > bufferTicks) return false
  combat.fireballBuffer = bufferTicks
  return true
}

function updateFireball(combat: Combat, player: Player, aim?: Aim) {
  combat.fireballCooldown = Math.max(0, combat.fireballCooldown - 1)
  if (combat.fireballIn > 0) {
    combat.fireballIn--
    if (!combat.fireballIn) {
      if (!aim) throw new Error('Fireball needs aim at release')
      fire(combat, player.position, aim, 'fireball')
      combat.fireballAge = 0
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
  if (!combat.pendingSlam || combat.slamCooldown) return
  if (combat.arena === courtyard && player.path.length && !player.diving) dive(player)
  if (!player.grounded) return

  combat.pendingSlam = false
  combat.slamCooldown = combat.slam.missCooldown
  combat.shockwave = { point: { ...player.position }, age: 0 }
  for (const enemy of combat.enemies) {
    if (enemy.disabled || !withinWave(player.position, enemy, slam.radius)) continue
    if (interruptCast(enemy, combat.duelist)) combat.interrupted = true
    combat.slamCooldown = combat.slam.cooldown
    hitOpponent(combat, enemy, combat.slam.damage, kits.Battlemage.signature)
    if (!enemy.disabled) pushAway(enemy, player.position, yaw)
  }
}

function pushAway(target: Player, center: Vector, yaw: number, push = slam.push) {
  const x = target.position.x - center.x
  const z = target.position.z - center.z
  const distance = Math.hypot(x, z)
  pushInDirection(target, distance ? x / distance : -Math.sin(yaw), distance ? z / distance : -Math.cos(yaw), push)
}

function pushInDirection(target: Player, x: number, z: number, push: number) {
  const speed = 2 * push / ((slam.duration + 1) * step)
  if (target.path.length || target.orbit) target.velocity.y = 0
  cancelMotion(target)
  target.velocity.x = speed * x
  target.velocity.z = speed * z
  target.pushRemaining = slam.duration
}

function advanceForceWaves(combat: Combat, player: Player) {
  const enemy = combat.opponent
  const caster = chest(player.position)
  combat.forceWaves = combat.forceWaves.filter(wave => {
    wave.distance = Math.min(wave.limit, wave.distance + forceWave.speed * step)
    const point = along(wave.origin, wave.direction, wave.distance)
    const { x, y, z } = difference(caster, point)
    wave.gap = Math.hypot(x, y, z)
    if (wave.gap > forceWave.maxGap + 1e-8) return false
    const depth = waveTargetDepth(wave, enemy)
    if (depth !== undefined && Math.abs(wave.distance - depth) <= 0.5) {
      hitOpponent(combat, enemy, forceWave.damage, courtKit.primary)
      pushInDirection(enemy, wave.heading.x, wave.heading.z, forceWave.push)
      combat.impact = chest(enemy.position)
    } else {
      if (wave.distance < wave.limit) return true
      combat.impact = point
    }
    combat.impactTime = impactDuration
    return false
  })
}

function updateShatter(combat: Combat, player: Player) {
  const wall = updateWalls(combat, player)
  if (!wall) return
  const origin = chest(wall.point)
  const enemy = combat.opponent
  const delta = difference(origin, chest(enemy.position))
  if (enemy.invulnerable || Math.hypot(delta.x, delta.y, delta.z) > shatter.radius) return
  if (firstHit(origin, delta, [...combat.arena.solids, ...combat.walls])) return
  hitOpponent(combat, enemy, shatter.damage, combat.kit.mobility)
  pushAway(enemy, wall.point, wall.yaw, shatter.push)
}

function ageSpells(combat: Combat) {
  const { counter, mark, hazard } = combat
  if (counter && ++counter.age >= slam.duration) combat.counter = undefined
  if (mark && (++mark.age - mark.eruptsAt) * step >= 0.4) combat.mark = undefined
  if (hazard && (++hazard.age - hazard.eruptsAt) * step >= 0.4) combat.hazard = undefined
  if (combat.crush && ++combat.crush.age >= crush.duration) combat.crush = undefined
  if (combat.rivalCrush && ++combat.rivalCrush.age >= crush.duration) combat.rivalCrush = undefined
  if (combat.rune && ++combat.rune.age >= runeSpells[combat.rune.mage].duration) combat.rune = undefined
  if (combat.rivalRune && ++combat.rivalRune.age >= runeSpells[combat.rivalRune.mage].duration) combat.rivalRune = undefined
}

function applyWaves(combat: Combat, player: Player) {
  const { counter, hazard, duelist, mark } = combat
  if (counter?.age === 0 && withinWave(counter.point, player, slam.radius)) {
    if (duelist) combat.opponent.counterCooldown = slam.cooldown
    if (duelist && combat.fireballIn) {
      combat.fireballIn = 0
      combat.interrupted = true
    }
    hurtPlayer(combat, duelist ? slam.damage : 14)
    pushAway(player, counter.point, 0)
  }
  erupt(combat, player, hazard)
  erupt(combat, player, mark)
}

export function queueRune(combat: Combat, plan?: RunePlan) {
  if (!combat.kit.tactical || !plan || plan.mage !== combat.mage || combat.runeCooldown > bufferTicks || combat.pendingRune) return false
  combat.pendingRune = plan
  return true
}

function applyRune(combat: Combat, field: RuneCast, caster: Player, player: Player) {
  followCaster(field, caster)
  const { age, mage, point, contacts } = field
  if (age < runeSpells[mage].windup) return
  if (mage === 'Pyromancer' && caster.backdraft && !caster.backdraft.boosted && touchesLine(field, caster.position, 0.68)) {
    caster.backdraft.boosted = true
    caster.velocity.y = 22
  }
  const targets: (Player | Enemy)[] = caster === player ? activeEnemies(combat) : [player]
  for (const target of targets) {
    const here = target.position
    if (mage === 'Battlemage') {
      if (age !== repulsion.windup || target.invulnerable || !canRepel(field, target)) continue
      pushAway(target, point, Math.atan2(point.x - caster.position.x, point.z - caster.position.z), repulsion.push)
      continue
    }
    if (!touchesLine(field, here, 0.68)) {
      if (mage !== 'Stormcaller' || !touchesLine(field, here, conduit.resetDistance)) contacts.delete(target)
      continue
    }
    if (contacts.has(target)) continue
    contacts.add(target)
    if (target.invulnerable) continue
    const damage = mage === 'Pyromancer' ? wall.damage : conduit.damage
    if ('role' in target) hitOpponent(combat, target, damage, kits[mage].tactical)
    else hurtPlayer(combat, damage)
  }
}

function updateRunes(combat: Combat, player: Player) {
  if (combat.runeCooldown) combat.runeCooldown--
  if (combat.pendingRune && !combat.runeCooldown) {
    combat.rune = activateRune(combat.pendingRune)
    combat.pendingRune = undefined
    combat.runeCooldown = runeSpells[combat.rune.mage].cooldown
  }
  if (combat.rune) applyRune(combat, combat.rune, player, player)
  if (combat.rivalRune) applyRune(combat, combat.rivalRune, combat.opponent, player)
}

function resolveCrushes(combat: Combat, player: Player) {
  if (combat.crush?.age === crush.delay) {
    for (const enemy of activeEnemies(combat)) {
      if (inCrush(combat.crush, enemy.position, combat.arena)) hitOpponent(combat, enemy, crush.damage, kits.Battlemage.primary)
    }
  }
  if (combat.rivalCrush?.age === crush.delay && !player.invulnerable && inCrush(combat.rivalCrush, player.position, combat.arena)) {
    hurtPlayer(combat, crush.damage)
  }
}

function splitEmbers(combat: Combat) {
  for (const shot of combat.bolts) {
    if (shot.fanHits || (shot.kind !== 'ember' && shot.kind !== 'hostileEmber')) continue
    const fire = hostile(shot) ? combat.rivalRune : combat.rune
    if (!fire || fire.mage !== 'Pyromancer' || fire.age < wall.windup || !touchesLine(fire, shot.position, 0.18)) continue
    shot.fanHits = new Set()
    const { x, y, z } = shot.velocity
    for (const angle of [-0.19, 0.19]) {
      const velocity = { x: x * Math.cos(angle) - z * Math.sin(angle), y, z: z * Math.cos(angle) + x * Math.sin(angle) }
      combat.bolts.push({ ...shot, position: { ...shot.position }, velocity })
    }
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
  const solids = combat.walls.length ? [...combat.arena.solids, ...combat.walls] : combat.arena.solids
  const guard = slamGuard(combat.shockwave)
  const rivalGuard = combat.duelist && slamGuard(combat.counter)
  for (const contact of advanceProjectiles(combat.bolts, solids, wizard, bodies, guard, rivalGuard)) {
    const { point, shot } = contact
    if (contact.kind !== 'Impact') {
      let kind: ClashKind = contact.kind
      if (contact.kind === 'Clash' && contact.other.kind === 'hostileFire' && combat.bolts.includes(contact.other)) kind = 'Fireball incoming'
      if (contact.kind === 'Blocked') {
        if (hostile(shot)) combat.slamCooldown = combat.slam.cooldown - combat.shockwave!.age
        else {
          combat.opponent.counterCooldown = slam.cooldown - combat.counter!.age
          kind = 'Rival blocked'
        }
      }
      combat.clash = { point, kind, age: 0 }
      continue
    }
    if (shot.kind === 'refraction' && !shot.fanHits) {
      const wall = combat.walls.find(wall => wall === contact.surface)
      if (wall) combat.bolts.push(...refract(wall, shot.velocity, point))
    }
    if ((shot.kind === 'bolt' || shot.kind === 'enemy') && shot.velocity.y < 0) {
      const mark = armedMarkAt(combat, contact.surface, point)
      if (mark) {
        mark.eruptsAt = mark.age + rupture.fuse
        mark.triggeredBy = shot.kind === 'bolt' ? 'player' : 'rival'
      }
    }
    const enemy = enemies[bodies.indexOf(contact.surface)]
    const target = contact.surface === wizard ? player : enemy
    if (target && shot.fanHits) {
      if (shot.fanHits.has(target.position)) continue
      shot.fanHits.add(target.position)
    }
    if (shot.kind === 'hostileFire') {
      const direct = contact.surface === wizard
      if (!player.invulnerable && (direct || inBlast(point, player.position, solids))) {
        hurtPlayer(combat, combat.duelist ? (direct ? fireball.damage : fireball.splash) : 25)
        if (combat.duelist) pushAway(player, point, 0, fireball.push)
      }
    } else if (contact.surface === wizard) {
      if (player.invulnerable) continue
      hurtPlayer(combat, shot.kind === 'hostileEmber' ? ember.damage : combat.duelist ? bolt.damage : 15)
    }
    if (!enemy?.disabled && !enemy?.invulnerable) impact(combat, point, shot.kind, enemy)
  }
  splitEmbers(combat)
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
  for (const hit of combat.recentHits) hit.age++
  while (combat.recentHits.length && combat.recentHits.at(-1)!.age * step >= 0.55) combat.recentHits.pop()
  combat.impactTime = Math.max(0, combat.impactTime - step)
  combat.explosionTime = Math.max(0, combat.explosionTime - step)
  combat.cooldown = Math.max(0, combat.cooldown - 1)
  combat.primaryAge++
  combat.fireballAge++
  for (const enemy of combat.enemies) enemy.hitFlash = Math.max(0, enemy.hitFlash - step)
  if (combat.opponent.role === 'Dummy' && combat.opponent.health === 0 && !combat.hitFlash) combat.opponent.health = maxHealth

  combat.damageFlash = Math.max(0, combat.damageFlash - step)
  combat.interrupted = false
  if (combat.clash && ++combat.clash.age * step >= impactDuration) combat.clash = undefined
  ageSpells(combat)
  if (combat.mage === 'Architect') updateShatter(combat, player)
  updateSlam(combat, player, aim?.yaw ?? 0)
  if (combat.duelist && combat.opponent.health) updateDuelist(combat, player, combat.duelist)
  updateRunes(combat, player)
  advanceBolts(combat, player)
  if (!combat.playerHealth && !combat.duelist) return false
  if (!combat.duelist) updateOpponents(combat, player)
  if (combat.forceWaves.length) advanceForceWaves(combat, player)
  resolveCrushes(combat, player)
  applyWaves(combat, player)
  updateRupture(combat, aim)
  if (!combat.playerHealth) return false
  updateFireball(combat, player, aim)

  if (!combat.buffered) return false
  combat.buffered--
  if (combat.cooldown || !aim) return false
  combat.buffered = 0
  combat.primaryAge = 0
  combat.cooldown = Math.round(combat.kit.attack.cooldown / step)
  if (combat.mage === 'Architect') fire(combat, player.position, aim, 'refraction')
  else if (combat.arena === courtyard) combat.forceWaves.push(launchForceWave(player, aim, combat.opponent))
  else if (combat.mage === 'Battlemage') combat.crush = targetCrush(player, aim, activeEnemies(combat))
  else fire(combat, player.position, aim, combat.mage === 'Pyromancer' ? 'ember' : 'bolt')
  return true
}

export function queuePrimary(combat: Combat) {
  if (combat.cooldown > bufferTicks || combat.buffered) return false
  combat.buffered = bufferTicks
  return true
}
