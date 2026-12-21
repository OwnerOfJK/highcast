import { courtyard, duel, gauntlet, hunt, perch, type Arena, type Vector } from './arena'
import { firstHit } from './collision'
import type { Combat } from './combat'
import { advanceDash, createPlayer, landingPath, movePushed, step, withBarriers, type Player } from './movement'
import { createMark, kits, slam, type Mage } from './spells'

export const dummy = { x: 5.2, y: 0, z: -6.5 }
const courtDummy = { x: 0, y: 0, z: 0 }
const courtPatrol = [
  perch(courtyard.platforms[4]), perch(courtyard.platforms[6]), courtDummy,
  perch(courtyard.platforms[5]), perch(courtyard.platforms[7]), courtDummy,
]
export const maxHealth = 100
export const windupTicks = Math.round(0.6 / step)
export const escapeCueTicks = Math.round(0.55 / step)
export const counterTicks = Math.round(0.45 / step)
export const disableTicks = Math.round(4 / step)
const patrol = [
  { x: 1, y: 4, z: 2 },
  { x: 9, y: 6, z: 1 },
  { x: 9, y: 10, z: -11 },
  { x: 8, y: 6, z: 3 },
  dummy,
]
const exits = [
  ...hunt.platforms.map(perch),
  { x: 0, y: 0, z: -14 }, { x: 0, y: 0, z: 14 },
  { x: 14, y: 0, z: 0 }, { x: -14, y: 0, z: 0 }, { x: 0, y: 0, z: 0 },
]

type Role = 'Dummy' | 'Arcane' | 'Earth' | 'Runner' | Mage

function wizard(arena: Arena, role: Role, spawn: Vector, firstCast: number) {
  return {
    ...createPlayer(spawn, arena),
    spawn,
    role,
    health: maxHealth,
    hitFlash: 0,
    disabled: 0,
    attackIn: Math.round(firstCast / step),
    lockedAim: undefined as Vector | undefined,
    shotsFired: 0,
    waypoint: 0,
    escape: undefined as Vector[] | undefined,
    recent: [] as Vector[],
    counterIn: 0,
    counterCooldown: 0,
  }
}

export type Enemy = ReturnType<typeof wizard>

export function opponents(arena: Arena, rival: Mage) {
  if (arena === gauntlet) return [
    wizard(arena, 'Arcane', { x: 0, y: 0, z: -8 }, 1.6),
    wizard(arena, 'Pyromancer', { x: -14, y: 5, z: -5 }, 2.4),
    wizard(arena, 'Earth', { x: 14, y: 9, z: -4 }, 3.2),
  ]
  if (arena === hunt) return [wizard(arena, 'Runner', exits[0], 1.8)]
  if (arena === duel) return [wizard(arena, rival, { x: 0, y: 0, z: -12 }, 1.1)]
  return [wizard(arena, 'Dummy', arena === courtyard ? courtDummy : dummy, 2)]
}

function markGround(combat: Combat, position: Vector) {
  const origin = { ...position, y: position.y + 0.01 }
  const hit = firstHit(origin, { x: 0, y: -30, z: 0 }, combat.arena.solids)
  if (!hit) return
  const point = { ...position, y: hit.surface }
  combat.hazard = createMark({ point, surface: hit.box })
}

function nextShot(caster: Enemy) {
  const seconds = caster.role === 'Pyromancer' ? 3.2 : caster.role === 'Arcane' ? 1.6 : 2
  return Math.round(seconds / step)
}

export function interruptCast(enemy: Enemy, duelist?: Combat['duelist']) {
  let interrupted = false
  if (enemy.lockedAim) {
    enemy.lockedAim = undefined
    if (duelist) duelist.castingFireball = false
    enemy.attackIn = duelist ? Math.round(kits[duelist.mage].attack.cooldown / step) : nextShot(enemy)
    interrupted = true
  }
  if (enemy.counterIn || duelist?.armed) {
    enemy.counterIn = 0
    enemy.counterCooldown = slam.cooldown
    if (duelist) {
      duelist.armed = false
      duelist.rush = undefined
    }
    interrupted = true
  }
  return interrupted
}

function shoot(combat: Combat, caster: Enemy, player: Player) {
  const fire = caster.role === 'Pyromancer'
  caster.attackIn--
  if (caster.attackIn === windupTicks) {
    const aim = { ...player.position, y: player.position.y + (fire ? 0.2 : 0.95) }
    if (fire && player.grounded) {
      const distance = Math.hypot(aim.x - caster.position.x, aim.z - caster.position.z)
      const lead = Math.min(1.6, distance / 17 + 0.6)
      aim.x += player.velocity.x * lead
      aim.z += player.velocity.z * lead
    }
    caster.lockedAim = aim
  }
  if (caster.attackIn > 0) return
  const aim = caster.lockedAim
  if (!aim) throw new Error('Missing attack telegraph')
  const origin = { ...caster.position, y: caster.position.y + 1.4 }
  const x = aim.x - origin.x
  const y = aim.y - origin.y
  const z = aim.z - origin.z
  const scale = 17 / Math.max(0.001, Math.hypot(x, y, z))
  combat.bolts.push({
    kind: fire ? 'hostileFire' : 'enemy', age: 0, position: origin,
    velocity: { x: x * scale, y: y * scale, z: z * scale },
  })
  caster.attackIn = nextShot(caster)
  caster.lockedAim = undefined
  caster.shotsFired++
  if (caster.role !== 'Dummy' || combat.mode !== 'Mobile' || !caster.grounded || caster.pushRemaining || caster.shotsFired % 2) return
  const route = caster.arena === courtyard ? courtPatrol : patrol
  for (let i = 0; i < route.length; i++) {
    const path = landingPath(caster.position, route[caster.waypoint], Infinity, withBarriers(caster, caster.arena.enemyObstacles))
    caster.waypoint = (caster.waypoint + 1) % route.length
    if (path) {
      caster.path = path
      return
    }
  }
}

function escapePath(runner: Enemy, player: Player) {
  const from = runner.position
  let best: Vector[] | undefined
  let bestScore = -Infinity
  for (const point of exits) {
    const travel = Math.hypot(point.x - from.x, point.y - from.y, point.z - from.z)
    if (travel < 9 || travel > 27) continue
    const path = landingPath(from, point, 30, hunt.enemyObstacles)
    if (!path) continue
    const separation = Math.hypot(point.x - player.position.x, point.z - player.position.z)
    const heightChange = Math.abs(point.y - from.y)
    const repeat = runner.recent.includes(point) ? 25 : 0
    const score = Math.min(separation, 23) + heightChange * 0.65 - Math.abs(18 - travel) * 0.35 - repeat
    if (score > bestScore) {
      best = path
      bestScore = score
    }
  }
  return best
}

function evade(combat: Combat, runner: Enemy, player: Player) {
  runner.counterCooldown = Math.max(0, runner.counterCooldown - 1)
  if (!runner.grounded || runner.pushRemaining) {
    runner.escape = undefined
    runner.counterIn = 0
    runner.attackIn = Math.max(runner.attackIn, escapeCueTicks + 1)
    return
  }
  const { x, y, z } = runner.position
  const distance = Math.hypot(x - player.position.x, y - player.position.y, z - player.position.z)
  if (runner.counterIn) {
    runner.counterIn--
    if (!runner.counterIn) {
      combat.counter = { point: { ...runner.position }, age: 0 }
      runner.counterCooldown = Math.round(3 / step)
    }
    return
  }
  if (!runner.escape && distance < 3.5 && !runner.counterCooldown) {
    runner.counterIn = counterTicks
    return
  }
  runner.attackIn--
  if (runner.attackIn === escapeCueTicks) runner.escape = escapePath(runner, player)
  if (runner.attackIn > 0) return
  if (runner.escape) {
    markGround(combat, runner.position)
    runner.path = runner.escape
    runner.recent.push(runner.escape.at(-1)!)
    if (runner.recent.length > 4) runner.recent.shift()
    runner.escape = undefined
  }
  runner.attackIn = Math.round(1.75 / step)
}

export function updateOpponents(combat: Combat, player: Player) {
  for (const enemy of combat.enemies) {
    if (enemy.disabled) {
      if (--enemy.disabled === 0) enemy.health = maxHealth
      continue
    }
    if (!enemy.health && enemy.role === 'Runner') continue
    if (enemy.path.length) advanceDash(enemy, enemy.role === 'Runner' ? 24 : 14)
    else if (!enemy.grounded || enemy.pushRemaining) movePushed(enemy, combat.arena.enemyObstacles)
    if (enemy.role === 'Runner') evade(combat, enemy, player)
    else if (enemy.role === 'Earth') {
      if (--enemy.attackIn === 0) {
        markGround(combat, player.position)
        enemy.attackIn = Math.round(3.2 / step)
      }
    } else if (enemy.role !== 'Dummy' || combat.mode !== 'Passive') shoot(combat, enemy, player)
  }
}
