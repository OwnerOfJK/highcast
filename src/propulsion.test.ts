import { Euler, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { courtyard, courtStarts } from './arena'
import { createCombat, queuePrimary, queueSlam, refillPracticeSpells, updateCombat } from './combat'
import { createPlayer, simulate, step } from './movement'
import { findFocus, propulsionTarget } from './propulsion'

const idle = { x: 0, y: 0, z: 0 }

function court(index = 0) {
  const start = courtStarts[index]
  const player = createPlayer(start, courtyard)
  const combat = createCombat('Passive', courtyard)
  const enemy = combat.opponent
  const rotation = new Euler(start.pitch, start.yaw, 0, 'YXZ')
  const eye = new Vector3(1.12, 0.58, 4.1).applyEuler(rotation).add(player.position)
  eye.y += 1.45
  const aim = { eye, direction: new Vector3(0, 0, -1).applyEuler(rotation), yaw: start.yaw }
  function burst(forward = 0, side = 0) {
    const focus = findFocus(player, aim, enemy.position)
    simulate(player, idle, propulsionTarget(player, focus, enemy.position, { forward, side, yaw: aim.yaw }))
  }
  function advance(ticks: number) {
    for (let i = 0; i < ticks; i++) {
      simulate(player, idle)
      updateCombat(combat, player, aim)
    }
  }
  return { player, enemy, aim, combat, burst, advance }
}

it('takes the nearest right ledge while aiming at the dummy and keeps the charge at the edge of the court', () => {
  const { player, burst, advance } = court()
  burst(0, 1)
  advance(90)
  expect(player.position).toEqual({ x: 11, y: 3, z: 4 })
  expect(player.grounded).toBe(true)
  burst(1, 1)
  advance(90)
  expect(player.position).toEqual({ x: 21, y: 5, z: -2 })
  advance(player.rechargeTicks)
  const charges = player.charges
  burst(0, 1)
  expect(player.charges).toBe(charges)
  expect(player.path).toHaveLength(0)
})

it('skips a closer rear ledge on A and picks the nearest reachable rear ledge on S', () => {
  const { player, aim, burst, advance } = court(2)
  player.position.z = 0
  aim.yaw = 0
  aim.direction.set(0, 0, -1)
  aim.eye.set(0, 2, 4)
  burst(0, -1)
  advance(90)
  expect(player.position).toEqual({ x: -11, y: 6, z: -10 })
  burst(-1)
  advance(90)
  expect(player.position).toEqual({ x: -21, y: 5, z: -2 })
  expect(player.grounded).toBe(true)
  expect(player.charges).toBe(0)
})

it('commits to an early dive on approach and pays both cooldowns on a miss', () => {
  const { player, combat, burst, advance } = court()
  burst()
  advance(30)
  expect(player.position.y).toBeGreaterThan(2)
  queueSlam(combat)
  advance(1)
  const { z } = player.position
  advance(10)
  expect(combat.shockwave?.point).toEqual({ x: 0, y: 0, z })
  expect(combat.hits).toBe(0)
  expect(queueSlam(combat)).toBe(false)
  expect(player.charges).toBe(1)
  advance(5 / step - player.recharge)
  expect(player.charges).toBe(2)
  expect(combat.slamCooldown).toBeGreaterThan(0)
})

it('crosses between balconies, dives onto the dummy and keeps an escape charge', () => {
  const { player, combat, burst, advance } = court(1)
  burst(-1)
  expect(player.charges).toBe(2)
  burst()
  advance(98)
  expect(player.position.y).toBe(8)
  queueSlam(combat)
  advance(1)
  const { z } = player.position
  expect(player.diving).toBe(true)
  advance(25)
  expect(player.position).toEqual({ x: 0, y: 0, z })
  expect(player.charges).toBe(1)
  expect(combat.opponent.health).toBe(68)
  expect(combat.slamCooldown * step).toBe(6)
  refillPracticeSpells(combat, player)
  expect(player.charges).toBe(2)
  expect(queueSlam(combat)).toBe(true)
  expect(combat.opponent.health).toBe(68)
})

it('overtakes Force Wave, vaults and Slams the dummy back into the approaching wave', () => {
  const { player, combat, enemy, burst, advance } = court()
  queuePrimary(combat)
  advance(1)
  expect(queuePrimary(combat)).toBe(false)
  burst()
  advance(15)
  burst()
  advance(90)
  expect(player.position.z).toBeCloseTo(-2.5)
  expect(enemy.health).toBe(100)
  queueSlam(combat)
  advance(1)
  expect(enemy.velocity.z).toBeGreaterThan(0)
  advance(24)
  expect(combat.recentHits.map(hit => hit.spell)).toEqual(['Force Wave', 'Ground Slam'])
  expect(enemy.velocity.z).toBeLessThan(0)
  advance(90)
  expect(enemy.health).toBe(56)
  expect(Math.hypot(enemy.position.x - player.position.x, enemy.position.z - player.position.z)).toBeLessThan(combat.slam.radius)
})

it('reaches a distant dummy only while the Battlemage stays within 14 m of the wave', () => {
  const { player, enemy, combat, burst, advance } = court()
  enemy.position.z = -8
  queuePrimary(combat)
  advance(1 + 1.75 / step)
  expect(combat.forceWaves).toHaveLength(1)
  advance(1)
  expect(combat.forceWaves).toHaveLength(0)

  advance(combat.cooldown)
  queuePrimary(combat)
  advance(1.5 / step)
  burst()
  advance(1 / step)
  expect(player.position.z).toBeCloseTo(-5.5)
  expect(combat.forceWaves[0].distance).toBeGreaterThan(14)
  advance(30)
  expect(enemy.health).toBe(88)
})

it('lets the dummy sidestep a committed wave and catch a second cast with cooldowns off', () => {
  const { player, combat, enemy, advance } = court(2)
  queuePrimary(combat)
  advance(1)
  enemy.position.x = 4
  advance(110)
  expect(combat.hits).toBe(0)
  enemy.position.x = 0
  refillPracticeSpells(combat, player)
  queuePrimary(combat)
  advance(30)
  expect(combat.forceWaves).toHaveLength(2)
  expect(combat.hits).toBe(0)
  advance(100)
  expect(combat.hits).toBe(1)
  expect(enemy.health).toBe(88)
  expect(Math.hypot(enemy.position.x, enemy.position.z)).toBeCloseTo(4)
})
