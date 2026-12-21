import type { Box, Vector } from './arena'

type Hit = { box: Box; time: number; axis: keyof Vector; surface: number }

export function expand(box: Box, radius: number, below: number, above: number): Box {
  if (box.innerRadius) return { ...box, innerRadius: box.innerRadius - radius }
  return {
    ...box,
    min: { x: box.min.x - radius, y: box.min.y - above, z: box.min.z - radius },
    max: { x: box.max.x + radius, y: box.max.y + below, z: box.max.z + radius },
  }
}

function localPoint(point: Vector, box: Box) {
  if (!box.yaw) return point
  const cos = Math.cos(box.yaw)
  const sin = Math.sin(box.yaw)
  const cx = (box.min.x + box.max.x) / 2
  const cz = (box.min.z + box.max.z) / 2
  const x = point.x - cx
  const z = point.z - cz
  return { x: cx + x * cos - z * sin, y: point.y, z: cz + x * sin + z * cos }
}

export function inside(point: Vector, box: Box) {
  const { x, y, z } = localPoint(point, box)
  return x >= box.min.x && x <= box.max.x && y >= box.min.y && y <= box.max.y && z >= box.min.z && z <= box.max.z
}

function intersect(start: Vector, delta: Vector, box: Box, includeEdges: boolean): Hit | undefined {
  if (!box.yaw) return alignedHit(start, delta, box, includeEdges)
  const cos = Math.cos(box.yaw)
  const sin = Math.sin(box.yaw)
  const origin = localPoint(start, box)
  const travel = { x: delta.x * cos - delta.z * sin, y: delta.y, z: delta.x * sin + delta.z * cos }
  const hit = alignedHit(origin, travel, box, includeEdges)
  if (hit && hit.axis !== 'y') hit.surface = start[hit.axis] + delta[hit.axis] * hit.time
  return hit
}

function alignedHit(start: Vector, delta: Vector, box: Box, includeEdges: boolean): Hit | undefined {
  if (box.innerRadius) {
    const r = box.innerRadius
    if (Math.hypot(start.x + delta.x, start.z + delta.z) <= r) return
    const a = delta.x ** 2 + delta.z ** 2
    if (!a) return
    const b = start.x * delta.x + start.z * delta.z
    const c = start.x ** 2 + start.z ** 2 - r ** 2
    const time = Math.max(0, (-b + Math.sqrt(Math.max(0, b * b - a * c))) / a)
    if (time > 1) return
    return { box, time, axis: 'x', surface: start.x + delta.x * time }
  }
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

  if (box.yaw && enter < 0 && enter > -1e-8) enter = 0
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
    if (hit.box.innerRadius) {
      const remaining = seconds * (1 - time)
      if (remaining <= 0) break
      const x = position.x + velocity.x * remaining
      const z = position.z + velocity.z * remaining
      const scale = (hit.box.innerRadius - 1e-8) / Math.hypot(x, z)
      velocity.x = (x * scale - position.x) / remaining
      velocity.z = (z * scale - position.z) / remaining
      seconds = remaining
      continue
    }
    if (hit.box.yaw !== undefined && hit.axis === 'y' && velocity.y < 0) {
      const { min, max, yaw } = hit.box
      const local = localPoint(position, hit.box)
      const side = local.z > (min.z + max.z) / 2 ? max.z + 1e-6 : min.z - 1e-6
      position.x += (side - local.z) * Math.sin(yaw)
      position.z += (side - local.z) * Math.cos(yaw)
      seconds *= 1 - time
      continue
    }
    if (hit.axis === 'y' && velocity.y < 0) grounded = true
    if (hit.box.yaw && hit.axis !== 'y') {
      const angle = hit.box.yaw + (hit.axis === 'x' ? Math.PI / 2 : 0)
      const x = Math.sin(angle)
      const z = Math.cos(angle)
      const speed = velocity.x * x + velocity.z * z
      velocity.x -= speed * x
      velocity.z -= speed * z
      position.x -= Math.sign(speed) * x * 1e-8
      position.z -= Math.sign(speed) * z * 1e-8
    } else {
      position[hit.axis] = hit.surface
      velocity[hit.axis] = 0
    }
    seconds *= 1 - time
  }
  return grounded
}
