# 3D Wizard Duel

The long-term goal is an online duel between two wizards in a compact, vertical arena. Players win openings by anticipating where their opponent will move, dodging attacks and choosing where to land.

The first prototype is a **solo browser playground**. One player controls a balanced wizard against a stationary training dummy that fires back. The first question is whether moving through the room feels good. The second is whether fighting gives you interesting reasons to move.

## What a fight should feel like

Roll past an incoming bolt, aim above a pillar and burst onto it. Turn the camera in flight to line up your next shot. Once you land, mark the floor below with Arcane Rupture. If the eruption catches your opponent, aim a bolt at them as they rise. If they escape, decide whether to spend your last burst chasing them.

## Controls

Use an over-the-shoulder third-person camera. The mouse controls the camera and aim freely, including above and below the wizard.

| Input | Action |
| --- | --- |
| WASD | Move on the ground |
| Mouse | Look and aim |
| Space | Burst immediately in the aimed direction |
| Shift + movement direction | Roll on the ground |
| Left click | Fire Arcane Bolt |
| Q | Cast Fireball |
| Hold E, then release | Preview and place Arcane Rupture |

## Movement

**Propulsion** launches the wizard quickly along the direction of aim. Empty space is a valid target. Aim upward to reach a platform, across the room to close distance or downward to land quickly. Each Space press triggers one burst when a charge is available. There is no separate jump or hold delay.

The wizard has **two charges** that recover over time. Show both charges and their recharge progress. Gravity bends the path after launch. Looking around leaves the trajectory unchanged, and there is no continuous air steering.

Build and test a single launch first. Then let the player spend the second charge in midair to redirect. Start by replacing most of the existing momentum with the new impulse. Tune how much carries over by testing sharp turns and reversals. Repeated bursts should still bring the player back to the ground eventually.

**Rolling** is a short directional dodge with a brief window of invulnerability. It lets the player evade a shot while saving burst charges for a bigger move.

## Grounded spells

All three spells require footing on the floor or a landable surface. Players can aim while airborne. **Airborne casting is planned for a later version.**

| Spell | Behavior | What it rewards |
| --- | --- | --- |
| Arcane Bolt | Fast, low-damage projectile with a short cooldown and visible travel time. | Precise aim and sustained pressure |
| Fireball | Brief windup, then a slower, heavy-hitting projectile with a small blast on impact. | Predicting movement and catching a landing |
| Arcane Rupture | Hold to preview a circle on a floor or platform. Release to mark it. After about one second, the area erupts, damaging and launching anyone inside upward. | Denying space and setting up a follow-up shot |

Neither projectile homes in. Both can be dodged or intercepted by cover. Rupture's warning circle stays visible until the eruption so an opponent has time to escape.

## Arena and practice

Build one compact room with open lanes for aerial movement, pillars that break sightlines and platforms at several heights. Give structures solid, landable tops. Include routes that take one well-aimed burst and others that reward spending the second charge. Keep the geometry simple so distances, edges and cover are easy to read.

The training dummy stays in place and periodically fires a dodgeable projectile. Give clear feedback when either side takes a hit. The player should be able to practice aiming, rolling, using cover and timing a landing without a second player.

## Playtest order

1. **Launch and land.** Start with the camera, room, collision, gravity and one burst. Can you reliably land on a chosen pillar and look around in flight without drifting off course?
2. **Redirect and evade.** Add the second charge, recharge display, roll and incoming shots. Can you reverse course deliberately, dodge on the ground and still find a reason to land?
3. **Fight from the ground.** Add all three spells. Can you feel the difference between a quick shot and a heavy one? Can you place Rupture on an elevated platform and follow the knock-up with a bolt?

Tune launch speed, gravity, momentum carryover, recharge time, dodge timing, spell damage and arena distances through play. If small obstacles repeatedly waste a charge, revisit jumping.

## Later milestones

- Add airborne casting and test how it changes the value of landing and holding high ground.
- Play online 1v1 on separate machines. Start both players with the same wizard and abilities. Add matchmaking, shared arena spawns and a countdown.
- Explore wizard profiles only after the shared kit feels good. A mobility specialist and a stronger grounded caster are possible variations on the balanced wizard.

## Technical direction

Start in the browser with primitive geometry and placeholder characters. Keep movement, collision, spellcasting and combat rules separate from camera and input handling so a remote player can eventually use the same rules. Choose the rendering and physics libraries during implementation. Networking and visual polish can wait until the solo prototype is fun.
