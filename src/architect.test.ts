import { expect, it } from 'vitest'
import { castManifest, manifest, planManifest, shatterTarget } from './architect'
import { courtStarts, courtyard } from './arena'
import { createCombat, queuePrimary, refillPracticeSpells, updateCombat, type Mode } from './combat'
import { createPlayer, simulate, step } from './movement'

const idle = { x: 0, y: 0, z: 0 }

function practice(mode: Mode = 'Passive') {
  const player = createPlayer(courtStarts[0], courtyard)
  const combat = createCombat(mode, courtyard, 'Architect')
  const enemy = combat.opponent
  function aim(yaw = 0, pitch = 0) {
    const cos = Math.cos(pitch)
    const direction = { x: -Math.sin(yaw) * cos, y: Math.sin(pitch), z: -Math.cos(yaw) * cos }
    return { eye: { ...player.position, y: player.position.y + 1.4 }, yaw, direction }
  }
  function advance(ticks: number, walk = idle) {
    for (let i = 0; i < ticks; i++) {
      simulate(player, walk)
      updateCombat(combat, player, aim())
    }
  }
  return { player, enemy, combat, aim, advance }
}

it('blocks enemy fire and spends the targeted wall on Shatter even with no Manifest charges', () => {
  const { player, enemy, combat, aim, advance } = practice('Attacking')
  expect(shatterTarget(player, combat.walls, aim())).toBeUndefined()
  expect(castManifest(combat, player, aim())).toBe(true)
  expect(castManifest(combat, player, aim())).toBe(false)
  expect(castManifest(combat, player, aim(Math.PI / 2))).toBe(true)
  advance(300)
  expect(combat.playerHealth).toBe(100)
  expect(combat.bolts).toHaveLength(0)
  expect(player.charges).toBe(0)
  simulate(player, idle, shatterTarget(player, combat.walls, aim(0.13)))
  advance(30)
  expect(enemy.health).toBe(100)
  advance(75)
  expect(combat.walls).toHaveLength(1)
  expect(combat.walls[0].point.x).toBeCloseTo(-12)
  expect(player.position.z).toBeCloseTo(1)
  expect(enemy.health).toBe(70)
  expect(enemy.position.z).toBeCloseTo(-5)
})

it('catches an in-flight shot, reflects from both ends and hits a dummy outside the original line', () => {
  const { player, enemy, combat, aim, advance } = practice()
  enemy.position.x = 1.88
  enemy.position.z = 5
  queuePrimary(combat)
  advance(35)
  castManifest(combat, player, aim())
  advance(50)
  expect(combat.bolts).toHaveLength(2)
  expect(combat.bolts.every(shot => shot.velocity.z > 0)).toBe(true)
  expect(combat.bolts[0].position.x).toBeLessThan(-1.5)
  expect(combat.bolts[1].position.x).toBeGreaterThan(1.5)
  advance(50)
  expect(enemy.health).toBe(82)
  expect(combat.recentHits[0].spell).toBe('Refraction')
})

it('supports a wall on a ledge, dashes up to it and lets the Architect build during the flight', () => {
  const { player, combat, aim, advance } = practice()
  const ledge = aim(Math.atan2(11, 9), (Math.hypot(11, 9) - 12) * Math.PI / 120)
  const preview = planManifest(combat, player, ledge)
  expect(preview.wall.point.y).toBe(3)
  expect(castManifest(combat, player, ledge)).toBe(true)
  expect(combat.walls[0].point).toEqual(preview.wall.point)
  simulate(player, idle, shatterTarget(player, combat.walls, ledge))
  advance(20)
  expect(player.grounded).toBe(false)
  expect(castManifest(combat, player, aim(-Math.PI / 2))).toBe(true)
  advance(90)
  expect(player.position).toEqual(preview.wall.point)
  expect(player.grounded).toBe(true)
  expect(combat.walls[0].point.y).toBe(0)
})

it('stops movement on the angled wall face and restores the route on expiry', () => {
  const { player, combat, aim, advance } = practice()
  const angle = Math.PI / 4
  const forward = aim(angle).direction
  castManifest(combat, player, aim(angle, -Math.PI / 10))
  advance(160, forward)
  expect(Math.hypot(player.position.x, 13 - player.position.z)).toBeCloseTo(6 - manifest.thickness / 2 - 0.32)
  refillPracticeSpells(combat, player)
  expect(player.charges).toBe(2)
  advance(manifest.duration - 160)
  expect(combat.walls).toHaveLength(0)
  advance(0.5 / step, forward)
  expect(Math.hypot(player.position.x, 13 - player.position.z)).toBeGreaterThan(8)
})
