import { expect, it } from 'vitest'
import { gauntlet, hunt, practice, type Vector } from './arena'
import { aimDetonation, createCombat, dummy, queuePrimary, queueSlam, rupture, slam, updateCombat, type Projectile } from './combat'
import { createMark, targetRupture } from './spells'
import { createPlayer, simulate, step } from './movement'
import { counterTicks, windupTicks } from './opponents'

const idle = { x: 0, y: 0, z: 0 }
const spawn = { x: 5, y: 0, z: 9 }

function shot(kind: Projectile['kind'], z: number, speed: number, x = 5, y = 1): Projectile {
  return { kind, age: 0, position: { x, y, z }, velocity: { x: 0, y: 0, z: speed } }
}

function fight(position: Vector = spawn, arena = practice) {
  const combat = createCombat('Attacking', arena, 'Stormcaller')
  const player = createPlayer(position, arena)
  function advance(ticks = 1) {
    for (let i = 0; i < ticks; i++) {
      simulate(player, idle)
      updateCombat(combat, player)
    }
  }
  return { combat, player, advance }
}

function groundMark(point: Vector) {
  const target = targetRupture({ ...point, y: point.y + 1 }, { ...idle, y: -1 })!
  return createMark(target)
}

function floorShot(point: Vector, kind: Projectile['kind'] = 'bolt'): Projectile {
  return { kind, age: 0, position: { ...point, y: point.y + 0.1 }, velocity: { ...idle, y: -28 } }
}

it('arms at half a second and consumes a Bolt on the exposed floor for a single delayed launch', () => {
  const { combat, advance } = fight()
  const mark = groundMark(dummy)
  combat.mark = mark
  const edge = { ...dummy, x: dummy.x - 2 }
  advance(rupture.arm - 2)
  combat.bolts.push(floorShot(edge))
  advance()
  expect(mark.triggeredBy).toBeUndefined()
  combat.bolts.push(floorShot(edge))
  advance()
  expect(mark.age * step).toBe(0.5)
  expect(mark.triggeredBy).toBe('player')
  expect((mark.eruptsAt - mark.age) * step).toBe(0.25)
  expect(combat.bolts).toHaveLength(0)
  combat.bolts.push(floorShot(edge))
  advance(rupture.fuse - 1)
  expect(combat.hits).toBe(0)
  advance()
  expect(combat.opponent.velocity.y).toBeGreaterThan(0)
  expect(combat.hits).toBe(1)
  advance(rupture.delay)
  expect(combat.mark).toBeUndefined()
  expect(combat.opponent.health).toBe(100 - rupture.damage)
})

it('lets the player turn an enemy mark against its caster', () => {
  const { combat, advance } = fight()
  const mark = groundMark(dummy)
  combat.hazard = mark
  advance(rupture.arm)
  combat.bolts.push(floorShot({ ...dummy, z: dummy.z + 1 }))
  advance(rupture.fuse + 1)
  expect(mark.triggeredBy).toBe('player')
  expect(combat.opponent.health).toBe(100 - rupture.damage)
  expect(combat.hits).toBe(1)
})

it('distinguishes exposed floor from a direct hit, a flyover and a near miss', () => {
  const { combat, advance } = fight()
  const mark = groundMark(dummy)
  combat.mark = mark
  advance(rupture.arm)
  const eye = { ...dummy, y: 4 }
  const down = { ...idle, y: -1 }
  const aim = { eye, direction: down, yaw: 0 }
  expect(aimDetonation(combat, spawn, aim)).toBeUndefined()
  aim.eye = { ...eye, x: eye.x - 1 }
  expect(aimDetonation(combat, spawn, aim)).toBe(mark)
  combat.bolts.push(floorShot(dummy), shot('bolt', dummy.z, -28, dummy.x - 2), floorShot({ ...dummy, x: dummy.x - 3.1 }))
  advance(2)
  expect(combat.hits).toBe(1)
  expect(mark.triggeredBy).toBeUndefined()
  advance(rupture.delay - mark.age - rupture.fuse - 5)
  expect(aimDetonation(combat, spawn, aim)).toBeUndefined()
})

it('stops a Bolt at a higher platform without igniting a mark underneath', () => {
  const { combat, advance } = fight()
  const mark = groundMark({ x: -7, y: 0, z: 8 })
  combat.mark = mark
  advance(rupture.arm)
  combat.bolts.push(floorShot({ x: -7, y: 2, z: 7 }))
  advance()
  expect(combat.impact?.y).toBe(2)
  expect(mark.triggeredBy).toBeUndefined()
})

it('lets a Slam or a clash stop a detonation before the Bolt reaches the circle', () => {
  for (const block of [true, false]) {
    const { combat, advance } = fight()
    const mark = groundMark(spawn)
    combat.mark = mark
    advance(rupture.arm)
    const incoming = floorShot({ ...spawn, z: 7 }, 'enemy')
    incoming.velocity.z = 28
    combat.bolts.push(incoming)
    if (block) queueSlam(combat)
    else combat.bolts.push(shot('bolt', 7.25, -28, spawn.x, 0.1))
    advance()
    expect(combat.clash?.kind).toBe(block ? 'Blocked' : 'Clash')
    expect(mark.triggeredBy).toBeUndefined()
  }
})

it('never delays an imminent eruption or lets Fireball set it off', () => {
  const { combat, advance } = fight()
  const mark = groundMark(spawn)
  combat.mark = mark
  const near = { ...spawn, z: 7 }
  advance(rupture.arm)
  combat.bolts.push(floorShot(near, 'fireball'))
  advance()
  expect(mark.triggeredBy).toBeUndefined()
  advance(rupture.delay - mark.age - 2)
  combat.bolts.push(floorShot(near))
  advance(2)
  expect(mark.eruptsAt).toBe(rupture.delay)
  expect(mark.triggeredBy).toBeUndefined()
})

it.each([
  ['bolt', 'enemy'],
  ['fireball', 'hostileFire'],
] as const)('cancels a %s and a %s crossing between ticks, without splash or damage', (a, b) => {
  const { combat, advance } = fight()
  combat.bolts.push(shot(a, 8, -150), shot(b, 7, 150))
  advance()
  expect(combat.bolts).toHaveLength(0)
  expect(combat.playerHealth).toBe(100)
  expect(combat.hits).toBe(0)
  expect(combat.explosion).toBeUndefined()
  expect(combat.clash?.kind).toBe('Clash')
})

it.each([
  ['fireball', 'enemy'],
  ['hostileFire', 'bolt'],
] as const)('lets the stronger %s travel through a %s unchanged', (strong, weak) => {
  const { combat, advance } = fight()
  const ball = shot(strong, 5, 17)
  combat.bolts.push(shot(weak, 5.7, -28), ball)
  advance()
  expect(combat.bolts).toEqual([ball])
  expect(ball.position.z).toBeCloseTo(5 + 17 * step)
  expect(ball.velocity.z).toBe(17)
  expect(combat.explosion).toBeUndefined()
  expect(combat.clash?.kind).toBe(strong === 'hostileFire' ? 'Fireball incoming' : 'Clash')
})

it('allows a surviving Fireball to hit the player later in the same step', () => {
  const { combat, advance } = fight()
  combat.bolts.push(shot('hostileFire', 7.6, 150), shot('bolt', 8.4, -28))
  advance()
  expect(combat.playerHealth).toBe(75)
  expect(combat.bolts).toHaveLength(0)
  expect(combat.explosion).toBeDefined()
})

it('resolves the nearest clash first even when projectiles were added in reverse order', () => {
  const { combat, advance } = fight()
  const far = shot('enemy', 4, 17)
  combat.bolts.push(far, shot('enemy', 5, 17), shot('bolt', 6, -250))
  advance()
  expect(combat.bolts).toEqual([far])
})

it('ignores near misses and shots on the same side', () => {
  const { combat, advance } = fight()
  combat.bolts.push(shot('enemy', 5, 30), shot('hostileFire', 5.1, 15), shot('bolt', 5.25, -28, 5.8))
  advance()
  expect(combat.bolts).toHaveLength(3)
  expect(combat.clash).toBeUndefined()
})

it('can intercept a real return shot by casting back at the dummy', () => {
  const { player, combat, advance } = fight({ x: dummy.x, y: 0, z: 10 })
  advance(combat.opponent.attackIn)
  expect(combat.bolts[0].kind).toBe('enemy')
  queuePrimary(combat)
  updateCombat(combat, player, { eye: { x: dummy.x, y: 1.15, z: 15 }, direction: { ...idle, z: -1 }, yaw: 0 })
  advance(50)
  expect(combat.clash?.kind).toBe('Clash')
  expect(combat.bolts).toHaveLength(0)
  expect(combat.playerHealth).toBe(100)
  expect(combat.opponent.health).toBe(100)
})

it('stops at a pillar before a possible clash beyond it', () => {
  const { combat, advance } = fight()
  combat.bolts.push(shot('bolt', 6, -840, 0), shot('enemy', -1, 17, 0))
  advance()
  expect(combat.bolts.map(shot => shot.kind)).toEqual(['enemy'])
  expect(combat.impact?.z).toBe(5.5)
  expect(combat.clash).toBeUndefined()
})

it('blocks multiple incoming shots on the impact tick and leaves outgoing spells intact', () => {
  const { combat, advance } = fight()
  const own = shot('bolt', 8, -28)
  const departing = shot('enemy', 7, -17)
  combat.bolts.push(shot('enemy', 8.5, 17), shot('hostileFire', 6, 17), own, departing)
  queueSlam(combat)
  advance()
  expect(combat.bolts).toEqual([own, departing])
  expect(combat.slamCooldown).toBe(slam.cooldown)
  expect(combat.playerHealth).toBe(100)
  expect(combat.explosion).toBeUndefined()
  expect(combat.clash?.kind).toBe('Blocked')
})

it('protects the outgoing Bolt when a block and a clash coincide', () => {
  const { combat, advance } = fight()
  const own = shot('bolt', 8, -28)
  combat.bolts.push(own, shot('enemy', 7.8, 17))
  queueSlam(combat)
  advance()
  expect(combat.bolts).toEqual([own])
  expect(combat.clash?.kind).toBe('Blocked')
})

it('keeps cover between Slam and nearby projectiles', () => {
  const { combat, advance } = fight({ x: 2.95, y: 0, z: 4.5 })
  const incoming = shot('hostileFire', 6.1, -17, 1.5)
  combat.bolts.push(incoming)
  queueSlam(combat)
  advance()
  expect(combat.clash).toBeUndefined()
  expect(combat.bolts).toEqual([incoming])
  advance(5)
  expect(combat.explosion?.z).toBe(5.5)
  expect(combat.playerHealth).toBe(100)
})

it.each([[17, 100], [18, 75]])('checks the 150 ms block window at offset %i', (ticks, hp) => {
  const { combat, advance } = fight()
  queueSlam(combat)
  advance(ticks)
  combat.bolts.push(shot('hostileFire', 8.5, 17))
  advance()
  expect(combat.playerHealth).toBe(hp)
  expect(combat.slamCooldown).toBe((hp === 100 ? slam.cooldown : slam.missCooldown) - ticks)
  expect(slam.blockTicks * step).toBeCloseTo(0.15)
})

it('intercepts a descending projectile at the Slam boundary', () => {
  const { combat, advance } = fight()
  const ball = shot('hostileFire', 9, 0, 5, 4.5)
  ball.velocity.y = -17
  combat.bolts.push(ball)
  queueSlam(combat)
  advance()
  expect(combat.clash?.point.y).toBeCloseTo(4.4)
  expect(combat.explosion).toBeUndefined()
})

it('does not block before landing or spend the cooldown in flight', () => {
  const { combat, player, advance } = fight({ ...spawn, y: 2 })
  player.grounded = false
  combat.bolts.push(shot('enemy', 8.5, 17, 5, 3))
  queueSlam(combat)
  advance()
  expect(combat.playerHealth).toBe(85)
  expect(combat.slamCooldown).toBe(0)
  advance(42)
  expect(player.grounded).toBe(false)
  combat.bolts.push(shot('enemy', 8.5, 17))
  advance()
  expect(combat.playerHealth).toBe(85)
  expect(combat.shockwave?.age).toBe(0)
  expect(combat.clash?.kind).toBe('Blocked')
})

it('interrupts a winding-up dummy and allows it to cast again normally', () => {
  const { combat, advance } = fight({ ...dummy, z: dummy.z + 2.5 })
  advance(combat.opponent.attackIn - 1)
  expect(combat.opponent.lockedAim).toBeDefined()
  queueSlam(combat)
  advance()
  expect(combat.opponent.lockedAim).toBeUndefined()
  expect(combat.opponent.shotsFired).toBe(0)
  expect(combat.interrupted).toBe(true)
  expect(combat.slamCooldown).toBe(slam.cooldown)
  advance(combat.opponent.attackIn - windupTicks)
  expect(combat.opponent.lockedAim).toBeDefined()
  advance(windupTicks)
  expect(combat.opponent.shotsFired).toBe(1)
})

it('interrupts and pushes a casting Gauntlet wizard in the same Slam', () => {
  const { combat, advance } = fight({ x: -14, y: 5, z: -2.5 }, gauntlet)
  const pyro = combat.enemies[1]
  const before = { ...pyro.position }
  advance(pyro.attackIn - 5)
  queueSlam(combat)
  advance()
  expect(combat.interrupted).toBe(true)
  advance(slam.duration - 1)
  expect(pyro.position.z).toBeCloseTo(before.z - slam.push)
  expect(pyro.lockedAim).toBeUndefined()
  expect(pyro.shotsFired).toBe(0)
})

it('interrupts the runner on the last tick of its counter', () => {
  const { combat, advance } = fight({ x: 2, y: 6, z: 6 }, hunt)
  advance(counterTicks)
  expect(combat.opponent.counterIn).toBe(1)
  queueSlam(combat)
  advance()
  expect(combat.opponent.counterIn).toBe(0)
  expect(combat.opponent.health).toBe(100 - slam.damage)
  expect(combat.playerHealth).toBe(100)
  expect(combat.interrupted).toBe(true)
})

it('leaves a committed eruption dangerous during a Slam', () => {
  const { combat, advance } = fight(gauntlet.start, gauntlet)
  advance(combat.enemies[2].attackIn)
  expect(combat.hazard?.age).toBe(0)
  combat.bolts = []
  advance(rupture.delay - 1)
  const health = combat.playerHealth
  queueSlam(combat)
  advance()
  expect(combat.playerHealth).toBe(health - 20)
  expect(combat.interrupted).toBe(false)
})
