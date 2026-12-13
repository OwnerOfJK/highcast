import * as THREE from 'three'
import { impactDuration, type Combat } from './combat'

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
  return (progress: number) => {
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

function createOrb(scene: THREE.Scene, camera: THREE.Camera) {
  const orb = new THREE.Group()
  scene.add(orb)
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), new THREE.MeshBasicMaterial({ color: 0xf3ffff }))
  orb.add(core)
  light(orb, halo, aqua, 1.5)
  const loops = [aqua, iris].map(color => {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.026, 6, 32), new THREE.MeshBasicMaterial({ color }))
    orb.add(loop)
    return loop
  })
  const trail = Array.from({ length: 24 }, (_, i) => light(orb, halo, i % 2 ? iris : aqua, 0.4))
  return (bolt?: Combat['bolts'][number]) => {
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

export function spellEffects(scene: THREE.Scene, camera: THREE.Camera) {
  const orbs: ReturnType<typeof createOrb>[] = []
  const burst = new THREE.Group()
  scene.add(burst)
  const glow = light(burst, halo, aqua, 2.4)
  const sparks = motes(burst, 24)
  return (combat: Combat) => {
    while (orbs.length < combat.bolts.length) orbs.push(createOrb(scene, camera))
    orbs.forEach((draw, index) => draw(combat.bolts[index]))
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
