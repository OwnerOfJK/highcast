import { expect, it } from 'vitest'
import { starts } from './arena'
import { createCombat, dummy, queuePrimary, updateCombat, type Mode } from './combat'
import { createPlayer, rechargeTicks, simulate, targetBurst } from './movement'

const idle = { x: 0, y: 0, z: 0 }

function practice(mode: Mode = 'Attacking') {
  const combat = createCombat(mode, undefined, 'Stormcaller')
  const player = createPlayer(starts[0])
  function advance(ticks: number) {
    for (let i = 0; i < ticks; i++) {
      simulate(player, idle)
      updateCombat(combat, player)
    }
  }
  return { player, combat, advance }
}

it('lets the player chase and hit the dummy on its new platform', () => {
  const { player, combat, advance } = practice('Mobile')
  advance(630)
  const opponent = combat.opponent.position
  const eye = { x: 1, y: 1, z: 19 }
  const direction = { x: 0, y: 4 / Math.hypot(4, 17), z: -17 / Math.hypot(4, 17) }
  const target = targetBurst(player.position, eye, direction, opponent)
  expect(target?.kind).toBe('opponent')
  queuePrimary(combat)
  simulate(player, idle, target?.path)
  expect(updateCombat(combat, player, { eye, direction, yaw: 0 })).toBe(true)
  advance(65)
  expect(combat.hits).toBe(1)
  expect(player.grounded).toBe(true)
  expect(player.position.y).toBe(4)
  expect(Math.hypot(player.position.x - opponent.x, player.position.z - opponent.z)).toBeCloseTo(2.5)
})

it('can roll through an incoming bolt at the opponent burst distance', () => {
  const { combat, player, advance } = practice()
  player.position = { ...dummy, z: dummy.z + 2.5 }
  advance(240)
  simulate(player, idle, undefined, { x: 0, y: 0, z: -1 })
  updateCombat(combat, player)
  advance(18)
  expect(combat.playerHealth).toBe(100)
  expect(combat.bolts).toHaveLength(0)
})

it('redirects immediately and recharges sequentially without restarting the first timer', () => {
  const player = createPlayer(starts[0])
  const first = { x: 9, y: 0, z: 15 }
  const second = { x: -3, y: 0, z: 15 }
  simulate(player, idle, [first])
  for (let i = 1; i < 10; i++) simulate(player, idle)
  const before = player.position.x
  simulate(player, idle, [second])
  expect(player.position.x).toBeLessThan(before)
  expect(player.charges).toBe(0)
  simulate(player, idle, [first])
  expect(player.path).toEqual([second])
  for (let i = 12; i < rechargeTicks; i++) simulate(player, idle)
  expect(player.charges).toBe(0)
  expect(player.position).toEqual(second)
  simulate(player, idle)
  expect(player.charges).toBe(1)
  for (let i = 0; i < rechargeTicks; i++) simulate(player, idle)
  expect(player.charges).toBe(2)
})
