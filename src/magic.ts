import * as THREE from 'three'
import { impactDuration, type Combat, type Fighter } from './combat'
import { markTicks, step } from './movement'
import type { Projectile } from './projectiles'
import { scatter, slam, type Crescent, type Scatter } from './spells'
import { gold } from './shapes'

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
  const sigil = light(tip, seal, accent, 1)
  const wisps = motes(tip, 8)
  return (progress: number) => {
    const flash = Math.max(0, 1 - progress * 2.2)
    sigil.visible = flash > 0
    sigil.material.opacity = flash
    sigil.material.rotation = progress * 2
    sigil.scale.setScalar(1.35 - flash * 1.05)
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
  const sigil = light(fist, seal, gold, 0.72)
  const glow = light(fist, halo, 0xffac38, 0.9)
  return (armed: boolean) => {
    fist.visible = armed
    if (!armed) return
    const t = performance.now() / 1000
    sigil.material.rotation = t * 2.4
    glow.material.opacity = 0.8 + 0.2 * Math.sin(t * 12)
  }
}

export function warningSeal(parent: THREE.Object3D) {
  const sigil = light(parent, seal, 0xff753e, 3.8)
  const glow = light(parent, halo, 0xff502c, 2)
  sigil.position.set(0, 1.4, 0.6)
  glow.position.copy(sigil.position)
  return (progress: number) => {
    sigil.visible = glow.visible = progress > 0
    sigil.scale.setScalar(4.4 - progress * 2.8)
    sigil.material.rotation = progress * 2
    glow.material.opacity = progress
  }
}

function createOrb(scene: THREE.Scene, camera: THREE.Camera, hostile: boolean) {
  const orb = new THREE.Group()
  scene.add(orb)
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), new THREE.MeshBasicMaterial({ color: 0xf3ffff }))
  orb.add(core)
  const [primary, secondary] = hostile ? [0xff4b37, 0xffae5f] : [gold, aqua]
  light(orb, halo, primary, 1.5)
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
    orb.scale.setScalar(Math.min(1, orb.position.distanceTo(camera.position) / 3.5))
    orb.lookAt(orb.position.clone().add(bolt.velocity))
    const spin = bolt.age * 14
    loops[0].rotation.set(spin, 0.7, spin)
    loops[1].rotation.set(0.8, -spin, 0)
    const distance = Math.min(3.6, bolt.age * Math.hypot(bolt.velocity.x, bolt.velocity.y, bolt.velocity.z))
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
  return (shockwave: Fighter['shockwave']) => {
    wave.visible = !!shockwave
    if (!shockwave) return
    const t = shockwave.age / slam.duration
    const radius = slam.radius * (1 - (1 - t) ** 3)
    wave.position.copy(shockwave.point)
    wave.position.y += 0.04
    guard.visible = shockwave.age < slam.blockTicks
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
  const sigil = light(flash, seal, gold, 1)
  const glow = light(flash, halo, 0xfff0cf, 2.5)
  return (clash: Combat['clash']) => {
    flash.visible = !!clash
    if (!clash) return
    flash.position.copy(clash.point)
    const fade = 1 - clash.age * step / impactDuration
    const hostile = clash.kind === 'Rival blocked'
    const color = hostile ? 0xff653b : clash.kind === 'Blocked' ? gold : aqua
    sigil.material.color.setHex(color)
    sigil.material.opacity = fade
    sigil.material.rotation = fade * 1.5
    sigil.scale.setScalar(2.6 - 2 * fade ** 3)
    glow.material.opacity = fade ** 2
  }
}

const crescentTexture = texture(ctx => {
  ctx.fillStyle = ctx.shadowColor = 'white'
  ctx.shadowBlur = 16
  ctx.beginPath()
  ctx.moveTo(-124, -64)
  ctx.quadraticCurveTo(0, 144, 124, -64)
  ctx.quadraticCurveTo(0, 74, -124, -64)
  ctx.fill()
  ctx.strokeStyle = '#ffffffaa'
  ctx.lineWidth = 2
  for (const y of [42, 166]) {
    ctx.beginPath()
    ctx.moveTo(-124, -64)
    ctx.quadraticCurveTo(0, y, 124, -64)
    ctx.stroke()
  }
})

function crescentMagic(scene: THREE.Scene) {
  const group = new THREE.Group()
  scene.add(group)
  const sheet = new THREE.PlaneGeometry(scatter.width, scatter.height, 24, 1)
  const positions = sheet.attributes.position
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i) / (scatter.width / 2)
    positions.setZ(i, -0.5 * x * x)
  }
  const material = new THREE.MeshBasicMaterial({
    map: crescentTexture, color: aqua, side: THREE.DoubleSide,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  const arc = new THREE.Mesh(sheet, material)
  group.add(arc)
  const sigil = light(group, seal, gold, 0.72)
  const sparks = motes(group, 6)
  const toward = new THREE.Vector3()
  return (cast?: Scatter, crescent?: Crescent) => {
    group.visible = !!cast
    if (!cast || !crescent) return
    const { direction, side } = crescent
    group.position.copy(cast.origin).addScaledVector(direction, cast.distance)
    group.lookAt(toward.copy(group.position).add(direction))
    arc.rotation.z = side * 0.58
    const fade = Math.max(0.35, Math.min(1, (scatter.range - cast.distance) / 2))
    material.color.setHex(cast.hostile ? 0xff523e : aqua)
    material.opacity = fade
    sigil.visible = !cast.blocked
    sigil.material.color.setHex(cast.hostile ? 0xff9674 : gold)
    sigil.material.opacity = 0.74 * fade
    sigil.material.rotation = cast.distance * 0.36
    sparks.forEach((spark, i) => {
      const t = (cast.distance * 0.25 + i / sparks.length) % 1
      const x = (i % 2 ? 1 : -1) * t
      spark.position.set(x * scatter.width / 2, 0.42 * Math.sin(i * 5 + t * 4), -0.75 * t * t)
      spark.scale.set(0.032, 0.032, 0.22).multiplyScalar(Math.sin(Math.PI * t) * fade)
    })
  }
}

function pursuitSeal(scene: THREE.Scene, camera: THREE.Camera) {
  const mark = new THREE.Group()
  scene.add(mark)
  const sigil = light(mark, seal, gold, 2.5)
  sigil.material.opacity = 0.65
  const rim = new THREE.RingGeometry(1.21, 1.27, 96, 1, Math.PI / 2)
  mark.add(new THREE.Mesh(rim, new THREE.MeshBasicMaterial({ color: gold })))
  return ({ player, opponent }: Combat) => {
    mark.visible = player.mark > 0
    if (!mark.visible) return
    mark.position.copy(opponent.position).y += 1.2
    mark.quaternion.copy(camera.quaternion)
    const remaining = player.mark / markTicks
    sigil.material.rotation = 2 * remaining
    rim.setDrawRange(0, 6 * Math.ceil(96 * remaining))
  }
}

function reversalMagic(scene: THREE.Scene) {
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(1.24, 1),
    new THREE.MeshBasicMaterial({ color: aqua, wireframe: true, transparent: true, depthWrite: false }))
  scene.add(orb)
  return (actor: Fighter) => {
    orb.visible = !!actor.reversal || !!actor.exposed
    if (!orb.visible) return
    orb.position.copy(actor.position).y += 1
    orb.rotation.y = actor.reversal * 0.08
    orb.material.color.setHex(actor.reversal ? aqua : 0xff694c)
    orb.material.opacity = actor.reversal ? 0.48 : 0.16
    orb.scale.setScalar(actor.reversal ? 1 : 0.76)
  }
}

export function spellEffects(scene: THREE.Scene, camera: THREE.Camera) {
  const ownGuard = reversalMagic(scene)
  const rivalGuard = reversalMagic(scene)
  const drawCounter = slamMagic(scene, true)
  const drawMark = pursuitSeal(scene, camera)
  const crescents: ReturnType<typeof crescentMagic>[] = []
  const drawSlam = slamMagic(scene)
  const drawClash = clashMagic(scene)
  const friendly: ReturnType<typeof createOrb>[] = []
  const hostile: ReturnType<typeof createOrb>[] = []
  const burst = new THREE.Group()
  scene.add(burst)
  const glow = light(burst, halo, aqua, 2.4)
  const sparks = motes(burst, 24)
  return (combat: Combat) => {
    ownGuard(combat.player)
    rivalGuard(combat.opponent)
    drawSlam(combat.player.shockwave)
    drawCounter(combat.opponent.shockwave)
    drawClash(combat.clash)
    drawMark(combat)
    let count = 0
    for (const cast of combat.scatters) {
      for (const crescent of cast.crescents) {
        if (!crescents[count]) crescents.push(crescentMagic(scene))
        crescents[count++](cast, crescent)
      }
    }
    while (count < crescents.length) crescents[count++]()
    let attacking = 0
    let incoming = 0
    for (const shot of combat.bolts) {
      const pool = shot.hostile ? hostile : friendly
      const index = shot.hostile ? incoming++ : attacking++
      if (!pool[index]) pool.push(createOrb(scene, camera, shot.hostile))
      pool[index](shot)
    }
    while (attacking < friendly.length) friendly[attacking++]()
    while (incoming < hostile.length) hostile[incoming++]()
    burst.visible = combat.impactTime > 0
    if (!burst.visible) return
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
