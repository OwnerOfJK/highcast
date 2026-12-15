import { expect, it } from 'vitest'
import { arenas, duel, hunt, type Vector } from './arena'
import { bolt, createCombat, maxHealth, queueRune, queueRupture, queueSlam, rupture, slam, targetRupture, updateCombat } from './combat'
import { repulsion, runePlan } from './runes'
import { crush, type Mage } from './spells'
import { createPlayer, rechargeTicks, settings, simulate, step, targetBurst } from './movement'

const idle = { x: 0, y: 0, z: 0 }
const right = { x: 1, y: 0, z: 0 }
const down = { x: 0, y: -1, z: 0 }
const ticks = (seconds: number) => Math.round(seconds / step)

function match(opponent: Mage = 'Battlemage', mage: Mage = 'Battlemage') {
  const combat = createCombat('Attacking', duel, mage, opponent)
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

function rush() {
  const game = match('Stormcaller')
  const { player, rival, combat } = game
  const eye = { ...player.position, y: 1.45 }
  const lock = targetBurst(player.position, eye, { ...idle, z: -1 }, rival.position, duel)!
  expect(lock.kind).toBe('opponent')
  simulate(player, idle, lock.path)
  updateCombat(combat, player)
  queueSlam(combat)
  return game
}

it('opens a fresh one-on-one duel in the larger hall with two charges each', () => {
  const { combat, player, rival } = match()
  expect(arenas[3]).toBe(duel)
  expect(duel.width).toBe(90)
  expect(hunt.width).toBe(50)
  expect(combat.enemies).toHaveLength(1)
  expect(rival.role).toBe('Battlemage')
  expect(combat.playerHealth).toBe(maxHealth)
  expect(rival.health).toBe(maxHealth)
  expect([player.charges, rival.charges]).toEqual([2, 2])
  expect(createCombat('Attacking', hunt).opponent.role).toBe('Runner')
})

it('keeps the inner 40 m clear and allows a visible gallery lock beyond 80 m', () => {
  for (const { min, max } of [...duel.platforms, ...duel.cover]) {
    const x = Math.max(0, min.x, -max.x)
    const z = Math.max(0, min.z, -max.z)
    expect(Math.hypot(x, z)).toBeGreaterThanOrEqual(20)
  }
  const player = createPlayer({ x: 4, y: 8, z: 43 }, duel)
  const eye = { ...player.position, y: 9.45 }
  const distance = Math.hypot(83, 1.45)
  const direction = { x: 0, y: -1.45 / distance, z: -83 / distance }
  const lock = targetBurst(player.position, eye, direction, [], duel)!
  expect(lock.kind).toBe('platform')
  expect(targetRupture(eye, direction, duel)?.point.z).toBeCloseTo(-40)
  simulate(player, idle, lock.path)
  for (let i = 0; i < ticks(4) && player.path.length; i++) simulate(player, idle)
  expect(player.position.z).toBeCloseTo(-40)
  expect(player.grounded).toBe(true)
})

it('reads an incoming rush, rolls away and uses a real Bolt on the predicted landing', () => {
  const { combat, player, rival, advance } = rush()
  const landing = player.path.at(-1)
  advance(ticks(0.5))
  expect(combat.hazard).toBeUndefined()
  expect(rival.rollCooldown).toBe(0)
  advance(ticks(0.4))
  expect(combat.hazard?.target.point).toEqual(landing)
  expect(rival.rollCooldown).toBeGreaterThan(0)
  expect(combat.shockwave?.point).toEqual(landing)
  expect(combat.hits).toBe(0)
  for (let i = 0; i < ticks(0.6) && !combat.hazard?.triggeredBy; i++) advance(1)
  expect(combat.hazard?.triggeredBy).toBe('rival')
  expect(rival.shotsFired).toBe(1)
  advance(rupture.fuse)
  expect(combat.playerHealth).toBe(maxHealth - rupture.damage)
  expect(player.velocity.y).toBeGreaterThan(0)
})

it('leaves time to roll through the rival’s detonation', () => {
  const { combat, player, advance } = rush()
  for (let i = 0; i < ticks(2) && !combat.hazard?.triggeredBy; i++) advance(1)
  expect(combat.hazard?.triggeredBy).toBe('rival')
  advance(rupture.fuse / 2)
  advance(rupture.fuse / 2, right, right)
  expect(player.invulnerable).toBe(true)
  expect(combat.playerHealth).toBe(maxHealth)
})

it('lets the rival turn the player’s own circle against them', () => {
  const { combat, player, advance } = match('Stormcaller', 'Stormcaller')
  advance(ticks(0.4))
  queueRupture(combat, targetRupture({ ...player.position, y: 1 }, down, duel))
  advance(ticks(1.6))
  expect(combat.mark?.triggeredBy).toBe('rival')
  expect(combat.mark!.eruptsAt).toBeLessThan(rupture.delay)
})

it('telegraphs a Bolt and commits its aim so a late sidestep works', () => {
  const { combat, rival, advance } = match('Stormcaller', 'Stormcaller')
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

it('punishes sustained strafing but misses and slows down after a reversal', () => {
  const steady = match('Stormcaller', 'Stormcaller')
  const dodge = match('Stormcaller', 'Stormcaller')
  const left = { ...idle, x: -1 }
  for (const game of [steady, dodge]) {
    game.advance(ticks(0.9), right)
    expect(game.rival.lockedAim).toBeDefined()
  }
  steady.advance(ticks(0.2), right)
  dodge.advance(ticks(0.2), left)
  expect(steady.rival.attackIn).toBe(ticks(bolt.cooldown))
  expect(dodge.rival.attackIn).toBeGreaterThan(steady.rival.attackIn)
  steady.advance(ticks(1.1), right)
  dodge.advance(ticks(1.1), left)
  expect(steady.combat.playerHealth).toBe(maxHealth - bolt.damage)
  expect(dodge.combat.playerHealth).toBe(maxHealth)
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
  advance(slam.blockTicks)
  expect(rival.counterCooldown).toBe(slam.cooldown - slam.blockTicks)
  expect(combat.clash?.kind).toBe('Rival blocked')
  expect(combat.bolts).toHaveLength(0)
  expect(combat.hits).toBe(0)
  expect(rival.health).toBe(maxHealth)
})

it('takes a side route after two quick direct hits, spending one real charge after a delay', () => {
  const { rival, advance, incoming } = match('Battlemage', 'Stormcaller')
  incoming(rival.position)
  advance(ticks(0.5))
  expect(rival.charges).toBe(2)
  incoming(rival.position)
  advance(ticks(0.2))
  expect(rival.charges).toBe(2)
  expect(rival.health).toBe(maxHealth - 2 * bolt.damage)
  advance(ticks(0.22))
  expect(rival.charges).toBe(1)
  expect(Math.abs(rival.path.at(-1)!.x)).toBeGreaterThanOrEqual(5)
})

it('commits the rival’s Crush to one spot and lets the player roll through the snap', () => {
  const { combat, player, rival, advance } = match()
  rival.position.z = player.position.z - 9
  rival.attackIn = ticks(0.4)
  advance(rival.attackIn)
  const focus = { ...combat.rivalCrush!.point }
  expect(combat.rivalCrush?.age).toBe(0)
  advance(crush.delay - 1)
  advance(1, right, right)
  expect(player.invulnerable).toBe(true)
  expect(combat.rivalCrush?.point).toEqual(focus)
  expect(combat.playerHealth).toBe(maxHealth)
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
  combat.mark = { target, age: rupture.delay - 1, eruptsAt: rupture.delay }
  combat.bolts.push({
    kind: 'enemy', age: 0, position: { ...player.position, y: 1 },
    velocity: { x: 0, y: 0, z: bolt.speed },
  })
  advance(1)
  expect(combat.result).toBe('Draw')
})

it('can be launched by its own Rupture without granting the player a hit', () => {
  const { combat, rival, advance } = match('Stormcaller')
  const target = targetRupture({ ...rival.position, y: 1 }, down, duel)!
  combat.hazard = { target, age: rupture.delay - 1, eruptsAt: rupture.delay }
  advance(1)
  expect(rival.health).toBe(maxHealth - rupture.damage)
  expect(rival.velocity.y).toBeGreaterThan(0)
  expect(combat.hits).toBe(0)
})

it('rushes and Slams an idle target after Repulsion without ranged attacks', () => {
  const { combat, player, rival, advance } = match()
  let marks = 0
  let rushed = false
  let slammed = false
  for (let i = 0; i < ticks(18) && !combat.result; i++) {
    advance(1)
    if (combat.rivalRune?.age === 0) marks++
    expect(combat.hazard).toBeUndefined()
    expect(combat.bolts).toHaveLength(0)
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
  expect(rival.counterCooldown).toBe(slam.missCooldown)
  expect(player.pushRemaining).toBe(0)
  expect(rival.charges).toBe(charges)
  expect(rival.recharge).toBeLessThan(rechargeTicks)
})

it('keeps the rival vault centred on the telegraphed approach after a sidestep', () => {
  const { player, rival, combat, advance } = match()
  for (let i = 0; i < ticks(6) && !combat.duelist?.rush; i++) advance(1)
  const lock = { ...player.position }
  expect(rival.counterIn).toBeGreaterThan(0)
  advance(rival.counterIn, right)
  expect(player.position.x).toBeGreaterThan(lock.x)
  expect(rival.approach).toEqual(lock)
})

it('lets Repulsion break an enemy orbit without dealing damage', () => {
  const { player, rival, combat, advance } = match('Stormcaller')
  const anchor = duel.anchors.find(point => !point.x && !point.z)!
  rival.position = { x: 8, y: 4, z: 0 }
  simulate(rival, idle, { kind: 'orbit', anchor, sign: 1 })
  expect(queueRune(combat, runePlan('Battlemage', player, anchor))).toBe(true)
  advance(repulsion.windup)
  expect(rival.orbit).toBeDefined()
  advance(1)
  expect(rival.orbit).toBeUndefined()
  expect(rival.pushRemaining).toBeGreaterThan(0)
  expect(rival.health).toBe(maxHealth)
  expect(rival.charges).toBe(1)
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
  const { combat, player, advance } = match('Stormcaller')
  advance(ticks(1.1))
  for (let i = 0; i < ticks(0.5) && !combat.hazard; i++) advance(1, right)
  const x = combat.hazard!.target.point.x
  expect(x - player.position.x).toBeGreaterThan(rupture.radius)
  advance(rupture.delay)
  expect(combat.hazard?.target.point.x).toBe(x)
  expect(player.grounded).toBe(true)
})

it('loses sight behind cover and spends one charge to find a firing angle', () => {
  const { combat, player, rival, advance } = match('Stormcaller')
  rival.position = { x: 19, y: 0, z: 10 }
  player.position = { x: 19, y: 0, z: 24 }
  combat.duelist!.lastSeen = { x: 19, y: 0, z: 23 }
  advance(ticks(2))
  expect(combat.duelist?.lastSeen.z).toBe(23)
  expect(combat.hazard).toBeUndefined()
  expect(rival.shotsFired).toBe(0)
  expect(rival.lockedAim).toBeUndefined()
  for (let i = 0; i < ticks(3) && !rival.shotsFired; i++) advance(1)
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

const roster: Mage[] = ['Battlemage', 'Pyromancer', 'Stormcaller']

for (const mage of roster) {
  it.each(roster)(`plays a complete ${mage} duel against a %s using its own four abilities`, opponent => {
    const { combat, rival, advance } = match(opponent, mage)
    expect(combat.mage).toBe(mage)
    expect(rival.role).toBe(opponent)
    const actions = new Set<string>()
    for (let i = 0; i < ticks(20) && !combat.result; i++) {
      advance(1)
      if (rival.path.length) actions.add('Propulsion')
      if (rival.orbit) actions.add('Orbit')
      if (rival.backdraft) actions.add('Backdraft')
      if (combat.rivalRune) actions.add(combat.rivalRune.mage)
      if (combat.rivalCrush) actions.add('crush')
      if (combat.counter) actions.add('slam')
      if (combat.hazard) actions.add('storm')
      for (const shot of combat.bolts) actions.add(shot.kind)
    }
    const expected = {
      Battlemage: ['Propulsion', 'crush', 'slam'],
      Pyromancer: ['Backdraft', 'hostileFire', 'hostileEmber'],
      Stormcaller: ['Orbit', 'enemy', 'storm'],
    }
    expect(actions).toEqual(new Set([opponent, ...expected[opponent]]))
    expect(combat.result).toBe('Defeated')
  })
}

it.each(roster)('lets a %s find an opponent high on a wall gallery', opponent => {
  const { player, combat, advance } = match(opponent)
  player.position = { x: 0, y: 8, z: -40 }
  advance(ticks(15))
  expect(combat.playerHealth).toBeLessThan(maxHealth)
})

it.each(roster)('lets a %s search around cover after losing sight of the player', opponent => {
  const { player, combat, advance } = match(opponent)
  advance(1)
  player.position = { x: -22, y: 0, z: -17 }
  advance(ticks(1))
  expect(combat.duelist?.lastSeen).toEqual({ x: 0, y: 0, z: 12 })
  expect(combat.playerHealth).toBe(maxHealth)
  advance(ticks(29))
  expect(combat.playerHealth).toBeLessThan(maxHealth)
})
