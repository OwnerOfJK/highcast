import { Euler, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { courtyard, courtStarts, perch } from './arena'
import { createCombat, queuePrimary, queueSlam, refillPracticeSpells, updateCombat } from './combat'
import { markTicks, simulate, step } from './movement'
import { chest, scatter } from './spells'
import { findFocus, propulsionTarget } from './propulsion'

const idle = { x: 0, y: 0, z: 0 }

function court(index = 0) {
  const start = courtStarts[index]
  const combat = createCombat('Passive', courtyard, 'Battlemage', 'Architect', start)
  const { player, opponent: enemy } = combat
  const rotation = new Euler(start.pitch, start.yaw, 0, 'YXZ')
  const eye = new Vector3(1.12, 0.58, 4.1).applyEuler(rotation).add(player.position)
  eye.y += 1.45
  const aim = { eye, direction: new Vector3(0, 0, -1).applyEuler(rotation), yaw: start.yaw }
  function burst(walk = idle) {
    const focus = findFocus(player, aim, enemy.position)
    simulate(player, walk, propulsionTarget(player, focus, enemy.position))
  }
  function advance(ticks: number) {
    for (let i = 0; i < ticks; i++) {
      simulate(player, idle)
      updateCombat(combat, aim)
    }
  }
  function hitWithScatter() {
    queuePrimary(player)
    for (let i = 0; i < 2 / step && !player.mark; i++) advance(1)
    expect(player.mark).toBe(markTicks)
  }
  return { player, enemy, aim, combat, burst, advance, hitWithScatter }
}

it('follows a marked rival while strafing or backing away', () => {
  for (const walk of [{ ...idle, x: -1 }, { ...idle, x: 1 }, { ...idle, z: 1 }]) {
    const { player, enemy, burst, advance, hitWithScatter } = court()
    hitWithScatter()
    simulate(player, walk)
    burst(walk)
    expect(player.approach).toBeDefined()
    advance(100)
    expect(player.charges).toBe(1)
    expect(Math.hypot(player.position.x - enemy.position.x, player.position.z - enemy.position.z)).toBeCloseTo(2.5)
  }
})

it('assists a visible corner while moving the other way and spends nothing when aiming wide', () => {
  const { player, aim, burst, advance } = court()
  player.position = { x: 11, y: 0, z: 0 }
  aim.eye.set(11, 2, -2)
  aim.direction.set(2.15, 1.1, 4).normalize()
  burst({ ...idle, x: -1 })
  advance(60)
  expect(player.position).toEqual(perch(courtyard.platforms[5]))
  expect(player.grounded).toBe(true)
  expect(player.charges).toBe(1)
  aim.direction.set(0, 1, 0)
  burst({ ...idle, z: 1 })
  expect(player.path).toHaveLength(0)
  expect(player.charges).toBe(1)
})

it('closes a 10 m gap at dash speed without a jump and keeps pace with walking', () => {
  const { player, enemy, aim, burst, advance } = court()
  player.mark = markTicks
  player.position.z = 10
  aim.eye.z -= 3
  burst()
  advance(14)
  expect(player.position.y).toBe(0)
  expect(player.position.z).toBeCloseTo(7)
  const retreat = { ...idle, z: -1 }
  for (let i = 0; i < 50 && player.path.length; i++) {
    simulate(enemy, retreat)
    advance(1)
  }
  expect(player.grounded).toBe(true)
  expect(player.position.z - enemy.position.z).toBeCloseTo(2.5, 0)
  expect(player.charges).toBe(1)
})

it('stops following a roll and never reacquires the target during that approach', () => {
  const { player, enemy, burst, advance } = court()
  player.mark = markTicks
  enemy.position.z = -9
  burst()
  advance(10)
  const side = { ...idle, x: 1 }
  for (let i = 0; i < 60; i++) {
    simulate(enemy, side, undefined, i === 0 ? side : undefined)
    advance(1)
  }
  advance(50)
  expect(player.position).toEqual({ x: 0, y: 0, z: -6.5 })
  expect(enemy.position.x).toBeGreaterThan(4)
})

it('commits to an early Slam on approach and pays both cooldowns on a miss', () => {
  const { player, combat, burst, advance } = court()
  player.mark = markTicks
  burst()
  advance(30)
  expect(player.position.y).toBe(0)
  queueSlam(player)
  advance(1)
  const { z } = player.position
  expect(player.path).toHaveLength(0)
  expect(player.grounded).toBe(true)
  expect(player.shockwave?.point).toEqual({ x: 0, y: 0, z })
  expect(combat.hits).toBe(0)
  expect(queueSlam(player)).toBe(false)
  expect(player.charges).toBe(1)
  advance(5 / step - player.recharge)
  expect(player.charges).toBe(2)
  expect(player.slamCooldown).toBeGreaterThan(0)
})

it('crosses between balconies, dives onto the dummy and keeps an escape charge', () => {
  const { player, combat, burst, advance } = court(1)
  burst({ ...idle, z: 1 })
  advance(98)
  expect(player.position.y).toBe(8)
  queueSlam(player)
  advance(1)
  const { z } = player.position
  expect(player.diving).toBe(true)
  advance(25)
  expect(player.position).toEqual({ x: 0, y: 0, z })
  expect(player.charges).toBe(1)
  expect(combat.opponent.health).toBe(68)
  expect(player.slamCooldown * step).toBe(6)
  refillPracticeSpells(combat)
  expect(player.charges).toBe(2)
  expect(queueSlam(player)).toBe(true)
  expect(combat.opponent.health).toBe(68)
})

it('earns an approach with Scatter, then earns a second one with Slam', () => {
  const { player, enemy, burst, advance, hitWithScatter } = court()
  burst()
  expect(player.charges).toBe(2)
  expect(player.path).toHaveLength(0)
  hitWithScatter()
  expect(enemy.health).toBe(88)
  burst()
  expect(player.mark).toBe(0)
  advance(90)
  expect(player.position.z - enemy.position.z).toBeCloseTo(2.5)
  queueSlam(player)
  advance(1)
  expect(enemy.health).toBe(56)
  burst()
  advance(40)
  expect(player.charges).toBe(0)
  expect(player.mark).toBe(0)
  expect(player.position.z - enemy.position.z).toBeCloseTo(2.5)
})

it('lets the second charge vault past a marked opponent after the first spends the mark', () => {
  const { player, enemy, burst, advance, hitWithScatter } = court()
  hitWithScatter()
  burst()
  advance(15)
  burst()
  advance(100)
  expect(player.charges).toBe(0)
  expect(player.position.z - enemy.position.z).toBeCloseTo(-2.5)
  queueSlam(player)
  advance(1)
  expect(enemy.velocity.z).toBeGreaterThan(0)
  expect(enemy.health).toBe(56)
})

it('expires a hit after 2.5 s even with unlimited charges and keeps ledges available', () => {
  const { player, combat, aim, burst, advance, hitWithScatter } = court()
  hitWithScatter()
  advance(2.5 / step - 1)
  expect(player.mark).toBe(1)
  advance(1)
  refillPracticeSpells(combat)
  burst()
  expect(player.charges).toBe(2)
  aim.direction.copy(perch(courtyard.platforms[4])).sub(aim.eye).normalize()
  burst()
  expect(player.charges).toBe(1)
  expect(player.path.at(-1)?.x).toBeLessThan(0)
})

it('pushes inward with either flank and hits only once when all three crescents overlap', () => {
  for (const x of [-2, 0, 2]) {
    const { player, combat, enemy, advance } = court()
    enemy.position.x = x
    if (!x) player.position.z = 6
    queuePrimary(player)
    updateCombat(combat, { eye: chest(player.position), direction: { ...idle, z: -1 }, yaw: 0 })
    expect(combat.scatters[0].crescents).toHaveLength(3)
    advance(125)
    expect(combat.hits).toBe(1)
    expect(enemy.health).toBe(100 - scatter.damage)
    expect(enemy.position.x).toBeCloseTo(x - Math.sign(x) * scatter.push)
    expect(enemy.position.z).toBeCloseTo(x ? 0 : -scatter.push)
    expect(player.mark).toBeGreaterThan(0)
  }
})
