import { expect, it } from 'vitest'
import {
  createCombat, dummy, fireball, maxHealth, queuePrimary, queueFireball, queueRupture,
  queueSlam, rupture, slam, targetRupture, updateCombat,
} from './combat'
import { createPlayer, simulate, step } from './movement'

const idle = { x: 0, y: 0, z: 0 }
const down = { x: 0, y: -1, z: 0 }
const forward = { x: 0, y: 0, z: -1 }

function practice(start = { x: dummy.x, y: 0, z: 2 }) {
  const combat = createCombat('Passive', undefined, 'Stormcaller')
  const player = createPlayer(start)
  const aim = { eye: { x: start.x, y: 1.3, z: start.z + 4 }, direction: forward, yaw: 0 }
  function advance(ticks: number) {
    for (let i = 0; i < ticks; i++) {
      simulate(player, idle)
      updateCombat(combat, player, aim)
    }
  }
  return { combat, player, aim, advance }
}

it('can cast through a real knock-up and arm a single Slam on the way down', () => {
  const { player, combat, advance } = practice()
  queueRupture(combat, targetRupture({ ...player.position, y: 1 }, down))
  advance(rupture.delay + 1)
  expect(player.velocity.y).toBeGreaterThan(0)
  queuePrimary(combat)
  advance(1)
  expect(combat.bolts).toHaveLength(1)
  advance(62)
  expect(player.velocity.y).toBeLessThan(0)
  expect(queueSlam(combat)).toBe(true)
  advance(30)
  expect(combat.shockwave).toBeUndefined()
  expect(combat.slamCooldown).toBe(0)
  expect(queueSlam(combat)).toBe(false)
  advance(25)
  expect(combat.shockwave?.point.y).toBe(0)
  expect(combat.slamCooldown).toBeGreaterThan(0)
})

it('aims Fireball at release and deals one direct hit after travel time', () => {
  const { combat, aim, advance } = practice()
  aim.direction = { x: 1, y: 0, z: 0 }
  queueFireball(combat)
  advance(fireball.windup)
  expect(fireball.windup * step).toBeCloseTo(0.3)
  expect(combat.bolts).toHaveLength(0)
  aim.direction = forward
  advance(1)
  const shot = combat.bolts[0]
  expect(shot.kind).toBe('fireball')
  expect(Math.hypot(shot.velocity.x, shot.velocity.y, shot.velocity.z)).toBeCloseTo(16)
  expect(combat.opponent.health).toBe(maxHealth)
  queueFireball(combat)
  advance(75)
  expect(combat.bolts).toHaveLength(0)
  expect(combat.opponent.health).toBe(maxHealth - fireball.damage)
  expect(combat.hits).toBe(1)
})

it('lets cover and distance block Slam', () => {
  const { combat, advance } = practice({ x: 2.95, y: 0, z: 4.5 })
  combat.opponent.position = { x: 1.5, y: 0, z: 6.1 }
  queueSlam(combat)
  advance(slam.cooldown)
  expect(queueSlam(combat)).toBe(false)
  expect(combat.slamCooldown).toBe(1 + Math.round(1.5 / step))
  advance(slam.missCooldown - slam.cooldown)
  expect(combat.hits).toBe(0)
  combat.opponent.position = { x: 2.95, y: 0, z: 8.1 }
  expect(queueSlam(combat)).toBe(true)
  advance(1)
  expect(combat.hits).toBe(0)
  expect(combat.slamCooldown).toBe(slam.missCooldown)
})
