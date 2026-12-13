import { describe, expect, it } from 'vitest'
import { starts, type Vector } from './arena'
import { createPlayer, freeDash, settings, simulate, step, targetPlatform } from './movement'

const idle = { x: 0, y: 0, z: 0 }
const forward = { x: 0, y: 0, z: -1 }
const up = { x: 0, y: 1, z: 0 }

function towards(eye: Vector, target: Vector) {
  const x = target.x - eye.x
  const y = target.y - eye.y
  const z = target.z - eye.z
  const length = Math.hypot(x, y, z)
  return { x: x / length, y: y / length, z: z / length }
}

describe('free dash', () => {
  it('moves immediately in a straight line and falls only after the dash', () => {
    const player = createPlayer({ x: 4, y: 0, z: 15 })
    const direction = { x: 0, y: 0.6, z: -0.8 }
    simulate(player, idle, freeDash(player, direction))
    expect(player.position.y).toBeCloseTo(settings.burst * step * 0.6)
    const ticks = Math.ceil(settings.range / (settings.burst * step))
    for (let i = 1; i < ticks; i++) {
      simulate(player, forward, freeDash(player, up))
      const distance = Math.min((i + 1) * settings.burst * step, settings.range)
      expect(player.position.y).toBeCloseTo(distance * 0.6)
    }
    expect(player.position.x).toBe(4)
    expect(player.position.z).toBeCloseTo(15 - 26 * 0.8)
    expect(player.velocity).toEqual(idle)
    expect(player.ready).toBe(false)
    simulate(player, idle)
    expect(player.velocity.y).toBeLessThan(0)
    for (let i = 0; i < 150; i++) simulate(player, idle)
    expect(player.ready).toBe(true)
    expect(player.position.y).toBe(0)
  })

  it('stops at a pillar instead of passing through it', () => {
    const player = createPlayer(starts[0])
    simulate(player, idle, freeDash(player, forward))
    for (let i = 0; i < 30; i++) simulate(player, idle)
    expect(player.position.z).toBeCloseTo(5.82)
    expect(player.ready).toBe(true)
    expect(player.velocity).toEqual(idle)
  })

  it('hits the ceiling and immediately drops', () => {
    const player = createPlayer({ x: 9, y: 10, z: -10 })
    simulate(player, idle, freeDash(player, up))
    while (player.path.length) simulate(player, idle)
    expect(player.position.y).toBeCloseTo(16.2)
    simulate(player, idle)
    expect(player.velocity.y).toBeLessThan(0)
  })
})

describe('platform assist', () => {
  const eye = { x: 1.12, y: 2, z: 19 }
  it.each([2.8, 3.5, 4, 4.5])('clears the lip when aiming at %i m', y => {
    const player = createPlayer(starts[0])
    const path = targetPlatform(player.position, eye, towards(eye, { x: 0, y, z: 5.5 }))
    expect(path).toBeDefined()
    simulate(player, idle, path)
    for (let i = 1; i < 40 && player.path.length; i++) {
      if (player.position.z < 5.82) expect(player.position.y).toBeGreaterThanOrEqual(4)
      simulate(player, idle)
    }
    expect(player.position.y).toBe(4)
    expect(player.position.z).toBe(4.5)
    expect(player.ready).toBe(true)
    expect(player.grounded).toBe(true)
    expect(player.velocity).toEqual(idle)
  })

  it.each([1, 2.7, 5, 8])('leaves the dash free when aiming at %i m', y => {
    expect(targetPlatform(starts[0], eye, towards(eye, { x: 0, y, z: 5.5 }))).toBeUndefined()
  })

  it('targets a lower platform across a gap', () => {
    const start = starts[2]
    const origin = { x: 12, y: 8, z: 2 }
    const path = targetPlatform(start, origin, towards(origin, { x: 0, y: 4, z: 3 }))
    expect(path?.at(-1)).toEqual({ x: expect.closeTo(0), y: 4, z: expect.closeTo(3) })
  })

  it('reaches the far 6 m pillar from the back of the lane', () => {
    const start = { x: -12, y: 0, z: 18 }
    const origin = { x: -12, y: 2, z: 19 }
    const path = targetPlatform(start, origin, towards(origin, { x: -12, y: 6, z: -4.5 }))
    expect(path?.at(-1)).toEqual({ x: -12, y: 6, z: -5.5 })
  })

  it('rejects a target outside dash range', () => {
    const start = { x: -3, y: 0, z: 17 }
    const origin = { x: -3, y: 2, z: 18 }
    expect(targetPlatform(start, origin, forward)).toBeUndefined()
  })
})

it('clears the starting edge and dashes down to the floor', () => {
  const player = createPlayer(starts[2])
  const path = freeDash(player, { x: 0, y: -0.8, z: 0.6 })
  simulate(player, idle, path)
  for (let i = 1; i < 40 && player.path.length; i++) simulate(player, idle)
  expect(player.position.y).toBe(0)
  expect(player.position.z).toBeCloseTo(8.82)
  expect(player.ready).toBe(true)
})

it('rejects a route when the camera sees past a corner that the wizard cannot clear', () => {
  const start = { x: 3, y: 0, z: 1 }
  const origin = { x: 4.5, y: 2, z: 1 }
  const target = { x: -1, y: 1.8, z: -12 }
  const direction = towards(origin, target)
  expect(targetPlatform(start, origin, direction)).toBeUndefined()
  expect(targetPlatform({ ...start, x: 3.5 }, origin, direction)).toBeDefined()
})
