import { describe, expect, it } from 'vitest'
import { starts, type Vector } from './arena'
import { createPlayer, simulate, targetPlatform } from './movement'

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

describe('platform assist', () => {
  const eye = { x: 1.12, y: 2, z: 19 }
  it.each([2.8, 3.5, 4])('clears the lip when aiming at %f m', y => {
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

  it.each([
    ['sky', up],
    ['floor', { x: 0, y: -1, z: 0 }],
    ['wall', { x: 1, y: 0, z: 0 }],
    ['low face', towards(eye, { x: 0, y: 2.7, z: 5.5 })],
    ['above the lip', towards(eye, { x: 0, y: 4.1, z: 5.5 })],
    ['beside the lip', towards(eye, { x: 2.6, y: 3.8, z: 5.5 })],
  ] as const)('keeps position and charge when aiming at %s', (_, direction) => {
    const player = createPlayer(starts[0])
    const before = { ...player.position }
    const path = targetPlatform(player.position, eye, direction)
    expect(path).toBeUndefined()
    simulate(player, idle, path)
    expect(player.position).toEqual(before)
    expect(player.ready).toBe(true)
  })

  it('ignores the platform under the wizard', () => {
    const start = starts[1]
    const origin = { ...start, y: 6 }
    expect(targetPlatform(start, origin, { x: 0, y: -1, z: 0 })).toBeUndefined()
  })

  it('targets a lower platform across a gap', () => {
    const start = starts[2]
    const origin = { x: 12, y: 8.5, z: 2 }
    const path = targetPlatform(start, origin, towards(origin, { x: 0, y: 4, z: 3 }))
    expect(path?.at(-1)).toEqual({ x: expect.closeTo(0), y: 4, z: expect.closeTo(3) })
  })

  it('rejects a lower platform hidden behind the current ledge', () => {
    const origin = { x: 12, y: 7.8, z: 2 }
    const direction = towards(origin, { x: 0, y: 4, z: 3 })
    expect(targetPlatform(starts[2], origin, direction)).toBeUndefined()
  })

  it('reaches the far 6 m pillar from the back of the lane', () => {
    const start = { x: -12, y: 0, z: 18 }
    const origin = { x: -12, y: 2, z: 19 }
    const path = targetPlatform(start, origin, towards(origin, { x: -12, y: 6, z: -4.5 }))
    expect(path?.at(-1)).toEqual({ x: -12, y: 6, z: -5.5 })
  })

  it('rejects a target outside dash range', () => {
    const start = { x: -3, y: 0, z: 17 }
    const origin = { x: -3, y: 1.8, z: 18 }
    expect(targetPlatform(start, origin, forward)).toBeUndefined()
  })
})

it('rejects a route when the camera sees past a corner that the wizard cannot clear', () => {
  const start = { x: 3, y: 0, z: 1 }
  const origin = { x: 4.5, y: 2, z: 1 }
  const target = { x: -1, y: 1.8, z: -12 }
  const direction = towards(origin, target)
  expect(targetPlatform(start, origin, direction)).toBeUndefined()
  expect(targetPlatform({ ...start, x: 3.5 }, origin, direction)).toBeDefined()
})
