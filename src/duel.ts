import { duel, type Vector } from './arena'
import { firstHit } from './collision'
import type { Combat } from './combat'
import { settings, simulate, step, targetBurst, vault, type Mobility, type Player } from './movement'
import { activateRune, canRepel, distanceToLine, runePlan, runeSpells, visibleRune, type RunePlan } from './runes'
import { hostile } from './projectiles'
import { counterTicks, type Enemy } from './opponents'
import { bolt, canDetonate, createMark, crush, ember, fireball, kits, placeCrush, rupture, slam, targetRupture, type Mage } from './spells'

const ticks = (seconds: number) => Math.round(seconds / step)
export const boltCueTicks = ticks(0.25)
const reaction = 0.22
const moveInterval = ticks(2.6)
const idle = { x: 0, y: 0, z: 0 }
const perches = [
  ...duel.platforms.map(({ min, max }) => ({ x: (min.x + max.x) / 2, y: max.y, z: (min.z + max.z) / 2 })),
  ...duel.anchors.map(anchor => ({ ...anchor, y: anchor.y + 0.8 })),
]

export function createDuelist(mage: Mage) {
  return {
    mage,
    walk: idle,
    lastSeen: { ...duel.start } as Vector,
    sight: 0,
    burstSeen: 0,
    strafeTicks: 0,
    strafeSpeed: 0,
    aimingAtMark: false,
    elapsed: 0,
    lastRangedHit: 0,
    flankAt: 0,
    moveIn: mage === 'Battlemage' ? ticks(1.6) : moveInterval,
    signatureIn: 0,
    runeIn: ticks(mage === 'Stormcaller' ? 2.35 : 0.9),
    castingFireball: false,
    rushes: 0,
    rush: undefined as Extract<Mobility, { kind: 'opponent' }> | undefined,
    armed: false,
  }
}

type Duelist = ReturnType<typeof createDuelist>

export function recordRangedHit(state: Duelist) {
  if (state.mage !== 'Battlemage' || state.flankAt) return
  if (state.lastRangedHit && state.elapsed - state.lastRangedHit <= ticks(1.5)) {
    state.flankAt = state.elapsed + ticks(reaction)
    state.lastRangedHit = 0
  } else state.lastRangedHit = state.elapsed
}

function offset(from: Vector, to: Vector) {
  return { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }
}

function unit({ x, y, z }: Vector) {
  const length = Math.hypot(x, y, z) || 1
  return { x: x / length, y: y / length, z: z / length }
}

function eye(point: Vector) {
  return { ...point, y: point.y + 1.45 }
}

function visible(from: Vector, to: Vector) {
  return !firstHit(eye(from), offset(from, to), duel.solids)
}

function reposition(enemy: Enemy, target: Vector, flank = false) {
  const origin = eye(enemy.position)
  const approach = offset(origin, target)
  const distance = Math.hypot(approach.x, approach.z)
  let best: Vector[] | undefined
  let bestScore = -Infinity
  for (const perch of perches) {
    const direction = unit(offset(origin, perch))
    const lock = targetBurst(enemy.position, origin, direction, [], duel)
    if (!lock) continue
    const end = lock.path.at(-1)!
    const travel = Math.hypot(end.x - enemy.position.x, end.z - enemy.position.z)
    const range = Math.hypot(end.x - target.x, end.z - target.z)
    if (flank) {
      const side = (end.x - origin.x) * approach.z - (end.z - origin.z) * approach.x
      if (Math.abs(side) < 5 * distance || range > Math.max(distance, 12)) continue
    }
    const occupiedGallery = target.y > 0 && end.y === target.y && range < 6
    if (travel < 5 || range < 5 && !occupiedGallery) continue
    const repeat = enemy.recent.some(point => Math.hypot(point.x - end.x, point.z - end.z) < 5)
    const score = (occupiedGallery ? 60 : 0) + (visible(end, target) ? 20 : 0)
      - Math.abs((flank ? 9 : 14) - range) - 0.25 * travel - (repeat ? 25 : 0)
    if (score > bestScore) {
      best = lock.path
      bestScore = score
    }
  }
  if (best) {
    enemy.recent.push(best.at(-1)!)
    if (enemy.recent.length > 6) enemy.recent.shift()
  }
  return best
}

function observeStrafe(enemy: Enemy, player: Player, state: Duelist) {
  const { x, z } = offset(enemy.position, player.position)
  const lateral = (x * player.velocity.z - z * player.velocity.x) / (Math.hypot(x, z) || 1)
  if (state.sight <= 0 || !player.grounded || Math.abs(lateral) < settings.speed * 0.7) {
    state.strafeTicks = 0
    state.strafeSpeed = 0
    return
  }
  if (state.strafeSpeed * lateral < 0) state.strafeTicks = 0
  state.strafeTicks++
  state.strafeSpeed += (lateral - state.strafeSpeed) / Math.min(state.strafeTicks, ticks(1))
}

function circling(state: Duelist) {
  return state.strafeTicks >= ticks(0.45)
}

function incomingRush(enemy: Enemy, player: Player, state: Duelist) {
  if (!enemy.grounded || state.burstSeen < ticks(reaction)) return
  const delta = offset(enemy.position, player.position)
  const forward = unit({ ...delta, y: 0 })
  const closing = -player.velocity.x * forward.x - player.velocity.z * forward.z
  if (closing < settings.burst * 0.75 || Math.abs(delta.y) > 3) return
  const landing = {
    x: enemy.position.x + forward.x * settings.arrivalDistance,
    y: enemy.position.y,
    z: enemy.position.z + forward.z * settings.arrivalDistance,
  }
  return { landing, time: (Math.hypot(delta.x, delta.z) - settings.arrivalDistance) / closing }
}

function predictPosition(enemy: Enemy, player: Player, state: Duelist, lead: number) {
  const { position, velocity } = player
  const incoming = incomingRush(enemy, player, state)
  if (incoming && incoming.time < lead) return incoming.landing
  if (!circling(state)) {
    return { x: position.x + velocity.x * lead, y: position.y, z: position.z + velocity.z * lead }
  }
  const dx = position.x - enemy.position.x
  const dz = position.z - enemy.position.z
  const angle = state.strafeSpeed * lead / Math.max(1, Math.hypot(dx, dz))
  return {
    x: enemy.position.x + dx * Math.cos(angle) - dz * Math.sin(angle),
    y: position.y,
    z: enemy.position.z + dx * Math.sin(angle) + dz * Math.cos(angle),
  }
}

function attackSpeed(state: Duelist) {
  if (state.mage === 'Battlemage') return Infinity
  if (state.mage === 'Stormcaller') return bolt.speed
  return state.castingFireball ? fireball.speed : ember.speed
}

function aimAttack(enemy: Enemy, player: Player, state: Duelist) {
  const { x, y, z } = offset(enemy.position, player.position)
  const travel = Math.hypot(x, y, z) / attackSpeed(state) + attackCue(state) * step
  const lead = circling(state) ? Math.min(1.3, travel) : Math.min(0.8, travel * 0.8)
  const predicted = predictPosition(enemy, player, state, lead)
  const error = 0.032 * Math.sin(enemy.shotsFired * 2.4 + 0.4)
  return {
    x: predicted.x - z * error,
    y: predicted.y + (y > 3 ? 1.75 : state.castingFireball ? 0.3 : 1.05),
    z: predicted.z + x * error,
  }
}

function detonationTarget(combat: Combat, player: Player, state: Duelist) {
  const origin = eye(combat.opponent.position)
  for (const mark of [combat.mark, combat.hazard]) {
    if (!mark || (mark === combat.mark && mark.age < ticks(reaction))) continue
    const { point, surface } = mark.target
    if (Math.abs(point.y - player.position.y) > 0.5) continue
    const towardCaster = offset(point, origin)
    const range = Math.hypot(towardCaster.x, towardCaster.z)
    if (range < rupture.radius + 1) continue
    const target = { x: point.x + towardCaster.x * 1.7 / range, y: point.y, z: point.z + towardCaster.z * 1.7 / range }
    if (target.x < surface.min.x || target.x > surface.max.x || target.z < surface.min.z || target.z > surface.max.z) continue
    const ray = offset(origin, target)
    const travel = Math.hypot(ray.x, ray.y, ray.z) / bolt.speed
    if (!canDetonate(mark, mark.age + boltCueTicks + ticks(travel))) continue
    const predicted = predictPosition(combat.opponent, player, state, travel + (boltCueTicks + rupture.fuse) * step)
    if (Math.hypot(point.x - predicted.x, point.z - predicted.z) > rupture.radius) continue
    const blocker = firstHit(origin, ray, duel.solids)
    if (blocker && blocker.time < 1 - 1e-6) continue
    return target
  }
}

export function attackCue(state: Duelist) {
  if (state.mage === 'Battlemage') return crush.delay
  return state.castingFireball ? fireball.windup : boltCueTicks
}

function attack(combat: Combat, player: Player, state: Duelist) {
  const enemy = combat.opponent
  if (enemy.attackIn > 0) enemy.attackIn--
  if (state.mage === 'Battlemage') {
    if (enemy.attackIn || state.sight < ticks(reaction)) return
    const { x, y, z } = offset(enemy.position, player.position)
    if (Math.hypot(x, y, z) > crush.reach) return
    combat.rivalCrush = placeCrush(enemy.position, aimAttack(enemy, player, state), duel)
  } else if (!enemy.lockedAim) {
    if (enemy.attackIn > boltCueTicks || state.sight < ticks(reaction)) return
    const { x, y, z } = offset(enemy.position, player.position)
    const range = Math.hypot(x, y, z)
    const ring = combat.hazard
    if (ring && ring.age < rupture.arm - boltCueTicks && range < 7) return
    state.castingFireball = state.mage === 'Pyromancer' && !state.signatureIn && range < 28
    if (state.castingFireball) state.signatureIn = fireball.cooldown
    const target = state.mage === 'Stormcaller' && detonationTarget(combat, player, state)
    state.aimingAtMark = !!target
    enemy.lockedAim = target || aimAttack(enemy, player, state)
    enemy.attackIn = attackCue(state)
    return
  } else {
    if (enemy.attackIn) return
    const position = eye(enemy.position)
    const direction = unit(offset(position, enemy.lockedAim))
    const kind = state.castingFireball ? 'hostileFire' : state.mage === 'Stormcaller' ? 'enemy' : 'hostileEmber'
    const speed = attackSpeed(state)
    const velocity = { x: direction.x * speed, y: direction.y * speed, z: direction.z * speed }
    combat.bolts.push({ kind, age: 0, position, velocity })
  }
  enemy.shotsFired++
  enemy.lockedAim = undefined
  enemy.attackIn = ticks(kits[state.mage].attack.cooldown)
  if (!circling(state)) enemy.attackIn += ticks(enemy.shotsFired % 3 ? 0.23 : 0.56)
  state.castingFireball = false
}

function predictMark(enemy: Enemy, player: Player, state: Duelist) {
  const origin = eye(enemy.position)
  const { position, velocity } = player
  const speed = Math.hypot(velocity.x, velocity.z)
  if (speed && player.grounded) {
    const lead = circling(state) ? 1.2 : Math.min(0.7, 5 / speed)
    const predicted = predictPosition(enemy, player, state, lead)
    const target = targetRupture(origin, unit(offset(origin, predicted)), duel, [position])
    if (target && Math.hypot(target.point.x - predicted.x, target.point.z - predicted.z) < 1) return target
  }
  return targetRupture(origin, unit(offset(enemy.position, position)), duel, [position])
}

function threatenedByBolt(combat: Combat) {
  const center = { ...combat.opponent.position, y: combat.opponent.position.y + 1 }
  return combat.bolts.some(shot => {
    if (hostile(shot) || shot.age < reaction) return false
    const { x, y, z } = offset(shot.position, center)
    const v = shot.velocity
    const speed = Math.hypot(v.x, v.y, v.z)
    if (!speed) return false
    const time = (x * v.x + y * v.y + z * v.z) / (speed * speed)
    if (time <= 0 || time > slam.radius / speed + 0.1) return false
    if (Math.hypot(x - v.x * time, y - v.y * time, z - v.z * time) > 1.2) return false
    return !firstHit(shot.position, { x, y, z }, duel.solids)
  })
}

function nearbyMark(mark: Combat['mark'], position: Vector) {
  if (!mark || mark.age * step < reaction || mark.age >= mark.eruptsAt) return
  const delta = offset(position, mark.target.point)
  if (Math.abs(delta.y) < 1 && Math.hypot(delta.x, delta.z) <= rupture.radius + 0.2) return mark.target.point
}

function chooseRune(enemy: Enemy, player: Player, mage: Mage) {
  const origin = eye(enemy.position)
  const target = player.position
  const forward = unit({ ...offset(enemy.position, target), y: 0 })
  let best: RunePlan | undefined
  let bestScore = -Infinity
  for (const anchor of duel.anchors) {
    if (!visibleRune(duel, origin, anchor)) continue
    const plan = runePlan(mage, enemy, anchor)
    const { x, z } = offset(target, anchor)
    const distance = Math.hypot(x, z)
    let score
    if (mage === 'Battlemage') {
      if (!canRepel(plan, player)) continue
      const behind = (x * forward.x + z * forward.z) / (distance || 1)
      if (behind < 0.3) continue
      score = behind * 10 - distance * 0.2
    } else if (mage === 'Pyromancer') {
      const halfway = { x: (origin.x + target.x) / 2, y: 0, z: (origin.z + target.z) / 2 }
      score = -Math.min(...plan.lines.map(line => distanceToLine(halfway, line)))
    } else {
      const radius = Math.hypot(anchor.x - origin.x, anchor.z - origin.z)
      if (radius < 2 || radius > 36) continue
      score = -distanceToLine(target, plan.lines[0]) - Math.abs(radius - 14) * 0.08
    }
    if (score > bestScore) {
      bestScore = score
      best = plan
    }
  }
  return best
}

function castRune(combat: Combat, player: Player, state: Duelist) {
  if (state.runeIn || state.sight < ticks(reaction)) return
  const plan = chooseRune(combat.opponent, player, state.mage)
  if (!plan) return
  combat.rivalRune = activateRune(plan)
  state.runeIn = runeSpells[state.mage].cooldown
}

function evade(combat: Combat, state: Duelist, away: Vector, sign: number, destination = state.lastSeen): Mobility | undefined {
  const enemy = combat.opponent
  if (!enemy.charges) return
  if (state.mage === 'Pyromancer') return { kind: 'backdraft', direction: away }
  if (state.mage === 'Stormcaller') {
    const origin = eye(enemy.position)
    let best: Vector | undefined
    let bestScore = -Infinity
    for (const anchor of duel.anchors) {
      const distance = Math.hypot(origin.x - anchor.x, origin.z - anchor.z)
      if (distance < 2 || distance > 36 || !visibleRune(duel, origin, anchor)) continue
      const reach = Math.hypot(anchor.x - destination.x, anchor.z - destination.z)
      const score = state.sight < 0 ? -reach : (anchor === combat.rivalRune?.anchor ? 30 : 0) - Math.abs(distance - 12)
      if (score > bestScore) {
        best = anchor
        bestScore = score
      }
    }
    if (best) return { kind: 'orbit', anchor: best, sign }
    return
  }
  const path = reposition(enemy, destination)
  if (path) return { kind: 'platform', path }
}

function chooseMove(combat: Combat, player: Player, state: Duelist): { launch?: Mobility; roll?: Vector } | undefined {
  const enemy = combat.opponent
  const { position } = enemy
  const delta = offset(position, state.lastSeen)
  const range = Math.hypot(delta.x, delta.z)
  const forward = unit({ ...delta, y: 0 })
  const away = { x: -forward.x, y: 0, z: -forward.z }
  const sign = Math.floor(state.elapsed / ticks(1.25)) % 2 ? 1 : -1
  const side = { x: forward.z * sign, y: 0, z: -forward.x * sign }
  const battlemage = state.mage === 'Battlemage'
  const focused = state.sight >= ticks(reaction)
  state.walk = idle

  const threat = nearbyMark(combat.mark, position) ?? nearbyMark(combat.hazard, position)
  if (threat) {
    const launch = evade(combat, state, away, sign)
    if (launch) return { launch }
    const escape = offset(threat, position)
    state.walk = Math.hypot(escape.x, escape.z) < 0.1 ? side : unit({ ...escape, y: 0 })
    return { roll: state.walk }
  }

  const incoming = incomingRush(enemy, player, state)
  if (incoming && !enemy.rollCooldown) {
    if (incoming.time > 0.22) return
    if (state.mage === 'Stormcaller' && !state.signatureIn) {
      const origin = eye(position)
      const target = targetRupture(origin, unit(offset(origin, incoming.landing)), duel)
      if (target) {
        combat.hazard = createMark(target)
        state.signatureIn = rupture.cooldown
      }
    }
    if (state.mage === 'Pyromancer' && enemy.charges) return { launch: evade(combat, state, away, sign) }
    return { roll: unit({ x: side.x - forward.x * 0.6, y: 0, z: side.z - forward.z * 0.6 }) }
  }

  if (enemy.grounded && threatenedByBolt(combat)) {
    if (battlemage && !enemy.counterCooldown) {
      state.armed = true
      return
    }
    if (!enemy.rollCooldown) return { roll: side }
  }

  if (state.flankAt && state.elapsed >= state.flankAt) {
    state.flankAt = 0
    if (focused && range > slam.radius) {
      const path = enemy.charges && reposition(enemy, player.position, true)
      if (path) return { launch: { kind: 'platform', path } }
      if (enemy.grounded && !enemy.rollCooldown) return { roll: side }
    }
  }

  if (focused && state.mage === 'Stormcaller' && !state.signatureIn && state.elapsed >= ticks(1.2) && range > 5) {
    const target = predictMark(enemy, player, state)
    if (target) {
      combat.hazard = createMark(target)
      state.signatureIn = rupture.cooldown
    }
  }

  const high = delta.y > 3
  if (battlemage && focused && high && !enemy.grounded && enemy.charges) {
    const burst = targetBurst(position, eye(position), unit(delta), player.position, duel)
    if (burst?.kind === 'opponent') return { launch: burst }
  }
  const close = range <= slam.radius && Math.abs(delta.y) <= 0.5
  if (battlemage && focused && enemy.grounded && (close || !state.moveIn)) {
    const origin = eye(position)
    const lock = targetBurst(position, origin, unit(delta), player.position, duel)
    const burst = !close && enemy.charges && lock?.kind === 'opponent' ? lock : undefined
    const landing = burst?.path.at(-1) ?? position
    const travel = Math.hypot(landing.x - position.x, landing.z - position.z) / settings.burst
    const predicted = predictPosition(enemy, player, state, counterTicks * step + travel)
    if (!enemy.counterCooldown && (close || burst) && Math.hypot(predicted.x - landing.x, predicted.z - landing.z) <= slam.radius) {
      state.rush = burst && { ...burst, opponent: { ...burst.opponent } }
      enemy.counterIn = counterTicks
      return
    }
    if (burst && range > crush.reach) return { launch: burst }
  }

  const seek = state.sight < -ticks(reaction)
  const pyro = state.mage === 'Pyromancer'
  const distanceMove = battlemage ? range > settings.opponentRange || high : range < 10 || !!combat.rivalRune && range < 25
  const searching = state.sight < -ticks(2)
  const angle = Math.floor(-state.sight / ticks(5)) * Math.PI / 2
  const waypoint = { x: Math.cos(angle) * 40, y: 0, z: Math.sin(angle) * 40 }
  const flank = unit({ ...offset(position, waypoint), y: 0 })
  if (!state.moveIn && enemy.velocity.y <= 0 && (seek || distanceMove)) {
    const retreat = searching ? flank : seek && !high ? side : away
    const launch = evade(combat, state, retreat, sign, searching ? waypoint : state.lastSeen)
    if (launch) return { launch }
  }
  if (searching) state.walk = flank
  else if (battlemage && focused && !close && range < crush.reach - 1 && enemy.counterCooldown) state.walk = side
  else if (pyro && high) state.walk = range < 26 ? away : range > 32 ? forward : side
  else if (state.sight <= 0 || focused && range > (battlemage ? 3 : 24)) state.walk = forward
  else if (!battlemage && range < 9) state.walk = away
  else if (state.elapsed % ticks(1.25) > ticks(0.82)) state.walk = side
}

export function updateDuelist(combat: Combat, player: Player, state: Duelist) {
  const enemy = combat.opponent
  state.elapsed++
  state.signatureIn = Math.max(0, state.signatureIn - 1)
  state.runeIn = Math.max(0, state.runeIn - 1)
  state.moveIn = Math.max(0, state.moveIn - 1)
  enemy.counterCooldown = Math.max(0, enemy.counterCooldown - 1)
  if (visible(enemy.position, player.position)) {
    state.sight = Math.max(state.sight, 0) + 1
    state.lastSeen = { ...player.position }
  } else {
    state.sight = Math.min(state.sight, 0) - 1
  }
  state.burstSeen = state.sight > 0 && player.path.length ? state.burstSeen + 1 : 0
  observeStrafe(enemy, player, state)

  if (state.elapsed % ticks(0.1) === 0) castRune(combat, player, state)
  let launch: Mobility | undefined
  let roll: Vector | undefined
  const ready = !enemy.path.length && !enemy.orbit && !enemy.backdraft && !enemy.rollRemaining && !enemy.pushRemaining && !state.armed
  if (enemy.counterIn) {
    if (!enemy.grounded || enemy.pushRemaining) enemy.counterIn = 0
    else if (--enemy.counterIn === 0) {
      launch = state.rush
      state.armed = true
    }
    if (!enemy.counterIn) state.rush = undefined
  } else if (ready && state.elapsed % ticks(0.1) === 0) {
    const action = chooseMove(combat, player, state)
    launch = action?.launch
    roll = action?.roll
  }
  if (launch?.kind === 'opponent') state.rushes++
  if (!launch && enemy.approach && enemy.charges && state.rushes % 2 === 0 && state.moveIn === moveInterval - ticks(0.25)) {
    launch = vault(enemy)
  }
  if (launch) state.moveIn = launch.kind === 'orbit' ? ticks(4.2) : moveInterval
  simulate(enemy, state.walk, launch, roll)
  if (state.armed && enemy.grounded) {
    state.armed = false
    combat.counter = { point: { ...enemy.position }, age: 0 }
    enemy.counterCooldown = slam.missCooldown
  }
  attack(combat, player, state)
}
