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
    simulate(player, idle, propulsionTarget(player, focus, enemy.position, forward, side))
  }
  function advance(ticks: number) {
    for (let i = 0; i < ticks; i++) {
      simulate(player, idle)
      updateCombat(combat, player, aim)
    }
  }
  return { player, enemy, combat, burst, advance }
}

it('circles at the current range, flanks into melee or backs away from the same soft lock', () => {
  const circle = court()
  circle.burst(0, -1)
  circle.advance(35)
  const { x, z } = circle.player.position
  expect(x).toBeLessThan(-5)
  expect(Math.hypot(x, z)).toBeCloseTo(15)
  const flank = court()
  flank.burst(1, 1)
  flank.advance(90)
  expect(flank.player.position.x).toBeCloseTo(2.5)
  expect(flank.player.position.z).toBeCloseTo(0)
  const retreat = court()
  retreat.burst(-1)
  retreat.advance(30)
  expect(retreat.player.position.z).toBeCloseTo(21)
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
