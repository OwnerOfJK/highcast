import * as THREE from 'three'
import { courtyard, duel, perch, type Arena, type Box } from './arena'
import { block, gold, mesh, mint, ring } from './shapes'
import { forceWave, slam } from './spells'

const brass = 0xc98e51
const night = 0x21233d
const stone = 0x444567
const azure = 0x89d7ff

function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  draw(ctx)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function circle(ctx: CanvasRenderingContext2D, radius: number) {
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, 2 * Math.PI)
  ctx.stroke()
}

function floor(group: THREE.Group, arena: Arena) {
  const { width, depth } = arena
  const scale = arena === duel ? 24 : 32
  const map = paint(scale * width, scale * depth, ctx => {
    ctx.translate(scale * width / 2, scale * depth / 2)
    ctx.scale(scale, scale)
    if (arena === duel) return duelFloor(ctx)
    ctx.fillStyle = '#324563'
    ctx.fillRect(-width / 2, -depth / 2, width, depth)
    ctx.lineWidth = 0.045
    ctx.strokeStyle = '#18183199'
    for (let x = -24; x < 26; x += 2) {
      for (let z = -26; z < 26; z += 2) ctx.strokeRect(x, z, 2, 2)
    }
    for (const r of [slam.radius, 8, forceWave.maxGap]) {
      ctx.strokeStyle = ctx.fillStyle = r === slam.radius ? '#ffc579' : r === forceWave.maxGap ? '#80e8db' : '#9b94b5'
      ctx.lineWidth = 0.06
      circle(ctx, r)
      circle(ctx, r - 0.18)
      for (let i = 0; i < 48; i++) {
        ctx.rotate(Math.PI / 24)
        ctx.fillRect(-0.04, r - 0.18, 0.08, i % 6 ? 0.18 : 0.54)
      }
    }
  })
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), new THREE.MeshStandardMaterial({ map }))
  surface.rotation.x = -Math.PI / 2
  group.add(surface)
}

export function buildCourtyard(group: THREE.Group) {
  floor(group, courtyard)
  const glass = stainedGlass()
  for (const [i, wall] of courtyard.walls.entries()) {
    const side = new THREE.Group()
    group.add(side)
    const { x, z } = perch(wall)
    const width = i < 2 ? courtyard.width : courtyard.depth
    side.position.set(x, 0, z)
    side.rotation.y = [0, Math.PI, Math.PI / 2, -Math.PI / 2][i]
    block(side, night, 0, 5, 0, width + 1, 10, 0.78)
    block(side, stone, 0, 0.55, 0, width, 1.1, 0.94)
    block(side, brass, 0, 1.1, 0, width, 0.1, 0.96)
    block(side, gold, 0, 9.9, 0, width, 0.08, 0.96, false)
    for (let j = 0; j <= 6; j++) {
      const offset = (j - 3) * width / 6
      block(side, stone, offset, 9, 0, 0.85, 18, 1)
      block(side, brass, offset, 17.45, 0, 1, 0.28, 1)
      block(side, gold, offset, 7.3, 0.5, 0.35, 0.35, 0.02, false).rotation.z = Math.PI / 4
      if (j === 6) continue
      const window = new THREE.Mesh(new THREE.PlaneGeometry(width / 7, 7.5), glass)
      window.position.set(offset + width / 12, 13.75, 0)
      side.add(window)
    }
  }
  for (const platform of courtyard.platforms) {
    gallery(group, platform)
    if (platform.min.y > 0) continue
    const { x, y, z } = perch(platform)
    const { min, max } = platform
    block(group, stone, x, (y - 0.95) / 2, z, max.x - min.x, y - 0.95, max.z - min.z)
    block(group, brass, x, 0.15, z, max.x - min.x + 0.02, 0.3, max.z - min.z + 0.02)
  }
}

function duelFloor(ctx: CanvasRenderingContext2D) {
  const stone = ctx.createRadialGradient(0, 0, 4, 0, 0, 45)
  stone.addColorStop(0, '#3c4565')
  stone.addColorStop(0.52, '#293a55')
  stone.addColorStop(1, '#171c3a')
  ctx.fillStyle = stone
  ctx.fillRect(-45, -45, 90, 90)
  ctx.lineWidth = 0.045
  ctx.strokeStyle = '#15193796'
  for (let r = 4; r <= 44; r += 4) {
    circle(ctx, r)
    const pieces = 8 * Math.ceil(r / 6)
    for (let i = 0; i < pieces; i++) {
      ctx.rotate(2 * Math.PI / pieces)
      ctx.beginPath()
      ctx.moveTo(0, r)
      ctx.lineTo(0, r + 4)
      ctx.stroke()
    }
  }
  ctx.strokeStyle = '#c9a979'
  ctx.fillStyle = '#d6ae6e'
  for (const r of [2.4, 2.7, 5, 5.4, 19.7, 20, 20.45, 36, 36.3, 43.8]) circle(ctx, r)
  for (let i = 0; i < 96; i++) {
    ctx.rotate(Math.PI / 48)
    ctx.fillRect(-0.035, 19.72, 0.07, i % 3 ? 0.14 : 0.72)
    if (i % 6) continue
    ctx.beginPath()
    ctx.moveTo(-0.46, 2.65)
    ctx.lineTo(0, i % 12 ? 6.5 : 10)
    ctx.lineTo(0.46, 2.65)
    ctx.stroke()
    ctx.save()
    ctx.translate(0, 20)
    ctx.rotate(Math.PI / 4)
    ctx.fillRect(-0.34, -0.34, 0.68, 0.68)
    ctx.strokeRect(-0.6, -0.6, 1.2, 1.2)
    ctx.restore()
  }
}

function gallery(group: THREE.Group, { min, max }: Box) {
  const x = (min.x + max.x) / 2
  const z = (min.z + max.z) / 2
  const w = max.x - min.x
  const d = max.z - min.z
  const y = max.y
  block(group, night, x, y - 0.55, z, w - 0.12, 0.8, d - 0.12)
  block(group, brass, x, y - 0.81, z, w, 0.12, d)
  block(group, 0x5e819e, x, y - 0.08, z, w, 0.16, d)
  block(group, mint, x, y - 0.21, z, w, 0.1, d, false)
  const seal = new THREE.Group()
  group.add(seal)
  seal.position.set(x, y, z)
  ring(seal, 1.18, 0.04, mint, 0.014)
  block(seal, mint, 0, 0.014, 0, 0.36, 0.01, 0.36, false).rotation.y = Math.PI / 4
}

function pier(group: THREE.Group, { min, max }: Box) {
  const x = (min.x + max.x) / 2
  const z = (min.z + max.z) / 2
  const w = max.x - min.x
  const d = max.z - min.z
  const h = max.y
  block(group, stone, x, h / 2, z, w - 0.12, h, d - 0.12)
  for (const i of [-1, 1]) {
    for (const j of [-1, 1]) {
      block(group, 0x585276, x + i * (w / 2 - 0.24), h / 2, z + j * (d / 2 - 0.24), 0.48, h, 0.48)
    }
  }
  for (const y of [0.4, h - 0.4]) {
    block(group, night, x, y, z, w + 0.05, 0.8, d + 0.05)
    block(group, brass, x, y, z, w + 0.08, 0.14, d + 0.08)
  }
  block(group, brass, x, h * 0.64, z, w + 0.01, 0.12, d + 0.01)
}

function stainedGlass() {
  const map = paint(512, 512, ctx => {
    ctx.translate(256, 256)
    ctx.lineWidth = 7
    ctx.strokeStyle = '#50314b'
    ctx.beginPath()
    ctx.moveTo(-230, 256)
    ctx.lineTo(-230, -60)
    ctx.quadraticCurveTo(-230, -164, 0, -250)
    ctx.quadraticCurveTo(230, -164, 230, -60)
    ctx.lineTo(230, 256)
    ctx.closePath()
    ctx.clip()
    ctx.fillStyle = '#75467a'
    ctx.fillRect(-256, -256, 512, 512)
    const colors = ['#e87065', '#ffa566', '#954489', '#ffd48c', '#ce5369', '#b986b4']
    for (let i = 0; i < 16; i++) {
      ctx.rotate(Math.PI / 8)
      for (let j = 0; j < 5; j++) {
        const y = 41 + j * 62
        ctx.fillStyle = colors[(j + i % 2 * 3) % 6]
        ctx.beginPath()
        ctx.moveTo(0, y - 51)
        ctx.lineTo(y * 0.2, y)
        ctx.lineTo(0, y + 51)
        ctx.lineTo(-y * 0.2, y)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
      }
    }
    ctx.strokeStyle = '#ffd083'
    for (const radius of [28, 118, 228, 247]) circle(ctx, radius)
    ctx.fillStyle = '#ffefac'
    ctx.beginPath()
    ctx.arc(0, 0, 27, 0, 2 * Math.PI)
    ctx.fill()
  })
  return new THREE.MeshBasicMaterial({ map, alphaTest: 0.45 })
}

function armillary(group: THREE.Group) {
  const orrery = new THREE.Group()
  group.add(orrery)
  orrery.position.y = 16.8
  block(orrery, brass, 0, 3.6, 0, 0.21, 7.2, 0.21)
  mesh(orrery, new THREE.IcosahedronGeometry(1.48, 2), 0x4ab8ec, 0, 0, 0)
  mesh(orrery, new THREE.IcosahedronGeometry(1.53, 1), azure, 0, 0, 0, false).material.wireframe = true
  for (let i = 0; i < 4; i++) {
    const radius = 2.4 + i * 0.89
    const orbit = mesh(orrery, new THREE.TorusGeometry(radius, 0.11, 8, 96), brass, 0, 0, 0)
    orbit.rotation.set(0.42 + i * 0.44, 0.85 * i, 0.6)
    mesh(orbit, new THREE.TorusGeometry(radius - 0.18, 0.024, 6, 96), gold, 0, 0, 0, false)
    mesh(orbit, new THREE.IcosahedronGeometry(0.34, 1), i % 2 ? azure : gold, radius, 0, 0, false)
  }
}

function moonWindow() {
  const map = paint(512, 1024, ctx => {
    ctx.fillStyle = '#161e38'
    ctx.fillRect(0, 0, 512, 1024)
    ctx.translate(256, 0)
    ctx.beginPath()
    ctx.moveTo(-214, 838)
    ctx.lineTo(-214, 325)
    ctx.quadraticCurveTo(-214, 164, 0, 46)
    ctx.quadraticCurveTo(214, 164, 214, 325)
    ctx.lineTo(214, 838)
    ctx.closePath()
    ctx.strokeStyle = '#bc8752'
    ctx.lineWidth = 16
    ctx.stroke()
    ctx.clip()
    const sky = ctx.createLinearGradient(0, 75, 0, 838)
    sky.addColorStop(0, '#131733')
    sky.addColorStop(0.55, '#345d91')
    sky.addColorStop(0.88, '#ac86b6')
    sky.addColorStop(1, '#ffbb92')
    ctx.fillStyle = sky
    ctx.fillRect(-230, 0, 460, 840)
    ctx.fillStyle = '#d4ecff'
    for (let i = 0; i < 280; i++) ctx.fillRect(Math.random() * 436 - 218, Math.random() * 620, 2, 2)
    for (const color of ['#584f84', '#31385f', '#212d4d']) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(-225, 840)
      for (let x = -225; x <= 225; x += 25) ctx.lineTo(x, 756 - 78 * Math.random() + 55 * Math.cos(x / 82))
      ctx.lineTo(225, 840)
      ctx.fill()
    }
    ctx.translate(0, 310)
    ctx.strokeStyle = '#ffdb99'
    ctx.lineWidth = 3
    circle(ctx, 85)
    circle(ctx, 96)
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4)
      ctx.beginPath()
      ctx.moveTo(-14, 0)
      ctx.lineTo(0, i % 2 ? 110 : 59)
      ctx.lineTo(14, 0)
      ctx.stroke()
    }
  })
  map.wrapS = THREE.RepeatWrapping
  map.repeat.x = 16
  map.offset.x = 0.5
  return map
}

export function buildDuelHall(group: THREE.Group) {
  floor(group, duel)
  const radius = duel.width / 2
  const height = duel.height
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 192, 1, true),
    new THREE.MeshBasicMaterial({ map: moonWindow(), side: THREE.BackSide }))
  wall.position.y = height / 2
  group.add(wall)
  mesh(group, new THREE.RingGeometry(14, radius, 192), night, 0, height, 0, false).rotation.x = Math.PI / 2
  for (const y of [0.6, 5.9, 6.2, height - 0.5]) {
    mesh(group, new THREE.TorusGeometry(radius - 0.1, 0.12, 6, 192), brass, 0, y, 0).rotation.x = Math.PI / 2
  }
  for (let i = 0; i < 16; i++) {
    const rib = new THREE.Group()
    group.add(rib)
    rib.rotation.y = Math.PI * (i + 0.5) / 8
    block(rib, stone, 0, height / 2, -radius, 1.8, height, 0.44)
    block(rib, brass, 0, height / 2, -radius + 0.22, 0.23, height, 0.1)
    block(rib, brass, 0, height - 0.1, -29.5, 0.28, 0.2, 31)
    block(rib, i % 2 ? gold : azure, 0, 4.2, -radius + 0.29, 0.65, 0.65, 0.06, false).rotation.z = Math.PI / 4
  }
  for (const r of [14, 16, 26, 43]) {
    mesh(group, new THREE.TorusGeometry(r, 0.16, 6, 128), brass, 0, height - 0.2, 0).rotation.x = Math.PI / 2
  }
  const crown = new THREE.Group()
  group.add(crown)
  crown.position.y = height - 24
  armillary(crown)
  for (const column of duel.cover) pier(group, column)
  for (const ledge of duel.platforms) gallery(group, ledge)
}
