import { expect, it } from 'vitest'
import { starts } from './arena'
import { createCombat, dummy, queuePrimary, updateCombat, windupTicks, type Mode } from './combat'
import { createPlayer, rechargeTicks, rollTicks, simulate, step, targetBurst } from './movement'

const idle = { x: 0, y: 0, z: 0 }
const right = { x: 1, y: 0, z: 0 }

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

it('warns for 600 ms, then releases every two seconds for 15 damage', () => {
  const { combat, advance } = practice()
  advance(167)
  expect(combat.opponent.lockedAim).toBeUndefined()
  advance(1)
  expect(combat.opponent.lockedAim).toBeDefined()
  expect(windupTicks * step).toBeCloseTo(0.6)
  advance(71)
  expect(combat.bolts).toHaveLength(0)
  advance(1)
  expect(combat.opponent.lockedAim).toBeUndefined()
  expect(combat.bolts[0].kind).toBe('enemy')
  advance(160)
  expect(combat.playerHealth).toBe(85)
  expect(combat.damageFlash).toBeGreaterThan(0)
  advance(80)
  expect(combat.bolts[0].age).toBe(0)
})

it('does not track a sidestep after the warning starts', () => {
  const { combat, player, advance } = practice()
  advance(168)
  player.position.x += 3
  advance(260)
  expect(combat.playerHealth).toBe(100)
})

it('blocks incoming shots with cover', () => {
  const { combat, player, advance } = practice()
  player.position.x = -1
  advance(410)
  expect(combat.playerHealth).toBe(100)
  expect(combat.impact?.x).toBeCloseTo(2.5)
})

it('keeps passive practice still and safe', () => {
  const { combat, advance } = practice('Passive')
  advance(1200)
  expect(combat.playerHealth).toBe(100)
  expect(combat.opponent.position).toEqual(dummy)
  expect(combat.bolts).toHaveLength(0)
})

it('completes repeated mobile circuits with safe landings', () => {
  const { player, combat, advance } = practice('Mobile')
  player.position.x = -18
  advance(150)
  for (const height of [4, 6, 10, 6, 0, 4, 6, 10, 6, 0]) {
    advance(480)
    expect(combat.opponent.position.y).toBe(height)
    expect(combat.opponent.grounded).toBe(true)
  }
  expect(combat.opponent.position).toEqual(dummy)
})

it('clears the ledge with the full width of the moving dummy', () => {
  const { combat, advance } = practice('Mobile')
  advance(480)
  const target = combat.opponent
  const platform = target.arena.platforms[1]
  while (target.position.y < platform.max.y && target.path.length) {
    expect(target.position.z + 0.575).toBeLessThanOrEqual(platform.min.z)
    advance(1)
  }
  expect(target.position.y).toBe(platform.max.y)
})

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

it('rolls 3.5 m in the initial direction, preserving aim and both charges', () => {
  const { combat, player } = practice()
  const start = player.position.x
  simulate(player, idle, undefined, right)
  queuePrimary(combat)
  expect(updateCombat(combat, player, { eye: { x: 3, y: 2, z: 18 }, direction: right, yaw: -Math.PI / 2 })).toBe(true)
  for (let i = 1; i < rollTicks; i++) simulate(player, { ...right, x: -1 })
  expect(player.position.x - start).toBeCloseTo(3.5)
  expect(player.charges).toBe(2)
  simulate(player, idle, undefined, right)
  expect(player.rollRemaining).toBe(0)
})

it.each([[18, 100], [19, 85]])('checks invulnerability on roll tick %i', (tick, health) => {
  const { combat, player } = practice()
  simulate(player, idle, undefined, right)
  for (let i = 1; i < tick; i++) simulate(player, idle)
  combat.bolts.push({ position: { ...player.position, y: 1 }, velocity: right, age: 0, kind: 'enemy' })
  updateCombat(combat, player)
  expect(combat.playerHealth).toBe(health)
  expect(combat.bolts).toHaveLength(0)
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

it('stops at a pillar and allows the next roll after 750 ms', () => {
  const { player, advance } = practice()
  player.position = { x: -3, y: 0, z: 3 }
  simulate(player, idle, undefined, right)
  advance(88)
  expect(player.position.x).toBeCloseTo(-2.82)
  simulate(player, idle, undefined, right)
  expect(player.rollRemaining).toBe(0)
  simulate(player, idle, undefined, right)
  expect(player.rollRemaining).toBe(rollTicks)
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
