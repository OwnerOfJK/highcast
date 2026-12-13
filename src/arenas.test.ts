import { expect, it } from 'vitest'
import { gauntlet, hunt, practice, type Arena, type Vector } from './arena'
import { activeEnemies, canCast, createCombat, queueBolt, queueSlam, roundTicks, updateCombat } from './combat'
import { createPlayer, hoverTicks, simulate, step, targetBurst } from './movement'
import { counterTicks, disableTicks, escapeCueTicks, windupTicks } from './opponents'

const idle = { x: 0, y: 0, z: 0 }

function session(arena: Arena) {
  const player = createPlayer(arena.start, arena)
  const combat = createCombat('Attacking', arena)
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
  advance(roundTicks + 1)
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
  queueBolt(combat)
  expect(updateCombat(combat, player, { eye, direction, yaw: 0 })).toBe(true)
  advance(hoverTicks - 1)
  expect(canCast(player)).toBe(true)
  advance(2)
  expect(player.position.y).toBeLessThan(anchor.y)
  expect(canCast(player)).toBe(false)
})

it('redirects immediately from a suspended anchor and takes no free third charge', () => {
  const { player, advance } = session(gauntlet)
  simulate(player, idle, [gauntlet.anchors[0]])
  advance(45)
  expect(player.hover).toBeGreaterThan(0)
  simulate(player, idle, [gauntlet.anchors[1]])
  expect(player.hover).toBe(0)
  expect(player.velocity.z).toBeLessThan(0)
  advance(65)
  expect(player.position).toEqual(gauntlet.anchors[1])
  expect(player.charges).toBe(0)
})

it('keeps Slam armed until the first landing after a hover', () => {
  const { player, combat, advance } = session(gauntlet)
  simulate(player, idle, [gauntlet.anchors[0]])
  advance(40)
  expect(player.hover).toBeGreaterThan(0)
  queueSlam(combat, 0)
  advance(hoverTicks)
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
  advance(roundTicks)
  expect(combat.result).toBe('Defeated')
  expect(combat.ticksLeft).toBeGreaterThan(0)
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

it('wins Gauntlet by strafing for 30 seconds and starts a fresh round on reset', () => {
  const { combat, advance } = session(gauntlet)
  const right = { x: 1, y: 0, z: 0 }
  const left = { x: -1, y: 0, z: 0 }
  advance(120, right)
  for (let i = 0; i < 7; i++) {
    advance(240, left)
    advance(240, right)
  }
  advance(119, left)
  expect(combat.result).toBe('')
  expect(combat.ticksLeft).toBe(1)
  advance(1)
  expect(combat.result).toBe('Survived')
  expect(combat.playerHealth).toBeGreaterThan(0)
  expect(combat.playerHealth).toBeLessThan(100)
  expect(roundTicks * step).toBe(30)
  expect(session(gauntlet).combat.ticksLeft).toBe(roundTicks)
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
  advance(120)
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
  queueSlam(combat, 0)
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
  const remaining = combat.ticksLeft
  for (let i = 0; i < 150; i++) updateCombat(combat, player)
  expect(combat.opponent.health).toBe(0)
  expect(combat.ticksLeft).toBe(remaining)
})

it('uses varied escape routes and ends Hunt when time runs out', () => {
  const { combat, advance } = session(hunt)
  const destinations = new Set<string>()
  for (let i = 0; i < roundTicks; i++) {
    advance(1)
    const enemy = combat.opponent
    if (enemy.grounded) destinations.add(JSON.stringify(enemy.position))
  }
  expect(destinations.size).toBeGreaterThanOrEqual(5)
  expect(combat.result).toBe('Time expired')
})
