import { expect, it } from 'vitest'
import { gauntlet, hunt, practice, type Arena, type Vector } from './arena'
import { activeEnemies, createCombat, queuePrimary, queueRupture, queueSlam, rupture, slam, targetRupture, updateCombat } from './combat'
import { createPlayer, hoverTicks, simulate, step, targetBurst } from './movement'
import { counterTicks, disableTicks, escapeCueTicks, windupTicks } from './opponents'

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

it('keeps Free Practice untimed with a respawning target', () => {
  const { combat, strike, advance } = session(practice)
  combat.mode = 'Passive'
  strike(combat.opponent.position, 6)
  advance(60 / step)
  expect(combat.result).toBe('')
  expect(combat.opponent.health).toBe(100)
  expect(combat.hits).toBe(6)
})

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

it('redirects immediately from a suspended anchor and takes no free third charge', () => {
  const { player, advance } = session(gauntlet)
  simulate(player, idle, [gauntlet.anchors[0]])
  advance(60)
  expect(player.hover).toBeGreaterThan(0)
  simulate(player, idle, [gauntlet.anchors[1]])
  expect(player.hover).toBe(0)
  expect(player.velocity.z).toBeLessThan(0)
  advance(90)
  expect(player.position).toEqual(gauntlet.anchors[1])
  expect(player.charges).toBe(0)
})

it('keeps Slam armed until the first landing after a hover', () => {
  const { player, combat, advance } = session(gauntlet)
  simulate(player, idle, [gauntlet.anchors[0]])
  for (let i = 0; i < 80 && player.path.length; i++) advance(1)
  expect(player.hover).toBe(hoverTicks)
  queueSlam(combat)
  advance(hoverTicks + 1)
  expect(combat.shockwave).toBeUndefined()
  expect(player.velocity.y).toBeLessThan(0)
  advance(70)
  expect(combat.shockwave?.point).toEqual({ x: 0, y: 0, z: 6 })
})

it('keeps an anchor behind a column out of reach', () => {
  const start = { x: -7, y: 0, z: 16 }
  const eye = { ...start, y: 4 }
  const anchor = gauntlet.anchors[2]
  const length = Math.hypot(anchor.x - eye.x, anchor.y - eye.y, anchor.z - eye.z)
  const direction = { x: (anchor.x - eye.x) / length, y: (anchor.y - eye.y) / length, z: (anchor.z - eye.z) / length }
  expect(targetBurst(start, eye, direction, [], gauntlet)).toBeUndefined()
})

it('keeps rolls and walking inside the curved observatory wall', () => {
  const { player, advance } = session(hunt)
  player.position = { x: 16, y: 0, z: 18 }
  const diagonal = { x: 0.6, y: 0, z: 0.8 }
  simulate(player, idle, undefined, diagonal)
  advance(120, diagonal)
  expect(Math.hypot(player.position.x, player.position.z)).toBeCloseTo(24.68)
  expect(player.grounded).toBe(true)
})

it('staggers three distinct attacks and defeats a stationary player', () => {
  const { combat, advance } = session(gauntlet)
  const [arcane, pyro, earth] = combat.enemies
  expect(combat.enemies.map(enemy => enemy.position.y)).toEqual([0, 5, 9])
  advance(192 - windupTicks)
  expect(arcane.lockedAim).toBeDefined()
  expect(pyro.lockedAim).toBeUndefined()
  advance(96)
  expect(combat.bolts[0].kind).toBe('enemy')
  expect(pyro.lockedAim).toBeDefined()
  advance(windupTicks)
  expect(combat.bolts.some(shot => shot.kind === 'hostileFire')).toBe(true)
  advance(96)
  expect(combat.hazard?.age).toBe(0)
  expect(earth.position.y).toBe(9)
  advance(15 / step)
  expect(combat.result).toBe('Defeated')
  expect(combat.playerHealth).toBe(0)
})

it.each([0, 1, 2])('launches Gauntlet wizard %i and lands it back on the same level', index => {
  const { combat, advance } = session(gauntlet)
  const enemy = combat.enemies[index]
  const start = { ...enemy.position }
  const eye = { ...start, y: start.y + 1 }
  queueRupture(combat, targetRupture(eye, { x: 0, y: -1, z: 0 }, gauntlet))
  advance(rupture.delay + 1)
  expect(enemy.health).toBe(100 - rupture.damage)
  expect(enemy.velocity.y).toBeGreaterThan(0)
  advance(Math.round(0.48 / step))
  expect(enemy.position.y).toBeCloseTo(start.y + rupture.height, 2)
  advance(Math.round(0.6 / step))
  expect(enemy.grounded).toBe(true)
  expect(enemy.position).toEqual(start)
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

it('falls when only the last step of a diagonal Slam clears the balcony', () => {
  const { player, combat, advance } = session(gauntlet)
  const earth = combat.enemies[2]
  const { x, y, z } = earth.position
  const angle = 59 * Math.PI / 180
  player.position = { x: x + 1.5 * Math.cos(angle), y, z: z + 1.5 * Math.sin(angle) }
  queueSlam(combat)
  advance(slam.duration - 1)
  expect(earth.grounded).toBe(true)
  advance(1)
  expect(earth.grounded).toBe(false)
  advance(1 / step)
  expect(earth.position.y).toBe(0)
})

it('clears unfinished knockback when a wizard is defeated in midair', () => {
  const { player, combat, advance, strike } = session(gauntlet)
  const earth = combat.enemies[2]
  const start = { ...earth.position }
  player.position = { ...start, x: start.x + 2.5 }
  queueSlam(combat)
  advance(slam.duration - 5)
  expect(earth.grounded).toBe(false)
  expect(earth.pushRemaining).toBeGreaterThan(0)
  strike(earth.position, 5)
  expect(earth.disabled).toBeGreaterThan(0)
  advance(disableTicks + slam.duration)
  expect(earth.health).toBe(100)
  expect(earth.position).toEqual(start)
  expect(earth.grounded).toBe(true)
  expect(earth.velocity).toEqual(idle)
  expect(earth.pushRemaining).toBe(0)
})

it('temporarily silences the wizard actually hit and removes it from locks', () => {
  const { combat, strike, advance } = session(gauntlet)
  const [other, pyro] = combat.enemies
  advance(220)
  expect(pyro.lockedAim).toBeDefined()
  strike(pyro.position, 6)
  expect(pyro.lockedAim).toBeUndefined()
  expect(other.health).toBe(100)
  expect(pyro.disabled).toBeGreaterThan(0)
  expect(activeEnemies(combat)).not.toContain(pyro)
  advance(100)
  expect(combat.bolts.some(shot => shot.kind === 'hostileFire')).toBe(false)
  advance(disableTicks - 100)
  expect(pyro.health).toBe(100)
  expect(pyro.disabled).toBe(0)
  expect(activeEnemies(combat)).toContain(pyro)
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

it('warns before pushing a close pursuer while leaving time to dodge', () => {
  const { combat, player, advance } = session(hunt)
  player.position = { x: 2, y: 6, z: 6 }
  advance(counterTicks)
  expect(combat.playerHealth).toBe(100)
  advance(1)
  expect(combat.playerHealth).toBe(86)
  advance(15)
  expect(player.position.x).toBeGreaterThan(4)
})

it('allows a close pursuer to interrupt a defense with Slam', () => {
  const { combat, player, advance } = session(hunt)
  player.position = { x: 2, y: 6, z: 6 }
  advance(20)
  queueSlam(combat)
  advance(counterTicks)
  expect(combat.opponent.health).toBe(76)
  expect(combat.playerHealth).toBe(100)
})

it('gives the runner a way out after a knockback under a low gallery', () => {
  const { combat, advance } = session(hunt)
  const runner = combat.opponent
  runner.position = { x: -21, y: 0, z: 0 }
  runner.attackIn = escapeCueTicks
  runner.pushRemaining = 2
  advance(2)
  expect(runner.escape?.at(-1)).toEqual(idle)
  advance(escapeCueTicks + 120)
  expect(runner.position).toEqual(idle)
  expect(runner.grounded).toBe(true)
})

it('ends Hunt immediately on a kill without restoring the runner', () => {
  const { combat, player, strike } = session(hunt)
  strike(combat.opponent.position, 6)
  expect(combat.result).toBe('Captured')
  for (let i = 0; i < 150; i++) updateCombat(combat, player)
  expect(combat.opponent.health).toBe(0)
  expect(combat.result).toBe('Captured')
})

it('keeps the runner escaping past 30 seconds and allows a later victory', () => {
  const { combat, advance, strike } = session(hunt)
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
})
