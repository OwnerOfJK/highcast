import { expect, it } from 'vitest'
import { starts, type Vector } from './arena'
import { dummy } from './combat'
import { createPlayer, simulate, targetBurst } from './movement'

const idle = { x: 0, y: 0, z: 0 }
const forward = { x: 0, y: 0, z: -1 }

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

it('clears the lip and lands after a near miss above the edge', () => {
  const eye = { x: 1.12, y: 2, z: 19 }
  const player = createPlayer(starts[0])
  const path = targetPlatform(player.position, eye, towards(eye, { x: 0, y: 4.55, z: 5.5 }))
  expect(path).toBeDefined()
  simulate(player, idle, path)
  for (let i = 1; i < 120 && player.path.length; i++) {
    if (player.position.z < 5.82) expect(player.position.y).toBeGreaterThanOrEqual(4)
    simulate(player, idle)
  }
  expect(player.position.y).toBe(4)
  expect(player.position.z).toBe(4.5)
  expect(player.charges).toBe(1)
  expect(player.grounded).toBe(true)
  expect(player.velocity).toEqual(idle)
})

it('rejects a route when the camera sees past a corner that the wizard cannot clear', () => {
  const start = { x: 3, y: 0, z: 1 }
  const origin = { x: 4.5, y: 2, z: 1 }
  const target = { x: -1, y: 1.8, z: -12 }
  const direction = towards(origin, target)
  expect(targetPlatform(start, origin, direction)).toBeUndefined()
  expect(targetPlatform({ ...start, x: 3.5 }, origin, direction)).toBeDefined()
})

it('commits to a point on the approach line and does not retarget after arrival', () => {
  const eye = { x: 5, y: 1.4, z: 16 }
  const opponent = { ...dummy }
  const player = createPlayer(starts[0])
  const origin = { x: 2.5, y: 2, z: 19 }
  const direction = towards(origin, { ...opponent, y: 1.1 })
  const target = targetBurst(player.position, origin, direction, opponent)
  expect(target?.kind).toBe('opponent')
  simulate(player, idle, target?.path)
  opponent.x += 3
  for (let i = 0; i < 120; i++) simulate(player, idle)
  const dx = player.position.x - dummy.x
  const dz = player.position.z - dummy.z
  expect(Math.hypot(dx, dz)).toBeCloseTo(2.5)
  expect(dx / dz).toBeCloseTo((starts[0].x - dummy.x) / (starts[0].z - dummy.z))
  expect(player.grounded).toBe(true)
  expect(targetBurst(player.position, eye, forward, dummy)).toBeUndefined()
})

it('steps to the side when the opponent stands on the near lip', () => {
  const opponent = { x: 0, y: 4, z: 5 }
  const origin = { x: 0, y: 3, z: 16 }
  const direction = towards(origin, { ...opponent, y: 5 })
  const target = targetBurst(starts[0], origin, direction, opponent)
  expect(target?.kind).toBe('opponent')
  const player = createPlayer(starts[0])
  simulate(player, idle, target?.path)
  for (let i = 0; i < 80; i++) simulate(player, idle)
  expect(player.grounded).toBe(true)
  expect(player.position.y).toBe(4)
  expect(Math.abs(player.position.x)).toBeLessThan(2.2)
  expect(Math.abs(player.position.x)).toBeGreaterThan(1.25)
  expect(player.position.z).toBeLessThan(5.2)
})
