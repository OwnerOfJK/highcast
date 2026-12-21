import * as THREE from 'three'
import { arenas, courtyard, duel, gauntlet, hunt, platforms, practice, walls, type Arena, type Vector } from './arena'
import { block, gold, mesh, mint, ring } from './shapes'
import { buildCathedral, buildCourtyard, buildDuelHall, buildObservatory } from './architecture'
import { counterTicks, disableTicks, type Enemy } from './opponents'
import { attackCue } from './duel'
import { crush, kits, playerKit, type Aim, type Mage, type Wizard } from './spells'
import { planManifest } from './architect'
import { manifestEffects } from './manifestEffects'
import { runePlan, targetRune } from './runes'
import { runeEffects } from './runeEffects'
import { buildAnchors, fistMagic, spellEffects, staffMagic, warningRune } from './magic'
import { rollTicks, step, type Mobility, type Player } from './movement'
import { aimRupture, fireball, slam, windupTicks, maxHealth, staffTip, withinWave, type Combat } from './combat'
import { divePoint } from './propulsion'
import { firstHit } from './collision'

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

function buildCourt(scene: THREE.Group) {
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

const robes = { Architect: 0x19786e, Battlemage: 0x5036aa, Pyromancer: 0xb22d2a, Stormcaller: 0x245dae }

function headpiece(mage: Wizard) {
  const crown = new THREE.Group()
  const shadow = 0x171536
  if (mage === 'Architect') {
    mesh(crown, new THREE.CylinderGeometry(0.31, 0.39, 0.28, 8), robes[mage], 0, 0.09, 0)
    mesh(crown, new THREE.CylinderGeometry(0.39, 0.38, 0.06, 8), gold, 0, 0, 0)
    for (const side of [-1, 1]) {
      block(crown, gold, side * 0.28, 0.25, 0, 0.08, 0.55, 0.1).rotation.z = -side * 0.55
    }
    block(crown, mint, 0, 0.45, 0, 0.24, 0.24, 0.085, false).rotation.z = Math.PI / 4
    return crown
  }
  if (mage === 'Battlemage') {
    crown.rotation.z = -0.09
    mesh(crown, new THREE.CylinderGeometry(0.58, 0.6, 0.06, 12), shadow, 0, 0, 0)
    mesh(crown, new THREE.ConeGeometry(0.36, 0.66, 10), robes[mage], 0, 0.35, 0)
    mesh(crown, new THREE.CylinderGeometry(0.3, 0.35, 0.08, 10), gold, 0, 0.1, 0)
    return crown
  }
  const fiery = mage === 'Pyromancer'
  mesh(crown, new THREE.CylinderGeometry(0.32, 0.38, 0.25, 10), shadow, 0, 0.1, 0)
  mesh(crown, new THREE.CylinderGeometry(0.32, 0.365, 0.06, 10), gold, 0, 0.13, 0)
  for (let i = -2; i <= 2; i++) {
    const h = fiery ? 0.73 - Math.abs(i) * 0.16 : 0.25 + 0.2 * Math.abs(i)
    const color = i % 2 ? robes[mage] : kits[mage].color
    const crest = mesh(crown, new THREE.ConeGeometry(0.145, h, 5), color, i * 0.156, 0.18 + h * 0.4, 0, false)
    crest.rotation.z = -i * (fiery ? 0.16 : 0.34)
    crest.rotation.x = fiery ? 0.42 : 0.12
  }
  return crown
}

function buildWizard(mage: Wizard) {
  const wizard = new THREE.Group()
  const robe = robes[mage]
  const accent = playerKit(mage, false).color
  const shadow = 0x171536
  for (const x of [-0.16, 0.16]) {
    block(wizard, shadow, x, 0.18, 0, 0.2, 0.36, 0.26)
  }
  const leftArm = block(wizard, robe, -0.32, 0.97, 0, 0.2, 0.56, 0.3)
  const fist = fistMagic(wizard)
  mesh(wizard, new THREE.CylinderGeometry(0.28, 0.47, 1, 9), robe, 0, 0.77, 0)
  mesh(wizard, new THREE.CylinderGeometry(0.47, 0.48, 0.05, 9), gold, 0, 0.3, 0)
  mesh(wizard, new THREE.IcosahedronGeometry(0.285, 1), shadow, 0, 1.45, 0)
  mesh(wizard, new THREE.CylinderGeometry(0.32, 0.39, 0.16, 9), mage === 'Battlemage' ? 0xff954c : accent, 0, 1.25, 0)
  block(wizard, gold, 0, 0.98, 0.36, 0.17, 0.17, 0.04, false).rotation.z = Math.PI / 4
  const hat = headpiece(mage)
  hat.position.y = 1.58
  wizard.add(hat)
  if (mage === 'Battlemage') {
    for (const sign of [-1, 1]) {
      const plate = mesh(wizard, new THREE.OctahedronGeometry(0.22), gold, 0.36 * sign, 1.21, 0)
      plate.scale.set(1.05, 0.62, 1.1)
    }
  } else {
    for (const sign of [-1, 1]) {
      const trim = block(wizard, accent, sign * 0.14, 0.72, 0.365, 0.04, 0.65, 0.04, false)
      trim.rotation.z = sign * 0.35
    }
  }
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
  mesh(tip, new THREE.OctahedronGeometry(0.13), accent, 0, 0, 0, false).scale.y = 1.5
  const charge = staffMagic(tip, accent)

  function cast(progress: number, heat: number, strike: number, combat: Combat) {
    const armed = combat.pendingSlam
    leftArm.rotation.z = armed ? -0.8 : -0.16
    leftArm.position.y = armed ? 1.15 : 0.97 - 0.46 * strike
    leftArm.position.z = -0.3 * strike
    fist(armed)
    if (mage === 'Battlemage') {
      const court = combat.arena === courtyard
      const focus = court ? Math.max(0, 1 - combat.primaryAge * step / 0.3) :
        combat.crush ? Math.sin(Math.PI * combat.crush.age / crush.duration) : 0
      arm.rotation.x = focus * 0.7
      staff.rotation.x = -arm.rotation.x
      staff.rotation.z = focus * 0.2
      if (!armed) {
        leftArm.position.y += 0.24 * focus
        leftArm.position.z -= (court ? 0.48 : 0.21) * focus
        leftArm.rotation.x = focus * 1.35
      } else leftArm.rotation.x = 0
    } else {
      if (mage === 'Architect') {
        const newest = combat.walls.at(-1)
        const lift = newest ? Math.max(0, 1 - newest.age * step / 0.32) : 0
        leftArm.rotation.x = lift * 1.65
        leftArm.position.z -= lift * 0.24
        leftArm.position.y += lift * 0.3
      }
      const sweep = progress < 0.24 ? Math.sin(progress / 0.24 * Math.PI / 2) : (1 - progress) ** 2 / 0.76 ** 2
      arm.rotation.x = sweep * 1.25 - heat * 0.42
      staff.rotation.x = -sweep * 2.45
      staff.rotation.z = -sweep * 0.35
    }
    charge(progress, heat, combat.mark)
  }
  return { wizard, cast }
}

function buildTarget(scene: THREE.Scene, dummy: boolean) {
  const body = new THREE.Group()
  const warn = warningRune(body)
  scene.add(body)
  const coral = 0xff6253
  const pivot = new THREE.Group()
  const axis = new THREE.Vector3()
  pivot.position.y = 1
  body.add(pivot)
  const model = new THREE.Group()
  pivot.add(model)
  ring(body, 0.88, 0.055, coral, 0.02)
  const torso = mesh(model, new THREE.CylinderGeometry(0.55, 0.35, 0.85, 8), coral, 0, 1.18, 0, false)
  const head = mesh(model, new THREE.IcosahedronGeometry(0.37, 1), coral, 0, 1.91, 0, false)
  block(model, 0x361a40, 0, 1.94, 0.29, 0.52, 0.14, 0.15)
  block(model, gold, 0, 1.94, 0.38, 0.28, 0.05, 0.03, false)
  const hats = new Map<Mage, THREE.Group>()
  if (dummy) {
    mesh(model, new THREE.CylinderGeometry(0.35, 0.58, 0.24, 8), 0x39263f, 0, 0.12, 0)
    block(model, 0x703949, 0, 0.68, 0, 0.26, 1, 0.26)
    mesh(model, new THREE.CylinderGeometry(0.58, 0.52, 0.14, 8), gold, 0, 1.55, 0)
  } else {
    mesh(model, new THREE.CylinderGeometry(0.36, 0.63, 1.05, 12), 0x332849, 0, 0.58, 0)
    mesh(model, new THREE.CylinderGeometry(0.35, 0.72, 0.32, 10), 0x452248, 0, 1.48, 0)
    for (const y of [0.12, 1.36]) mesh(model, new THREE.CylinderGeometry(0.64, 0.66, 0.064, 12), gold, 0, y, 0, false)
    block(model, gold, -0.61, 1.13, 0.34, 0.07, 2.2, 0.07)
    mesh(model, new THREE.OctahedronGeometry(0.19), coral, -0.61, 2.26, 0.34, false).scale.y = 1.6
    for (const mage of Object.keys(kits) as Mage[]) {
      const hat = headpiece(mage)
      hat.rotation.y = Math.PI
      hat.position.y = 2.05
      hat.scale.set(1.05, 0.76, 1.05)
      hats.set(mage, hat)
      model.add(hat)
    }
  }
  const bar = new THREE.Group()
  body.add(bar)
  bar.position.y = 2.7
  block(bar, 0x1b102d, 0, 0, 0, 2.3, 0.22, 0.02, false)
  const health = block(bar, coral, 0, 0, 0.02, 2.2, 0.13, 0.01, false)

  const colors = { Dummy: coral, Arcane: 0xff6475, Pyromancer: 0xff9229, Earth: 0xffbd67, Runner: 0xff467d, Battlemage: 0xc476ff, Stormcaller: 0x66ceff }
  return (enemy: Enemy | undefined, camera: THREE.Camera, player: Vector, marking = 0, duelist?: Combat['duelist']) => {
    body.visible = !!enemy
    if (!enemy) return
    const mage = duelist?.mage ?? (enemy.role === 'Pyromancer' ? 'Pyromancer' : 'Battlemage')
    for (const [name, hat] of hats) hat.visible = name === mage
    body.position.copy(enemy.position)
    model.visible = !enemy.disabled
    const aim = enemy.lockedAim ?? player
    body.rotation.y = Math.atan2(aim.x - body.position.x, aim.z - body.position.z)
    const roll = enemy.rollRemaining / rollTicks
    model.scale.y = 1 - 0.32 * Math.sin(Math.PI * roll)
    model.position.y = -model.scale.y
    axis.set(enemy.rollDirection.z, 0, -enemy.rollDirection.x).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -body.rotation.y)
    pivot.quaternion.setFromAxisAngle(axis, -2 * Math.PI * roll)
    const cue = duelist ? attackCue(duelist) : windupTicks
    const windup = enemy.lockedAim ? 1 - enemy.attackIn / cue : 0
    const counter = enemy.counterIn ? 1 - enemy.counterIn / counterTicks : 0
    warn(enemy.disabled ? 0 : Math.max(windup, counter, enemy.role === 'Earth' ? marking : 0))
    bar.quaternion.copy(body.quaternion).invert().multiply(camera.quaternion)
    const fraction = enemy.disabled ? 1 - enemy.disabled / disableTicks : enemy.health / maxHealth
    health.scale.x = 2.2 * fraction
    health.position.x = (health.scale.x - 2.2) / 2
    health.material.color.setHex(enemy.disabled ? 0xb7afca : coral)
    const color = enemy.hitFlash > 0 ? 0xfff4ce : colors[enemy.role]
    head.material.color.setHex(color)
    torso.material.color.setHex(color)
  }
}

export type Placement = 'storm' | 'rune' | undefined

export function createView(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.localClippingEnabled = true
  const camera = new THREE.PerspectiveCamera(70, 1, 0.04, 130)
  const scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(0x9588bc, 0.018)
  scene.add(new THREE.HemisphereLight(0xfffaff, 0xc3baff, 1.6))
  const sun = new THREE.DirectionalLight(0xffe6ca, 2.2)
  sun.position.set(-8, 14, 6)
  scene.add(sun)
  buildSky(scene)
  const courts = [...arenas, courtyard].map(arena => {
    const group = new THREE.Group()
    group.visible = arena === practice
    scene.add(group)
    if (arena === gauntlet) buildCathedral(group)
    else if (arena === courtyard) buildCourtyard(group)
    else if (arena === hunt) buildObservatory(group)
    else if (arena === duel) buildDuelHall(group)
    else buildCourt(group)
    return { arena, group, drawAnchors: buildAnchors(group, arena) }
  })
  let court = courts[0]
  function setArena(arena: Arena) {
    if (court.arena === arena) return
    court.group.visible = false
    court = courts.find(court => court.arena === arena)!
    court.group.visible = true
    if (arena === practice) scene.fog = new THREE.FogExp2(0x9588bc, 0.018)
    else if (arena === courtyard) scene.fog = new THREE.FogExp2(0x695a8a, 0.011)
    else if (arena === gauntlet) scene.fog = new THREE.FogExp2(0x8e627e, 0.013)
    else if (arena === duel) scene.fog = new THREE.FogExp2(0x514b86, 0.007)
    else scene.fog = new THREE.FogExp2(0x395583, 0.012)
    const size = arena === duel ? 54 : 30
    sun.position.set(-8, 14, 6).multiplyScalar(arena === duel ? 5 : 2.5)
    Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, far: 3 * size })
    sun.shadow.camera.updateProjectionMatrix()
    renderer.shadowMap.needsUpdate = true
  }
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
  const drawDummy = buildTarget(scene, true)
  const wizards = Array.from({ length: 3 }, () => buildTarget(scene, false))
  const drawSpells = spellEffects(scene, camera)
  const drawManifest = manifestEffects(scene)
  const drawRunes = runeEffects(scene)
  const pivot = new THREE.Group()
  scene.add(pivot)
  const models = {
    Architect: buildWizard('Architect'),
    Battlemage: buildWizard('Battlemage'),
    Pyromancer: buildWizard('Pyromancer'),
    Stormcaller: buildWizard('Stormcaller'),
  }
  for (const { wizard } of Object.values(models)) {
    pivot.add(wizard)
    wizard.visible = false
  }
  let wizard = models.Battlemage.wizard
  const axis = new THREE.Vector3()
  const shadow = mesh(scene, new THREE.CircleGeometry(0.52, 32), 0x11112b, 0, 0, 0, false)
  shadow.rotation.x = -Math.PI / 2
  shadow.material.transparent = true
  shadow.material.opacity = 0.6
  ring(shadow, 0.57, 0.04, gold, 0).rotation.x = 0
  const landing = new THREE.Group()
  scene.add(landing)
  const halo = ring(landing, 0.89, 0.095, gold, 0.05)
  const diamond = mesh(landing, new THREE.OctahedronGeometry(0.21), gold, 0, 0.72, 0, false)
  diamond.material.depthTest = false
  diamond.material.depthWrite = false
  diamond.renderOrder = 1
  const drop = ring(scene, slam.radius, 0.08, gold, 0)

  const options = { distance: 4.1, fov: 70, wallGuides: true }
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

  function render(position: Vector, yaw: number, pitch: number, player: Player, dt: number, combat: Combat, placing: Placement, movementLock: (aim: Aim) => Mobility | undefined) {
    const { arena } = player
    setArena(arena)
    wizard.visible = false
    wizard = models[combat.mage].wizard
    const dashing = player.path.length > 0 || !!player.backdraft || !!player.orbit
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
      spark.material.color.setHex(player.diving ? gold : combat.kit.color)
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
    const floor = firstHit(position, { x: 0, y: -30, z: 0 }, arena.solids)
    shadow.position.set(position.x, (floor?.surface ?? 0) + 0.025, position.z)

    const ray = aim(position, yaw, pitch, combat.walls)
    const target = movementLock(ray)
    const manifest = combat.mage === 'Architect' && player.charges && options.wallGuides ? planManifest(combat, player, ray) : undefined
    drawManifest(combat, manifest, target?.kind === 'shatter' ? target.wall : player.shatter)
    const destination = arena === courtyard && target && target.kind !== 'shatter' && 'path' in target ? target.path.at(-1) : undefined
    landing.visible = !!destination
    if (destination) {
      landing.position.copy(destination)
      const color = target?.kind === 'platform' ? mint : gold
      halo.material.color.setHex(color)
      diamond.material.color.setHex(color)
      diamond.scale.setScalar(Math.max(0.8, camera.position.distanceTo(landing.position) / 22))
    }
    const impact = arena === courtyard && combat.mage === 'Battlemage' && player.path.length && !combat.slamCooldown ? divePoint(player) : undefined
    const inReach = !!impact && withinWave(impact, combat.opponent, slam.radius)
    drop.visible = !!impact
    if (impact) {
      drop.position.set(impact.x, impact.y + 0.06, impact.z)
      drop.material.color.setHex(inReach ? gold : 0xb5b0d7)
    }
    const preview = placing === 'storm' ? aimRupture(combat, ray) : undefined
    const anchor = placing === 'rune' ? targetRune(player, ray) : undefined
    const plan = anchor && combat.mage !== 'Architect' ? runePlan(combat.mage, player, anchor) : undefined
    court.drawAnchors(position, anchor)
    const boltProgress = combat.primaryAge * step / Math.min(0.6, combat.kit.attack.cooldown)
    const fireProgress = combat.fireballAge * step / 0.45
    const heat = combat.fireballIn ? 1 - combat.fireballIn / fireball.windup : 0
    models[combat.mage].cast(Math.min(1, boltProgress, fireProgress), heat, strike, combat)
    const training = combat.opponent.role === 'Dummy'
    drawDummy(training ? combat.opponent : undefined, camera, position)
    const { hazard } = combat
    const mark = hazard && hazard.age < hazard.eruptsAt ? hazard.age / hazard.eruptsAt : 0
    wizards.forEach((draw, index) => draw(training ? undefined : combat.enemies[index], camera, position, mark, combat.duelist))
    drawSpells(combat, preview)
    drawRunes(combat, player, plan)
    renderer.render(scene, camera)
    return { ...ray, preview, plan, target, inReach, manifest }
  }

  function aim(position: Vector, yaw: number, pitch: number, walls: Combat['walls']) {
    const cameraBounds = walls.length ? [...court.arena.cameraBounds, ...walls] : court.arena.cameraBounds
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
  function offscreenDirection(point: Vector) {
    const target = new THREE.Vector3(point.x, point.y + 1.1, point.z)
    camera.worldToLocal(target)
    const { x, y, z } = target
    if (z > 0) return Math.atan2(x, -z)
    const halfHeight = -z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    if (Math.abs(x) > halfHeight * camera.aspect || Math.abs(y) > halfHeight) return Math.atan2(x, y)
  }

  function reset(arena: Arena) {
    setArena(arena)
    for (const spark of sparks) spark.visible = false
    flare = 0
  }
  return { render, aim, options, resize, reset, offscreenDirection }
}
