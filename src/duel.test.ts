import { expect, it } from 'vitest'
import { duel, type Vector } from './arena'
import { bolt, createCombat, maxHealth, queueSlam, rupture, updateCombat } from './combat'
import type { Mage } from './spells'
import { createPlayer, simulate, step, targetBurst } from './movement'

const idle = { x: 0, y: 0, z: 0 }
const right = { x: 1, y: 0, z: 0 }
const ticks = (seconds: number) => Math.round(seconds / step)

function match(opponent: Mage = 'Battlemage') {
  const combat = createCombat('Attacking', duel, 'Battlemage', opponent)
  const player = createPlayer(duel.start, duel)
  const rival = combat.opponent
  function advance(count: number, walk = idle, roll?: Vector) {
    for (let i = 0; i < count && !combat.result; i++) {
      simulate(player, walk, undefined, i === 0 ? roll : undefined)
      updateCombat(combat, player)
    }
  }
  return { combat, player, rival, advance }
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

it('leaves time to roll through the rival’s detonation', () => {
  const { combat, player, advance } = rush()
  for (let i = 0; i < ticks(2) && !combat.hazard?.triggeredBy; i++) advance(1)
  expect(combat.hazard?.triggeredBy).toBe('rival')
  advance(rupture.fuse / 2)
  advance(rupture.fuse / 2, right, right)
  expect(player.invulnerable).toBe(true)
  expect(combat.playerHealth).toBe(maxHealth)
})

it('can be defeated, freezes the round, and resets cleanly', () => {
  const { combat, rival, advance } = match()
  rival.health = bolt.damage
  combat.bolts.push({
    kind: 'bolt', age: 0, position: { ...rival.position, y: rival.position.y + 1 },
    velocity: { x: 0, y: 0, z: -bolt.speed },
  })
  advance(1)
  expect(combat.result).toBe('Victory')
  const last = structuredClone(combat)
  updateCombat(combat, createPlayer(duel.start, duel))
  expect(combat).toEqual(last)
  expect(match().combat.result).toBe('')
})

const roster: Mage[] = ['Battlemage', 'Pyromancer', 'Stormcaller']

it.each(roster)('uses the full %s kit against a stationary player', opponent => {
  const { combat, player, rival, advance } = match(opponent)
  expect(rival.role).toBe(opponent)
  expect([player.charges, rival.charges]).toEqual([2, 2])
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
