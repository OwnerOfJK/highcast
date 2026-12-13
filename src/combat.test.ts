import { expect, it } from 'vitest'
import { starts } from './arena'
import { bolt, createCombat, dummy, maxHealth, queuePrimary, updateCombat } from './combat'
import { createPlayer, simulate, step } from './movement'

const idle = { x: 0, y: 0, z: 0 }
const aim = {
  eye: { x: dummy.x, y: 1.3, z: 15 },
  direction: { x: 0, y: 0, z: -1 },
  yaw: 0,
}

it('travels from the staff and deals damage only on contact', () => {
  const combat = createCombat('Attacking', undefined, 'Stormcaller')
  const player = createPlayer({ x: dummy.x, y: 0, z: 10 })
  queuePrimary(combat)
  updateCombat(combat, player, aim)
  expect(combat.cooldown * step).toBeCloseTo(0.45)
  expect(combat.bolts[0].position.x).toBeCloseTo(dummy.x + 0.51)
  for (let i = 0; i < 30; i++) updateCombat(combat, player)
  expect(combat.hits).toBe(0)
  expect(combat.bolts[0].position.z).toBeCloseTo(-1.17, 1)
  for (let i = 0; i < 20; i++) updateCombat(combat, player)
  expect(combat.hits).toBe(1)
  expect(combat.opponent.health).toBe(maxHealth - bolt.damage)
  expect(combat.bolts).toHaveLength(0)
  expect(combat.hitFlash).toBeGreaterThan(0)
})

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

it('blocks the cast when the staff clips a pillar', () => {
  const combat = createCombat('Attacking', undefined, 'Stormcaller')
  const player = createPlayer({ x: -2.82, y: 0, z: 3 })
  queuePrimary(combat)
  updateCombat(combat, player, aim)
  expect(combat.impact?.x).toBeCloseTo(-2.5)
  expect(combat.bolts).toHaveLength(0)
})

it('allows a miss and expires the projectile at the wall', () => {
  const combat = createCombat('Attacking', undefined, 'Stormcaller')
  const player = createPlayer(starts[0])
  queuePrimary(combat)
  updateCombat(combat, player, { ...aim, direction: { x: 0, y: 0, z: 1 }, yaw: Math.PI })
  for (let i = 0; i < 45; i++) updateCombat(combat, player)
  expect(combat.impact?.z).toBeCloseTo(20)
  expect(combat.bolts).toHaveLength(0)
  expect(combat.hits).toBe(0)
})

it.each([-3, 10])('fires immediately while airborne with vertical speed %i', velocity => {
  const combat = createCombat('Attacking', undefined, 'Stormcaller')
  const player = createPlayer(starts[0])
  player.grounded = false
  player.position.y = 3
  player.velocity.y = velocity
  queuePrimary(combat)
  simulate(player, idle)
  expect(updateCombat(combat, player, aim)).toBe(true)
  expect(player.grounded).toBe(false)
  expect(combat.bolts).toHaveLength(1)
  expect(combat.buffered).toBe(0)
})

it('buffers one follow-up during cooldown and does not repeat without input', () => {
  const combat = createCombat('Attacking', undefined, 'Stormcaller')
  const player = createPlayer({ x: dummy.x, y: 0, z: 15 })
  queuePrimary(combat)
  updateCombat(combat, player, aim)
  const cooldown = combat.cooldown
  for (let i = 1; i < cooldown; i++) {
    queuePrimary(combat)
    updateCombat(combat, player, aim)
    expect(combat.bolts).toHaveLength(1)
  }
  updateCombat(combat, player, aim)
  expect(combat.bolts).toHaveLength(2)
  for (let i = 0; i < 120; i++) updateCombat(combat, player, aim)
  expect(combat.hits).toBe(2)
})

it('restores dummy health after six hits without losing the practice count', () => {
  const combat = createCombat('Passive', undefined, 'Stormcaller')
  const player = createPlayer({ x: dummy.x, y: 0, z: 10 })
  for (let cast = 0; cast < 6; cast++) {
    queuePrimary(combat)
    updateCombat(combat, player, aim)
    for (let i = 1; i < bolt.cooldown / step; i++) updateCombat(combat, player)
  }
  for (let i = 0; i < 60; i++) updateCombat(combat, player)
  expect(combat.hits).toBe(6)
  expect(combat.opponent.health).toBe(maxHealth)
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

it('respects spell cooldown across launch and allows the next cast before arrival', () => {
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
})
