import { expect, it } from 'vitest'
import { arenas, duel, hunt, type Vector } from './arena'
import { bolt, createCombat, maxHealth, queueRupture, queueSlam, rupture, slam, targetRupture, updateCombat } from './combat'
import { createPlayer, rechargeTicks, settings, simulate, step } from './movement'

const idle = { x: 0, y: 0, z: 0 }
const right = { x: 1, y: 0, z: 0 }
const down = { x: 0, y: -1, z: 0 }
const ticks = (seconds: number) => Math.round(seconds / step)

function match() {
  const combat = createCombat('Attacking', duel)
  const player = createPlayer(duel.start, duel)
  const rival = combat.opponent
  function advance(count: number, walk = idle, roll?: Vector) {
    for (let i = 0; i < count && !combat.result; i++) {
      simulate(player, walk, undefined, i === 0 ? roll : undefined)
      updateCombat(combat, player)
    }
  }
  function incoming(point: Vector, age = 0) {
    combat.bolts.push({
      kind: 'bolt', age, position: { ...point, y: point.y + 1 },
      velocity: { x: 0, y: 0, z: -bolt.speed },
    })
  }
  return { combat, player, rival, advance, incoming }
}

it('opens a fresh one-on-one duel in the observatory with two charges each', () => {
  const { combat, player, rival } = match()
  expect(arenas[3]).toBe(duel)
  expect(duel.solids).toBe(hunt.solids)
  expect(combat.enemies).toHaveLength(1)
  expect(rival.role).toBe('Battlemage')
  expect(combat.playerHealth).toBe(maxHealth)
  expect(rival.health).toBe(maxHealth)
  expect([player.charges, rival.charges]).toEqual([2, 2])
  expect(createCombat('Attacking', hunt).opponent.role).toBe('Runner')
})

it('telegraphs a Bolt and commits its aim so a late sidestep works', () => {
  const { combat, rival, advance } = match()
  for (let i = 0; i < ticks(2) && !rival.lockedAim; i++) advance(1)
  expect(rival.lockedAim).toBeDefined()
  expect(rival.attackIn * step).toBeGreaterThanOrEqual(0.2)
  const aim = { ...rival.lockedAim! }
  advance(rival.attackIn - 1, right)
  expect(rival.lockedAim).toEqual(aim)
  advance(1, right)
  const shot = combat.bolts[0]
  expect(shot.kind).toBe('enemy')
  expect(Math.hypot(shot.velocity.x, shot.velocity.y, shot.velocity.z)).toBeCloseTo(bolt.speed)
  advance(ticks(0.9), right)
  expect(combat.playerHealth).toBe(maxHealth)
})

it('gives point-blank fire a chance to land before the rival can react', () => {
  const { rival, advance, incoming } = match()
  incoming({ ...rival.position, z: rival.position.z + 2 })
  advance(ticks(0.1))
  expect(rival.health).toBe(maxHealth - bolt.damage)
  expect(rival.counterCooldown).toBe(0)
})

it('spends a real Slam to block an approaching Bolt after a reaction delay', () => {
  const { combat, rival, advance, incoming } = match()
  incoming({ ...rival.position, z: rival.position.z + 15 })
  advance(ticks(0.15))
  expect(combat.counter).toBeUndefined()
  for (let i = 0; i < ticks(0.5) && !combat.counter; i++) advance(1)
  expect(combat.counter?.age).toBe(0)
  expect(rival.counterCooldown).toBe(slam.cooldown)
  advance(slam.blockTicks)
  expect(combat.clash?.kind).toBe('Rival blocked')
  expect(combat.bolts).toHaveLength(0)
  expect(combat.hits).toBe(0)
  expect(rival.health).toBe(maxHealth)
})

it('can be defeated, freezes the round, and resets cleanly', () => {
  const { combat, rival, advance, incoming } = match()
  rival.health = bolt.damage
  incoming(rival.position)
  advance(1)
  expect(combat.result).toBe('Victory')
  const last = structuredClone(combat)
  updateCombat(combat, createPlayer(duel.start, duel))
  expect(combat).toEqual(last)
  expect(match().combat.result).toBe('')
})

it('resolves a lethal Bolt and a simultaneous eruption as a draw', () => {
  const { combat, player, rival, advance } = match()
  combat.playerHealth = bolt.damage
  rival.health = rupture.damage
  const target = targetRupture({ ...rival.position, y: 1 }, down, duel)!
  combat.mark = { target, age: rupture.delay - 1 }
  combat.bolts.push({
    kind: 'enemy', age: 0, position: { ...player.position, y: 1 },
    velocity: { x: 0, y: 0, z: bolt.speed },
  })
  advance(1)
  expect(combat.result).toBe('Draw')
})

it('can be launched by its own Rupture without granting the player a hit', () => {
  const { combat, rival, advance } = match()
  const target = targetRupture({ ...rival.position, y: 1 }, down, duel)!
  combat.hazard = { target, age: rupture.delay - 1 }
  advance(1)
  expect(rival.health).toBe(maxHealth - rupture.damage)
  expect(rival.velocity.y).toBeGreaterThan(0)
  expect(combat.hits).toBe(0)
})

it('times an offensive burst to hit an idle player as they land after Rupture', () => {
  const { combat, player, rival, advance } = match()
  let marks = 0
  let rushed = false
  let slammed = false
  for (let i = 0; i < ticks(18) && !combat.result; i++) {
    advance(1)
    if (combat.hazard?.age === 0) marks++
    if (rival.path.length && combat.duelist?.armed) {
      expect(Math.hypot(rival.velocity.x, rival.velocity.y, rival.velocity.z)).toBeCloseTo(settings.burst)
      expect(rival.charges).toBeLessThan(2)
      rushed = true
    }
    if (combat.counter?.age === 0 && rushed && player.pushRemaining) slammed = true
  }
  expect(marks).toBeGreaterThan(0)
  expect(slammed).toBe(true)
  expect(combat.result).toBe('Defeated')
})

it('commits to a rush destination and misses when the player dodges', () => {
  const { combat, player, rival, advance } = match()
  for (let i = 0; i < ticks(6) && !combat.duelist?.armed; i++) advance(1)
  const destination = rival.path.at(-1)
  expect(destination).toBeDefined()
  const charges = rival.charges
  for (let i = 0; i < ticks(1) && !player.grounded; i++) advance(1)
  advance(1, right, right)
  expect(player.invulnerable).toBe(true)
  for (let i = 0; i < ticks(1) && !combat.counter; i++) advance(1, right)
  expect(combat.counter?.point).toEqual(destination)
  expect(player.pushRemaining).toBe(0)
  expect(rival.charges).toBe(charges)
  expect(rival.recharge).toBeLessThan(rechargeTicks)
})

it('lets a well-timed Slam stop the rival during the final metres of a rush', () => {
  const { combat, player, rival, advance } = match()
  for (let i = 0; i < ticks(6); i++) {
    advance(1)
    if (combat.duelist?.armed && player.grounded && rival.position.z > player.position.z - 3.2) break
  }
  expect(rival.path.length).toBeGreaterThan(0)
  queueSlam(combat)
  advance(1)
  expect(combat.interrupted).toBe(true)
  expect(rival.path).toHaveLength(0)
  expect(combat.duelist?.armed).toBe(false)
  advance(slam.duration)
  expect(combat.counter).toBeUndefined()
  expect(rival.health).toBe(maxHealth - slam.damage)
})

it('leads a moving player with a fixed mark that can be dodged by stopping', () => {
  const { combat, player, advance } = match()
  advance(ticks(1.1))
  for (let i = 0; i < ticks(0.5) && !combat.hazard; i++) advance(1, right)
  const x = combat.hazard!.target.point.x
  expect(x - player.position.x).toBeGreaterThan(rupture.radius)
  advance(rupture.delay)
  expect(combat.hazard?.target.point.x).toBe(x)
  expect(player.grounded).toBe(true)
})

it('loses sight behind cover and spends one charge to find a firing angle', () => {
  const { combat, player, rival, advance } = match()
  rival.position = { x: 11, y: 0, z: 5 }
  player.position = { x: 11, y: 0, z: 15 }
  combat.duelist!.lastSeen = { x: 11, y: 0, z: 14 }
  advance(ticks(2))
  expect(combat.duelist?.lastSeen.z).toBe(14)
  expect(combat.hazard).toBeUndefined()
  expect(rival.shotsFired).toBe(0)
  expect(rival.lockedAim).toBeUndefined()
  advance(ticks(1.5))
  expect(rival.charges).toBe(1)
  expect(rival.shotsFired).toBeGreaterThan(0)
})

it('recognizes a mark after a delay and escapes instead of ignoring its damage', () => {
  const { combat, rival, advance } = match()
  const start = { ...rival.position }
  queueRupture(combat, targetRupture({ ...start, y: start.y + 1 }, down, duel))
  advance(ticks(0.15))
  expect(rival.position).toEqual(start)
  expect(rival.charges).toBe(2)
  advance(rupture.delay)
  expect(rival.position).not.toEqual(start)
  expect(rival.health).toBe(maxHealth)
  expect(rival.charges < 2 || rival.rollCooldown > 0).toBe(true)
})

it('rolls out of Rupture when out of bursts and recharges normally', () => {
  const { combat, rival, advance, incoming } = match()
  rival.charges = 0
  queueRupture(combat, targetRupture({ ...rival.position, y: 1 }, down, duel))
  for (let i = 0; i < ticks(0.5) && !rival.rollRemaining; i++) advance(1)
  expect(rival.invulnerable).toBe(true)
  incoming(rival.position)
  advance(rupture.delay)
  expect(rival.health).toBe(maxHealth)
  expect(rival.charges).toBe(0)
  advance(rechargeTicks - rival.recharge)
  expect(rival.charges).toBe(1)
})

it('can interrupt a close Slam before it lands', () => {
  const { combat, player, rival, advance } = match()
  rival.position = { ...player.position, z: player.position.z - 2.5 }
  for (let i = 0; i < ticks(2) && !rival.counterIn; i++) advance(1)
  expect(rival.counterIn).toBeGreaterThan(0)
  queueSlam(combat)
  advance(1)
  expect(combat.interrupted).toBe(true)
  advance(slam.duration)
  expect(combat.counter).toBeUndefined()
  expect(rival.health).toBe(maxHealth - slam.damage)
})
