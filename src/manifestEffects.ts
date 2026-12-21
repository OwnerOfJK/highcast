import * as THREE from 'three'
import { manifest, shatter, type ManifestWall, type planManifest } from './architect'
import type { Combat, Fighter } from './combat'
import { step } from './movement'
import { block, gold, mesh, mint, ring } from './shapes'

function glassPattern(hostile: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 384
  const ctx = canvas.getContext('2d')!
  const tint = ctx.createLinearGradient(0, 0, 0, 384)
  tint.addColorStop(0, hostile ? '#ffb9ad9e' : '#9fffe39e')
  tint.addColorStop(0.48, hostile ? '#7927486b' : '#1254576b')
  tint.addColorStop(1, hostile ? '#ee5d53aa' : '#23cbb9aa')
  ctx.fillStyle = tint
  ctx.fillRect(0, 0, 512, 384)
  ctx.strokeStyle = hostile ? '#ffc8c266' : '#acfcec66'
  ctx.lineWidth = 2
  for (let x = -384; x < 896; x += 96) {
    ctx.beginPath()
    ctx.moveTo(x - 384, 384)
    ctx.lineTo(x, 0)
    ctx.lineTo(x + 384, 384)
    ctx.stroke()
  }
  ctx.strokeStyle = '#ffe199'
  ctx.lineWidth = 4
  ctx.strokeRect(4, 4, 504, 376)
  ctx.lineWidth = 2
  ctx.strokeRect(14, 14, 484, 356)
  ctx.translate(256, 192)
  ctx.rotate(Math.PI / 4)
  for (const size of [32, 54, 112]) ctx.strokeRect(-size, -size, size * 2, size * 2)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

function wallEffect(scene: THREE.Scene, hostile: boolean, map: THREE.Texture) {
  const group = new THREE.Group()
  scene.add(group)
  const { width, height, thickness } = manifest
  const tint = hostile ? 0xff6759 : mint
  const glass = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, transparent: true, depthWrite: false })
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, height), glass)
  panel.position.y = height / 2
  group.add(panel)
  const timer = block(group, gold, 0, height, 0, width, 0.045, thickness, false)
  const edges = [-1, 1].map(side => {
    const x = side * (width / 2 - 0.12)
    block(group, hostile ? 0x9c3543 : 0x227e77, x, height / 2, 0, 0.085, height, thickness, false)
    const gem = mesh(group, new THREE.OctahedronGeometry(0.17), gold, x, height / 2, 0, false)
    return gem
  })
  const lock = mesh(group, new THREE.OctahedronGeometry(0.19), gold, 0, height + 0.4, 0, false)
  return (wall: ManifestWall | undefined, target?: ManifestWall) => {
    group.visible = !!wall
    if (!wall) return
    const age = wall.age * step
    const flash = Math.max(0, 1 - age / 0.22, wall.flash / manifest.flash)
    group.position.copy(wall.point)
    group.rotation.y = wall.yaw
    glass.opacity = Math.min(1, (manifest.duration - wall.age) * step + 0.24)
    glass.color.setScalar(1 + flash * 3)
    lock.visible = target === wall
    lock.rotation.y = age * 3
    lock.position.y = height + 0.36 + 0.08 * Math.sin(age * 5)
    timer.scale.x = width * (1 - wall.age / manifest.duration)
    timer.material.color.setHex(lock.visible ? gold : tint)
    for (const gem of edges) {
      gem.rotation.y = age * 2
      gem.scale.set(1 + flash, 2.5 + flash * 3, 1 + flash)
      gem.material.color.setHex(lock.visible || flash > 0 ? gold : tint)
    }
  }
}

function shatterEffect(scene: THREE.Scene, hostile: boolean) {
  const burst = new THREE.Group()
  scene.add(burst)
  const rim = ring(burst, shatter.radius, 0.12, hostile ? 0xff6457 : gold, 0.06)
  const shards = Array.from({ length: 28 }, (_, i) =>
    mesh(burst, new THREE.OctahedronGeometry(0.16), hostile ? 0xff7655 : i % 3 ? mint : gold, 0, 0, 0, false))
  return (shattered: Fighter['shattered']) => {
    burst.visible = !!shattered
    if (!shattered) return
    burst.position.copy(shattered.wall.point)
    burst.rotation.y = shattered.wall.yaw
    const t = shattered.age * step / shatter.duration
    rim.scale.setScalar(1 - (1 - t) ** 3)
    shards.forEach((spark, i) => {
      const angle = i * 2.4
      const spread = t * (2 + i % 4)
      spark.position.set((i % 7 - 3) * 0.56 + spread * Math.sin(angle),
        (0.4 + Math.floor(i / 7) * 0.72) * (1 - t) + 3 * t * (1 - t), spread * Math.cos(angle))
      spark.rotation.set(t * 9, angle, t * 5)
      spark.scale.set(0.7, 2.4, 0.6).multiplyScalar(1 - t)
    })
  }
}

export function manifestEffects(scene: THREE.Scene) {
  const sides = [false, true].map(hostile => {
    const map = glassPattern(hostile)
    const walls = [wallEffect(scene, hostile, map), wallEffect(scene, hostile, map)]
    const drawShatter = shatterEffect(scene, hostile)
    return (combat: Combat, target?: ManifestWall) => {
      const owned = combat.walls.filter(wall => wall.hostile === hostile)
      walls.forEach((draw, index) => draw(owned[index], target))
      drawShatter(hostile ? combat.opponent.shattered : combat.player.shattered)
    }
  })
  const guides = new THREE.Group()
  scene.add(guides)
  const marks = [-1, 1].map(side => {
    const foot = ring(guides, 0.28, 0.055, mint, 0.045)
    foot.position.x = side * manifest.width / 2
    const gem = mesh(guides, new THREE.OctahedronGeometry(0.11), mint, foot.position.x, 0.26, 0, false)
    gem.scale.y = 1.8
    return { foot, gem }
  })
  return (combat: Combat, preview?: ReturnType<typeof planManifest>, target?: ManifestWall) => {
    guides.visible = !!preview
    if (preview) {
      guides.position.copy(preview.wall.point)
      guides.rotation.y = preview.wall.yaw
      for (const { foot, gem } of marks) {
        const color = preview.valid ? mint : 0xff6855
        foot.material.color.setHex(color)
        gem.material.color.setHex(color)
      }
    }
    for (const draw of sides) draw(combat, target)
  }
}
