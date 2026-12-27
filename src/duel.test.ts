import { expect, it } from 'vitest'
import { castManifest, planManifest, shatterTarget } from './architect'
import { duel, perch } from './arena'
import { canCounterShatter, createCombat, queuePrimary, queueSlam, refillPracticeSpells, reverse, updateCombat } from './combat'
import { markTicks, settings, simulate, step } from './movement'
import { divePoint, findFocus, propulsionTarget } from './propulsion'
import { chest, kits, launchScatter, refraction, scatter, scatterTarget, slam, type Wizard } from './spells'

const idle = { x: 0, y: 0, z: 0 }
const matchups: [Wizard, Wizard][] = [
  ['Battlemage', 'Battlemage'], ['Battlemage', 'Architect'],
  ['Architect', 'Battlemage'], ['Architect', 'Architect'],
]

it.each(matchups)('plays %s against the complete %s kit with cooldowns enforced', (mage, rival) => {
  const start = mage === rival ? perch(duel.platforms[2]) : duel.start
  const combat = createCombat('Attacking', duel, mage, rival, start)
  const { player, opponent } = combat
  const aim = { eye: chest(player.position), direction: { ...idle, z: -1 }, yaw: 0 }
  queuePrimary(player)
  updateCombat(combat, aim)
  refillPracticeSpells(combat)
  expect(player.cooldown * step).toBe(kits[mage].attack.cooldown)
  expect(queuePrimary(player)).toBe(false)
  const seen = new Set<string>()
  for (let i = 0; i < 45 / step && !combat.result; i++) {
    simulate(player, idle)
    updateCombat(combat)
    if (!opponent.primaryAge) seen.add(kits[rival].primary)
    if (opponent.shockwave) seen.add('Ground Slam')
    if (rival === 'Battlemage' && opponent.path.length) seen.add('Propulsion')
    if (combat.walls.some(wall => wall.hostile)) seen.add('Manifest')
    if (opponent.shattered) seen.add('Shatter')
  }
  expect(seen).toEqual(new Set([kits[rival].primary, kits[rival].signature, kits[rival].mobility]))
  expect(combat.result).toBe('Defeated')
})

it('lets a short rush connect and reverses an immediate Slam after a longer approach', () => {
  for (const rival of ['Architect', 'Battlemage'] as const) {
    for (const distance of [10, 24]) {
      const combat = createCombat('Attacking', duel, 'Battlemage', rival)
      const { player, opponent } = combat
      player.mark = markTicks
      player.position.z = opponent.position.z + distance
      const input = { forward: 1, side: 0, yaw: 0 }
      const lock = propulsionTarget(player, 'opponent', opponent.position, input)
      simulate(player, idle, lock)
      updateCombat(combat)
      for (let i = 0; player.path.length && i < 2 / step; i++) {
        simulate(player, idle)
        updateCombat(combat)
      }
      expect(player.grounded).toBe(true)
      expect(player.charges).toBe(1)
      expect(opponent.reversal > 0).toBe(distance === 24)
      const healthBeforeSlam = player.health
      queueSlam(player)
      updateCombat(combat)
      expect(opponent.health).toBe(distance === 10 ? 100 - slam.damage : 100)
      expect(healthBeforeSlam - player.health).toBe(distance === 10 ? 0 : 10)
    }
  }
})

it('commits to a warned rush and spends Slam on landing even if the player reverses it', () => {
  const combat = createCombat('Attacking', duel, 'Battlemage', 'Battlemage')
  const { player, opponent, bot } = combat
  let warned = false
  for (let i = 0; i < 4 / step && !opponent.shockwave; i++) {
    if (bot.slamOnArrival && bot.cue?.spell === 'Propulsion') {
      expect(opponent.mark).toBeGreaterThan(0)
      warned = true
    }
    const close = Math.hypot(player.position.x - opponent.position.x, player.position.z - opponent.position.z) < 5
    if (opponent.approach && close && !player.reversal) reverse(player)
    simulate(player, idle)
    updateCombat(combat)
  }
  expect(warned).toBe(true)
  expect(opponent.grounded).toBe(true)
  expect(opponent.charges).toBe(1)
  expect(opponent.slamCooldown).toBe(slam.cooldown)
  expect(player.reversed).toBe(true)
  expect(opponent.health).toBe(90)
  expect(opponent.pushRemaining).toBeGreaterThan(0)
  expect(player.health).toBe(100 - scatter.damage)
  expect(player.mark).toBe(markTicks)
  expect(opponent.mark).toBe(0)
})

it('counters Shatter through its own wall during the Slam guard, including the impact frame', () => {
  const travel = Math.ceil(10 / (settings.burst * step))
  for (const early of [slam.blockTicks - 1, 0]) {
    const combat = createCombat('Attacking', duel, 'Battlemage', 'Architect', idle)
    const { player, opponent, bot } = combat
    castManifest(combat, opponent, { yaw: Math.PI, distance: 10 })
    castManifest(combat, opponent, { yaw: Math.PI / 2, distance: 8 })
    const [target, spare] = combat.walls
    bot.cue = { spell: 'Shatter', point: target.point, remaining: 1, duration: 1 }
    let interrupted = false
    for (let tick = 1; tick <= travel; tick++) {
      if (tick === travel - early) {
        expect(canCounterShatter(combat)).toBe(true)
        queueSlam(player)
      }
      simulate(player, idle)
      updateCombat(combat)
      if (combat.interrupted) interrupted = true
    }
    expect(interrupted).toBe(true)
    expect(player.health).toBe(100)
    expect(opponent.health).toBe(100 - slam.damage)
    expect(opponent.velocity.z).toBeLessThan(0)
    expect(opponent.shatter).toBeUndefined()
    expect(opponent.shattered).toBeUndefined()
    expect(opponent.charges).toBe(0)
    expect(combat.walls).toEqual([spare])
    expect(player.solids).not.toContain(target)
  }
})

it('keeps walls independent in a mirror match, including charge limits and Shatter', () => {
  const combat = createCombat('Attacking', duel, 'Architect', 'Architect')
  const { player, opponent } = combat
  const front = { eye: chest(player.position), direction: { ...idle, z: -1 }, yaw: 0 }
  const back = { eye: chest(opponent.position), direction: { ...idle, z: 1 }, yaw: Math.PI }
  expect(castManifest(combat, player, front)).toBe(true)
  expect(shatterTarget(opponent, combat.walls, back)).toBeUndefined()
  expect(castManifest(combat, opponent, back)).toBe(false)
  combat.bot.wait = 200
  combat.bolts.push({
    kind: 'refraction', hostile: true, age: 0, position: { x: 0, y: 1, z: -0.15 },
    velocity: { ...idle, z: refraction.speed },
  })
  updateCombat(combat)
  expect(combat.bolts).toHaveLength(0)
  for (const actor of [player, opponent]) {
    const right = { eye: chest(actor.position), direction: { ...idle, x: 1 }, yaw: -Math.PI / 2 }
    expect(castManifest(combat, actor, right)).toBe(true)
  }
  expect(castManifest(combat, opponent, { ...back, direction: { ...idle, x: -1 }, yaw: Math.PI / 2 })).toBe(true)
  expect(combat.walls).toHaveLength(4)
  expect(player.charges + opponent.charges).toBe(0)
  simulate(player, idle, shatterTarget(player, combat.walls, front))
  for (let i = 0; i < 70; i++) {
    simulate(player, idle)
    updateCombat(combat)
  }
  expect(combat.walls.filter(wall => wall.hostile)).toHaveLength(2)
  expect(combat.walls).toHaveLength(3)
  player.position = { x: 0, y: 0, z: -32.6 }
  expect(planManifest(combat, player, front).valid).toBe(true)
  player.position.x = 4
  expect(planManifest(combat, player, front).valid).toBe(false)
})

it('blocks a rush and a travelling fan with a new wall without offering a landing', () => {
  const combat = createCombat('Attacking', duel, 'Battlemage', 'Architect')
  const { player, opponent } = combat
  combat.bot.wait = 500
  player.mark = markTicks
  const aim = { eye: chest(player.position), direction: { ...idle, z: -1 }, yaw: 0 }
  const back = { eye: chest(opponent.position), direction: { ...idle, z: 1 }, yaw: Math.PI }
  const input = { forward: 1, side: 0, yaw: 0 }
  queuePrimary(player)
  updateCombat(combat, aim)
  simulate(player, idle, propulsionTarget(player, 'opponent', opponent.position, input))
  expect(player.path.length).toBeGreaterThan(0)
  expect(castManifest(combat, opponent, back)).toBe(true)
  expect(findFocus(player, aim, opponent.position)).toBeUndefined()
  expect(propulsionTarget(player, combat.walls[0], opponent.position, input)).toBeUndefined()
  expect(scatterTarget(launchScatter(player, aim, opponent), opponent)).toBeUndefined()
  expect(propulsionTarget(player, 'opponent', opponent.position, input)).toBeUndefined()
  for (let i = 0; i < 200; i++) {
    simulate(player, idle)
    updateCombat(combat)
  }
  expect(player.position.z).toBeGreaterThan(0)
  expect(player.position.y).toBe(0)
  expect(combat.scatters).toHaveLength(0)
  expect(opponent.health).toBe(100)
  player.position = { x: 0, y: 5, z: 0 }
  expect(divePoint(player)).toBeUndefined()
  for (let i = 0; i < 100; i++) simulate(player, idle)
  expect(player.position.y).toBe(0)
})

it('freezes the round on victory and resets cleanly', () => {
  const combat = createCombat('Attacking', duel)
  combat.opponent.health = refraction.damage
  combat.bolts.push({
    kind: 'refraction', hostile: false, age: 0, position: chest(combat.opponent.position),
    velocity: { x: 0, y: 0, z: -refraction.speed },
  })
  updateCombat(combat)
  expect(combat.result).toBe('Victory')
  const last = structuredClone(combat)
  updateCombat(combat)
  expect(combat).toEqual(last)
  expect(createCombat('Attacking', duel).result).toBe('')
})

it('passes the same projectile back and forth and follows a changed aim on the next catch', () => {
  const combat = createCombat('Passive')
  const { player, opponent } = combat
  player.position.z = 5
  combat.bolts.push({
    position: chest(opponent.position), velocity: { ...idle, z: 18 },
    age: 0, hostile: true, kind: 'refraction',
  })
  for (const [i, actor] of [player, opponent, player].entries()) {
    const direction = i === 2 ? { ...idle, x: 1 } : { ...idle, z: -1 }
    for (let t = 0; t < 40; t++) {
      if (!actor.reversal && Math.abs(actor.position.z - combat.bolts[0].position.z) < 1.5) {
        expect(reverse(actor)).toBe(true)
      }
      updateCombat(combat, { eye: chest(player.position), direction, yaw: 0 })
      if (actor.reversed) break
    }
    expect(actor.reversed).toBe(true)
    expect(actor.health).toBe(100)
    expect(actor.exposed + actor.reversal).toBe(0)
    expect(combat.bolts).toHaveLength(1)
    expect(combat.bolts[0].hostile).toBe(actor.hostile)
  }
  const { x, y, z } = combat.bolts[0].velocity
  expect(x).toBeGreaterThan(17.9)
  expect(Math.hypot(x, y, z)).toBeCloseTo(refraction.speed)
})

it('returns one crescent without refreshing the block and earns a mark only on damage', () => {
  const combat = createCombat('Passive', undefined, 'Battlemage')
  const { player, opponent } = combat
  player.position.z = 5
  const aim = { eye: chest(opponent.position), direction: { ...idle, z: 1 }, yaw: Math.PI }
  const cast = launchScatter(opponent, aim, player, true)
  cast.distance = 4.5
  cast.blocked = true
  combat.scatters.push(cast)
  reverse(player)
  updateCombat(combat)
  expect(cast.hostile).toBe(false)
  expect(cast.crescents).toHaveLength(1)
  expect(cast.crescents[0].direction.z).toBeCloseTo(-1)
  expect(cast.blocked).toBe(true)
  expect(player.cooldown).toBe(0)
  expect(player.health).toBe(100)
  expect(player.mark).toBe(0)
  expect(reverse(player)).toBe(true)
  for (let i = 0; i < 75; i++) updateCombat(combat)
  expect(opponent.health).toBe(88)
  expect(player.mark).toBeGreaterThan(0)
})

it('spends the Shatter wall on reversal and lets the Battlemage pursue immediately into Slam', () => {
  const combat = createCombat('Attacking', duel, 'Battlemage', 'Architect', idle)
  const { player, opponent, bot } = combat
  castManifest(combat, opponent, { yaw: Math.PI, distance: 10 })
  bot.cue = { spell: 'Shatter', point: combat.walls[0].point, remaining: 1, duration: 1 }
  for (let i = 0; i < 49; i++) updateCombat(combat)
  reverse(player)
  updateCombat(combat)
  expect(player.reversed).toBe(true)
  expect(opponent.health).toBe(90)
  expect(player.health).toBe(100)
  expect(player.pushRemaining).toBe(0)
  expect(opponent.velocity.z).toBeLessThan(0)
  expect(combat.walls).toHaveLength(0)
  const pursuit = propulsionTarget(player, 'opponent', opponent.position, { forward: 1, side: 0, yaw: 0 })
  expect(pursuit?.kind).toBe('opponent')
  simulate(player, idle, pursuit)
  updateCombat(combat)
  for (let i = 0; i < slam.duration; i++) {
    simulate(player, idle)
    updateCombat(combat)
  }
  expect(player.position.z - opponent.position.z).toBeCloseTo(2.5, 0)
  queueSlam(player)
  updateCombat(combat)
  expect(opponent.health).toBe(90 - slam.damage)
})

it('allows movement throughout a missed guard and reopens casting after 500 ms', () => {
  const combat = createCombat('Passive', undefined, 'Battlemage')
  const { player } = combat
  reverse(player)
  for (let i = 0; i < 78; i++) {
    expect(reverse(player)).toBe(false)
    expect(queuePrimary(player)).toBe(false)
    expect(queueSlam(player)).toBe(false)
    simulate(player, { ...idle, x: 1 })
    updateCombat(combat)
    if (i === 17) expect(player.exposed).toBe(60)
  }
  expect(player.position.x).toBeGreaterThan(4)
  expect(queuePrimary(player)).toBe(true)
})
