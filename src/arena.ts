export type Vector = { x: number; y: number; z: number }
export type Box = { min: Vector; max: Vector }

export function box(x: number, bottom: number, z: number, width: number, height: number, depth: number): Box {
  return {
    min: { x: x - width / 2, y: bottom, z: z - depth / 2 },
    max: { x: x + width / 2, y: bottom + height, z: z + depth / 2 },
  }
}

export function opponentBounds(position: Vector) {
  return box(position.x, position.y, position.z, 1.15, 2.2, 1.15)
}

export const platforms = [
  box(-7, 0, 5, 5, 2, 5),
  box(0, 0, 3, 5, 4, 5),
  box(8, 0, 2, 4, 6, 4),
  box(-12, 0, -7, 5, 6, 5),
  box(9, 0, -10, 5, 10, 5),
  box(-3, 0, -14, 6, 2, 4),
  box(14, 0, 12, 4, 4, 4),
  box(-15, 0, 13, 4, 4, 4),
]

export const walls = [
  box(0, 0, -20.5, 42, 18, 1),
  box(0, 0, 20.5, 42, 18, 1),
  box(-20.5, 0, 0, 1, 18, 40),
  box(20.5, 0, 0, 1, 18, 40),
]

export const solids = [
  box(0, -1, 0, 40, 1, 40),
  box(0, 18, 0, 40, 1, 40),
  ...walls,
  ...platforms,
]

export const starts = [
  { x: 1.5, y: 0, z: 15, yaw: 0.12 },
  { x: -7, y: 2, z: 5, yaw: -1.29 },
  { x: 8, y: 6, z: 2, yaw: -0.08 },
]
