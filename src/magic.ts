import * as THREE from 'three'
import { fireball, impactDuration, rupture, slam, type Combat, type GroundTarget, type Projectile } from './combat'
import { step } from './movement'
import { type Arena, type Vector } from './arena'
import { type Enemy } from './opponents'
import { crush, forceWave, type Crush, type ForceWave } from './spells'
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

export function staffMagic(tip: THREE.Object3D, accent: number) {
  const glow = light(tip, halo, accent, 0.6)
  const rune = light(tip, seal, accent, 1)
  const imprint = light(tip, seal, iris, 1)
  const wisps = motes(tip, 8)
  const ember = light(tip, halo, 0xff720a, 1)
  const sigil = light(tip, seal, 0xffca50, 1)
  return (progress: number, heat: number, mark: Combat['mark']) => {
    const fade = mark ? Math.max(0, 1 - mark.age * step / 0.28) : 0
    imprint.visible = fade > 0
    imprint.material.opacity = fade
    imprint.material.rotation = fade * 1.4
    imprint.scale.setScalar(1.65 - fade * 0.95)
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

export function fistMagic(wizard: THREE.Object3D) {
  const fist = new THREE.Group()
  wizard.add(fist)
  fist.position.set(-0.54, 0.94, 0)
  const rune = light(fist, seal, gold, 0.72)
  const glow = light(fist, halo, 0xffac38, 0.9)
  return (armed: boolean) => {
    fist.visible = armed
    if (!armed) return
    const t = performance.now() / 1000
    rune.material.rotation = t * 2.4
    glow.material.opacity = 0.8 + 0.2 * Math.sin(t * 12)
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
  return (position: Vector, selected?: Vector) => {
    anchors.forEach((anchor, i) => {
      anchor.scale.setScalar(arena.anchors[i] === selected ? 1.42 : 1)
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
  return (enemy: Enemy, duelist: Combat['duelist']) => {
    danger.visible = enemy.counterIn > 0 || !!duelist?.armed
    const path = duelist?.rush?.path ?? enemy.escape ?? enemy.path
    danger.position.copy(duelist ? path.at(-1) ?? enemy.position : enemy.position)
    danger.position.y += 0.05
    marker.visible = enemy.role === 'Runner' && !!path.length
    trail.visible = marker.visible || (!!duelist && !!path.length)
    if (!trail.visible) return
    trail.material.color.setHex(duelist ? 0xff6457 : gold)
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
    field.scale.setScalar(rupture.radius)
    disc.visible = !!mark
    if (!mark) {
      rim.material.color.setHex(0xd2aaff)
      rim.material.opacity = 0.48
      veil.material.color.copy(rim.material.color)
      veil.material.opacity = 0.46
      veil.scale.y = 0.027
      veil.position.y = veil.scale.y / 2
      glyph.scale.setScalar(0.22)
      glyph.rotation.z = 0
      glyph.material.color.setHex(0xffdfff)
      glyph.material.opacity = 0.9
      timer.visible = false
      for (const spark of shards) spark.visible = false
      return
    }
    const progress = Math.min(1, mark.age / mark.eruptsAt)
    const lift = Math.max(0, (mark.age - mark.eruptsAt) * step / 0.4)
    const armed = mark.age >= rupture.arm
    const collapse = THREE.MathUtils.clamp(1 - (mark.eruptsAt - mark.age) / rupture.fuse, 0, 1)
    const flash = mark.triggeredBy ? 1 - collapse : 0
    disc.material.opacity = (0.2 + 0.38 * progress + 0.32 * flash) * (1 - lift)
    rim.material.color.setHex(armed ? 0xffdf8f : hostile ? 0xff7233 : 0xffa4ff)
    glyph.material.color.setHex(armed ? 0xfff0cc : 0xffdfff)
    veil.material.color.copy(rim.material.color)
    veil.material.opacity = 0.54 * (1 - lift)
    veil.scale.y = 0.075 + 0.05 * progress + lift * 0.45 + flash * 0.22
    veil.position.y = veil.scale.y / 2
    rim.material.opacity = 1 - lift
    glyph.material.opacity = (armed ? 1 : 0.42) * (1 - lift)
    glyph.scale.setScalar(lift ? 1 : 1 - 0.75 * collapse)
    glyph.rotation.z = progress * 1.6 + collapse * 1.2
    timer.visible = progress < 1
    timer.scale.setScalar(mark.triggeredBy ? flash : 1 - progress)
    shards.forEach((spark, i) => {
      const angle = i * 2.4 + progress * 0.7
      const radius = lift ? 0.16 + 0.76 * (i % 7) / 6 : 1 - 0.8 * collapse
      spark.position.set(Math.cos(angle) * radius, veil.scale.y, Math.sin(angle) * radius)
      const x = point.x + rupture.radius * spark.position.x
      const z = point.z + rupture.radius * spark.position.z
      spark.visible = x >= surface.min.x && x <= surface.max.x && z >= surface.min.z && z <= surface.max.z
      if (!lift) {
        spark.scale.set(0.012, armed ? 0.05 + flash * 0.09 : 0.012, 0.012)
        return
      }
      const height = Math.sin(lift * Math.PI) * (0.25 + 0.09 * (i % 6))
      spark.position.y = height
      spark.scale.set(0.045, height, 0.045)
    })
  }
}

const projectileColors = {
  refraction: [0xffc553, 0x66ffe1],
  bolt: [0xb7faff, 0x7d80ff],
  ember: [0xffaf29, 0xff4b0d],
  hostileEmber: [0xff3414, 0xffbf25],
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

function crushMagic(scene: THREE.Scene, hostile = false) {
  const group = new THREE.Group()
  scene.add(group)
  const color = hostile ? 0xff5746 : aqua
  const disks = [-1, 1].map(side => {
    const rune = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5),
      new THREE.MeshBasicMaterial({ color, map: seal, transparent: true, depthWrite: false, side: THREE.DoubleSide }))
    const rim = new THREE.Mesh(new THREE.RingGeometry(1.195, 1.24, 64),
      new THREE.MeshBasicMaterial({ color: hostile ? 0xffb278 : 0xffedb7, side: THREE.DoubleSide, transparent: true, depthWrite: false }))
    rune.add(rim)
    group.add(rune)
    const glow = light(group, halo, color, 2)
    return { side, rune, rim, glow }
  })
  const flash = light(group, halo, color, 3.8)
  const sparks = motes(group, 16)
  return (cast?: Crush) => {
    group.visible = !!cast
    if (!cast) return
    group.position.copy(cast.point)
    group.rotation.y = cast.yaw
    const closing = Math.min(1, cast.age / crush.delay)
    const burst = Math.max(0, (cast.age - crush.delay) / (crush.duration - crush.delay))
    const gap = crush.radius * (1 - closing ** 3)
    for (const { side, rune, rim, glow } of disks) {
      rune.position.x = side * gap
      rune.rotation.set(0, side * (0.9 + closing * 0.4), side * (closing * 1.4 + burst))
      rune.scale.setScalar(0.86 + 0.14 * closing - burst * 0.7)
      rune.material.opacity = rim.material.opacity = (1 - burst) ** 3
      glow.position.copy(rune.position)
      glow.material.opacity = 0.36 * (1 - burst)
    }
    flash.material.opacity = closing ** 6 * (1 - burst) ** 3
    sparks.forEach((spark, i) => {
      const angle = i * 2.4
      const r = gap * 1.2 + 1.6 * Math.sqrt(burst)
      spark.position.set(Math.sin(angle) * r, Math.cos(angle) * r, Math.cos(i * 5) * r * 0.6)
      spark.rotation.z = -angle
      spark.scale.set(0.03, 0.16, 0.03).multiplyScalar(1 - burst)
    })
  }
}

function slamMagic(scene: THREE.Scene, hostile = false) {
  const wave = new THREE.Group()
  scene.add(wave)
  const color = hostile ? 0xff483a : 0xffdf8f
  const guard = new THREE.Mesh(new THREE.SphereGeometry(slam.radius, 36, 16),
    new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }))
  guard.position.y = 0.86
  wave.add(guard)
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.91, 1, 80),
    new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }))
  rim.rotation.x = -Math.PI / 2
  wave.add(rim)
  const trail = rim.clone()
  trail.position.y = 0.14
  wave.add(trail)
  const sparks = motes(wave, 24)
  return (shockwave: Combat['shockwave'], guarding = true) => {
    wave.visible = !!shockwave
    if (!shockwave) return
    const t = shockwave.age / slam.duration
    const radius = slam.radius * (1 - (1 - t) ** 3)
    wave.position.copy(shockwave.point)
    wave.position.y += 0.04
    guard.visible = guarding && shockwave.age < slam.blockTicks
    guard.material.opacity = 0.09 * (1 - shockwave.age / slam.blockTicks)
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

function clashMagic(scene: THREE.Scene) {
  const flash = new THREE.Group()
  scene.add(flash)
  const rune = light(flash, seal, gold, 1)
  const glow = light(flash, halo, 0xfff0cf, 2.5)
  return (clash: Combat['clash']) => {
    flash.visible = !!clash
    if (!clash) return
    flash.position.copy(clash.point)
    const fade = 1 - clash.age * step / impactDuration
    const hostile = clash.kind === 'Fireball incoming' || clash.kind === 'Rival blocked'
    const color = hostile ? 0xff653b : clash.kind === 'Blocked' ? gold : aqua
    rune.material.color.setHex(color)
    rune.material.opacity = fade
    rune.material.rotation = fade * 1.5
    rune.scale.setScalar(2.6 - 2 * fade ** 3)
    glow.material.opacity = fade ** 2
  }
}

const waveTexture = texture(ctx => {
  const gradient = ctx.createLinearGradient(0, -128, 0, 128)
  gradient.addColorStop(0, '#ffffff00')
  gradient.addColorStop(0.45, '#ffffff32')
  gradient.addColorStop(0.5, '#ffffffaa')
  gradient.addColorStop(0.55, '#ffffff32')
  gradient.addColorStop(1, '#ffffff00')
  ctx.fillStyle = gradient
  ctx.fillRect(-128, -128, 256, 256)
  ctx.strokeStyle = '#ffffffcc'
  ctx.lineWidth = 2
  for (const y of [-96, -50, 0, 50, 96]) {
    ctx.beginPath()
    ctx.moveTo(-128, 0)
    ctx.quadraticCurveTo(0, y * 2, 128, 0)
    ctx.stroke()
  }
})

function forceWaveMagic(scene: THREE.Scene) {
  const group = new THREE.Group()
  scene.add(group)
  const sheet = new THREE.PlaneGeometry(forceWave.width, forceWave.height, 32, 12)
  const positions = sheet.attributes.position
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i) / (forceWave.width / 2)
    const y = positions.getY(i) / (forceWave.height / 2)
    positions.setZ(i, -0.5 * x * x - 0.25 * y * y)
  }
  const material = new THREE.MeshBasicMaterial({
    map: waveTexture, color: aqua, side: THREE.DoubleSide,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  group.add(new THREE.Mesh(sheet, material))
  const sigil = light(group, seal, gold, 0.86)
  const sparks = motes(group, 16)
  const toward = new THREE.Vector3()
  return (wave?: ForceWave) => {
    group.visible = !!wave
    if (!wave) return
    group.position.copy(wave.origin).addScaledVector(wave.direction, wave.distance)
    group.lookAt(toward.copy(group.position).add(wave.direction))
    const fade = Math.max(0.4, Math.min(1, (forceWave.maxGap - wave.gap) / 1.5))
    material.opacity = fade
    sigil.material.opacity = 0.7 * fade
    sigil.material.rotation = wave.distance * 0.36
    sparks.forEach((spark, i) => {
      const t = (wave.distance * 0.25 + i / sparks.length) % 1
      const x = (i % 2 ? 1 : -1) * t
      spark.position.set(x * forceWave.width / 2, 0.42 * Math.sin(i * 5 + t * 4), -0.5 * t * t)
      spark.scale.set(0.032, 0.032, 0.22).multiplyScalar(Math.sin(Math.PI * t) * fade)
    })
  }
}

export function spellEffects(scene: THREE.Scene, camera: THREE.Camera) {
  const drawRupture = ruptureMagic(scene)
  const drawHazard = ruptureMagic(scene, true)
  const drawCounter = slamMagic(scene, true)
  const drawEscape = escapeMagic(scene)
  const drawFire = fireMagic(scene)
  const drawCrush = crushMagic(scene)
  const waves: ReturnType<typeof forceWaveMagic>[] = []
  const drawRivalCrush = crushMagic(scene, true)
  const drawSlam = slamMagic(scene)
  const drawClash = clashMagic(scene)
  const orbs: Record<Projectile['kind'], ReturnType<typeof createOrb>[]> = { bolt: [], refraction: [], enemy: [], ember: [], hostileEmber: [], fireball: [], hostileFire: [] }
  const burst = new THREE.Group()
  scene.add(burst)
  const glow = light(burst, halo, aqua, 2.4)
  const sparks = motes(burst, 24)
  return (combat: Combat, preview?: GroundTarget) => {
    drawRupture(combat.mark, preview)
    drawHazard(combat.hazard)
    drawEscape(combat.opponent, combat.duelist)
    drawCounter(combat.counter, !!combat.duelist)
    drawFire(combat)
    drawCrush(combat.crush)
    while (waves.length < combat.forceWaves.length) waves.push(forceWaveMagic(scene))
    waves.forEach((draw, i) => draw(combat.forceWaves[i]))
    drawRivalCrush(combat.rivalCrush)
    drawSlam(combat.shockwave)
    drawClash(combat.clash)
    for (const kind of Object.keys(orbs) as Projectile['kind'][]) {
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
