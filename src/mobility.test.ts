import { expect, it } from 'vitest'
import { duel, type Vector } from './arena'
import { createPlayer, orbitTicks, rechargeTicks, simulate } from './movement'
import { mobilityTarget, targetRune } from './runes'

const idle = { x: 0, y: 0, z: 0 }
const forward = { ...idle, z: -1 }
const aim = { eye: { x: 0, y: 1.45, z: 12 }, direction: forward, yaw: 0 }
const enemy = { x: 0, y: 0, z: -12 }

function rush(opponent = enemy) {
  const p = createPlayer(duel.start, duel)
  const lock = mobilityTarget(p, 'Battlemage', aim, [opponent], 0)
  expect(lock?.kind).toBe('opponent')
  simulate(p, idle, lock)
  return p
}

it('spends a second charge to vault above the locked opponent and land on the far side', () => {
  const p = rush()
  for (let i = 0; i < 80; i++) simulate(p, idle)
  const second = mobilityTarget(p, 'Battlemage', aim, [enemy], 0)
  expect(second?.kind).toBe('vault')
  simulate(p, idle, second)
  expect(p.charges).toBe(0)
  expect(p.recharge).toBe(81)
  let height = 0
  for (let i = 0; i < 90; i++) {
    simulate(p, idle)
    if (Math.abs(p.position.z - enemy.z) < 0.6) height = Math.max(height, p.position.y)
  }
  expect(height).toBeGreaterThan(2.2)
  expect(p.position).toEqual({ x: 0, y: 0, z: -14.5 })
  expect(p.grounded).toBe(true)
})

it('rejects a vault into the perimeter without spending the second charge', () => {
  const opponent = { x: 0, y: 0, z: -44 }
  const p = createPlayer({ ...idle, z: -20 }, duel)
  const view = { ...aim, eye: { ...aim.eye, z: -20 } }
  simulate(p, idle, mobilityTarget(p, 'Battlemage', view, [opponent], 0))
  expect(p.approach).toEqual(opponent)
  expect(mobilityTarget(p, 'Battlemage', view, [opponent], 0)).toBeUndefined()
  expect(p.charges).toBe(1)
})

it('keeps the original vault destination when a rival runs beyond the lock', () => {
  const target = { ...enemy }
  const p = rush(target)
  target.z -= 4
  const vault = mobilityTarget(p, 'Battlemage', aim, [target], 0)
  expect(vault?.kind).toBe('vault')
  simulate(p, idle, vault)
  expect(p.path.at(-1)).toEqual({ x: 0, y: 0, z: -14.5 })
})

it('launches backward relative to the camera and steers without turning the camera', () => {
  const p = createPlayer(duel.start, duel)
  const move = mobilityTarget(p, 'Pyromancer', aim, [], 0)
  simulate(p, idle, move)
  expect(p.velocity.z).toBeGreaterThan(0)
  expect(p.grounded).toBe(false)
  expect(p.invulnerable).toBe(false)
  for (let i = 0; i < 55; i++) simulate(p, { ...idle, x: -1 })
  expect(p.position.y).toBeGreaterThan(3)
  expect(p.position.x).toBeLessThan(-2)
  for (let i = 0; i < 90; i++) simulate(p, idle)
  expect(p.grounded).toBe(true)
  expect(p.backdraft).toBeUndefined()
  expect(p.charges).toBe(1)
})

it('orbits either way around the same rune and releases for free, preserving momentum', () => {
  const swings = [-1, 1].map(side => {
    const p = createPlayer(duel.start, duel)
    p.charges = 1
    const action = mobilityTarget(p, 'Stormcaller', aim, [], side)
    expect(action?.kind).toBe('orbit')
    simulate(p, idle, action)
    for (let i = 0; i < orbitTicks / 3; i++) simulate(p, idle)
    expect(p.position.y).toBeGreaterThan(3)
    expect(p.charges).toBe(0)
    const release = mobilityTarget(p, 'Stormcaller', aim, [], side)
    expect(release?.kind).toBe('release')
    simulate(p, idle, release)
    expect(p.orbit).toBeUndefined()
    expect(Math.hypot(p.velocity.x, p.velocity.z)).toBeGreaterThan(4)
    for (let i = p.recharge; i < rechargeTicks; i++) simulate(p, idle)
    expect(p.charges).toBe(1)
    expect(p.grounded).toBe(true)
    return p.position.x
  })
  expect(swings[0]).toBeLessThan(0)
  expect(swings[1]).toBeCloseTo(-swings[0])
})

it('requires a visible rune, including when a link is hidden by a pillar', () => {
  const p = createPlayer({ x: 19, y: 0, z: 23 }, duel)
  const eye = { ...p.position, y: 1.45 }
  const hidden: Vector = { x: 19, y: 2, z: 12 }
  const view = { eye, direction: { x: 0, y: -1, z: 0 }, yaw: 0 }
  expect(targetRune(p, view)).toBeUndefined()
  expect(mobilityTarget(p, 'Stormcaller', view, [], 0, hidden)).toBeUndefined()
  const pastCover = { ...view, eye: { x: 19, y: 1.45, z: 13 } }
  expect(mobilityTarget(p, 'Stormcaller', pastCover, [], 0, hidden)).toBeUndefined()
  expect(p.charges).toBe(2)
})
