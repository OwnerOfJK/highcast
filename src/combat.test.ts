import { expect, it } from 'vitest'
import { starts } from './arena'
import { bolt, createCombat, dummy, maxHealth, queueBolt, updateCombat } from './combat'
import { createPlayer, settings, simulate, step } from './movement'

const idle = { x: 0, y: 0, z: 0 }
const aim = {
  eye: { x: dummy.x, y: 1.3, z: 15 },
  direction: { x: 0, y: 0, z: -1 },
  yaw: 0,
}

it('travels from the staff and deals damage only on contact', () => {
  const combat = createCombat()
  const player = createPlayer({ x: dummy.x, y: 0, z: 10 })
  queueBolt(combat)
  updateCombat(combat, player, aim)
  expect(combat.cooldown * step).toBeCloseTo(0.45)
  expect(combat.bolts[0].position.x).toBeCloseTo(dummy.x + 0.51)
  for (let i = 0; i < 30; i++) updateCombat(combat, player)
  expect(combat.hits).toBe(0)
  expect(combat.bolts[0].position.z).toBeCloseTo(2.83, 1)
  for (let i = 0; i < 40; i++) updateCombat(combat, player)
  expect(combat.hits).toBe(1)
  expect(combat.health).toBe(maxHealth - bolt.damage)
  expect(combat.bolts).toHaveLength(0)
  expect(combat.hitFlash).toBeGreaterThan(0)
})

it('hits cover when the crosshair can see the dummy but the staff cannot', () => {
  const combat = createCombat()
  const player = createPlayer({ x: 1.4, y: 0, z: 6 })
  const eye = { x: 2.6, y: 1.3, z: 10 }
  const length = Math.hypot(2.6, 16.5)
  queueBolt(combat)
  updateCombat(combat, player, { eye, direction: { x: 2.6 / length, y: 0, z: -16.5 / length }, yaw: 0 })
  for (let i = 0; i < 10; i++) updateCombat(combat, player)
  expect(combat.impact?.z).toBeCloseTo(5.5)
  expect(combat.hits).toBe(0)
  expect(combat.bolts).toHaveLength(0)
})

it('blocks the cast when the staff clips a pillar', () => {
  const combat = createCombat()
  const player = createPlayer({ x: -2.82, y: 0, z: 3 })
  queueBolt(combat)
  updateCombat(combat, player, aim)
  expect(combat.impact?.x).toBeCloseTo(-2.5)
  expect(combat.bolts).toHaveLength(0)
})

it('allows a miss and expires the projectile at the wall', () => {
  const combat = createCombat()
  const player = createPlayer(starts[0])
  queueBolt(combat)
  updateCombat(combat, player, { ...aim, direction: { x: 0, y: 0, z: 1 }, yaw: Math.PI })
  for (let i = 0; i < 45; i++) updateCombat(combat, player)
  expect(combat.impact?.z).toBeCloseTo(20)
  expect(combat.bolts).toHaveLength(0)
  expect(combat.hits).toBe(0)
})

it.each([[12, 1], [13, 0]])('resolves a click %i ticks before landing', (ticks, shots) => {
  const combat = createCombat()
  const player = createPlayer(starts[0])
  const landing = { ...player.position, z: player.position.z - ticks * settings.burst * step }
  queueBolt(combat)
  for (let i = 0; i < ticks; i++) {
    simulate(player, idle, i === 0 ? [landing] : undefined)
    updateCombat(combat, player, aim)
    if (!player.grounded) expect(combat.bolts).toHaveLength(0)
  }
  expect(player.grounded).toBe(true)
  expect(combat.bolts).toHaveLength(shots)
  expect(combat.buffered).toBe(0)
})

it('buffers one follow-up during cooldown and does not repeat without input', () => {
  const combat = createCombat()
  const player = createPlayer({ x: dummy.x, y: 0, z: 10 })
  queueBolt(combat)
  updateCombat(combat, player, aim)
  const cooldown = combat.cooldown
  for (let i = 1; i < cooldown; i++) {
    queueBolt(combat)
    updateCombat(combat, player, aim)
    expect(combat.bolts).toHaveLength(1)
  }
  updateCombat(combat, player, aim)
  expect(combat.bolts).toHaveLength(2)
  for (let i = 0; i < 120; i++) updateCombat(combat, player, aim)
  expect(combat.hits).toBe(2)
})

it('restores dummy health after six hits without losing the practice count', () => {
  const combat = createCombat()
  const player = createPlayer({ x: dummy.x, y: 0, z: 10 })
  for (let cast = 0; cast < 6; cast++) {
    queueBolt(combat)
    updateCombat(combat, player, aim)
    for (let i = 1; i < bolt.cooldown / step; i++) updateCombat(combat, player)
  }
  for (let i = 0; i < 60; i++) updateCombat(combat, player)
  expect(combat.hits).toBe(6)
  expect(combat.health).toBe(maxHealth)
})
