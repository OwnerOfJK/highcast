import { expect, it } from 'vitest'
import { practice, type Vector } from './arena'
import { createCombat, dummy, queueFireball, queuePrimary, queueRune, queueRupture, queueSlam, updateCombat } from './combat'
import { createPlayer, simulate, step } from './movement'
import { conduit, mobilityTarget, repulsion, runePlan, wall } from './runes'
import { bolt, crush, ember, fireball, inCrush, rupture, targetCrush, targetRupture, type Mage } from './spells'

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

it('closes Crush exactly once after 0.2 s, even if the caster turns and bursts away', () => {
  const { player, aim, combat, target, advance } = practiceWith('Battlemage', { ...dummy, z: 0 })
  expect(queuePrimary(combat)).toBe(true)
  advance(1)
  expect(combat.bolts).toHaveLength(0)
  expect(combat.crush?.point).toEqual({ ...dummy, y: 1.4 })
  expect(crush.delay * step).toBe(0.2)
  aim.direction = { ...idle, x: 1 }
  simulate(player, idle, [{ ...player.position, z: 12 }])
  advance(crush.delay - 1)
  expect(target.health).toBe(100)
  advance(1)
  expect(player.path).toHaveLength(1)
  expect(target.health).toBe(100 - crush.damage)
  expect(combat.recentHits).toEqual([{ spell: 'Arcane Crush', damage: crush.damage, age: 0 }])
  advance(crush.duration)
  expect(combat.crush).toBeUndefined()
  expect(combat.hits).toBe(1)
})

it('allows a sidestep out of Crush and a lead into it without tracking', () => {
  const { combat, target, advance, aim } = practiceWith('Battlemage', { ...dummy, z: -1 })
  queuePrimary(combat)
  advance(1)
  target.position.x += 1.5
  advance(crush.delay)
  expect(combat.hits).toBe(0)
  advance(combat.cooldown - ticks(0.1))
  expect(queuePrimary(combat)).toBe(true)
  expect(queuePrimary(combat)).toBe(false)
  aim.eye.x = dummy.x - 0.2
  advance(combat.cooldown)
  expect(combat.crush?.point.x).toBeCloseTo(aim.eye.x)
  expect(combat.crush?.point.z).toBeCloseTo(target.position.z)
  target.position.x = dummy.x
  advance(crush.delay)
  expect(combat.hits).toBe(1)
})

it('places a midair Crush during Propulsion and keeps both paths independent', () => {
  const { combat, player, target, advance, aim } = practiceWith('Battlemage', { ...dummy, z: 0 })
  target.position.y = 4
  target.grounded = false
  aim.eye.y = 5
  simulate(player, idle, [{ ...dummy, z: -4, y: 6 }])
  queuePrimary(combat)
  advance(crush.delay + 1)
  expect(combat.crush?.point.y).toBeCloseTo(5)
  expect(player.grounded).toBe(false)
  expect(target.grounded).toBe(false)
  expect(combat.hits).toBe(1)
})

it('helps judge the depth of a retreating target without aiming sideways for you', () => {
  const { player, aim, target } = practiceWith('Battlemage', { ...dummy, z: 0 })
  target.velocity.z = -7
  const cast = targetCrush(player, aim, [target])
  expect(cast.point.z).toBeCloseTo(dummy.z - 0.7)
  expect(inCrush(cast, { ...dummy, z: dummy.z - 1.4 }, practice)).toBe(true)
  target.velocity = { ...idle, x: 7 }
  const lateral = targetCrush(player, aim, [target])
  expect(lateral.point.x).toBeCloseTo(dummy.x)
  expect(inCrush(lateral, { ...dummy, x: dummy.x + 1.4 }, practice)).toBe(false)
})

it('stops Crush damage through a corner even with a target inside its radius', () => {
  const cast = { point: { x: 2.42, y: 1.1, z: 5.6 }, age: crush.delay, yaw: 0 }
  expect(inCrush(cast, { x: 3.1, y: 0, z: 5.6 }, practice)).toBe(true)
  expect(inCrush(cast, { x: 3.1, y: 0, z: 4.5 }, practice)).toBe(false)
})

it('limits the focus to ten metres from the caster and stops it at cover', () => {
  const { combat, player, target, advance, aim } = practiceWith('Battlemage', { ...dummy, z: 6 })
  aim.eye = { x: dummy.x - 1.12, y: 2, z: 10 }
  queuePrimary(combat)
  advance(crush.delay + 1)
  const { x, y, z } = combat.crush!.point
  expect(x).toBeCloseTo(aim.eye.x)
  expect(Math.hypot(x - player.position.x, y - 1.1, z - player.position.z)).toBeCloseTo(10)
  expect(combat.hits).toBe(0)
  player.position = { x: 2.4, y: 0, z: 6.5 }
  aim.eye = { x: 2.55, y: 1.1, z: 7 }
  target.position = { x: 2.55, y: 0, z: 5 }
  const cast = targetCrush(player, aim, [target])
  expect(cast.point.z).toBeGreaterThan(5.5)
  expect(inCrush(cast, target.position, practice)).toBe(false)
})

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
  advance(ticks(0.35))
  expect(combat.recentHits.map(hit => hit.spell)).toEqual(['Flame Wall', 'Fireball'])
  advance(ticks(0.45))
  expect(target.position.z).toBeCloseTo(dummy.z + fireball.push)
  expect(target.health).toBe(100 - fireball.damage - wall.damage)
  expect(combat.hits).toBe(2)
  expect(combat.recentHits).toHaveLength(0)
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

it('rearms Conduit only after a clear exit, including when a roll avoids the first hit', () => {
  const { combat, target, cast, advance } = practiceWith('Stormcaller')
  cast(0)
  target.invulnerable = true
  advance(conduit.windup + 1)
  target.invulnerable = false
  const cross = (distance: number) => {
    target.position.x = dummy.x + distance
    advance(1)
    target.position.x = dummy.x
    advance(1)
  }
  cross(0.7)
  expect(combat.hits).toBe(0)
  cross(1.6)
  expect(combat.hits).toBe(1)
  cross(1.49)
  expect(combat.hits).toBe(1)
  cross(1.51)
  expect(combat.hits).toBe(2)
  expect(target.health).toBe(100 - 2 * conduit.damage)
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
