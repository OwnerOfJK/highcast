import * as THREE from 'three'
import { fireball, impactDuration, rupture, slam, type Combat, type GroundTarget, type Projectile } from './combat'
import { step } from './movement'
import { type Arena, type Vector } from './arena'
import { type Enemy } from './opponents'
import { gold, mesh, ring } from './shapes'

const aqua = 0x53ffed
const iris = 0xab89ff

function texture(draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.translate(128, 128)
  draw(ctx)
  return new THREE.CanvasTexture(canvas)
}

const halo = texture(ctx => {
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 128)
  gradient.addColorStop(0, 'white')
  gradient.addColorStop(0.24, '#ffffffaa')
  gradient.addColorStop(0.55, '#ffffff33')
  gradient.addColorStop(1, '#ffffff00')
  ctx.fillStyle = gradient
  ctx.fillRect(-128, -128, 256, 256)
})

const seal = texture(ctx => {
  ctx.strokeStyle = 'white'
  ctx.lineWidth = 3
  for (const radius of [65, 99, 114]) {
    ctx.beginPath()
    ctx.arc(0, 0, radius, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.strokeRect(-69, -69, 138, 138)
  ctx.rotate(Math.PI / 4)
  ctx.strokeRect(-69, -69, 138, 138)
  for (let i = 0; i < 16; i++) {
    ctx.rotate(Math.PI / 8)
    ctx.beginPath()
    ctx.moveTo(0, 88)
    ctx.lineTo(6, 106)
    ctx.lineTo(0, 124)
    ctx.lineTo(-6, 106)
    ctx.closePath()
    ctx.stroke()
  }
})

function light(parent: THREE.Object3D, map: THREE.Texture, color: number, size: number) {
  const material = new THREE.SpriteMaterial({ map, color, blending: THREE.AdditiveBlending, depthWrite: false })
  const sprite = new THREE.Sprite(material)
  sprite.scale.setScalar(size)
  parent.add(sprite)
  return sprite
}

const shard = new THREE.OctahedronGeometry()
const colors = [aqua, iris, 0xffecb8].map(color => new THREE.MeshBasicMaterial({ color }))

function motes(parent: THREE.Object3D, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const spark = new THREE.Mesh(shard, colors[i % colors.length])
    parent.add(spark)
    return spark
  })
}

export function staffMagic(tip: THREE.Object3D) {
  const glow = light(tip, halo, aqua, 0.6)
  const rune = light(tip, seal, aqua, 1)
  const wisps = motes(tip, 8)
  const ember = light(tip, halo, 0xff720a, 1)
  const sigil = light(tip, seal, 0xffca50, 1)
  return (progress: number, heat: number) => {
    ember.visible = sigil.visible = heat > 0
    ember.scale.setScalar(0.65 + heat * 1.1)
    sigil.scale.setScalar(1.7 - 0.9 * heat)
    sigil.material.rotation = -heat * 3
    const flash = Math.max(0, 1 - progress * 2.2)
    rune.visible = flash > 0
    rune.material.opacity = flash
    rune.material.rotation = progress * 2
    rune.scale.setScalar(1.35 - flash * 1.05)
    glow.scale.setScalar(0.56 + flash * 0.54)
    wisps.forEach((spark, i) => {
      const angle = i * 2.4 + progress * 9
      const radius = (1 - progress) * 0.45
      spark.position.set(Math.sin(angle) * radius, Math.cos(angle) * radius, radius * Math.cos(i))
      spark.scale.setScalar(0.036 * Math.sin(progress * Math.PI))
    })
  }
}

export function warningRune(parent: THREE.Object3D) {
  const rune = light(parent, seal, 0xff753e, 3.8)
  const glow = light(parent, halo, 0xff502c, 2)
  rune.position.set(0, 1.4, 0.6)
  glow.position.copy(rune.position)
  return (progress: number) => {
    rune.visible = glow.visible = progress > 0
    rune.scale.setScalar(4.4 - progress * 2.8)
    rune.material.rotation = progress * 2
    glow.material.opacity = progress
  }
}

export function buildAnchors(parent: THREE.Group, arena: Arena) {
  const anchors = arena.anchors.map(point => {
    const rune = new THREE.Group()
    parent.add(rune)
    rune.position.copy(point)
    rune.position.y += 0.8
    const crystal = mesh(rune, new THREE.OctahedronGeometry(0.38), 0xead6ff, 0, 0, 0, false)
    crystal.scale.y = 1.65
    crystal.material.wireframe = true
    light(rune, seal, iris, 2.35).material.opacity = 0.78
    light(rune, halo, 0x9954ff, 2.25).material.opacity = 0.56
    ring(rune, 0.85, 0.048, iris, -0.75)
    return rune
  })
  return (position: Vector) => {
    anchors.forEach(anchor => {
      anchor.visible = anchor.position.distanceToSquared(position) > 3
    })
  }
}

function escapeMagic(scene: THREE.Scene) {
  const marker = new THREE.Group()
  scene.add(marker)
  ring(marker, 1.2, 0.12, gold, 0.05)
  ring(marker, 0.96, 0.035, gold, 0.05)
  light(marker, seal, gold, 1.65).position.y = 1
  const trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({
    color: gold, dashSize: 0.42, gapSize: 0.28,
  }))
  const points = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  trail.geometry.setFromPoints(points)
  const distances = new THREE.Float32BufferAttribute([0, 0, 0], 1)
  trail.geometry.setAttribute('lineDistance', distances)
  trail.frustumCulled = false
  scene.add(trail)
  const danger = ring(scene, slam.radius, 0.1, 0xff4b37, 0)
  return (enemy: Enemy) => {
    danger.visible = enemy.counterIn > 0
    danger.position.copy(enemy.position)
    danger.position.y += 0.05
    const path = enemy.escape ?? enemy.path
    marker.visible = trail.visible = enemy.role === 'Runner' && !!path.length
    if (!marker.visible) return
    const end = path.at(-1)!
    marker.position.copy(end)
    points[0].copy(enemy.position).y += 1
    points[1].copy(path[0]).y += 1
    points[2].copy(end).y += 1
    trail.geometry.setFromPoints(points)
    const first = points[0].distanceTo(points[1])
    distances.setX(1, first)
    distances.setX(2, first + points[1].distanceTo(points[2]))
    distances.needsUpdate = true
  }
}

function ruptureMagic(scene: THREE.Scene, hostile = false) {
  const field = new THREE.Group()
  scene.add(field)
  const edges = [
    new THREE.Plane(new THREE.Vector3(1, 0, 0)),
    new THREE.Plane(new THREE.Vector3(-1, 0, 0)),
    new THREE.Plane(new THREE.Vector3(0, 0, 1)),
    new THREE.Plane(new THREE.Vector3(0, 0, -1)),
  ]
  function layer(geometry: THREE.BufferGeometry, color: number, map: THREE.Texture | null = null) {
    const material = new THREE.MeshBasicMaterial({ color, map, transparent: true, depthWrite: false, clippingPlanes: edges })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.rotation.x = -Math.PI / 2
    field.add(mesh)
    return mesh
  }
  const disc = layer(new THREE.CircleGeometry(1, 80), hostile ? 0xf63018 : 0x7d29fa)
  const rim = layer(new THREE.RingGeometry(0.968, 1, 80), iris)
  const veil = layer(new THREE.CylinderGeometry(1, 1, 1, 80, 1, true), iris)
  veil.rotation.x = 0
  veil.material.side = THREE.DoubleSide
  const glyph = layer(new THREE.PlaneGeometry(2, 2), 0xffdfff, seal)
  const timer = layer(new THREE.RingGeometry(0.975, 1, 80), 0xfff5ff)
  const shards = motes(field, 28)
  return (mark: Combat['mark'], preview?: GroundTarget) => {
    const target = mark?.target ?? preview
    field.visible = !!target
    if (!target) return
    const { point, surface } = target
    edges[0].constant = -surface.min.x
    edges[1].constant = surface.max.x
    edges[2].constant = -surface.min.z
    edges[3].constant = surface.max.z
    field.position.copy(point)
    field.position.y += 0.035
    const progress = mark ? Math.min(1, mark.age / rupture.delay) : 0
    const lift = mark ? Math.max(0, (mark.age - rupture.delay) * step / 0.4) : 0
    field.scale.setScalar(rupture.radius)
    disc.material.opacity = mark ? (0.25 + 0.4 * progress) * (1 - lift) : 0.28
    rim.material.color.setHex(hostile ? 0xff7233 : mark ? 0xffa4ff : aqua)
    veil.material.color.copy(rim.material.color)
    veil.material.opacity = (mark ? 0.54 : 0.38) * (1 - lift)
    veil.scale.y = 0.105 + 0.08 * progress + lift * 0.45
    veil.position.y = veil.scale.y / 2
    rim.material.opacity = glyph.material.opacity = 1 - lift
    glyph.rotation.z = progress * 1.6
    timer.visible = !!mark && progress < 1
    timer.scale.setScalar(1 - progress)
    shards.forEach((spark, i) => {
      const angle = i * 2.4 + progress * 0.7
      const radius = lift ? 0.16 + 0.76 * (i % 7) / 6 : 1
      spark.position.set(Math.cos(angle) * radius, veil.scale.y, Math.sin(angle) * radius)
      const x = point.x + rupture.radius * spark.position.x
      const z = point.z + rupture.radius * spark.position.z
      spark.visible = x >= surface.min.x && x <= surface.max.x && z >= surface.min.z && z <= surface.max.z
      if (!lift) {
        spark.scale.set(0.012, 0.034, 0.012)
        return
      }
      const height = Math.sin(lift * Math.PI) * (0.25 + 0.09 * (i % 6))
      spark.position.y = height
      spark.scale.set(0.045, height, 0.045)
    })
  }
}

const projectileColors = {
  bolt: [aqua, iris],
  enemy: [0xff3814, 0xffad27],
  hostileFire: [0xff2914, 0xff7740],
  fireball: [0xff860c, 0xffe953],
}

function createOrb(scene: THREE.Scene, camera: THREE.Camera, kind: Projectile['kind']) {
  const orb = new THREE.Group()
  scene.add(orb)
  const fiery = kind === 'fireball' || kind === 'hostileFire'
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), new THREE.MeshBasicMaterial({ color: fiery ? 0xffdd66 : 0xf3ffff }))
  orb.add(core)
  const [primary, secondary] = projectileColors[kind]
  light(orb, halo, primary, 1.5)
  if (fiery) light(orb, seal, secondary, 0.92)
  const loops = [primary, secondary].map(color => {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.026, 6, 32), new THREE.MeshBasicMaterial({ color }))
    orb.add(loop)
    return loop
  })
  const trail = Array.from({ length: 24 }, (_, i) => light(orb, halo, i % 2 ? secondary : primary, 0.4))
  return (bolt?: Projectile) => {
    orb.visible = !!bolt
    if (!bolt) return
    orb.position.copy(bolt.position)
    orb.scale.setScalar((fiery ? 1.65 : 1) * Math.min(1, orb.position.distanceTo(camera.position) / 3.5))
    orb.lookAt(orb.position.clone().add(bolt.velocity))
    const spin = bolt.age * 14
    loops[0].rotation.set(spin, 0.7, spin)
    loops[1].rotation.set(0.8, -spin, 0)
    const distance = Math.min(3.6, bolt.age * Math.hypot(bolt.velocity.x, bolt.velocity.y, bolt.velocity.z)) / (fiery ? 1.65 : 1)
    trail.forEach((spark, i) => {
      const t = i / trail.length
      const angle = spin - t * 7 + (i % 2) * Math.PI
      const radius = 0.16 + 0.15 * t
      spark.position.set(radius * Math.cos(angle), radius * Math.sin(angle), -t * distance)
      spark.material.opacity = (1 - t) * 0.55 * Math.min(1, distance / 1.5)
      spark.scale.setScalar(0.55 - 0.35 * t)
    })
  }
}

function fireMagic(scene: THREE.Scene) {
  const blast = new THREE.Group()
  scene.add(blast)
  const flash = light(blast, halo, 0xff6d10, 4)
  const rim = light(blast, seal, 0xffd24b, 2)
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2),
    new THREE.MeshBasicMaterial({ color: 0xff8b1e, transparent: true, depthWrite: false }))
  blast.add(shell)
  return (combat: Combat) => {
    blast.visible = combat.explosionTime > 0
    if (!blast.visible || !combat.explosion) return
    const fade = combat.explosionTime / impactDuration
    blast.position.copy(combat.explosion)
    blast.scale.setScalar(fireball.radius * (1 - 0.85 * fade ** 3))
    flash.material.opacity = fade
    rim.material.opacity = fade * 0.8
    rim.material.rotation = fade * 1.4
    shell.material.opacity = fade ** 2 * 0.52
  }
}

function slamMagic(scene: THREE.Scene, color = 0xffdf8f) {
  const wave = new THREE.Group()
  scene.add(wave)
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.91, 1, 80),
    new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }))
  rim.rotation.x = -Math.PI / 2
  wave.add(rim)
  const trail = rim.clone()
  trail.position.y = 0.14
  wave.add(trail)
  const sparks = motes(wave, 24)
  return (shockwave: Combat['shockwave']) => {
    wave.visible = !!shockwave
    if (!shockwave) return
    const t = shockwave.age / slam.duration
    const radius = slam.radius * (1 - (1 - t) ** 3)
    wave.position.copy(shockwave.point)
    wave.position.y += 0.04
    rim.scale.setScalar(radius)
    trail.scale.setScalar(radius * 0.86)
    rim.material.opacity = 1 - t * t
    sparks.forEach((spark, i) => {
      const angle = 2 * Math.PI * i / sparks.length
      spark.position.set(Math.sin(angle) * radius, Math.sin(Math.PI * t) * (0.25 + 0.12 * (i % 5)), Math.cos(angle) * radius)
      spark.rotation.y = angle
      spark.scale.set(0.05, 0.05, 0.36).multiplyScalar(1 - t)
    })
  }
}

export function spellEffects(scene: THREE.Scene, camera: THREE.Camera) {
  const drawRupture = ruptureMagic(scene)
  const drawHazard = ruptureMagic(scene, true)
  const drawCounter = slamMagic(scene, 0xff483a)
  const drawEscape = escapeMagic(scene)
  const drawFire = fireMagic(scene)
  const drawSlam = slamMagic(scene)
  const orbs: Record<Projectile['kind'], ReturnType<typeof createOrb>[]> = { bolt: [], enemy: [], fireball: [], hostileFire: [] }
  const burst = new THREE.Group()
  scene.add(burst)
  const glow = light(burst, halo, aqua, 2.4)
  const sparks = motes(burst, 24)
  return (combat: Combat, preview?: GroundTarget) => {
    drawRupture(combat.mark, preview)
    drawHazard(combat.hazard)
    drawEscape(combat.opponent)
    drawCounter(combat.counter)
    drawFire(combat)
    drawSlam(combat.shockwave)
    for (const kind of ['bolt', 'enemy', 'fireball', 'hostileFire'] as const) {
      const pool = orbs[kind]
      let index = 0
      for (const shot of combat.bolts) {
        if (shot.kind !== kind) continue
        if (!pool[index]) pool.push(createOrb(scene, camera, kind))
        pool[index++](shot)
      }
      while (index < pool.length) pool[index++]()
    }
    burst.visible = combat.impactTime > 0
    if (!burst.visible || !combat.impact) return
    burst.position.copy(combat.impact)
    const t = 1 - combat.impactTime / impactDuration
    glow.material.opacity = (1 - t) ** 3
    sparks.forEach((spark, i) => {
      const angle = i * 2.4
      const radius = (1 - (1 - t) ** 3) * (0.6 + (i % 5) * 0.16)
      spark.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius - t * t * 0.5, Math.sin(i) * radius)
      spark.rotation.z = angle
      spark.scale.set(0.14, 0.042, 0.042).multiplyScalar(1 - t)
    })
  }
}
