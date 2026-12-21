import * as THREE from 'three'
import { arenas, courtyard, duel, type Arena, type Vector } from './arena'
import { block, gold, mesh, mint, ring } from './shapes'
import { buildCourtyard, buildDuelHall } from './architecture'
import { kits, slam, type Aim, type Wizard } from './spells'
import { planManifest, shatter } from './architect'
import { manifestEffects } from './manifestEffects'
import { fistMagic, spellEffects, staffMagic, warningSeal } from './magic'
import { rollTicks, step, type Mobility } from './movement'
import { maxHealth, staffTip, withinWave, type Combat } from './combat'
import { divePoint } from './propulsion'
import { firstHit } from './collision'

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

const robes = { Architect: 0x19786e, Battlemage: 0x5036aa }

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
  } else {
    crown.rotation.z = -0.09
    mesh(crown, new THREE.CylinderGeometry(0.58, 0.6, 0.06, 12), shadow, 0, 0, 0)
    mesh(crown, new THREE.ConeGeometry(0.36, 0.66, 10), robes[mage], 0, 0.35, 0)
    mesh(crown, new THREE.CylinderGeometry(0.3, 0.35, 0.08, 10), gold, 0, 0.1, 0)
  }
  return crown
}

function buildWizard(mage: Wizard) {
  const wizard = new THREE.Group()
  const robe = robes[mage]
  const accent = kits[mage].color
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

  function cast(strike: number, combat: Combat) {
    const { player } = combat
    const progress = Math.min(1, player.primaryAge * step / 0.6)
    const armed = player.pendingSlam
    leftArm.rotation.z = armed ? -0.8 : -0.16
    leftArm.position.y = armed ? 1.15 : 0.97 - 0.46 * strike
    leftArm.position.z = -0.3 * strike
    fist(armed)
    if (mage === 'Battlemage') {
      const focus = Math.max(0, 1 - player.primaryAge * step / 0.3)
      arm.rotation.x = focus * 0.7
      staff.rotation.x = -arm.rotation.x
      staff.rotation.z = focus * 0.2
      if (!armed) {
        leftArm.position.y += 0.24 * focus
        leftArm.position.z -= 0.48 * focus
        leftArm.rotation.x = focus * 1.35
      } else leftArm.rotation.x = 0
    } else {
      const newest = combat.walls.filter(wall => !wall.hostile).at(-1)
      const lift = newest ? Math.max(0, 1 - newest.age * step / 0.32) : 0
      leftArm.rotation.x = lift * 1.65
      leftArm.position.z -= lift * 0.24
      leftArm.position.y += lift * 0.3
      const sweep = progress < 0.24 ? Math.sin(progress / 0.24 * Math.PI / 2) : (1 - progress) ** 2 / 0.76 ** 2
      arm.rotation.x = sweep * 1.25
      staff.rotation.x = -sweep * 2.45
      staff.rotation.z = -sweep * 0.35
    }
    charge(progress)
  }
  return { wizard, cast }
}

function buildTarget(scene: THREE.Scene, dummy: boolean) {
  const body = new THREE.Group()
  const warn = warningSeal(body)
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
  const hats = new Map<Wizard, THREE.Group>()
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
    for (const mage of Object.keys(kits) as Wizard[]) {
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

  const colors = { Dummy: coral, Architect: 0xffbc62, Battlemage: 0xc476ff }
  return (combat: Combat, camera: THREE.Camera) => {
    const { opponent: enemy, bot, player } = combat
    body.visible = dummy === (enemy.role === 'Dummy')
    if (!body.visible) return
    for (const [name, hat] of hats) hat.visible = name === enemy.role
    body.position.copy(enemy.position)
    const aim = bot.cue?.point ?? (dummy ? player.position : bot.lastSeen)
    body.rotation.y = Math.atan2(aim.x - body.position.x, aim.z - body.position.z)
    const roll = enemy.rollRemaining / rollTicks
    model.scale.y = 1 - 0.32 * Math.sin(Math.PI * roll)
    model.position.y = -model.scale.y
    axis.set(enemy.rollDirection.z, 0, -enemy.rollDirection.x).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -body.rotation.y)
    pivot.quaternion.setFromAxisAngle(axis, -2 * Math.PI * roll)
    warn(bot.cue ? 1 - bot.cue.remaining / bot.cue.duration : 0)
    bar.quaternion.copy(body.quaternion).invert().multiply(camera.quaternion)
    health.scale.x = 2.2 * enemy.health / maxHealth
    health.position.x = (health.scale.x - 2.2) / 2
    const color = enemy.hitFlash > 0 ? 0xfff4ce : colors[enemy.role]
    head.material.color.setHex(color)
    torso.material.color.setHex(color)
  }
}

export function createView(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  const camera = new THREE.PerspectiveCamera(70, 1, 0.04, 130)
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight(0xfffaff, 0xc3baff, 1.6))
  const sun = new THREE.DirectionalLight(0xffe6ca, 2.2)
  scene.add(sun)
  buildSky(scene)
  const courts = arenas.map(arena => {
    const group = new THREE.Group()
    scene.add(group)
    if (arena === courtyard) buildCourtyard(group)
    else buildDuelHall(group)
    return { arena, group }
  })
  let court = courts[0]
  function setArena(arena: Arena) {
    for (const layout of courts) layout.group.visible = layout.arena === arena
    court = courts.find(layout => layout.arena === arena)!
    scene.fog = arena === courtyard ? new THREE.FogExp2(0x695a8a, 0.011) : new THREE.FogExp2(0x514b86, 0.007)
    const size = arena === duel ? 54 : 30
    sun.position.set(-8, 14, 6).multiplyScalar(arena === duel ? 5 : 2.5)
    Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, far: 3 * size })
    sun.shadow.camera.updateProjectionMatrix()
    renderer.shadowMap.needsUpdate = true
  }
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.035
  scene.traverse(object => {
    if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial) {
      object.castShadow = true
      object.receiveShadow = true
    }
  })
  const drawDummy = buildTarget(scene, true)
  const drawRival = buildTarget(scene, false)
  const drawSpells = spellEffects(scene, camera)
  const drawManifest = manifestEffects(scene)
  const pivot = new THREE.Group()
  scene.add(pivot)
  const models = {
    Architect: buildWizard('Architect'),
    Battlemage: buildWizard('Battlemage'),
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
  const danger = ring(scene, 1, 0.03, 0xff4b37, 0)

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

  function render(position: Vector, yaw: number, pitch: number, dt: number, combat: Combat, movementLock: (aim: Aim) => Mobility | undefined) {
    const { arena, player } = combat
    wizard.visible = false
    wizard = models[player.role].wizard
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
      spark.material.color.setHex(player.diving ? gold : kits[player.role].color)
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
    const strike = player.shockwave ? (1 - player.shockwave.age / slam.duration) ** 2 : 0
    wizard.scale.y = 1 - tuck * 0.32 - strike * 0.24
    wizard.position.y = -0.9 * wizard.scale.y
    axis.set(player.rollDirection.z, 0, -player.rollDirection.x)
    pivot.quaternion.setFromAxisAngle(axis, -2 * Math.PI * roll)
    wizard.rotation.y = yaw
    const floor = firstHit(position, { x: 0, y: -30, z: 0 }, arena.solids)
    shadow.position.set(position.x, (floor?.surface ?? 0) + 0.025, position.z)

    const ray = aim(position, yaw, pitch, combat.walls)
    const target = movementLock(ray)
    const manifest = player.role === 'Architect' && player.charges && options.wallGuides ? planManifest(combat, player, ray) : undefined
    drawManifest(combat, manifest, target?.kind === 'shatter' ? target.wall : player.shatter)
    const destination = target && target.kind !== 'shatter' ? target.path.at(-1) : undefined
    landing.visible = !!destination
    if (destination) {
      landing.position.copy(destination)
      const color = target?.kind === 'platform' ? mint : gold
      halo.material.color.setHex(color)
      diamond.material.color.setHex(color)
      diamond.scale.setScalar(Math.max(0.8, camera.position.distanceTo(landing.position) / 22))
    }
    const impact = player.role === 'Battlemage' && player.path.length && !player.slamCooldown ? divePoint(player) : undefined
    const inReach = !!impact && withinWave(impact, combat.opponent, slam.radius)
    drop.visible = !!impact
    if (impact) {
      drop.position.set(impact.x, impact.y + 0.06, impact.z)
      drop.material.color.setHex(inReach ? gold : 0xb5b0d7)
    }
    const { bot, opponent } = combat
    const shatterPoint = bot.cue?.spell === 'Shatter' ? bot.cue.point : opponent.shatter?.point
    const slamPoint = bot.slamOnArrival ? bot.cue?.point ?? opponent.path.at(-1) : undefined
    const dangerPoint = shatterPoint ?? slamPoint ?? (bot.cue?.spell === 'Ground Slam' ? opponent.position : undefined)
    danger.visible = !!dangerPoint
    if (dangerPoint) {
      danger.scale.setScalar(shatterPoint ? shatter.radius : slam.radius)
      danger.position.copy(dangerPoint).y += 0.05
    }
    models[player.role].cast(strike, combat)
    drawDummy(combat, camera)
    drawRival(combat, camera)
    drawSpells(combat)
    renderer.render(scene, camera)
    return { ...ray, target, inReach, manifest, slamAtFeet: impact?.y === player.position.y }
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
