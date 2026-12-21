import { expand } from './collision'

export type Vector = { x: number; y: number; z: number }
export type Box = { min: Vector; max: Vector; innerRadius?: number; yaw?: number }
export const aimDistance = 160

export function box(x: number, bottom: number, z: number, width: number, height: number, depth: number): Box {
  return {
    min: { x: x - width / 2, y: bottom, z: z - depth / 2 },
    max: { x: x + width / 2, y: bottom + height, z: z + depth / 2 },
  }
}

export function opponentBounds(position: Vector) {
  return box(position.x, position.y, position.z, 1.15, 2.2, 1.15)
}

function room(layout: {
  name: string
  start: Vector & { yaw: number; pitch: number }
  width: number
  depth: number
  height: number
  walls: Box[]
  platforms: Box[]
  cover: Box[]
}) {
  const { width, depth, height, walls, platforms, cover } = layout
  const solids = [
    box(0, -1, 0, width, 1, depth),
    box(0, height, 0, width, 1, depth),
    ...walls, ...cover, ...platforms,
  ]
  return {
    ...layout,
    solids,
    obstacles: solids.map(solid => expand(solid, 0.32, 0, 1.8)),
    enemyObstacles: solids.map(solid => expand(solid, 0.575, 0, 2.2)),
    cameraBounds: solids.map(solid => expand(solid, 0.14, 0.14, 0.14)),
  }
}

export type Arena = ReturnType<typeof room>

function ledge(x: number, y: number, z: number, width: number, depth: number, thickness = 0.95) {
  return box(x, y - thickness, z, width, thickness, depth)
}

export const courtStarts = [
  { x: 0, y: 0, z: 13, yaw: 0.086, pitch: -0.072 },
  { x: 0, y: 8, z: 21, yaw: 0.025, pitch: -0.045 },
  { x: 0, y: 0, z: 6, yaw: 0.188, pitch: -0.157 },
]

export const courtyard = room({
  name: 'Free Practice', start: courtStarts[0],
  width: 48, depth: 52, height: 20,
  walls: [
    box(0, 0, -26.5, 50, 20, 1), box(0, 0, 26.5, 50, 20, 1),
    box(-24.5, 0, 0, 1, 20, 52), box(24.5, 0, 0, 1, 20, 52),
  ],
  platforms: [
    ledge(0, 8, -22, 12, 8), ledge(0, 8, 22, 12, 8),
    ledge(-21, 5, -2, 6, 12), ledge(21, 5, -2, 6, 12),
    box(-11, 0, 4, 4, 3, 4), box(11, 0, 4, 4, 3, 4),
    box(-11, 0, -10, 5, 6, 5), box(11, 0, -10, 5, 6, 5),
  ],
  cover: [],
})

export function perch({ min, max }: Box) {
  return { x: (min.x + max.x) / 2, y: max.y, z: (min.z + max.z) / 2 }
}

export const duel = room({
  name: 'Duel', start: { x: 0, y: 0, z: 12, yaw: 0.047, pitch: -0.043 },
  width: 90, depth: 90, height: 34,
  walls: [{ ...box(0, 0, 0, 90, 34, 90), innerRadius: 45 }],
  cover: [-19, 19].flatMap(x => [-17, 17].map(z => box(x, 0, z, 5, 4.5, 6))),
  platforms: [
    ledge(0, 8, -40, 16, 8), ledge(0, 8, 40, 16, 8),
    ledge(-40, 12, 0, 8, 16), ledge(40, 12, 0, 8, 16),
    ledge(-27, 5, -27, 9, 9), ledge(27, 5, 27, 9, 9),
    ledge(27, 9, -27, 9, 9), ledge(-27, 9, 27, 9, 9),
  ],
})

export const arenas = [courtyard, duel]
