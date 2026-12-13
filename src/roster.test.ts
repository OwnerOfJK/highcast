import { expect, it } from 'vitest'
import { practice, type Vector } from './arena'
import { createCombat, dummy, queueFireball, queuePrimary, queueRune, queueRupture, queueSlam, updateCombat } from './combat'
import { createPlayer, simulate, step } from './movement'
import { conduit, mobilityTarget, repulsion, runePlan, wall } from './runes'
import { bolt, ember, fireball, inStrike, rupture, slam, strike, targetRupture, type Mage } from './spells'

const idle = { x: 0, y: 0, z: 0 }
const forward = { ...idle, z: -1 }
const ticks = (time: number) => Math.round(time / step)

function practiceWith(mage: Mage, position: Vector = { ...dummy, z: 4 }) {
  const player = createPlayer(position)
  const combat = createCombat('Passive', practice, mage)
  const aim = { eye: { ...position, y: 1.4 }, direction: forward, yaw: 0 }
  function advance(count: number) {
    for (let i = 0; i < count; i++) {
      simulate(player, idle)
      updateCombat(combat, player, aim)
    }
  }
  function cast(index: number) {
    return queueRune(combat, runePlan(mage, player, practice.anchors[index]))
  }
  return { player, aim, combat, target: combat.opponent, advance, cast }
}

it('sweeps six metres in the aimed direction and respects solid cover', () => {
  const { combat, target, advance } = practiceWith('Battlemage', { ...dummy, z: -0.5 })
  expect(queuePrimary(combat)).toBe(true)
  advance(1)
  expect(combat.bolts).toHaveLength(0)
  expect(target.health).toBe(100 - strike.damage)
  const sweep = combat.sweep!
  expect(inStrike(sweep, { ...dummy, z: dummy.z - 0.1 }, practice)).toBe(false)
  expect(inStrike(sweep, { ...dummy, z: 2 }, practice)).toBe(false)
  expect(inStrike(sweep, { ...dummy, x: 2, z: -4 }, practice)).toBe(true)
  const blocked = { ...sweep, point: { x: -0.8, y: 1.1, z: 5.75 } }
  expect(inStrike(blocked, { x: -0.8, y: 0, z: 0 }, practice)).toBe(false)
})

it('repels from the chosen rune toward the caster, then permits a melee follow-up', () => {
  const { player, combat, target, cast, advance } = practiceWith('Battlemage')
  expect(queueRune(combat)).toBe(false)
  expect(cast(0)).toBe(true)
  advance(repulsion.windup)
  expect(target.position).toEqual(dummy)
  advance(1 + slam.duration)
  expect(target.position.z).toBeGreaterThan(1)
  expect(target.health).toBe(100)
  expect(cast(1)).toBe(false)
  queuePrimary(combat)
  advance(2)
  expect(combat.hits).toBe(1)
  expect(player.position.z).toBe(4)
})

it('arms a single Ground Slam during a vault and changes the push direction', () => {
  const { combat, player, aim, advance, target } = practiceWith('Battlemage')
  const launch = () => simulate(player, idle, mobilityTarget(player, combat.mage, aim, [target.position], 0))
  launch()
  queueSlam(combat)
  advance(5)
  launch()
  advance(ticks(1))
  expect(target.position.z).toBeGreaterThan(dummy.z)
  expect(combat.hits).toBe(1)
  expect(combat.pendingSlam).toBe(false)
})

it('connects three runes, fans an Ember through the wall and caps the fan at one hit per target', () => {
  const { combat, target, cast, advance } = practiceWith('Pyromancer')
  expect(cast(1)).toBe(true)
  advance(wall.windup + 1)
  expect(combat.rune!.lines).toHaveLength(2)
  queuePrimary(combat)
  advance(25)
  expect(combat.bolts).toHaveLength(3)
  expect(combat.bolts.every(shot => shot.kind === 'ember')).toBe(true)
  expect(combat.bolts[0].fanHits).toBe(combat.bolts[2].fanHits)
  advance(ticks(0.5))
  expect(target.health).toBe(100 - ember.damage)
})

it('boosts Backdraft once per flight through your own wall', () => {
  const { player, combat, aim, cast, advance } = practiceWith('Pyromancer', { ...dummy, z: -5 })
  cast(1)
  advance(wall.windup + 1)
  simulate(player, idle, mobilityTarget(player, combat.mage, aim, [], 0))
  advance(40)
  expect(player.backdraft?.boosted).toBe(true)
  expect(player.velocity.y).toBeGreaterThan(17)
  advance(60)
  expect(player.position.y).toBeGreaterThan(8)
  expect(player.velocity.y).toBeLessThan(8)
  expect(combat.playerHealth).toBe(100)
  expect(player.charges).toBe(1)
})

it('pushes a Fireball victim through a wall and registers only one crossing', () => {
  const { combat, target, cast, advance } = practiceWith('Pyromancer', { ...dummy, z: -16 })
  cast(1)
  advance(wall.windup + 1)
  combat.bolts.push({ kind: 'fireball', position: { ...dummy, z: -7.1, y: 1 }, velocity: { ...idle, z: fireball.speed }, age: 0 })
  advance(ticks(0.8))
  expect(target.position.z).toBeCloseTo(dummy.z + fireball.push)
  expect(target.health).toBe(100 - fireball.damage - wall.damage)
  expect(combat.hits).toBe(2)
})

it('keeps Fireball and Ember available together during Backdraft', () => {
  const { combat, player, aim, advance } = practiceWith('Pyromancer')
  simulate(player, idle, mobilityTarget(player, combat.mage, aim, [], 0))
  queueFireball(combat)
  queuePrimary(combat)
  advance(fireball.windup + 1)
  expect(combat.bolts.map(shot => shot.kind)).toEqual(['ember', 'fireball'])
  expect(player.grounded).toBe(false)
})

it('sweeps Conduit across the target by orbiting its rune', () => {
  const anchor = practice.anchors[0]
  const { player, combat, target, cast, advance } = practiceWith('Stormcaller', { x: 11, y: 0, z: -2 })
  cast(0)
  advance(conduit.windup + 1)
  expect(combat.hits).toBe(0)
  simulate(player, idle, { kind: 'orbit', anchor, sign: 1 })
  advance(55)
  expect(player.orbit).toBeDefined()
  expect(combat.hits).toBe(1)
  expect(target.health).toBe(100 - conduit.damage)
})

it('fires fast Lightning Bolts and detonates an armed Thunderstorm', () => {
  const { combat, target, advance, aim } = practiceWith('Stormcaller')
  const down = { ...idle, y: -1 }
  queueRupture(combat, targetRupture({ ...dummy, y: 1 }, down))
  advance(rupture.arm + 1)
  aim.eye = { ...dummy, x: dummy.x - 1.3, y: 3 }
  aim.direction = down
  queuePrimary(combat)
  advance(1)
  const { x, y, z } = combat.bolts[0].velocity
  expect(Math.hypot(x, y, z)).toBeCloseTo(bolt.speed)
  advance(ticks(0.3))
  expect(combat.mark?.triggeredBy).toBe('player')
  advance(rupture.fuse)
  expect(target.health).toBe(100 - rupture.damage)
  expect(target.velocity.y).toBeGreaterThan(0)
})
