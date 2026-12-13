import * as THREE from 'three'
import { platforms, solids, walls, type Vector } from './arena'
import { spellEffects, staffMagic, warningRune } from './magic'
import { rollTicks, step, type Player } from './movement'
import { bolt, fireball, slam, windupTicks, maxHealth, staffTip, targetRupture, type Combat } from './combat'
import { expand, firstHit } from './collision'

const cube = new THREE.BoxGeometry()
const gold = 0xffd185
const mint = 0x7dfff1

function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number, lit = true) {
  const material = lit ? new THREE.MeshStandardMaterial({ color, flatShading: true }) : new THREE.MeshBasicMaterial({ color })
  const object = new THREE.Mesh(geometry, material)
  object.position.set(x, y, z)
  parent.add(object)
  return object
}

function block(parent: THREE.Object3D, color: number, x: number, y: number, z: number, w: number, h: number, d: number, lit = true) {
  const object = mesh(parent, cube, color, x, y, z, lit)
  object.scale.set(w, h, d)
  return object
}

function ring(parent: THREE.Object3D, radius: number, width: number, color: number, y: number) {
  const circle = mesh(parent, new THREE.RingGeometry(radius - width, radius, 80), color, 0, y, 0, false)
  circle.rotation.x = -Math.PI / 2
  return circle
}

function markHeight(parent: THREE.Object3D, height: number, depth: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#b2fff6'
  ctx.font = 'bold 70px monospace'
  ctx.textAlign = 'center'
  ctx.fillText(height + ' M', 128, 88)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const material = new THREE.MeshBasicMaterial({ map, transparent: true })
  for (const sign of [-1, 1]) {
    const label = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.1), material)
    label.position.set(0, height - 0.9, sign * (depth / 2 + 0.01))
    if (sign < 0) label.rotation.y = Math.PI
    parent.add(label)
  }
}

function buildCourt(scene: THREE.Scene) {
  block(scene, 0x404966, 0, -0.5, 0, 40, 1, 40)
  const grid = new THREE.GridHelper(40, 20, 0x8593b0, 0x5d6e91)
  grid.position.y = 0.005
  scene.add(grid)
  ring(scene, 13, 0.04, 0xb59874, 0.01)
  ring(scene, 13.22, 0.02, 0xb59874, 0.01)

  for (const [i, wall] of walls.entries()) {
    const side = new THREE.Group()
    scene.add(side)
    side.position.set((wall.min.x + wall.max.x) / 2, 0, (wall.min.z + wall.max.z) / 2)
    side.rotation.y = [0, Math.PI, Math.PI / 2, -Math.PI / 2][i]
    block(side, 0x303859, 0, 4.5, 0, 41, 9, 0.94)
    block(side, 0x546284, 0, 0.4, 0, 41, 0.8, 1)
    block(side, gold, 0, 8.95, 0, 41, 0.06, 1, false)
    const barrier = block(side, 0x8791ea, 0, 13.5, 0, 40, 9, 0.96, false)
    barrier.material.transparent = true
    barrier.material.opacity = 0.08
    block(side, 0xaba9e2, 0, 18, 0.48, 40.1, 0.04, 0.04, false)
    for (let x = -20; x <= 20; x += 5) {
      block(side, 0x414868, x, 5, 0, 0.85, 10, 1)
      block(side, gold, x, 9.8, 0, 0.87, 0.09, 1.01, false)
      block(side, gold, x, 6, 0.51, 0.3, 0.3, 0.02, false).rotation.z = Math.PI / 4
    }
  }

  for (const { min, max } of platforms) {
    const pillar = new THREE.Group()
    scene.add(pillar)
    pillar.position.set((min.x + max.x) / 2, 0, (min.z + max.z) / 2)
    const w = max.x - min.x
    const h = max.y
    const d = max.z - min.z
    block(pillar, 0x434d77, 0, (h - 0.1) / 2, 0, w - 0.04, h - 0.1, d - 0.04)
    block(pillar, 0x242c4c, 0, 0.16, 0, w + 0.01, 0.32, d + 0.01)
    block(pillar, 0x83aabc, 0, h - 0.1, 0, w, 0.2, d)
    block(pillar, mint, 0, h - 0.22, 0, w, 0.05, d, false)
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        block(pillar, 0xbf9965, x * (w / 2 - 0.06), (h - 0.26) / 2, z * (d / 2 - 0.06), 0.12, h - 0.26, 0.12)
      }
    }
    ring(pillar, 1.35, 0.04, mint, h + 0.01)
    block(pillar, mint, 0, h + 0.01, 0, 0.4, 0.01, 0.4, false).rotation.y = Math.PI / 4
    markHeight(pillar, h, d)
  }
}

function buildSky(scene: THREE.Scene) {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1024
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createLinearGradient(0, 0, 0, 540)
  gradient.addColorStop(0, '#101632')
  gradient.addColorStop(0.65, '#494e9a')
  gradient.addColorStop(0.87, '#b281b5')
  gradient.addColorStop(1, '#ffc59d')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 2048, 1024)
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = 'rgba(255,255,255,' + Math.random() + ')'
    const size = Math.random() * 2
    ctx.fillRect(Math.random() * 2048, Math.random() * 500, size, size)
  }
  const sky = new THREE.CanvasTexture(canvas)
  sky.colorSpace = THREE.SRGBColorSpace
  sky.mapping = THREE.EquirectangularReflectionMapping
  scene.background = sky
}

function buildWizard() {
  const wizard = new THREE.Group()
  const robe = 0x473499
  const shadow = 0x171536
  for (const x of [-0.16, 0.16]) {
    block(wizard, shadow, x, 0.18, 0, 0.2, 0.36, 0.26)
  }
  const leftArm = block(wizard, robe, -0.32, 0.97, 0, 0.2, 0.56, 0.3)
  leftArm.rotation.z = -0.16
  mesh(wizard, new THREE.CylinderGeometry(0.28, 0.47, 1, 9), robe, 0, 0.77, 0)
  mesh(wizard, new THREE.CylinderGeometry(0.47, 0.48, 0.05, 9), gold, 0, 0.3, 0)
  mesh(wizard, new THREE.IcosahedronGeometry(0.285, 1), shadow, 0, 1.45, 0)
  mesh(wizard, new THREE.CylinderGeometry(0.32, 0.39, 0.16, 9), 0xff954c, 0, 1.25, 0)
  block(wizard, gold, 0, 0.98, 0.36, 0.17, 0.17, 0.04, false).rotation.z = Math.PI / 4
  const hat = new THREE.Group()
  wizard.add(hat)
  hat.position.y = 1.58
  hat.rotation.z = -0.09
  mesh(hat, new THREE.CylinderGeometry(0.58, 0.6, 0.06, 12), shadow, 0, 0, 0)
  mesh(hat, new THREE.ConeGeometry(0.36, 0.66, 10), robe, 0, 0.35, 0)
  mesh(hat, new THREE.CylinderGeometry(0.3, 0.35, 0.08, 10), gold, 0, 0.1, 0)
  const arm = new THREE.Group()
  wizard.add(arm)
  arm.position.set(0.32, 1.24, 0)
  block(arm, robe, 0.09, -0.19, -0.09, 0.24, 0.52, 0.27).rotation.set(0.42, 0, 0.42)
  const staff = new THREE.Group()
  arm.add(staff)
  staff.position.set(staffTip.x - arm.position.x, -0.39, staffTip.z)
  mesh(staff, new THREE.IcosahedronGeometry(0.13, 1), shadow, 0, 0, 0)
  block(staff, 0x995734, 0, 0.08, 0, 0.065, 1.55, 0.065)
  const tip = new THREE.Group()
  staff.add(tip)
  tip.position.y = staffTip.y - arm.position.y - staff.position.y
  mesh(tip, new THREE.OctahedronGeometry(0.13), mint, 0, 0, 0, false).scale.y = 1.5
  const charge = staffMagic(tip)

  function cast(progress: number, heat: number, strike: number) {
    leftArm.position.y = 0.97 - 0.46 * strike
    leftArm.position.z = -0.3 * strike
    const sweep = progress < 0.24 ? Math.sin(progress / 0.24 * Math.PI / 2) : (1 - progress) ** 2 / 0.76 ** 2
    arm.rotation.x = sweep * 1.25 - heat * 0.42
    staff.rotation.x = -sweep * 2.45
    staff.rotation.z = -sweep * 0.35
    charge(progress, heat)
  }
  return { wizard, cast }
}

function buildPracticeTarget(scene: THREE.Scene) {
  const body = new THREE.Group()
  const warn = warningRune(body)
  scene.add(body)
  const coral = 0xff6253
  ring(body, 0.88, 0.055, coral, 0.02)
  mesh(body, new THREE.CylinderGeometry(0.35, 0.58, 0.24, 8), 0x39263f, 0, 0.12, 0)
  block(body, 0x703949, 0, 0.68, 0, 0.26, 1, 0.26)
  const torso = mesh(body, new THREE.CylinderGeometry(0.55, 0.35, 0.85, 8), coral, 0, 1.18, 0, false)
  mesh(body, new THREE.CylinderGeometry(0.58, 0.52, 0.14, 8), gold, 0, 1.55, 0)
  const head = mesh(body, new THREE.IcosahedronGeometry(0.37, 1), coral, 0, 1.91, 0, false)
  block(body, 0x361a40, 0, 1.94, 0.29, 0.52, 0.14, 0.15)
  block(body, gold, 0, 1.94, 0.38, 0.28, 0.05, 0.03, false)
  const bar = new THREE.Group()
  body.add(bar)
  bar.position.y = 2.7
  block(bar, 0x1b102d, 0, 0, 0, 2.3, 0.22, 0.02, false)
  const health = block(bar, coral, 0, 0, 0.02, 2.2, 0.13, 0.01, false)

  return (combat: Combat, camera: THREE.Camera, player: Vector) => {
    body.position.copy(combat.opponent.position)
    const aim = combat.lockedAim ?? player
    body.rotation.y = Math.atan2(aim.x - body.position.x, aim.z - body.position.z)
    warn(combat.lockedAim ? 1 - combat.attackIn / windupTicks : 0)
    bar.quaternion.copy(body.quaternion).invert().multiply(camera.quaternion)
    health.scale.x = 2.2 * combat.health / maxHealth
    health.position.x = (health.scale.x - 2.2) / 2
    const color = combat.hitFlash > 0 ? 0xfff4ce : coral
    head.material.color.setHex(color)
    torso.material.color.setHex(color)
  }
}

export function createView(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.localClippingEnabled = true
  const camera = new THREE.PerspectiveCamera(70, 1, 0.04, 100)
  const scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(0x9588bc, 0.018)
  scene.add(new THREE.HemisphereLight(0xfffaff, 0xc3baff, 1.6))
  const sun = new THREE.DirectionalLight(0xffe6ca, 2.2)
  sun.position.set(-8, 14, 6)
  scene.add(sun)
  buildSky(scene)
  buildCourt(scene)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, far: 90 })
  sun.position.multiplyScalar(2.5)
  sun.shadow.normalBias = 0.035
  scene.traverse(object => {
    if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial) {
      object.castShadow = true
      object.receiveShadow = true
    }
  })
  const drawCombat = buildPracticeTarget(scene)
  const drawSpells = spellEffects(scene, camera)
  const { wizard, cast } = buildWizard()
  const pivot = new THREE.Group()
  scene.add(pivot)
  pivot.add(wizard)
  wizard.position.y = -0.9
  const axis = new THREE.Vector3()
  const shadow = mesh(scene, new THREE.CircleGeometry(0.52, 32), 0x11112b, 0, 0, 0, false)
  shadow.rotation.x = -Math.PI / 2
  shadow.material.transparent = true
  shadow.material.opacity = 0.6
  ring(shadow, 0.57, 0.04, gold, 0).rotation.x = 0

  const cameraBounds = solids.map(box => expand(box, 0.14, 0.14, 0.14))
  const options = { distance: 4.1, fov: 70 }
  function resize() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(innerWidth, innerHeight)
    camera.aspect = innerWidth / innerHeight
    camera.fov = options.fov
    camera.updateProjectionMatrix()
  }
  window.addEventListener('resize', resize)
  resize()

  const sparks = Array.from({ length: 16 }, () => {
    const spark = mesh(scene, new THREE.OctahedronGeometry(0.065), mint, 0, 0, 0, false)
    spark.visible = false
    return spark
  })
  let nextSpark = 0
  let flare = 0

  function render(position: Vector, yaw: number, pitch: number, player: Player, dt: number, combat: Combat, placing: boolean) {
    const dashing = player.path.length > 0
    flare = THREE.MathUtils.damp(flare, dashing ? 5 : 0, 22, dt)
    camera.fov = options.fov + flare
    camera.updateProjectionMatrix()
    for (const spark of sparks) {
      if (!spark.visible) continue
      spark.scale.multiplyScalar(Math.exp(-14 * dt))
      spark.visible = spark.scale.x > 0.1
    }
    if (dashing) {
      const spark = sparks[nextSpark++ % sparks.length]
      spark.visible = true
      spark.scale.setScalar(1)
      spark.position.copy(position)
      spark.position.y += 0.45 + Math.random()
      spark.position.x += Math.random() - 0.5
      spark.position.z += Math.random() - 0.5
    }
    const roll = player.rollRemaining / rollTicks
    pivot.position.copy(position)
    const tuck = Math.sin(Math.PI * roll)
    pivot.position.y += 0.9 + tuck * 0.08
    const strike = combat.shockwave ? (1 - combat.shockwave.age / slam.duration) ** 2 : 0
    wizard.scale.y = 1 - tuck * 0.32 - strike * 0.24
    wizard.position.y = -0.9 * wizard.scale.y
    axis.set(player.rollDirection.z, 0, -player.rollDirection.x)
    pivot.quaternion.setFromAxisAngle(axis, -2 * Math.PI * roll)
    wizard.rotation.y = yaw
    const floor = firstHit(position, { x: 0, y: -20, z: 0 }, solids)
    shadow.position.set(position.x, (floor?.surface ?? 0) + 0.025, position.z)

    const ray = aim(position, yaw, pitch)
    const preview = placing ? targetRupture(ray.eye, ray.direction) : undefined
    const boltProgress = Math.max(0, 1 - combat.cooldown * step / bolt.cooldown)
    const sinceFire = fireball.cooldown - combat.fireballCooldown - fireball.windup
    const fireProgress = sinceFire < 0 ? 1 : sinceFire * step / 0.45
    const heat = combat.fireballIn ? 1 - combat.fireballIn / fireball.windup : 0
    cast(Math.min(boltProgress, fireProgress), heat, strike)
    drawCombat(combat, camera, position)
    drawSpells(combat, preview)
    renderer.render(scene, camera)
    return { ...ray, preview }
  }

  function aim(position: Vector, yaw: number, pitch: number) {
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    camera.position.copy(position)
    camera.position.y += 1.45
    const shoulderWidth = 1.12
    const offset = new THREE.Vector3(shoulderWidth, 0.58, options.distance).applyQuaternion(camera.quaternion)
    let obstruction = firstHit(camera.position, offset, cameraBounds)
    if (obstruction?.axis === 'y') {
      offset.multiplyScalar(obstruction.time)
      const shoulder = new THREE.Vector3(shoulderWidth, 0, 0).applyQuaternion(camera.quaternion)
      offset.addScaledVector(shoulder, 1 - obstruction.time)
      obstruction = firstHit(camera.position, offset, cameraBounds)
    }
    const fraction = obstruction?.time ?? 1
    camera.position.addScaledVector(offset, fraction)
    wizard.visible = fraction > 0.62
    return { eye: camera.position.clone(), direction: camera.getWorldDirection(new THREE.Vector3()), yaw }
  }
  return { render, aim, options, resize }
}
