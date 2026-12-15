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

it('reserves backward travel for S and skips a closer ledge behind the left shoulder', () => {
  const { player, aim, burst, advance } = court(2)
  aim.yaw = Math.PI
  aim.direction.set(0, 0, 1)
  aim.eye.set(0, 2, 2)
  burst(0, -1)
  expect(player.charges).toBe(2)
  burst(-1)
  advance(35)
  expect(player.position.z).toBeCloseTo(0)
  aim.yaw = 0
  aim.direction.set(0, 0, -1)
  aim.eye.set(0, 2, 4)
  burst(0, -1)
  advance(90)
  expect(player.position).toEqual({ x: -11, y: 6, z: -10 })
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

it('pulls the close dummy into Slam range without interrupting its pending cast', () => {
  const { player, combat, enemy, advance } = court(2)
  enemy.lockedAim = { ...player.position }
  queuePrimary(combat)
  advance(37)
  expect(enemy.lockedAim).toBeDefined()
  expect(enemy.position.z).toBeCloseTo(2.5)
  expect(queuePrimary(combat)).toBe(false)
  queueSlam(combat)
  advance(1)
  expect(combat.interrupted).toBe(true)
  expect(enemy.health).toBe(58)
  expect(enemy.velocity.z).toBeLessThan(0)
})
