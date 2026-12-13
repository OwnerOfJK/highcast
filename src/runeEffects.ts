import * as THREE from 'three'
import type { Vector } from './arena'
import type { Combat } from './combat'
import { step, type Player } from './movement'
import { canRepel, repulsion, runeSpells, type RuneCast, type RunePlan, type Segment } from './runes'
import { kits, strike, type Mark, type Sweep } from './spells'

function glow(color: number) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide })
}

function hoop(parent: THREE.Object3D, radius: number, width: number) {
  const mesh = new THREE.Mesh(new THREE.RingGeometry(radius - width, radius, 80), glow(0xffffff))
  mesh.rotation.x = -Math.PI / 2
  parent.add(mesh)
  return mesh
}

function filament(parent: THREE.Object3D, pieces: number) {
  const points = new THREE.BufferAttribute(new Float32Array((pieces + 1) * 3), 3)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', points)
  const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ transparent: true, depthWrite: false }))
  line.frustumCulled = false
  parent.add(line)
  return (a: Vector, b: Vector, color: number, noise = 0, opacity = 1) => {
    line.material.color.setHex(color)
    line.material.opacity = opacity
    for (let i = 0; i <= pieces; i++) {
      const t = i / pieces
      const jitter = i && i < pieces ? noise : 0
      points.setXYZ(i,
        a.x + t * (b.x - a.x) + (Math.random() - 0.5) * jitter,
        a.y + t * (b.y - a.y) + (Math.random() - 0.5) * jitter,
        a.z + t * (b.z - a.z) + (Math.random() - 0.5) * jitter)
    }
    points.needsUpdate = true
  }
}

function fireTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createLinearGradient(0, 0, 0, 256)
  gradient.addColorStop(0, '#ff450b00')
  gradient.addColorStop(0.55, '#ff642622')
  gradient.addColorStop(0.82, '#ff74197c')
  gradient.addColorStop(1, '#fffbcfee')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 80; i++) {
    const x = Math.random() * 256
    const h = Math.random() * 180 + 18
    ctx.fillStyle = i % 2 ? '#ff87242c' : '#ffe65a1c'
    ctx.beginPath()
    ctx.moveTo(x - 9, 256)
    ctx.quadraticCurveTo(x + 12, 250 - h * 0.5, x + 5, 256 - h)
    ctx.lineTo(x + 6, 256)
    ctx.fill()
    ctx.fillStyle = '#ffdb8d'
    ctx.fillRect(x, Math.random() * 238, 1, 2.5)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.wrapS = THREE.RepeatWrapping
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

function beam(parent: THREE.Group) {
  const group = new THREE.Group()
  parent.add(group)
  const base = new THREE.Mesh(new THREE.BoxGeometry(1, 0.055, 0.17), glow(0xffffff))
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(), glow(0xffffff))
  curtain.material.map = fireTexture()
  group.add(base, curtain)
  const upper = filament(group, 32)
  const lower = filament(group, 32)
  const spark = filament(group, 15)
  return (line: Segment | undefined, color: number, fire: boolean, active: boolean, hostile: boolean, t: number) => {
    group.visible = !!line
    if (!line) return
    const { from, to, height } = line
    const length = Math.hypot(to.x - from.x, to.z - from.z)
    group.position.copy(from)
    group.rotation.y = -Math.atan2(to.z - from.z, to.x - from.x)
    base.position.set(length / 2, 0.07, 0)
    base.scale.x = length
    base.material.color.setHex(color)
    base.material.opacity = active ? 1 : 0.6
    curtain.visible = fire
    const top = fire ? height : 1.15
    if (curtain.visible) {
      curtain.scale.set(length, height, 1)
      curtain.position.set(length / 2, height / 2, 0)
      curtain.material.color.setHex(hostile ? 0xff6548 : 0xfffefa)
      curtain.material.opacity = active ? 1 : 0.38
      curtain.material.map!.repeat.x = length / 5
      curtain.material.map!.offset.x = t * 0.3
    }
    const noise = active && !fire ? 0.38 : 0
    const end = { x: length, y: top, z: 0 }
    upper({ ...end, x: 0 }, end, color, noise, fire ? 0.42 : 1)
    lower({ x: 0, y: 0.45, z: 0 }, { ...end, y: 0.45 }, color, noise, 0.74)
    const x = length * ((t * 1.4) % 1)
    spark({ x, y: 0, z: 0 }, { x, y: height, z: 0 }, color, noise, active ? 0.7 : 0)
  }
}

function runeEffect(scene: THREE.Scene, hostile: boolean) {
  const group = new THREE.Group()
  scene.add(group)
  const nodes = Array.from({ length: 3 }, () => ({ column: filament(group, 1), circle: hoop(group, 0.95, 0.09) }))
  const beams = [beam(group), beam(group)]
  const tether = filament(group, 40)
  const pulse = hoop(group, repulsion.radius, 0.15)
  const timer = hoop(group, repulsion.radius, 0.09)
  return (caster: Player, field?: RuneCast, preview?: RunePlan) => {
    const plan = field ?? preview
    group.visible = !!plan
    if (!plan) return
    const { mage, anchor, point, links, lines } = plan
    const color = hostile ? 0xff534a : kits[mage].color
    const rules = runeSpells[mage]
    const age = field?.age ?? 0
    const active = age >= rules.windup
    const t = age * step
    nodes.forEach(({ column, circle }, i) => {
      const node = i === 0 ? anchor : links[i - 1]
      const bottom = i === 0 ? point : lines[i - 1]?.to
      circle.visible = !!node
      if (!node) {
        column(point, point, color, 0, 0)
        return
      }
      const top = { ...node, y: node.y + 0.8 }
      column(top, bottom, color, 0, 0.72)
      circle.position.copy(bottom)
      circle.position.y += 0.09
      circle.material.color.setHex(color)
      circle.scale.setScalar(1 + 0.08 * Math.cos(t * 12))
    })
    pulse.visible = timer.visible = mage === 'Battlemage'
    if (pulse.visible) {
      pulse.material.color.setHex(color)
      pulse.position.copy(point)
      pulse.position.y += 0.08
      const progress = (age - rules.windup) / (rules.duration - rules.windup)
      pulse.scale.setScalar(active ? 1 - (1 - progress) ** 3 : 1)
      pulse.material.opacity = active ? 1 - progress : 0.8
      timer.material.color.setHex(color)
      timer.position.copy(pulse.position)
      timer.scale.setScalar(active ? pulse.scale.x * 0.9 : 1 - age / rules.windup)
      timer.position.y += active ? 0.7 * Math.sin(progress * Math.PI) : 0.02
    }
    const start = { ...caster.position, y: caster.position.y + 1.3 }
    const end = { ...anchor, y: anchor.y + 0.8 }
    tether(start, end, color, active ? 0.45 : 0, mage === 'Stormcaller' ? 1 : 0)
    beams.forEach((draw, index) => draw(lines[index], color, mage === 'Pyromancer', active, hostile, t))
  }
}

function pushPreview(scene: THREE.Scene) {
  const arrows: THREE.ArrowHelper[] = []
  const direction = new THREE.Vector3()
  return (combat: Combat, player: Player, preview?: RunePlan) => {
    for (const arrow of arrows) arrow.visible = false
    if (preview?.mage !== 'Battlemage') return
    for (const [i, enemy] of combat.enemies.entries()) {
      if (enemy.disabled || !canRepel(preview, enemy)) continue
      if (!arrows[i]) {
        arrows[i] = new THREE.ArrowHelper(undefined, undefined, 4, kits.Battlemage.color, 1.4, 1.1)
        scene.add(arrows[i])
      }
      const arrow = arrows[i]
      direction.copy(enemy.position).sub(preview.point).setY(0)
      if (!direction.lengthSq()) direction.copy(player.position).sub(preview.point).setY(0)
      if (!direction.lengthSq()) continue
      arrow.visible = true
      arrow.position.copy(enemy.position)
      arrow.position.y += 0.45
      arrow.setDirection(direction.normalize())
    }
  }
}

function sweepEffect(scene: THREE.Scene, hostile: boolean) {
  const group = new THREE.Group()
  scene.add(group)
  const angle = Math.acos(0.64)
  const arcs = [0.09, 0.9, 0.05].map((w, index) => {
    const radius = strike.reach - index * 0.2
    const arc = new THREE.Mesh(new THREE.RingGeometry(radius - w, radius, 48, 1, Math.PI / 2 - angle, angle * 2),
      glow(hostile ? 0xff694a : index === 0 ? 0xfff6d2 : 0x7afffa))
    arc.rotation.x = Math.PI / 2
    group.add(arc)
    return arc
  })
  const aim = new THREE.Vector3()
  return (sweep?: Sweep) => {
    group.visible = !!sweep
    if (!sweep) return
    const t = sweep.age / strike.duration
    group.position.copy(sweep.point)
    group.lookAt(aim.copy(sweep.point).add(sweep.direction))
    group.scale.setScalar(1 - 0.7 * (1 - t) ** 4)
    arcs.forEach((arc, i) => {
      arc.rotation.z = (t - 0.5) * 0.45
      arc.material.opacity = (1 - t) * (i === 1 ? 0.32 : 1)
    })
  }
}

function stormEffect(scene: THREE.Scene, hostile: boolean) {
  const group = new THREE.Group()
  scene.add(group)
  const bolts = [filament(group, 20), filament(group, 25), filament(group, 32)]
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.21, 1, 8), glow(0xecfdff))
  group.add(shaft)
  return (mark?: Mark) => {
    group.visible = !!mark && mark.age >= mark.eruptsAt
    if (!mark || !group.visible) return
    const t = (mark.age - mark.eruptsAt) * step / 0.4
    const base = mark.target.point
    const sky = { ...base, y: base.y + 14 }
    shaft.position.copy(base)
    shaft.position.y += 7
    shaft.scale.set(1 - t, 14, 1 - t)
    shaft.material.opacity = (1 - t) ** 2
    bolts.forEach((draw, i) => draw(sky, base, hostile ? 0xff9180 : 0x9ae9ff, i + 1, 1 - t))
  }
}

function movementEffect(scene: THREE.Scene, hostile: boolean) {
  const group = new THREE.Group()
  scene.add(group)
  const wire = filament(group, 16)
  const blast = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), glow(hostile ? 0xff4a14 : 0xff9f22))
  const rim = hoop(scene, 2.4, 0.16)
  rim.material.color.setHex(hostile ? 0xff4324 : 0xffce68)
  scene.add(blast)
  return (actor: Player) => {
    const draft = actor.backdraft
    rim.visible = blast.visible = !!draft && draft.age * step < 0.38
    if (draft && rim.visible) {
      const progress = draft.age * step / 0.38
      blast.position.copy(draft.origin)
      rim.position.copy(draft.origin)
      rim.position.y += 0.1
      rim.scale.setScalar(1 - (1 - progress) ** 3)
      blast.scale.set(rim.scale.x * 2, 0.6 + progress, rim.scale.x * 2)
      blast.material.opacity = 0.58 * (1 - progress) ** 2
      rim.material.opacity = 1 - progress
    }
    group.visible = !!actor.orbit
    if (!actor.orbit) return
    const anchor = actor.orbit.anchor
    wire({ ...actor.position, y: actor.position.y + 1 }, { ...anchor, y: anchor.y + 0.8 }, hostile ? 0xff8784 : 0xc3eeff, 0.1, 0.85)
  }
}

export function runeEffects(scene: THREE.Scene) {
  const own = runeEffect(scene, false)
  const rival = runeEffect(scene, true)
  const pushes = pushPreview(scene)
  const sweep = sweepEffect(scene, false)
  const counter = sweepEffect(scene, true)
  const move = movementEffect(scene, false)
  const rivalMove = movementEffect(scene, true)
  const thunder = stormEffect(scene, false)
  const rivalThunder = stormEffect(scene, true)
  return (combat: Combat, player: Player, preview?: RunePlan) => {
    own(player, combat.rune, preview)
    rival(combat.opponent, combat.rivalRune)
    pushes(combat, player, preview)
    sweep(combat.sweep)
    counter(combat.rivalSweep)
    move(player)
    rivalMove(combat.opponent)
    thunder(combat.mark)
    rivalThunder(combat.duelist ? combat.hazard : undefined)
  }
}
