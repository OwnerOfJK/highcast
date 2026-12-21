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

export const starts = [
  { x: 1.5, y: 0, z: 15, yaw: 0.12 },
  { x: -7, y: 2, z: 5, yaw: -1.29 },
  { x: 8, y: 6, z: 2, yaw: -0.08 },
]

function room(layout: {
  name: string
  start: Vector & { yaw: number; pitch: number }
  width: number
  depth: number
  height: number
  walls: Box[]
  platforms: Box[]
  cover: Box[]
  anchors: Vector[]
}) {
  const { width, depth, height, walls, platforms, cover, anchors } = layout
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
    margins: platforms.map(platform => expand(platform, 0.75, 0.75, 0)),
    anchorBounds: anchors.map(p => box(p.x, p.y - 0.35, p.z, 2.3, 2.3, 2.3)),
  }
}

export type Arena = ReturnType<typeof room>

export const practice = room({
  name: 'Free Practice', start: { ...starts[0], pitch: -0.12 },
  width: 40, depth: 40, height: 18, walls, platforms, cover: [],
  anchors: [
    { x: 5.2, y: 6, z: -13 }, { x: 4.8, y: 7, z: -1 }, { x: 4.8, y: 6, z: 10 },
    { x: -5, y: 7, z: -5 }, { x: 14, y: 8, z: -5 }, { x: -11, y: 6, z: 10 },
  ],
})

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
  cover: [], anchors: [],
})

export function perch({ min, max }: Box) {
  return { x: (min.x + max.x) / 2, y: max.y, z: (min.z + max.z) / 2 }
}

export const cathedralRows = [-13, -1, 14]
export const chandeliers = [ledge(0, 12.5, -11, 5.2, 5.2, 1.5), ledge(0, 10.5, 6, 5.2, 5.2, 1.5)]

export const gauntlet = room({
  name: 'The Gauntlet', start: { x: 0, y: 0, z: 16, yaw: 0.045, pitch: 0.06 },
  width: 36, depth: 48, height: 22,
  walls: [
    box(0, 0, -24.5, 38, 22, 1), box(0, 0, 24.5, 38, 22, 1),
    box(-18.5, 0, 0, 1, 22, 48), box(18.5, 0, 0, 1, 22, 48),
  ],
  cover: cathedralRows.flatMap(z => [-7, 7].map(x => box(x, 0, z, 2.8, 22, 2.8))),
  platforms: [
    ledge(-15, 5, -5, 6, 12), ledge(15, 9, -4, 6, 12),
    ledge(-15, 8, 14, 6, 9), ledge(15, 4, 14, 6, 9),
    ledge(0, 7, -21.5, 14, 5), ledge(0, 4, 21.5, 12, 5),
    ...chandeliers,
  ],
  anchors: [
    { x: 0, y: 5.3, z: 6 }, { x: 0, y: 7.3, z: -11 },
    { x: -11.5, y: 7, z: -16 }, { x: 11.5, y: 7, z: -16 },
    { x: -13.5, y: 5, z: 5 }, { x: 13.5, y: 6, z: 5 },
  ],
})

export const hunt = room({
  name: 'The Hunt', start: { x: 0, y: 0, z: 15, yaw: 0.12, pitch: 0.32 },
  width: 50, depth: 50, height: 24,
  walls: [{ ...box(0, 0, 0, 50, 24, 50), innerRadius: 25 }],
  cover: [-11, 11].flatMap(x => [-10, 10].map(z => box(x, 0, z, 3.2, 5, 4))),
  platforms: [
    ledge(0, 6, 6, 15, 3), ledge(0, 6, -6, 15, 3),
    ledge(-6, 6, 0, 3, 9), ledge(6, 6, 0, 3, 9),
    ledge(-21, 4, 0, 6, 12), ledge(21, 9, 0, 6, 12),
    ledge(0, 10, -21, 12, 6), ledge(0, 5, 21, 12, 6),
    ledge(-15, 8, -15, 5, 5), ledge(15, 5, -15, 5, 5),
    ledge(-15, 6, 15, 5, 5), ledge(15, 7, 15, 5, 5),
  ],
  anchors: [
    { x: 0, y: 9, z: 0 }, { x: -12, y: 8, z: 2 }, { x: 12, y: 6, z: -2 },
    { x: -6, y: 5, z: -14 }, { x: 6, y: 7.5, z: 14 },
  ],
})

export const duel = room({
  name: 'The Duel', start: { x: 0, y: 0, z: 12, yaw: 0.047, pitch: -0.043 },
  width: 90, depth: 90, height: 34,
  walls: [{ ...box(0, 0, 0, 90, 34, 90), innerRadius: 45 }],
  cover: [-19, 19].flatMap(x => [-17, 17].map(z => box(x, 0, z, 5, 4.5, 6))),
  platforms: [
    ledge(0, 8, -40, 16, 8), ledge(0, 8, 40, 16, 8),
    ledge(-40, 12, 0, 8, 16), ledge(40, 12, 0, 8, 16),
    ledge(-27, 5, -27, 9, 9), ledge(27, 5, 27, 9, 9),
    ledge(27, 9, -27, 9, 9), ledge(-27, 9, 27, 9, 9),
  ],
  anchors: [
    { x: -12, y: 6, z: 7 }, { x: 12, y: 6, z: -7 },
    { x: 12, y: 10, z: 7 }, { x: -12, y: 10, z: -7 },
    { x: -28, y: 8, z: 0 }, { x: 28, y: 8, z: 0 },
    { x: 5, y: 6, z: 27 }, { x: -5, y: 6, z: -27 },
    { x: 0, y: 6, z: -18 }, { x: 0, y: 6, z: 18 },
    { x: 0, y: 8, z: 0 },
  ],
})

export const arenas = [practice, gauntlet, hunt, duel]
