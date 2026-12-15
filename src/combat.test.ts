import { expect, it } from 'vitest'
import { bolt, createCombat, dummy, queuePrimary, updateCombat } from './combat'
import { createPlayer, simulate } from './movement'

const idle = { x: 0, y: 0, z: 0 }
const aim = {
  eye: { x: dummy.x, y: 1.3, z: 15 },
  direction: { x: 0, y: 0, z: -1 },
  yaw: 0,
}

it('hits cover when the crosshair can see the dummy but the staff cannot', () => {
  const combat = createCombat('Attacking', undefined, 'Stormcaller')
  const player = createPlayer({ x: 1.4, y: 0, z: 6 })
  const eye = { x: 2.6, y: 1.3, z: 10 }
  const length = Math.hypot(2.6, 16.5)
  queuePrimary(combat)
  updateCombat(combat, player, { eye, direction: { x: 2.6 / length, y: 0, z: -16.5 / length }, yaw: 0 })
  for (let i = 0; i < 10; i++) updateCombat(combat, player)
  expect(combat.impact?.z).toBeCloseTo(5.5)
  expect(combat.hits).toBe(0)
  expect(combat.bolts).toHaveLength(0)
})

it('casts sideways during a burst without redirecting the player or adding speed to the bolt', () => {
  const player = createPlayer({ x: 3, y: 0, z: 10 })
  const combat = createCombat('Attacking', undefined, 'Stormcaller')
  const end = { x: 9, y: 0, z: 10 }
  simulate(player, idle, [end])
  queuePrimary(combat)
  expect(updateCombat(combat, player, aim)).toBe(true)
  expect(player.grounded).toBe(false)
  const shot = combat.bolts[0]
  expect(shot.position.x).toBeCloseTo(player.position.x + 0.51)
  expect(Math.hypot(shot.velocity.x, shot.velocity.y, shot.velocity.z)).toBeCloseTo(bolt.speed)
  expect(player.path).toEqual([end])
  for (let i = 0; i < 80; i++) {
    simulate(player, idle)
    updateCombat(combat, player)
  }
  expect(player.position).toEqual(end)
  expect(combat.hits).toBe(1)
})

it('buffers one follow-up across launch without repeating it', () => {
  const player = createPlayer({ x: 5, y: 0, z: 15 })
  const combat = createCombat('Attacking', undefined, 'Stormcaller')
  queuePrimary(combat)
  expect(updateCombat(combat, player, aim)).toBe(true)
  const first = combat.bolts[0]
  const velocity = { ...first.velocity }
  const cooldown = combat.cooldown
  for (let tick = 1; tick <= cooldown; tick++) {
    simulate(player, idle, tick === 1 ? [{ x: 5, y: 0, z: -10 }] : undefined)
    queuePrimary(combat)
    expect(updateCombat(combat, player, aim)).toBe(tick === cooldown)
    expect(first.velocity).toEqual(velocity)
  }
  expect(player.path).toHaveLength(1)
  expect(combat.bolts).toHaveLength(2)
  for (let i = 0; i < 120; i++) updateCombat(combat, player, aim)
  expect(combat.hits).toBe(2)
})
