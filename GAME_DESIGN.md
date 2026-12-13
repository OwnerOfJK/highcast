# 3D Wizard Duel

The long-term goal is an online duel between two wizards in a compact, vertical arena. Players win openings by anticipating where their opponent will move, dodging attacks and choosing where to land.

The prototype is a **solo browser playground**. Practice the kit against a dummy, survive attacks from three wizards or pursue a fleeing opponent. The tests should tell us when to move, which routes feel expressive and where spells create openings.

## What a fight should feel like

Roll past an incoming bolt, aim at a pillar’s lip and burst onto it. Turn in flight and cast a bolt across the room. Once you land, mark the floor below with Arcane Rupture. If the eruption catches your opponent, aim a bolt at them as they rise. If they escape, decide whether to spend your last burst chasing them.

## Controls

Use an over-the-shoulder third-person camera. The mouse controls the camera and aim freely, including above and below the wizard.

| Input | Action |
| --- | --- |
| WASD | Move on the ground |
| Mouse | Look and aim |
| Space | Burst to the targeted ledge, opponent or floating rune |
| Shift + movement direction | Roll on the ground |
| Left click | Fire Arcane Bolt |
| Hold E, then release | Preview and place Arcane Rupture |
| Q | Cast Fireball |
| F | Use Ground Slam or arm it during a burst |
| M | Cycle between Attacking, Mobile and Passive practice |
| T | Cycle the three Free Practice starting positions |
| R | Restart the current run |
| 1 / 2 / 3 | Enter Free Practice / The Gauntlet / The Hunt |
| Esc | Pause and release the cursor to tune settings |

## Movement

**Propulsion** moves the wizard quickly to a visible, reachable target. Aim at the top or upper 2 m of a platform for a mint lock. A 0.75 m margin above and beside the lip helps with quick flicks. Aim at an opponent for a gold lock. Direct hits take priority over edge assistance. Press Space to commit to the destination. A miss, a blocked route or an unsafe landing leaves the charge available.

An opponent burst normally stops 2.5 m short along the approach direction. On a narrow platform, land closer or to one side to keep both feet on the platform, leaving at least 1.25 m of separation. A route can rise early to clear a lower pillar. The destination stays fixed if the opponent moves. The camera and spell aim remain under player control throughout the burst. Propulsion travels at 38.25 m/s. Any visible platform with a clear route is in range. Opponent targeting and the route to the landing are limited to 26 m.

Aim at a new target and press Space again during a burst to redirect immediately. Playtesting starts with unlimited bursts. Turn off **Unlimited bursts** in **Tune practice** to practice with two charges. Charges refill one at a time, every 3 seconds. Spending the second charge preserves progress on the first. The two diamonds show the available charges and their recovery.

In the two timed arenas, mint edges mark permanent landings. A violet lock targets a **floating rune**. On arrival you can aim, cast or redirect for 0.75 s before you fall. Ground Slam stays armed until you land.

**Rolling** moves 3.5 m in the chosen direction over 250 ms, with invulnerability for the first 150 ms. Rolls have a 750 ms cooldown and cost no Propulsion charges. You can aim, cast or start a burst during a roll.

## Casting

All spells can be cast while grounded or during Propulsion. Casting and bursting can overlap without interrupting either action. Projectiles leave the staff with their own velocity and cooldowns continue normally. While falling outside a burst, players can aim and queue a cast in the last 100 ms before landing.

| Spell | Behavior | What it rewards |
| --- | --- | --- |
| Arcane Bolt | Fires immediately at 28 m/s for 18 damage. Recharges in 0.45 s. | Precise aim and sustained pressure |
| Arcane Rupture | Hold to preview a 3 m radius on the floor or a platform. Release to mark it. After 1 s the area erupts for 24 damage and launches anyone still inside 3.5 m upward, including you. Recharges in 5 s. | Denying space and setting up a follow-up shot |
| Fireball | Aim freely during the 0.3 s windup. The projectile travels at 16 m/s, dealing 36 damage on a direct hit or 24 damage within 2.5 m of impact. Recharges in 3 s. | Predicting movement and catching a landing |
| Ground Slam | Hit opponents within 3.5 m for 24 damage and push them up to 5 m directly away from you. Recharges in 3 s. | Choosing an approach angle to knock someone off high ground or into a marked Rupture |

Neither projectile homes in. Both can be dodged or intercepted by cover. Rupture's warning circle stays visible until the eruption so an opponent has time to escape.

Each spell has its own cooldown. Ground Slam hits immediately on the ground. Press F during Propulsion to slam when you land, even if you redirect first. The shockwave respects cover and height differences. Walls stop the push, and a dummy pushed off a ledge falls to the floor.

## Solo arenas

Select an arena before entering or switch with 1–3 at any time. Esc pauses the clock. R restarts immediately. Each run begins with 100 HP.

### 1 · Free Practice

The original training court has no time limit. Press T to cycle between the floor and two elevated starts.

**Attacking** is the default. The stationary dummy fires every 2 seconds. It locks onto your position when the warning rune appears, 600 ms before release. Move out of the line of fire, roll through the bolt or take cover. Each bolt travels at 17 m/s and deals 15 damage. You start with 100 HP. Press R to retry immediately, including after defeat.

**Mobile** adds a predictable route between platforms. The dummy moves after every second shot so you can practice chasing it or aiming at its next landing. In **Passive** mode the dummy moves only when a spell displaces it. Changing modes resets the run.

### 2 · The Gauntlet

Stay alive for 30 seconds in a cathedral. The nave leaves you exposed. Six pillars break sightlines, wall balconies flank the aisle and suspended chandeliers give you a way across it. Three stationary wizards attack from different heights. The ground wizard locks a bolt onto your position. The left balcony wizard leads your movement with splash damage. The right balcony wizard can mark the ground beneath you even behind cover. Watch the red circle and move before it erupts.

Dealing 100 damage to a wizard silences it for four seconds. The wizards hold their ground against knockback. Their spells already in flight remain dangerous.

### 3 · The Hunt

Defeat a 100 HP runner in 30 seconds inside a circular observatory. Follow its gold trail to intercept the next landing. The runner commits to a route 0.55 s before departure and leaves a delayed Rupture behind. When cornered it winds up a counter Slam for 0.45 s. Interrupt it, roll through it or burst away. Cut across the central ring, go underneath or use wall galleries to attack from above.

## Playtest order

Start with the camera, room, collision, gravity and one burst. Can you reliably land on a chosen pillar and look around in flight without drifting off course?

1. **Attack on the move.** Burst toward the dummy, fire during the approach, or cast sideways on the way to a platform. Can you keep aiming through arrival?
2. **Redirect and evade.** Add incoming shots, health, rolling and the second charge. Can you dodge and redirect deliberately under pressure?
3. **Combine spells.** Add Rupture, then Fireball, then Ground Slam. Can you follow a knock-up with a bolt, predict a landing with Fireball or burst into close range and push the dummy into a pending eruption?
4. **Compare arenas.** Which routes make you choose between taking cover, gaining height and closing distance? Can you read the next threat or escape in time to respond?

Tune burst speed, opponent range, arrival distance, recharge time, dodge timing, spell damage and arena distances through play.

## Later milestones

- Use Gauntlet and Hunt playtests to choose the sightlines, escape routes and elevation changes for a dedicated 1v1 arena.
- Play online 1v1 on separate machines. Start both players with the same wizard and abilities. Add matchmaking, shared arena spawns and a countdown.
- Explore wizard profiles only after the shared kit feels good. A mobility specialist and a stronger grounded caster are possible variations on the balanced wizard.

## Technical direction

Start in the browser with primitive geometry and placeholder characters. Keep movement, collision, spellcasting and combat rules separate from camera and input handling so a remote player can eventually use the same rules. Choose the rendering and physics libraries during implementation. Networking and visual polish can wait until the solo prototype is fun.
