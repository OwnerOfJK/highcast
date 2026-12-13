import { describe, expect, it } from 'vitest'
import { starts, type Vector } from './arena'
import { dummy } from './combat'
import { createPlayer, simulate, targetBurst } from './movement'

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

function targetPlatform(start: Vector, eye: Vector, direction: Vector) {
  const target = targetBurst(start, eye, direction, dummy)
  expect(target?.kind).not.toBe('opponent')
  return target?.path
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

  it('locks across the arena and lands beyond the opponent range', () => {
    const player = createPlayer({ x: -3, y: 0, z: 19.5 })
    const eye = { x: -3, y: 1.8, z: 19.8 }
    const path = targetPlatform(player.position, eye, forward)
    expect(path).toBeDefined()
    simulate(player, idle, path)
    for (let i = 0; i < 100 && player.path.length; i++) simulate(player, idle)
    expect(player.position).toEqual({ x: -3, y: 2, z: -13 })
    expect(player.grounded).toBe(true)
  })

  it('targets a distant platform from another platform at the same height', () => {
    const start = { x: -15, y: 4, z: 13 }
    const eye = { x: -19, y: 6, z: 13 }
    const end = { x: 14, y: 4, z: 12 }
    expect(targetPlatform(start, eye, towards(eye, end))).toEqual([end])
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

describe('opponent targeting', () => {
  const start = { x: 5, y: 0, z: 12 }
  const eye = { x: 5, y: 1.4, z: 16 }

  it('commits to a point on the approach line and does not retarget after arrival', () => {
    const opponent = { ...dummy }
    const player = createPlayer(starts[0])
    const origin = { x: 2.5, y: 2, z: 19 }
    const direction = towards(origin, { ...opponent, y: 1.1 })
    const target = targetBurst(player.position, origin, direction, opponent)
    expect(target?.kind).toBe('opponent')
    simulate(player, idle, target?.path)
    opponent.x += 3
    for (let i = 0; i < 80; i++) simulate(player, idle)
    const dx = player.position.x - dummy.x
    const dz = player.position.z - dummy.z
    expect(Math.hypot(dx, dz)).toBeCloseTo(2.5)
    expect(dx / dz).toBeCloseTo((starts[0].x - dummy.x) / (starts[0].z - dummy.z))
    expect(player.grounded).toBe(true)
    expect(targetBurst(player.position, eye, forward, dummy)).toBeUndefined()
  })

  it('allows a small miss without locking on from outside the margin', () => {
    const near = { ...eye, x: dummy.x - 0.7 }
    const wide = { ...eye, x: dummy.x - 0.9 }
    expect(targetBurst(start, near, forward, dummy)?.kind).toBe('opponent')
    expect(targetBurst(start, wide, forward, dummy)).toBeUndefined()
  })

  it('measures range to the opponent, including the final separation', () => {
    expect(targetBurst(start, eye, forward, { x: 5, y: 0, z: -14 })?.kind).toBe('opponent')
    expect(targetBurst(start, eye, forward, { x: 5, y: 0, z: -14.1 })).toBeUndefined()
  })

  it('rejects a blocked approach even when the shoulder camera sees the dummy', () => {
    const origin = { x: 1.1, y: 2, z: 19 }
    const direction = towards(origin, { ...dummy, y: 1.1 })
    expect(targetBurst({ x: 0, y: 0, z: 15 }, origin, direction, dummy)).toBeUndefined()
  })

  it('rejects an opponent hidden by a pillar', () => {
    const origin = { x: 0, y: 1.4, z: 16 }
    expect(targetBurst(start, origin, forward, { x: 0, y: 0, z: -5 })).toBeUndefined()
  })

  it('distinguishes a direct opponent lock from the platform beside them', () => {
    const opponent = { x: 0, y: 4, z: 1.5 }
    const origin = { x: 0, y: 3, z: 16 }
    const direct = towards(origin, { ...opponent, y: 5.6 })
    const ledge = towards(origin, { x: 1.2, y: 3.8, z: 5.5 })
    const attack = targetBurst({ x: 0, y: 0, z: 13 }, origin, direct, opponent)
    expect(attack?.kind).toBe('opponent')
    expect(attack?.path.at(-1)).toEqual({ x: 0, y: 4, z: 4 })
    expect(targetBurst(starts[0], origin, ledge, opponent)?.kind).toBe('platform')
  })

  it('rejects a landing in the air in front of an elevated opponent', () => {
    const opponent = { x: 0, y: 4, z: 5 }
    const origin = { x: 0, y: 3, z: 16 }
    const direction = towards(origin, { ...opponent, y: 5 })
    expect(targetBurst(starts[0], origin, direction, opponent)).toBeUndefined()
  })

  it('descends off a ledge and stops at ground level', () => {
    const player = createPlayer({ x: 1.5, y: 4, z: 4.5 })
    const origin = { x: 1.5, y: 8, z: 5 }
    const direction = towards(origin, { ...dummy, y: 1.3 })
    const target = targetBurst(player.position, origin, direction, dummy)
    expect(target?.kind).toBe('opponent')
    simulate(player, idle, target?.path)
    for (let i = 0; i < 50; i++) simulate(player, idle)
    expect(player.position.y).toBe(0)
    expect(Math.hypot(player.position.x - dummy.x, player.position.z - dummy.z)).toBeCloseTo(2.5)
  })
})
