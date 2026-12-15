import { expect, it } from 'vitest'
import type { Vector } from './arena'
import { createCombat, dummy, queuePrimary, queueSlam, slam, updateCombat, type Projectile } from './combat'
import { createPlayer, simulate } from './movement'

const idle = { x: 0, y: 0, z: 0 }
const spawn = { x: 5, y: 0, z: 9 }

function shot(kind: Projectile['kind'], z: number, speed: number): Projectile {
  return { kind, age: 0, position: { x: 5, y: 1, z }, velocity: { x: 0, y: 0, z: speed } }
}

function fight(position: Vector = spawn) {
  const combat = createCombat('Attacking', undefined, 'Stormcaller')
  const player = createPlayer(position)
  function advance(ticks = 1) {
    for (let i = 0; i < ticks; i++) {
      simulate(player, idle)
      updateCombat(combat, player)
    }
  }
  return { combat, player, advance }
}

it('allows a surviving Fireball to hit the player later in the same step', () => {
  const { combat, advance } = fight()
  combat.bolts.push(shot('hostileFire', 7.6, 150), shot('bolt', 8.4, -28))
  advance()
  expect(combat.playerHealth).toBe(75)
  expect(combat.bolts).toHaveLength(0)
  expect(combat.explosion).toBeDefined()
})

it('can intercept a real return shot by casting back at the dummy', () => {
  const { player, combat, advance } = fight({ x: dummy.x, y: 0, z: 10 })
  advance(combat.opponent.attackIn)
  expect(combat.bolts[0].kind).toBe('enemy')
  queuePrimary(combat)
  updateCombat(combat, player, { eye: { x: dummy.x, y: 1.15, z: 15 }, direction: { ...idle, z: -1 }, yaw: 0 })
  advance(50)
  expect(combat.clash?.kind).toBe('Clash')
  expect(combat.bolts).toHaveLength(0)
  expect(combat.playerHealth).toBe(100)
  expect(combat.opponent.health).toBe(100)
})

it('blocks multiple incoming shots on the impact tick and leaves outgoing spells intact', () => {
  const { combat, advance } = fight()
  const own = shot('bolt', 8, -28)
  const departing = shot('enemy', 7, -17)
  combat.bolts.push(shot('enemy', 8.5, 17), shot('hostileFire', 6, 17), own, departing)
  queueSlam(combat)
  advance()
  expect(combat.bolts).toEqual([own, departing])
  expect(combat.slamCooldown).toBe(slam.cooldown)
  expect(combat.playerHealth).toBe(100)
  expect(combat.explosion).toBeUndefined()
  expect(combat.clash?.kind).toBe('Blocked')
})
