import { expect, it } from 'vitest'
import { gauntlet, hunt, type Arena, type Vector } from './arena'
import { createCombat, queuePrimary, queueSlam, rupture, slam, updateCombat } from './combat'
import { createPlayer, hoverTicks, simulate, step, targetBurst } from './movement'
import { disableTicks, escapeCueTicks } from './opponents'

const idle = { x: 0, y: 0, z: 0 }

function session(arena: Arena) {
  const player = createPlayer(arena.start, arena)
  const combat = createCombat('Attacking', arena, 'Stormcaller')
  function advance(ticks: number, walk = idle) {
    for (let i = 0; i < ticks && !combat.result; i++) {
      simulate(player, walk)
      updateCombat(combat, player)
    }
  }
  function strike(point: Vector, count: number) {
    for (let i = 0; i < count; i++) {
      combat.bolts.push({ kind: 'bolt', age: 0, position: { ...point, y: point.y + 1 }, velocity: idle })
    }
    advance(1)
  }
  return { player, combat, advance, strike }
}

it('locks on to a suspended rune, casts, then drops after 750 ms', () => {
  const { player, combat, advance } = session(gauntlet)
  const anchor = gauntlet.anchors[0]
  const eye = { ...anchor, z: 15, y: anchor.y + 0.8 }
  const direction = { x: 0, y: 0, z: -1 }
  const target = targetBurst(player.position, eye, direction, [], gauntlet)
  expect(target?.kind).toBe('anchor')
  simulate(player, idle, target?.path)
  for (let i = 0; i < 80 && player.path.length; i++) advance(1)
  expect(player.position).toEqual(anchor)
  expect(player.hover * step).toBe(0.75)
  expect(player.grounded).toBe(false)
  queuePrimary(combat)
  expect(updateCombat(combat, player, { eye, direction, yaw: 0 })).toBe(true)
  advance(hoverTicks - 1)
  expect(player.hover).toBe(1)
  advance(2)
  expect(player.position.y).toBeLessThan(anchor.y)
  queuePrimary(combat)
  expect(updateCombat(combat, player, { eye, direction, yaw: 0 })).toBe(true)
})

it('pushes a wizard off a balcony and keeps it at the landing until respawn', () => {
  const { player, combat, advance, strike } = session(gauntlet)
  const pyro = combat.enemies[1]
  const start = { ...pyro.position }
  player.position = { ...start, x: start.x - 2.5 }
  queueSlam(combat)
  advance(1 / step)
  expect(pyro.position.x).toBeCloseTo(start.x + slam.push)
  expect(pyro.position.y).toBe(0)
  expect(pyro.grounded).toBe(true)
  const landing = { ...pyro.position }
  advance(1 / step)
  expect(pyro.position).toEqual(landing)
  strike(landing, 5)
  expect(pyro.disabled).toBeGreaterThan(0)
  advance(disableTicks)
  expect(pyro.position).toEqual(start)
  expect(pyro.health).toBe(100)
})

it('keeps Gauntlet running past 30 seconds until the player falls', () => {
  const { combat, advance } = session(gauntlet)
  const right = { x: 1, y: 0, z: 0 }
  const left = { x: -1, y: 0, z: 0 }
  advance(1 / step, right)
  for (let i = 0; i < 8; i++) {
    advance(2 / step, left)
    advance(2 / step, right)
  }
  expect(combat.result).toBe('')
  expect(combat.playerHealth).toBeGreaterThan(0)
  advance(30 / step)
  expect(combat.result).toBe('Defeated')
  expect(session(gauntlet).combat.playerHealth).toBe(100)
})

it('telegraphs an escape, commits to it, and leaves a delayed trap behind', () => {
  const { combat, player, advance } = session(hunt)
  const runner = combat.opponent
  const start = { ...runner.position }
  advance(runner.attackIn - escapeCueTicks)
  const destination = runner.escape?.at(-1)
  expect(destination).toBeDefined()
  player.position = { ...start }
  advance(escapeCueTicks)
  expect(combat.hazard?.target.point).toEqual(start)
  expect(runner.path.at(-1)).toEqual(destination)
  advance(rupture.delay)
  expect(combat.playerHealth).toBe(80)
  expect(runner.position).toEqual(destination)
  expect(player.velocity.y).toBeGreaterThan(0)
})

it('keeps the runner escaping past 30 seconds and allows a later victory', () => {
  const { combat, player, advance, strike } = session(hunt)
  advance(30 / step)
  const destinations = new Set<string>()
  for (let i = 0; i < 30 / step; i++) {
    advance(1)
    const enemy = combat.opponent
    if (enemy.grounded) destinations.add(JSON.stringify(enemy.position))
  }
  expect(combat.result).toBe('')
  expect(destinations.size).toBeGreaterThanOrEqual(5)
  strike(combat.opponent.position, 6)
  expect(combat.result).toBe('Captured')
  for (let i = 0; i < 150; i++) updateCombat(combat, player)
  expect(combat.opponent.health).toBe(0)
})
