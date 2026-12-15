import { expect, it } from 'vitest'
import { box } from './arena'
import { expand, firstHit, move } from './collision'

const pillar = box(0, 0, 0, 4, 6, 4)
const bounds = expand(pillar, 0.32, 0, 1.8)

it('sweeps through a full step without tunnelling and keeps tangential motion', () => {
  const position = { x: 0, y: 1, z: 5 }
  const velocity = { x: 1, y: 0, z: -30 }
  expect(move(position, velocity, 1, [bounds])).toBe(false)
  expect(position).toEqual({ x: 1, y: 1, z: 2.32 })
  expect(velocity).toEqual({ x: 1, y: 0, z: 0 })
})

it('keeps the camera clear of the nearest obstruction regardless of box order', () => {
  const origin = { x: 0, y: 1.45, z: 4 }
  const offset = { x: 1, y: 0, z: -4 }
  const nearer = expand(pillar, 0.14, 0.14, 0.14)
  expect(firstHit(origin, offset, [pillar, nearer])?.surface).toBe(2.14)
})
