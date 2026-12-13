import type { Box, Vector } from './arena'

type Hit = { box: Box; time: number; axis: keyof Vector; surface: number }

export function expand(box: Box, radius: number, below: number, above: number): Box {
  return {
    min: { x: box.min.x - radius, y: box.min.y - above, z: box.min.z - radius },
    max: { x: box.max.x + radius, y: box.max.y + below, z: box.max.z + radius },
  }
}

function intersect(start: Vector, delta: Vector, box: Box, includeEdges: boolean): Hit | undefined {
  let enter = -Infinity
  let exit = Infinity
  let axis: keyof Vector = 'y'

  for (const key of ['x', 'y', 'z'] as const) {
    if (delta[key] === 0) {
      if (start[key] < box.min[key] || start[key] > box.max[key]) return
      if (!includeEdges && (start[key] === box.min[key] || start[key] === box.max[key])) return
      continue
    }

    const a = (box.min[key] - start[key]) / delta[key]
    const b = (box.max[key] - start[key]) / delta[key]
    const near = Math.min(a, b)
    if (near > enter) {
      enter = near
      axis = key
    }
    exit = Math.min(exit, Math.max(a, b))
  }

  if (enter < 0 || enter > 1) return
  if (includeEdges ? enter > exit + 1e-10 : enter >= exit) return
  const surface = delta[axis] > 0 ? box.min[axis] : box.max[axis]
  return { box, time: enter, axis, surface }
}

export function firstHit(start: Vector, delta: Vector, boxes: Box[], { includeEdges = false } = {}) {
  let closest: Hit | undefined
  for (const box of boxes) {
    const hit = intersect(start, delta, box, includeEdges)
    if (hit && (!closest || hit.time < closest.time)) closest = hit
  }
  return closest
}

export function move(position: Vector, velocity: Vector, seconds: number, boxes: Box[]) {
  let grounded = false
  for (let i = 0; i < 3 && seconds > 0; i++) {
    const delta = { x: velocity.x * seconds, y: velocity.y * seconds, z: velocity.z * seconds }
    const hit = firstHit(position, delta, boxes)
    const time = hit?.time ?? 1

    position.x += delta.x * time
    position.y += delta.y * time
    position.z += delta.z * time
    if (!hit) break

    if (hit.axis === 'y' && velocity.y < 0) grounded = true
    position[hit.axis] = hit.surface
    velocity[hit.axis] = 0
    seconds *= 1 - time
  }
  return grounded
}
