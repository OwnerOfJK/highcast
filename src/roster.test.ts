import { expect, it } from 'vitest'
import { practice, type Vector } from './arena'
import { createCombat, dummy, queuePrimary, queueRune, queueRupture, updateCombat } from './combat'
import { createPlayer, simulate, step } from './movement'
import { conduit, mobilityTarget, repulsion, runePlan, wall } from './runes'
import { bolt, crush, ember, inCrush, rupture, targetRupture, type Mage } from './spells'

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

it('catches an opponent pushed by Repulsion into an empty patch of ground', () => {
  const { player, combat, target, cast, advance, aim } = practiceWith('Battlemage')
  expect(queueRune(combat)).toBe(false)
  expect(cast(0)).toBe(true)
  advance(repulsion.windup)
  expect(target.position).toEqual(dummy)
  advance(1)
  expect(target.pushRemaining).toBeGreaterThan(0)
  expect(cast(1)).toBe(false)
  const distance = Math.hypot(1.4, 3)
  aim.direction = { x: 0, y: -1.4 / distance, z: -3 / distance }
  queuePrimary(combat)
  advance(1)
  expect(combat.crush?.point.z).toBeCloseTo(1, 1)
  expect(combat.crush?.point.y).toBeCloseTo(1.1)
  expect(inCrush(combat.crush!, target.position, practice)).toBe(false)
  advance(crush.delay)
  expect(combat.hits).toBe(1)
  expect(target.health).toBe(100 - crush.damage)
  expect(player.position.z).toBe(4)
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
