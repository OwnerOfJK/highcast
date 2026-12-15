import { expect, it } from 'vitest'
import { type Vector } from './arena'
import {
  bolt, createCombat, dummy, fireball, maxHealth, queuePrimary, queueFireball, queueRupture,
  queueSlam, rupture, slam, targetRupture, updateCombat, type Mode,
} from './combat'
import { createPlayer, simulate, step } from './movement'

const idle = { x: 0, y: 0, z: 0 }
const down = { x: 0, y: -1, z: 0 }
const forward = { x: 0, y: 0, z: -1 }

function practice(start = { x: dummy.x, y: 0, z: 2 }, mode: Mode = 'Passive') {
  const combat = createCombat(mode, undefined, 'Stormcaller')
  const player = createPlayer(start)
  const aim = { eye: { x: start.x, y: 1.3, z: start.z + 4 }, direction: forward, yaw: 0 }
  function advance(ticks: number) {
    for (let i = 0; i < ticks; i++) {
      simulate(player, idle)
      updateCombat(combat, player, aim)
    }
  }
  function mark(point: Vector) {
    queueRupture(combat, targetRupture({ ...point, y: point.y + 1 }, down))
    advance(1)
  }
  return { combat, player, aim, advance, mark }
}

it('marks a visible floor or platform and rejects walls, side faces and sky', () => {
  const { combat, advance } = practice()
  const eye = { x: 0, y: 2, z: 12 }
  expect(targetRupture(eye, down)?.point).toEqual({ x: 0, y: 0, z: 12 })
  expect(targetRupture({ x: 0, y: 7, z: 3 }, down)?.point.y).toBe(4)
  expect(targetRupture(eye, { x: 0, y: -0.1, z: -1 })).toBeUndefined()
  expect(targetRupture(eye, { x: 1, y: -0.01, z: 0 })).toBeUndefined()
  queueRupture(combat, targetRupture(eye, { ...down, y: 1 }))
  advance(1)
  expect(combat.ruptureCooldown).toBe(0)
  expect(combat.mark).toBeUndefined()
})

it('places Rupture below a visible torso, while preserving precise shots past the legs', () => {
  const enemy = { x: 5, y: 0, z: -6 }
  const eye = { x: 5, y: 2, z: 12 }
  const chest = { x: 0, y: -0.05, z: -1 }
  const pastFeet = { x: 0, y: -2 / 23, z: -1 }
  expect(targetRupture(eye, chest, undefined, [enemy])).toMatchObject({ point: enemy, snapped: true })
  const ground = targetRupture(eye, pastFeet, undefined, [enemy])
  expect(ground?.point.z).toBeCloseTo(-11)
  expect(ground?.snapped).toBeFalsy()
  const hidden = { ...enemy, x: 0 }
  expect(targetRupture({ ...eye, x: 0 }, chest, undefined, [hidden])).toBeUndefined()
})

it('projects elevated and airborne targets onto their supporting surface', () => {
  const eye = { x: -7, y: 2, z: 12 }
  const target = { x: -7, y: 2, z: 5 }
  for (const height of [0, 3]) {
    const direction = { x: 0, y: (height + 1) / 7, z: -1 }
    expect(targetRupture(eye, direction, undefined, [{ ...target, y: target.y + height }])?.point).toEqual(target)
  }
})

it('can cast through a real knock-up and arm a single Slam on the way down', () => {
  const { player, combat, advance, mark } = practice()
  mark(player.position)
  advance(rupture.delay)
  expect(player.velocity.y).toBeGreaterThan(0)
  queuePrimary(combat)
  advance(1)
  expect(combat.bolts).toHaveLength(1)
  advance(62)
  expect(player.velocity.y).toBeLessThan(0)
  expect(queueSlam(combat)).toBe(true)
  advance(30)
  expect(combat.shockwave).toBeUndefined()
  expect(combat.slamCooldown).toBe(0)
  expect(queueSlam(combat)).toBe(false)
  advance(25)
  expect(combat.shockwave?.point.y).toBe(0)
  expect(combat.slamCooldown).toBeGreaterThan(0)
})

it('places Rupture in free fall and keeps its position fixed', () => {
  const { player, combat, mark } = practice()
  player.grounded = false
  player.position.y = 5
  player.velocity.y = -4
  mark(dummy)
  expect(combat.mark?.target.point).toEqual(dummy)
  expect(player.velocity.y).toBeLessThan(-4)
})

it('buffers one Rupture in the final 100 ms and uses aim at release', () => {
  const { combat, aim, advance } = practice()
  const original = targetRupture({ x: 5, y: 1, z: 12 }, down)
  combat.ruptureCooldown = Math.round(0.1 / step) + 1
  expect(queueRupture(combat, original)).toBe(false)
  advance(1)
  expect(queueRupture(combat, original)).toBe(true)
  expect(queueRupture(combat, original)).toBe(false)
  advance(combat.ruptureCooldown - 1)
  expect(combat.mark).toBeUndefined()
  aim.direction = down
  advance(1)
  expect(combat.mark?.target.point).toEqual({ x: aim.eye.x, y: 0, z: aim.eye.z })
  expect(combat.ruptureCooldown).toBe(rupture.cooldown)
})

it('does not spend a cooldown if a buffered Rupture loses its target', () => {
  const { combat, aim, advance } = practice()
  combat.ruptureCooldown = 1
  expect(queueRupture(combat, targetRupture(aim.eye, down))).toBe(true)
  aim.direction = { ...down, y: 1 }
  advance(1)
  expect(combat.pendingRupture).toBeUndefined()
  expect(combat.mark).toBeUndefined()
  expect(combat.ruptureCooldown).toBe(0)
})

it('erupts once after two seconds and allows a bolt follow-up on the airborne dummy', () => {
  const { combat, aim, advance, mark } = practice()
  mark(dummy)
  advance(rupture.delay - 1)
  expect(combat.opponent.health).toBe(maxHealth)
  expect(rupture.delay * step).toBe(2)
  advance(1)
  expect(combat.opponent.health).toBe(maxHealth - rupture.damage)
  expect(combat.opponent.grounded).toBe(false)
  advance(24)
  aim.eye.y = combat.opponent.position.y + 2
  queuePrimary(combat)
  advance(39)
  expect(combat.opponent.position.y).toBeCloseTo(3.5, 1)
  expect(combat.hits).toBe(2)
  expect(combat.opponent.health).toBe(maxHealth - rupture.damage - bolt.damage)
  advance(85)
  expect(combat.opponent.grounded).toBe(true)
  expect(combat.opponent.position).toEqual(dummy)
})

it('holds the mark in world space while both wizards can escape it', () => {
  const { combat, player, advance, mark } = practice({ ...dummy, z: dummy.z + 2 })
  mark(dummy)
  player.position.z += 2
  combat.opponent.position.x += 3.1
  mark(combat.opponent.position)
  expect(combat.mark?.target.point).toEqual(dummy)
  advance(rupture.delay)
  expect(combat.playerHealth).toBe(maxHealth)
  expect(combat.opponent.health).toBe(maxHealth)
})

it('can be placed mid-burst and catches the caster if they stay in the circle', () => {
  const { combat, player, advance, mark } = practice()
  const end = { ...dummy, z: dummy.z + 2.5 }
  simulate(player, idle, [end])
  mark(dummy)
  expect(player.path).toEqual([end])
  advance(rupture.delay)
  expect(combat.playerHealth).toBe(maxHealth - rupture.damage)
  expect(player.velocity.y).toBeGreaterThan(0)
  expect(combat.hits).toBe(1)
})

it('does not erupt through an elevated platform', () => {
  const { combat, advance, mark } = practice()
  combat.opponent.position = { x: -7, y: 2, z: 7.3 }
  mark({ x: -7, y: 0, z: 8 })
  advance(rupture.delay)
  expect(combat.hits).toBe(0)
})

it('aims Fireball at release and deals one direct hit after travel time', () => {
  const { combat, aim, advance } = practice()
  aim.direction = { x: 1, y: 0, z: 0 }
  queueFireball(combat)
  advance(fireball.windup)
  expect(fireball.windup * step).toBeCloseTo(0.3)
  expect(combat.bolts).toHaveLength(0)
  aim.direction = forward
  advance(1)
  const shot = combat.bolts[0]
  expect(shot.kind).toBe('fireball')
  expect(Math.hypot(shot.velocity.x, shot.velocity.y, shot.velocity.z)).toBeCloseTo(16)
  expect(combat.opponent.health).toBe(maxHealth)
  queueFireball(combat)
  advance(75)
  expect(combat.bolts).toHaveLength(0)
  expect(combat.opponent.health).toBe(maxHealth - fireball.damage)
  expect(combat.hits).toBe(1)
})

it('lets a moving opponent dodge a committed Fireball', () => {
  const { combat, advance } = practice()
  queueFireball(combat)
  advance(fireball.windup + 1)
  combat.opponent.position.x -= 4
  advance(180)
  expect(combat.explosion?.z).toBe(-20)
  expect(combat.hits).toBe(0)
})

it('splashes nearby targets on a miss, respecting distance and cover', () => {
  for (const [x, damage] of [[4.5, fireball.splash], [5.6, 0]]) {
    const { combat, advance } = practice()
    combat.opponent.position = { x, y: 0, z: -6 }
    combat.bolts.push({ kind: 'fireball', position: { x: 3, y: 0.1, z: -6 }, velocity: { x: 0, y: -16, z: 0 }, age: 0 })
    advance(1)
    expect(combat.opponent.health).toBe(maxHealth - damage)
  }
  const { combat, advance } = practice()
  combat.opponent.position = { x: 1.8, y: 0, z: 6.1 }
  combat.bolts.push({ kind: 'fireball', position: { x: 2.55, y: 1.2, z: 4.5 }, velocity: { x: -16, y: 0, z: 0 }, age: 0 })
  advance(1)
  expect(combat.explosion?.x).toBe(2.5)
  expect(combat.hits).toBe(0)
})

it('casts a bolt during the Fireball windup and releases both in flight', () => {
  const { player, combat, advance } = practice({ x: dummy.x, y: 0, z: 15 })
  const end = { ...dummy, z: dummy.z + 2.5 }
  simulate(player, idle, [end])
  queueFireball(combat)
  advance(8)
  queuePrimary(combat)
  advance(fireball.windup + 1 - 8)
  expect(combat.bolts.map(shot => shot.kind)).toEqual(['bolt', 'fireball'])
  expect(combat.bolts[1].position.z).toBeCloseTo(player.position.z - 0.18)
  expect(player.path).toEqual([end])
  advance(110)
  expect(player.position).toEqual(end)
  expect(combat.hits).toBe(2)
})

it('arms Slam in flight, then knocks the dummy five metres into a pending Rupture', () => {
  const { player, combat, advance, mark } = practice({ x: dummy.x, y: 0, z: 15 })
  const end = { ...dummy, z: dummy.z + 2.5 }
  mark({ ...dummy, z: dummy.z - 5 })
  simulate(player, idle, [end])
  queueSlam(combat)
  for (let i = 0; i < rupture.delay && player.path.length; i++) {
    expect(combat.slamCooldown).toBe(0)
    expect(combat.hits).toBe(0)
    advance(1)
  }
  expect(player.position).toEqual(end)
  expect(combat.shockwave?.age).toBe(0)
  expect(combat.shockwave?.point).toEqual(end)
  expect(combat.slamCooldown).toBe(slam.cooldown)
  expect(combat.hits).toBe(1)
  queueSlam(combat)
  advance(slam.duration)
  expect(combat.opponent.position.z).toBeCloseTo(dummy.z - 5)
  expect(combat.opponent.position.x).toBeCloseTo(dummy.x)
  advance(rupture.delay - combat.mark!.age)
  expect(combat.opponent.velocity.y).toBeGreaterThan(0)
  expect(combat.hits).toBe(2)
  expect(combat.opponent.health).toBe(maxHealth - slam.damage - rupture.damage)
})

it('uses the final landing after a redirect and pushes away from the caster', () => {
  const { player, combat, advance } = practice()
  simulate(player, idle, [{ x: 5.2, y: 0, z: -13 }])
  queueSlam(combat)
  advance(10)
  const end = { ...dummy, x: dummy.x - 2.5 }
  simulate(player, idle, [end])
  advance(90)
  expect(combat.opponent.position.x).toBeCloseTo(dummy.x + 5)
  expect(combat.opponent.position.z).toBeCloseTo(dummy.z)
  expect(combat.hits).toBe(1)
})

it('lets cover and distance block Slam', () => {
  const { combat, advance } = practice({ x: 2.95, y: 0, z: 4.5 })
  combat.opponent.position = { x: 1.5, y: 0, z: 6.1 }
  queueSlam(combat)
  advance(slam.cooldown)
  expect(queueSlam(combat)).toBe(false)
  expect(combat.slamCooldown).toBe(1 + Math.round(1.5 / step))
  advance(slam.missCooldown - slam.cooldown)
  expect(combat.hits).toBe(0)
  combat.opponent.position = { x: 2.95, y: 0, z: 8.1 }
  expect(queueSlam(combat)).toBe(true)
  advance(1)
  expect(combat.hits).toBe(0)
  expect(combat.slamCooldown).toBe(slam.missCooldown)
})

it('stops knockback at a pillar', () => {
  const { combat, advance } = practice({ x: 5.5, y: 0, z: 2 })
  combat.opponent.position = { x: 4, y: 0, z: 2 }
  queueSlam(combat)
  advance(slam.duration + 1)
  expect(combat.opponent.position.x).toBeCloseTo(2.5 + 0.575)
  expect(combat.opponent.velocity).toEqual(idle)
})

it('knocks the mobile dummy off a ledge and allows it to resume its patrol', () => {
  const { combat, advance } = practice({ x: 0, y: 4, z: 4.5 }, 'Mobile')
  combat.opponent.position = { x: 0, y: 4, z: 2 }
  queueSlam(combat)
  advance(120)
  expect(combat.opponent.position.y).toBe(0)
  expect(combat.opponent.position.z).toBeCloseTo(-3)
  expect(combat.opponent.grounded).toBe(true)
  advance(490)
  expect(combat.opponent.position.y).toBe(4)
  expect(combat.opponent.grounded).toBe(true)
})
