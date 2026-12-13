# 3D Wizard Duel

The long-term goal is an online duel between two wizards in a vertical arena. Players win openings by anticipating where their opponent will move, dodging attacks and choosing where to land.

The prototype is a **solo browser playground**. Practice the kit against a dummy, survive attacks from three wizards, pursue a fleeing opponent or duel another Battlemage. The tests should tell us when to move, which routes feel expressive and where spells create openings.

## What a fight should feel like

When your opponent starts casting, decide whether to save Ground Slam for a block or close the gap. To attack, mark the ground a few metres behind them. Burst toward them and arm Ground Slam in flight. On landing, interrupt their cast and push them into the mark. Aim a Bolt as the eruption lifts them.

## Controls

Use an over-the-shoulder third-person camera. The mouse controls the camera and aim freely, including above and below the wizard. Every wizard will share the same inputs for a primary spell, a signature spell, a tactical spell, mobility and a directional roll. The **Battlemage** is the first playable wizard.

| Input | Action |
| --- | --- |
| WASD | Move on the ground |
| Mouse | Look and aim |
| Space | Burst to the targeted ledge, opponent or floating rune |
| Shift + movement direction | Roll on the ground |
| Left click | Cast Arcane Bolt or confirm a Rupture preview |
| Right click | Use Ground Slam or arm it for landing |
| Q | Preview Arcane Rupture. Press Q again to cancel |
| M | Cycle between Attacking, Mobile and Passive practice |
| T | Cycle the three Free Practice starting positions |
| R | Restart the current run |
| 1 / 2 / 3 / 4 | Enter Free Practice / The Gauntlet / The Hunt / The Duel |
| Esc | Pause and release the cursor to tune settings |

## Movement

**Propulsion** moves the wizard quickly to a visible, reachable target. Aim at the top or upper 2 m of a platform for a mint lock. A 0.75 m margin above and beside the lip helps with quick flicks. Aim at an opponent for a gold lock. Direct hits take priority over edge assistance. Press Space to commit to the destination. A miss, a blocked route or an unsafe landing leaves the charge available.

An opponent burst normally stops 2.5 m short along the approach direction. On a narrow platform, land closer or to one side to keep both feet on the platform, leaving at least 1.25 m of separation. A route can rise early to clear a lower pillar. The destination stays fixed if the opponent moves. The camera and spell aim remain under player control throughout the burst. Propulsion travels at 24 m/s. Any visible platform with a clear route is in range. Opponent targeting and the route to the landing are limited to 26 m.

Aim at a new target and press Space again during a burst to redirect immediately. You have two charges in every arena. Each takes 3 seconds to refill, one at a time. Spending the second preserves progress on the first. Your mint diamonds show the refill. When both are empty, a countdown shows when you can burst again. In **The Duel**, red diamonds show the rival’s charges.

In the cathedral, observatory and duel hall, mint edges mark permanent landings. A violet lock targets a **floating rune**. On arrival you can aim, cast or redirect for 0.75 s before you fall. Ground Slam stays armed until you land.

**Rolling** moves 3.5 m in the chosen direction over 250 ms, with invulnerability for the first 150 ms. Rolls have a 750 ms cooldown and cost no Propulsion charges. You can aim, cast or start a burst during a roll.

## Casting

Cast while running, rolling, bursting, hovering, rising or falling. Aim stays free until release, and projectiles leave the staff with their own velocity. Each spell has an independent cooldown. Pressing up to 100 ms early queues one cast for when the spell is ready.

| Spell | Behavior | What it rewards |
| --- | --- | --- |
| Arcane Bolt | Fires immediately at 28 m/s for 18 damage. Recharges in 0.45 s. | Precise aim and sustained pressure |
| Ground Slam | Hit opponents within 3.5 m for 24 damage, interrupt a spell winding up and push them up to 5 m directly away. Block incoming projectiles for 150 ms. Recharges in 3 s from impact. | Choosing between a defensive block and an aggressive push |
| Arcane Rupture | Mark a 3 m radius on the floor or a platform. It erupts after 2 s or sooner if hit by a Bolt. Deals 24 damage and launches anyone still inside 3.5 m upward, including you. Recharges in 5 s. | Denying space and setting up a follow-up shot |

**Placing Rupture.** Press Q to see a violet ring. Left click to place it or press Q again to cancel. You can move, burst and Slam while aiming. Aim at a visible opponent’s torso or head to place the mark on the surface directly below them. A violet chevron under the crosshair confirms this. Aim past their legs or to one side to place a trap farther away. The mark stays where you cast it. An invalid click keeps the preview open and spends nothing.

**Triggering Rupture.** The rim turns gold after 0.5 s. Either wizard can hit exposed ground inside either ring with an Arcane Bolt. The Bolt is consumed and the circle collapses for 0.25 s before erupting. The first shot to speed up the eruption wins. A shot that hits a wizard, cover or another Bolt first cannot trigger the mark. Aim at the floor beside your target. Roll through the eruption or use Propulsion to get clear.

**Timing Slam.** Right click on the ground for immediate impact. In the air, a glowing fist signals that Slam will trigger on the first landing, even after redirecting or hovering. The shockwave respects cover and elevation. Walls stop the push, and opponents can fall from ledges. Slam can interrupt an incoming cast or the runner’s counter. A mark already placed still erupts.

**Intercepting projectiles.** Opposing Bolts cancel on direct contact in flight. Two Fireballs do the same. A Fireball passes through a Bolt and destroys it. Slam’s brief block starts on impact and destroys incoming Bolts and Fireballs within reach without triggering an explosion. Cover stops spells, including the block.

## Solo arenas

Select a mode before entering or switch with 1–4 at any time. Esc pauses combat. R restarts immediately. Each run begins with 100 HP and has no time limit.

### 1 · Free Practice

In the original training court, press T to cycle between the floor and two elevated starts.

**Attacking** is the default. The stationary dummy fires every 2 seconds. It locks onto your position when the warning rune appears, 600 ms before release. Move out of the line of fire, roll through the bolt or take cover. Each bolt travels at 17 m/s and deals 15 damage. You start with 100 HP. Press R to retry immediately, including after defeat.

**Mobile** adds a predictable route between platforms. The dummy moves after every second shot so you can practice chasing it or aiming at its next landing. In **Passive** mode the dummy moves only when a spell displaces it. Changing modes resets the run.

### 2 · The Gauntlet

Survive as long as you can in the cathedral. The nave leaves you exposed. Six pillars break sightlines, wall balconies flank the aisle and suspended chandeliers give you a way across it. Three wizards attack from different heights. The ground wizard locks a bolt onto your position. The left balcony wizard leads your movement with splash damage. The right balcony wizard can mark the ground beneath you even behind cover. Watch the red circle and move before it erupts.

The wizards stay where they land. Rupture can launch them and Slam can knock them off balconies. Deal 100 damage to defeat a wizard. Its spells already in flight remain dangerous, and it respawns at its original post after four seconds.

### 3 · The Hunt

Defeat a 100 HP runner inside a circular observatory. Follow its gold trail to intercept the next landing. The runner commits to a route 0.55 s before departure and leaves a delayed Rupture behind. When cornered it winds up a counter Slam for 0.45 s. Interrupt it, roll through it or burst away. Cut across the central ring, go underneath or use wall galleries to attack from above.

### 4 · The Duel

Fight a computer-controlled Battlemage in a 90 m circular hall. The central 40 m stays clear for long bursts. Four blocks provide cover off to the sides. Eight wall galleries and eight floating runes offer high angles and escape routes. Both wizards have 100 HP, the same three spells, Propulsion and Roll. The first to reach zero HP loses. A simultaneous knockout is a draw.

The rival leads its Bolts and commits its aim 0.25 s before release. Circling in one direction lets it predict your path and fire more often. Reverse when the warning rune appears or take cover to force a new angle.

A straight rush gives the rival time to roll and mark your landing. Redirect to a rune or bait the roll into a Rupture of your own. The rival can shoot either mark if it expects you to be inside when it erupts.

A red line and landing circle show where the rival plans to burst and Slam. It commits 0.45 s before departure. Move out, roll through the impact or interrupt it with your own Slam. A defensive block spends the same 3 s Slam cooldown, so baiting a block gives you an opening to close the gap.

## Playtest order

Start with the camera, room, collision, gravity and one burst. Can you reliably land on a chosen pillar and look around in flight without drifting off course?

1. **Attack on the move.** Burst toward the dummy, fire during the approach, or cast sideways on the way to a platform. Can you keep aiming through arrival?
2. **Redirect and evade.** Add incoming shots, health, rolling and the second charge. Can you dodge and redirect deliberately under pressure?
3. **Combine spells.** Can you push the dummy into a pending eruption, hit it as it rises, or intercept a shot with a Bolt? When is it worth saving Slam for a block?
4. **Compare arenas.** Which routes make you choose between taking cover, gaining height and closing distance? Can you read the next threat or escape in time to respond?
5. **Duel a Battlemage.** Can you force the rival to spend a burst or its Slam, then punish it? Does saving your second charge for an escape feel worthwhile?

Tune burst speed, opponent range, arrival distance, recharge time, dodge timing, spell damage and arena distances through play.

## Later milestones

- Use Gauntlet, Hunt and Duel playtests to choose the sightlines, escape routes and elevation changes for the final 1v1 arena.
- Play online 1v1 on separate machines. Start both players with the same wizard and abilities. Add matchmaking, shared arena spawns and a countdown.
- Once the Battlemage feels good, try a Pyromancer with Ember, Fireball, Flame Wall and Flame Dash, then a Stormcaller with Lightning Bolt, Chain Lightning, Vortex and Blink. Both keep Roll.
- The future Pyromancer’s Fireball already supports free aim during a 0.3 s windup, 16 m/s travel, 36 direct damage or 24 splash damage within 2.5 m, and a 3 s cooldown. Playtest radial displacement when the Pyromancer becomes playable.

## Technical direction

Start in the browser with primitive geometry and placeholder characters. Keep movement, collision, spellcasting and combat rules separate from camera and input handling so a remote player can eventually use the same rules. Choose the rendering and physics libraries during implementation. Networking and visual polish can wait until the solo prototype is fun.
