# 3D Wizard Duel

The long-term goal is an online duel between two wizards in a compact, vertical arena. Players win openings by anticipating where their opponent will move, dodging attacks and choosing where to land.

The first prototype is a **solo browser playground**. One player controls a balanced wizard against a stationary training dummy that fires back. The first question is whether moving through the room feels good. The second is whether fighting gives you interesting reasons to move.

## What a fight should feel like

Roll past an incoming bolt, aim at a pillar’s lip and burst onto it. Turn in flight and cast a bolt across the room. Once you land, mark the floor below with Arcane Rupture. If the eruption catches your opponent, aim a bolt at them as they rise. If they escape, decide whether to spend your last burst chasing them.

## Controls

Use an over-the-shoulder third-person camera. The mouse controls the camera and aim freely, including above and below the wizard.

| Input | Action |
| --- | --- |
| WASD | Move on the ground |
| Mouse | Look and aim |
| Space | Burst to the targeted platform or opponent |
| Shift + movement direction | Roll on the ground |
| Left click | Fire Arcane Bolt |
| Q | Cast Fireball |
| Hold E, then release | Preview and place Arcane Rupture |

## Movement

**Propulsion** moves the wizard quickly to a visible, reachable target. Aim at the top or upper face of a platform for a mint lock. Aim at an opponent for a gold lock. Press Space to commit to the destination. A miss, a blocked route or an unsafe landing leaves the charge available.

An opponent burst stops about 2.5 m short along the approach direction, level with the opponent’s footing. The destination stays fixed if the opponent moves. The camera and spell aim remain under player control throughout the burst. Propulsion travels at 45 m/s. Any visible platform with a clear route is in range. Opponent targeting is limited to 26 m.

Start with one charge restored on landing. A later playtest adds a second charge, recovery over time and the ability to redirect mid-burst with another press. Show both charges and their recharge progress.

**Rolling** is a short directional dodge with a brief window of invulnerability. It lets the player evade a shot while saving burst charges for a bigger move.

## Casting

All spells can be cast while grounded or during Propulsion. Casting and bursting can overlap without interrupting either action. Projectiles leave the staff with their own velocity and cooldowns continue normally. While falling outside a burst, players can aim and queue a cast in the last 100 ms before landing.

| Spell | Behavior | What it rewards |
| --- | --- | --- |
| Arcane Bolt | Fast, low-damage projectile with a short cooldown and visible travel time. | Precise aim and sustained pressure |
| Fireball | Brief windup, then a slower, heavy-hitting projectile with a small blast on impact. | Predicting movement and catching a landing |
| Arcane Rupture | Hold to preview a circle on a floor or platform. Release to mark it. After about one second, the area erupts, damaging and launching anyone inside upward. | Denying space and setting up a follow-up shot |
| Ground Slam | Slam a fist into the ground to send out a short-range shockwave. It damages nearby opponents and pushes them directly away from the caster. | Choosing an approach angle to knock someone off high ground or into a marked Rupture |

Neither projectile homes in. Both can be dodged or intercepted by cover. Rupture's warning circle stays visible until the eruption so an opponent has time to escape.

Ground Slam is a separate action. Aim for a radius just beyond Propulsion’s 2.5 m stopping distance so a stationary opponent is in reach, but one who rolls away can escape. Start with a visible expanding ring and simple hit feedback. The dummy needs to respond to knockback so players can practice steering it with their approach.

## Arena and practice

Build one compact room with open lanes for aerial movement, pillars that break sightlines and platforms at several heights. Give structures solid, landable tops. Include routes that take one well-aimed burst and others that reward spending the second charge. Keep the geometry simple so distances, edges and cover are easy to read.

The training dummy stays in place and periodically fires a dodgeable projectile. Give clear feedback when either side takes a hit. The player should be able to practice aiming, rolling, using cover and timing a landing without a second player.

## Playtest order

Start with the camera, room, collision, gravity and one burst. Can you reliably land on a chosen pillar and look around in flight without drifting off course?

1. **Attack on the move.** Burst toward the dummy, fire during the approach, or cast sideways on the way to a platform. Can you keep aiming through arrival?
2. **Redirect and evade.** Add incoming shots, health, rolling and the second charge. Can you dodge and redirect deliberately under pressure?
3. **Combine spells.** Add Rupture, then Fireball, then Ground Slam. Can you follow a knock-up with a bolt, predict a landing with Fireball or burst into close range and push the dummy into a pending eruption?

Tune burst speed, opponent range, arrival distance, recharge time, dodge timing, spell damage and arena distances through play.

## Later milestones

- Redesign the arena around the sightlines, escape routes and elevation changes that make solo combat interesting.
- Play online 1v1 on separate machines. Start both players with the same wizard and abilities. Add matchmaking, shared arena spawns and a countdown.
- Explore wizard profiles only after the shared kit feels good. A mobility specialist and a stronger grounded caster are possible variations on the balanced wizard.

## Technical direction

Start in the browser with primitive geometry and placeholder characters. Keep movement, collision, spellcasting and combat rules separate from camera and input handling so a remote player can eventually use the same rules. Choose the rendering and physics libraries during implementation. Networking and visual polish can wait until the solo prototype is fun.
