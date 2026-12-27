import { expect, it } from 'vitest'
import { courtyard } from './arena'
import { createCombat, queuePrimary, queueSlam, reverse, updateCombat, type Mode } from './combat'
import { markTicks, rechargeTicks, simulate, type Mobility } from './movement'
import { propulsionTarget } from './propulsion'
import { chest, refraction, scatter } from './spells'

const idle = { x: 0, y: 0, z: 0 }

function practice(mode: Mode) {
  const combat = createCombat(mode, courtyard, 'Battlemage')
  const { player, opponent } = combat
  function advance(ticks: number) {
    for (let i = 0; i < ticks; i++) {
      simulate(player, idle)
      updateCombat(combat)
    }
  }
  return { player, opponent, combat, advance }
}

it('lets the Battlemage pursue the mobile dummy onto a ledge', () => {
  const { player, opponent, advance } = practice('Mobile')
  advance(630)
  player.mark = markTicks
  const target = propulsionTarget(player, 'opponent', opponent.position, { forward: 1, side: 0, yaw: 0 })
  expect(target?.kind).toBe('opponent')
  simulate(player, idle, target)
  advance(100)
  expect(player.grounded).toBe(true)
  expect(player.position.y).toBe(3)
  const gap = Math.hypot(player.position.x - opponent.position.x, player.position.z - opponent.position.z)
  expect(gap).toBeGreaterThanOrEqual(2)
  expect(gap).toBeLessThanOrEqual(3)
})

it('can reverse an incoming bolt at the opponent burst distance', () => {
  const { combat, player, advance } = practice('Attacking')
  player.position.z = 2.5
  advance(240)
  expect(combat.bolts).toHaveLength(1)
  reverse(player)
  updateCombat(combat)
  advance(40)
  expect(combat.opponent.health).toBe(85)
  expect(player.mark).toBeGreaterThan(0)
  expect(player.health).toBe(100)
  expect(combat.bolts).toHaveLength(0)
})

it('shares one block across the whole fan and keeps its damage and push', () => {
  const { combat, player, opponent, advance } = practice('Passive')
  queuePrimary(player)
  updateCombat(combat, { eye: chest(player.position), direction: { ...idle, z: -1 }, yaw: 0 })
  advance(60)
  const shot = (x: number, z: number) => ({
    kind: 'refraction' as const, hostile: true, age: 0,
    position: { x, y: 1.1, z }, velocity: { ...idle, z: refraction.speed },
  })
  const second = shot(0, 3.75)
  combat.bolts.push(second, shot(-1.8, 4.05))
  advance(1)
  expect(combat.bolts).toEqual([second])
  expect(combat.clash?.kind).toBe('Blocked')
  expect(player.mark).toBe(0)
  advance(140)
  expect(player.health).toBe(100 - refraction.damage)
  expect(opponent.health).toBe(100 - scatter.damage)
  expect(opponent.position.z).toBeLessThan(0)
})

it('blocks an incoming bolt on the same tick that Slam displaces the dummy', () => {
  const { player, opponent, combat, advance } = practice('Attacking')
  player.position.z = 2.5
  advance(240)
  queueSlam(player)
  advance(1)
  expect(combat.clash?.kind).toBe('Blocked')
  expect(combat.bolts).toHaveLength(0)
  expect(player.health).toBe(100)
  expect(opponent.velocity.z).toBeLessThan(0)
})

it('redirects immediately and recharges sequentially without restarting the first timer', () => {
  const { player, advance } = practice('Passive')
  const first: Mobility = { kind: 'platform', path: [{ x: 9, y: 0, z: 13 }] }
  const second: Mobility = { kind: 'platform', path: [{ x: -3, y: 0, z: 13 }] }
  simulate(player, idle, first)
  advance(9)
  const before = player.position.x
  simulate(player, idle, second)
  expect(player.position.x).toBeLessThan(before)
  simulate(player, idle, first)
  expect(player.path).toEqual(second.path)
  advance(rechargeTicks - 12)
  expect(player.charges).toBe(0)
  expect(player.position).toEqual(second.path[0])
  advance(1)
  expect(player.charges).toBe(1)
  advance(rechargeTicks)
  expect(player.charges).toBe(2)
})
