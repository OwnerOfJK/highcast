import { aimDistance, box, courtyard, duel, opponentBounds, type Arena, type Vector } from './arena'
import { consumeWall, refract, shatter, updateWalls, type ManifestWall } from './architect'
import { firstHit, inside } from './collision'
import { advanceDash, along, cancelMotion, createPlayer, difference, followApproach, markTicks, movePushed, scaled, settings, step, type Player } from './movement'
import { recordRangedHit } from './duel'
import { createBot, updateOpponent } from './opponents'
import { advanceProjectiles, type Projectile } from './projectiles'
import { dive } from './propulsion'
import { chest, kits, launchScatter, refraction, scatter, scatterTarget, slam, type Aim, type Scatter, type Wizard } from './spells'

export const maxHealth = 100
const reversalDamage = 10
export const impactDuration = 0.32
export const damageFlashDuration = 0.35
export const staffTip = { x: 0.51, y: 1.82, z: -0.18 }
export type Mode = 'Passive' | 'Attacking' | 'Mobile'
const bufferTicks = Math.round(0.1 / step)

function createFighter<R extends Wizard | 'Dummy'>(arena: Arena, start: Vector, role: R, hostile: boolean) {
  return {
    ...createPlayer(start, arena, role === 'Dummy'),
    role, hostile, health: maxHealth, hitFlash: 0,
    reversal: 0, exposed: 0, reversed: false,
    cooldown: 0, primaryAge: Infinity, buffered: 0,
    slamCooldown: 0, pendingSlam: false,
    shockwave: undefined as { point: Vector; age: number; hit: boolean } | undefined,
    shattered: undefined as { wall: ManifestWall; age: number } | undefined,
  }
}

export type Fighter = ReturnType<typeof createFighter>

export function createCombat(mode: Mode = 'Attacking', arena = courtyard, mage: Wizard = 'Architect', rival: Wizard = 'Battlemage', start: Vector = arena.start) {
  const spawn = { x: 0, y: 0, z: arena === duel ? -12 : 0 }
  return {
    mode, arena,
    player: createFighter(arena, start, mage, false),
    opponent: createFighter(arena, spawn, arena === duel ? rival : 'Dummy', true),
    bot: createBot(arena === duel, start),
    walls: [] as ManifestWall[],
    bolts: [] as Projectile[],
    scatters: [] as Scatter[],
    result: '' as '' | 'Victory' | 'Defeated' | 'Draw',
    hits: 0,
    recentHits: [] as { spell: string; damage: number; age: number }[],
    impact: { x: 0, y: 0, z: 0 },
    impactTime: 0,
    clash: undefined as { point: Vector; kind: 'Blocked' | 'Rival blocked' | 'Clash' | 'Reversed' | 'Rival reversed'; age: number } | undefined,
    interrupted: false,
  }
}

export type Combat = ReturnType<typeof createCombat>

export function refillPracticeSpells({ player, arena }: Combat) {
  if (arena !== courtyard) return
  player.cooldown = 0
  player.slamCooldown = 0
  player.charges = 2
  player.recharge = 0
}

export function reverse(actor: Fighter) {
  if (actor.reversal || actor.exposed || actor.pendingSlam || actor.buffered) return false
  actor.reversal = Math.round(0.15 / step)
  return true
}

function catchSpell(actor: Fighter) {
  if (!actor.reversal) return false
  actor.reversal = 0
  actor.reversed = true
  return true
}

export function queuePrimary(actor: Fighter) {
  if (actor.exposed || actor.reversal || actor.buffered || actor.cooldown > bufferTicks) return false
  actor.buffered = bufferTicks
  return true
}

export function queueSlam(actor: Fighter) {
  if (actor.exposed || actor.reversal || actor.role !== 'Battlemage' || actor.pendingSlam || actor.slamCooldown > bufferTicks) return false
  actor.pendingSlam = true
  return true
}

function damage(combat: Combat, target: Fighter, amount: number, spell: string) {
  const attacker = target.hostile ? combat.player : combat.opponent
  if (attacker.role === 'Battlemage' && target.health) attacker.mark = markTicks
  target.health = Math.max(0, target.health - amount)
  target.hitFlash = target.hostile ? 0.18 : damageFlashDuration
  if (target.hostile) {
    combat.recentHits.unshift({ spell, damage: amount, age: 0 })
    combat.hits++
    if (combat.arena === duel && spell === kits[combat.player.role].primary) recordRangedHit(combat.bot)
  }
}

function pushInDirection(source: Fighter, target: Fighter, x: number, z: number, push: number) {
  const speed = 2 * push / ((slam.duration + 1) * step)
  if (target.path.length) target.velocity.y = 0
  cancelMotion(target)
  target.velocity.x = speed * x
  target.velocity.z = speed * z
  target.pushRemaining = slam.duration
  if (source.role !== 'Battlemage') return
  const landing = { ...target, position: { ...target.position }, velocity: { ...target.velocity } }
  while (landing.pushRemaining) movePushed(landing)
  source.pursuit = landing.grounded && landing.position.y === target.position.y ? landing.position : undefined
}

function pushAway(source: Fighter, target: Fighter, center: Vector, yaw: number, push: number) {
  const { x, z } = difference(center, target.position)
  const distance = Math.hypot(x, z)
  pushInDirection(source, target, distance ? x / distance : -Math.sin(yaw), distance ? z / distance : -Math.cos(yaw), push)
}

export function withinWave(center: Vector, actor: Player, radius: number) {
  if (actor.invulnerable) return false
  const { x, y, z } = difference(center, actor.position)
  if (Math.abs(y) > 0.5 || Math.hypot(x, z) > radius + 1e-8) return false
  const solids = actor.shatter ? actor.solids.filter(box => box !== actor.shatter) : actor.solids
  return !firstHit({ ...center, y: center.y + 0.1 }, { x, y: 0, z }, solids)
}

export function canCounterShatter({ player, opponent }: Combat) {
  if (player.role !== 'Battlemage' || !player.grounded || player.slamCooldown || !opponent.shatter) return false
  const incoming = {
    ...opponent, position: { ...opponent.position }, velocity: { ...opponent.velocity }, path: [...opponent.path],
  }
  for (let i = 0; i < slam.blockTicks && incoming.path.length; i++) {
    advanceDash(incoming, settings.burst)
    if (!incoming.shatter) return false
    if (withinWave(player.position, incoming, slam.radius)) return true
  }
  return false
}

function releaseSlam(caster: Fighter) {
  if (!caster.pendingSlam || caster.slamCooldown) return
  if (caster.path.length && !caster.diving) dive(caster)
  if (!caster.grounded) return
  caster.pendingSlam = false
  caster.slamCooldown = slam.cooldown
  caster.shockwave = { point: { ...caster.position }, age: 0, hit: false }
}

function updateSlam(combat: Combat, caster: Fighter, target: Fighter, yaw: number) {
  releaseSlam(caster)
  const wave = caster.shockwave
  if (!wave || wave.hit || wave.age >= slam.blockTicks) return
  if (wave.age > 0 && !target.shatter) return
  if (!withinWave(wave.point, target, slam.radius)) return
  wave.hit = true
  if (catchSpell(target)) {
    damage(combat, caster, reversalDamage, 'Arcane Reversal')
    pushAway(target, caster, target.position, yaw + Math.PI, slam.push)
    return
  }
  const windup = target.hostile && (combat.bot.cue || combat.bot.slamOnArrival)
  if (target.shatter || windup) {
    combat.interrupted = true
    if (target.shatter) consumeWall(combat, target.shatter)
    if (target.hostile) {
      combat.bot.cue = undefined
      combat.bot.slamOnArrival = false
      combat.bot.wait = Math.round((target.role === 'Dummy' ? 1.4 : 0.7) / step)
    }
  }
  damage(combat, target, slam.damage, kits.Battlemage.signature)
  pushAway(caster, target, wave.point, yaw, slam.push)
}

function resolveShatter(combat: Combat, caster: Fighter, target: Fighter) {
  if (caster.shattered?.age !== 0 || target.invulnerable) return
  const { wall } = caster.shattered
  const origin = chest(wall.point)
  const delta = difference(origin, chest(target.position))
  if (Math.hypot(delta.x, delta.y, delta.z) > shatter.radius || firstHit(origin, delta, caster.solids)) return
  if (catchSpell(target)) {
    damage(combat, caster, reversalDamage, 'Arcane Reversal')
    pushAway(target, caster, target.position, wall.yaw + Math.PI, shatter.push)
    return
  }
  damage(combat, target, shatter.damage, kits.Architect.mobility)
  pushAway(caster, target, wall.point, wall.yaw, shatter.push)
}

function impact(combat: Combat, point: Vector) {
  combat.impact = point
  combat.impactTime = impactDuration
}

function returnAim(defender: Fighter, attacker: Fighter): Aim {
  const eye = chest(defender.position)
  const delta = difference(eye, chest(attacker.position))
  const length = Math.hypot(delta.x, delta.y, delta.z)
  const direction = length ? scaled(delta, 1 / length) : { x: 0, y: 0, z: -1 }
  return { eye, direction, yaw: Math.atan2(-direction.x, -direction.z) }
}

function advanceScatter(combat: Combat, cast: Scatter) {
  const caster = cast.hostile ? combat.opponent : combat.player
  const target = cast.hostile ? combat.player : combat.opponent
  const previous = cast.distance
  cast.distance = Math.min(scatter.range, previous + scatter.speed * step)
  cast.crescents = cast.crescents.filter(({ direction, limit }) => {
    const from = along(cast.origin, direction, previous)
    const point = along(cast.origin, direction, Math.min(limit, cast.distance))
    if (combat.walls.some(wall => inside(from, wall)) || firstHit(from, difference(from, point), combat.walls)) {
      impact(combat, point)
      return false
    }
    if (cast.distance < limit || limit === scatter.range) return true
    impact(combat, point)
    return false
  })
  const hit = scatterTarget(cast, target)
  if (!hit || Math.abs(cast.distance - hit.depth) > 0.5) {
    return cast.crescents.length > 0 && cast.distance < scatter.range
  }
  if (catchSpell(target)) {
    const reflected = launchScatter(target, returnAim(target, caster), caster, target.hostile)
    reflected.crescents.length = 1
    reflected.blocked = cast.blocked
    Object.assign(cast, reflected)
    return true
  }
  damage(combat, target, scatter.damage, kits.Battlemage.primary)
  const { x, z } = hit.crescent.push
  pushInDirection(caster, target, x, z, scatter.push)
  impact(combat, chest(target.position))
  return false
}

function returnBolt(combat: Combat, defender: Fighter, point: Vector, speed: number, kind: Projectile['kind'], aim?: Aim) {
  const attacker = defender.hostile ? combat.player : combat.opponent
  const ray = defender.hostile || !aim ? returnAim(defender, attacker) : aim
  const travel = scaled(ray.direction, aimDistance)
  const hit = firstHit(ray.eye, travel, [...defender.solids, opponentBounds(attacker.position)])
  const delta = difference(point, along(ray.eye, travel, hit?.time ?? 1))
  const length = Math.hypot(delta.x, delta.y, delta.z)
  combat.bolts.push({
    kind, position: point, hostile: defender.hostile, age: 0,
    velocity: scaled(length ? delta : ray.direction, speed / (length || 1)),
  })
}

function fireRefraction(combat: Combat, caster: Fighter, target: Fighter, { eye, direction, yaw }: Aim, defenderAim?: Aim) {
  const body = opponentBounds(target.position)
  const surfaces = [...caster.solids, body]
  const ray = scaled(direction, aimDistance)
  const aimHit = firstHit(eye, ray, surfaces)
  const shoulder = { ...caster.position, y: caster.position.y + 1.45 }
  const offset = {
    x: staffTip.x * Math.cos(yaw) + staffTip.z * Math.sin(yaw),
    y: staffTip.y - 1.45,
    z: staffTip.z * Math.cos(yaw) - staffTip.x * Math.sin(yaw),
  }
  const blocked = firstHit(shoulder, offset, surfaces)
  const origin = along(shoulder, offset, blocked?.time ?? 1)
  const point = along(eye, ray, aimHit?.time ?? 1)
  const delta = difference(origin, point)
  const distance = Math.hypot(delta.x, delta.y, delta.z)
  if (blocked || distance < 0.001) {
    const surface = (blocked ?? aimHit)?.box
    const wall = combat.walls.find(wall => wall === surface && wall.hostile === caster.hostile)
    if (wall) combat.bolts.push(...refract(wall, scaled(direction, refraction.speed), origin))
    if (surface === body && !target.invulnerable) {
      if (catchSpell(target)) returnBolt(combat, target, origin, refraction.speed, 'refraction', defenderAim)
      else damage(combat, target, refraction.damage, kits.Architect.primary)
    }
    impact(combat, origin)
    return
  }
  combat.bolts.push({
    kind: 'refraction', age: 0, hostile: caster.hostile,
    position: origin, velocity: scaled(delta, refraction.speed / distance),
  })
}

function castPrimary(combat: Combat, caster: Fighter, target: Fighter, aim?: Aim, defenderAim?: Aim) {
  if (!caster.buffered || caster.role === 'Dummy') return
  caster.buffered--
  if (caster.cooldown || !aim) return
  caster.buffered = 0
  caster.primaryAge = 0
  caster.cooldown = Math.round(kits[caster.role].attack.cooldown / step)
  if (caster.role === 'Architect') fireRefraction(combat, caster, target, aim, defenderAim)
  else combat.scatters.push(launchScatter(caster, aim, target, caster.hostile))
}

function slamGuard({ shockwave }: Fighter) {
  if (!shockwave || shockwave.age >= slam.blockTicks) return
  return { center: { ...shockwave.point, y: shockwave.point.y + 0.9 }, radius: slam.radius }
}

function advanceBolts(combat: Combat, aim?: Aim) {
  if (!combat.bolts.length) return
  const { player, opponent } = combat
  const { x, y, z } = player.position
  const wizard = combat.arena === duel ? opponentBounds(player.position) : box(x, y, z, 0.9, 1.8, 0.9)
  const rival = opponentBounds(opponent.position)
  const contacts = advanceProjectiles(combat, wizard, rival, slamGuard(player), slamGuard(opponent))
  for (const contact of contacts) {
    const { point, shot } = contact
    if (contact.kind !== 'Impact') {
      const kind = contact.kind === 'Blocked' && !shot.hostile ? 'Rival blocked' : contact.kind
      combat.clash = { point, kind, age: 0 }
      continue
    }
    if (shot.kind === 'refraction' && !shot.pair) {
      const wall = combat.walls.find(wall => wall === contact.surface && wall.hostile === shot.hostile)
      if (wall) combat.bolts.push(...refract(wall, shot.velocity, point))
    }
    const target = shot.hostile ? player : opponent
    if (contact.surface === (shot.hostile ? wizard : rival)) {
      if (target.invulnerable || shot.pair?.hit) continue
      if (shot.pair) shot.pair.hit = true
      if (catchSpell(target)) {
        const { x, y, z } = shot.velocity
        returnBolt(combat, target, point, Math.hypot(x, y, z), shot.kind, aim)
        continue
      }
      if (shot.kind === 'dummy') damage(combat, target, 15, 'Bolt')
      else damage(combat, target, refraction.damage, kits.Architect.primary)
    }
    impact(combat, point)
  }
}

function tick(actor: Fighter) {
  if (actor.mark) actor.mark--
  actor.cooldown = Math.max(0, actor.cooldown - 1)
  actor.slamCooldown = Math.max(0, actor.slamCooldown - 1)
  actor.primaryAge++
  actor.hitFlash = Math.max(0, actor.hitFlash - step)
  if (actor.shockwave && ++actor.shockwave.age >= slam.duration) actor.shockwave = undefined
}

export function updateCombat(combat: Combat, aim?: Aim) {
  if (combat.result) return
  const { player, opponent } = combat
  player.reversed = opponent.reversed = false
  tick(player)
  tick(opponent)
  if (opponent.role === 'Dummy' && !opponent.health && !opponent.hitFlash) opponent.health = maxHealth
  for (const hit of combat.recentHits) hit.age++
  while (combat.recentHits.length && combat.recentHits.at(-1)!.age * step >= 0.55) combat.recentHits.pop()
  combat.impactTime = Math.max(0, combat.impactTime - step)
  combat.interrupted = false
  if (combat.clash && ++combat.clash.age * step >= impactDuration) combat.clash = undefined

  const action = updateOpponent(combat)
  if (action?.reverse) reverse(opponent)
  if (action?.primary) queuePrimary(opponent)
  if (action?.slam) queueSlam(opponent)
  updateSlam(combat, player, opponent, aim?.yaw ?? 0)
  updateSlam(combat, opponent, player, action?.yaw ?? 0)
  updateWalls(combat)
  resolveShatter(combat, player, opponent)
  resolveShatter(combat, opponent, player)
  advanceBolts(combat, aim)
  if (combat.scatters.length) combat.scatters = combat.scatters.filter(cast => advanceScatter(combat, cast))
  followApproach(player, opponent)
  followApproach(opponent, player)
  castPrimary(combat, player, opponent, aim)
  castPrimary(combat, opponent, player, action?.primary, aim)
  for (const actor of [player, opponent]) {
    if (actor.reversed) {
      combat.clash = { point: chest(actor.position), kind: actor.hostile ? 'Rival reversed' : 'Reversed', age: 0 }
    }
    if (actor.exposed) actor.exposed--
    if (actor.reversal && --actor.reversal === 0) actor.exposed = Math.round(0.5 / step)
  }
  if (combat.arena === duel && !opponent.health) combat.result = player.health ? 'Victory' : 'Draw'
  else if (!player.health) combat.result = 'Defeated'
}
