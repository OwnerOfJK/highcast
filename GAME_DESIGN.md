# Highcast · 3D Wizard Duel

The long-term goal is an online duel between two wizards in a vertical arena. Players win openings by anticipating where their opponent will move, dodging attacks and choosing where to land.

The prototype is a **solo browser playground**. Free Practice opens on the Architect. Choose the Battlemage to compare both experiments in the same courtyard. Press 4 for The Duel, where you can choose your wizard and opponent independently to try all nine standard matchups, including mirrors.

## Architect experiment in Free Practice

The Architect builds temporary cover, turns a missed shot into two return paths and can trade a wall for an explosive dash. The two charge diamonds belong to Manifest. Shatter spends the wall you reach.

**Right click · Manifest.** Cast instantly at the two mint marks. The wall faces you and stays fixed. Looking down brings it as close as 2 m, looking level places it 12 m away and looking up extends placement to 30 m. You can cast in the air or during a dash. The floor or ledge beneath the centre supports the wall. Red marks mean the placement is blocked and costs nothing. Toggle Wall guides in Tune practice to hide the marks.

Each wall is 4 m wide and 3 m tall. It blocks movement and incoming shots for 8 seconds. The line along the top shows the time left. Each of the two charges takes 5 seconds to refill, one at a time. Building a third wall replaces the oldest wall available. A wall you are already dashing toward stays until impact.

**Left click · Refraction.** Fire a projectile at 18 m/s for 18 damage. Hit one of your walls to reflect two shots back from opposite ends. You can build the wall after firing. The pair can hit a given target once and cannot split again. Recharges in 2 seconds.

**Space · Shatter.** Look roughly toward your wall. A gold diamond marks the selected destination. A direct aim wins when two walls are close together. Dash to the wall to break it, dealing 30 damage within 4 m and pushing the dummy up to 5 m away. A blocked route costs nothing. Shift rolls on the ground. Q is unassigned.

**Try it.** At the opening spawn, right-click, shoot the wall and press Space after the split. For a trickier hit, put a wall just behind the dummy with one edge lined up with its shoulder. Fire past that shoulder into the middle of the wall, then Shatter as the reflected shots return.

## Battlemage experiment in Free Practice

The open courtyard tests whether you can keep watching your opponent while choosing where to move. A gold marker previews a combat destination. A mint marker previews a ledge. Look roughly toward either one and press Space. The camera stays under your control, and your landing stays fixed if the opponent moves. A blocked route costs nothing.

| Input | Movement |
| --- | --- |
| Space or W + Space | Fly to the aimed ledge or close to about 2.5 m from the dummy. Tap Space again during an approach to vault. |
| A or D + Space | Fly to the nearest reachable ledge on that side, level with you or ahead in the direction the camera faces. Ledges behind you are excluded. A mint arrow points to offscreen landings. If no ledge qualifies, keep the charge. |
| S + Space | Fly to the nearest reachable ledge behind you, including diagonally behind either shoulder. If none is reachable, keep the charge. |
| Shift + direction | Roll to dodge on the ground. |

**Left click** casts Force Wave. It travels straight at 8 m/s and spans 4 m. The wave lasts as long as you stay within 14 m of its centre, including above or ahead of it. Standing still gives you 1.75 seconds. Walk or use Propulsion to keep it going for any distance. The wave dims near the limit and stops on cover or impact.

Mint brackets show when the dummy is in the wave’s path. It can still dodge. A hit deals 12 damage and pushes the dummy 4 m in the direction you cast, even if you’ve moved behind it. The cooldown is 3 seconds.

**Right click** casts Ground Slam. It deals 32 damage within 3.5 m, interrupts, pushes and blocks incoming spells. During Propulsion it turns your flight straight down and triggers on the first surface you hit. This Comet costs one Propulsion charge and the full 6-second Slam cooldown, even on a miss. You can spend the other charge after landing.

Propulsion has two charges, refilling one every 5 seconds. Roll recharges in 3 seconds. Q is unassigned. The other modes use the standard kits below.

**Try it.** From the 13 m start, walk backwards for a second, stop and cast Force Wave. Give it a one-second head start, then tap Space twice to vault past the dummy. Right-click just after landing to Slam it into the incoming wave. Press T for the high balcony and try a midair Slam over the dummy when the cue turns gold. Press T again for a close start. R retries the current start.

## What a fight should feel like

A Pyromancer raises a wall behind you. You can spend Ground Slam to block the incoming Fireball, or use Propulsion to get in close. The Pyromancer leaps backwards. Fire Repulsion from the rune behind them to push them back into reach. If they fly clear, keep your second charge to chase their landing.

The same floating runes give each wizard a different way to control the fight. The Battlemage changes where an opponent lands. The Pyromancer makes crossing a line dangerous. The Stormcaller moves the line through an opponent.

## Standard controls

| Input | Battlemage | Pyromancer | Stormcaller |
| --- | --- | --- | --- |
| Left click | Arcane Crush | Ember | Lightning Bolt |
| Right click | Ground Slam | Fireball | Thunderstorm |
| Q | Repulsion | Flame Wall | Conduit |
| Space | Propulsion | Backdraft | Orbit |
| Shift + direction | Roll | Roll | Roll |

Use WASD to move and the mouse to turn the over-the-shoulder camera. Aim and cast while running, rolling, rising, hovering, falling or using mobility. Each spell has an independent cooldown. Pressing up to 100 ms early queues one cast. Hits show the damage and spell beside the crosshair.

**Placing spells.** Press Q to preview a rune spell. Aim at a visible floating rune or toward the ground beneath it. Left click to confirm or press Q again to cancel. Thunderstorm uses the same controls with right click instead of Q and targets the ground. An invalid click keeps the preview open and spends nothing.

**Mobility.** Each wizard starts with two charges in every arena. Each takes 3 seconds to refill, one at a time. Spending the second preserves progress on the first. Mint diamonds show your charges. Red diamonds show the rival’s charges in The Duel.

**Rolling** moves 3.5 m in the chosen direction over 250 ms, with invulnerability for the first 150 ms. Rolls require ground contact, have a 750 ms cooldown and cost no mobility charges.

**Changing a match.** Press Esc to pause and select wizards or tune settings. Changing either wizard starts a fresh round. Press R to retry the same matchup. Use 1–4 to switch arenas.

## Battlemage

Close the gap and make the opponent move where you want them. Cast Crush in flight, then land a Slam. Reversing the order can push them out of the spell.

- **Arcane Crush** sets two runes at your aim point up to 10 m away, even in midair. They snap shut after 0.2 s, dealing 20 damage within 1.35 m. The point stays fixed. Cover blocks placement and damage. Recharges in 0.6 s.
- **Ground Slam** hits within 3.5 m for 24 damage, interrupts a cast winding up and pushes the opponent up to 5 m away. It blocks incoming projectiles for 150 ms. Right click in the air to arm it for your next landing, even after a redirect or a vault. Recharges in 3 s from impact on a hit, interruption or block. A miss takes 4.5 s.
- **Repulsion** pulses from a chosen rune after 0.25 s. It pushes opponents within 10 m up to 8 m away from the rune, including opponents in flight up to 1 m above the anchor. It deals no damage. Pick a rune behind someone to bring them closer, or one beside them to knock them off course. Cover stops the pulse. Recharges in 4 s.
- **Propulsion** travels at 24 m/s. Aim at a platform for a mint lock, an opponent for gold or a floating rune for violet. Press Space to commit. A miss, a blocked route or an unsafe landing costs nothing.

### Aiming Crush

Mint brackets mean the target is inside the area you would crush if they stayed put. The gold circle indicates a Propulsion lock. The two can appear together.

Aim near a wizard to use their distance. The spell compensates for up to 0.75 m of movement toward or away from you when you click. Lead sideways movement yourself. Aim at empty ground to place the runes at chest height above it. Try activating a rune behind an opponent with Q and placing Crush just before Repulsion brings them to you.

### Choosing a landing

Aim at the top or upper 2 m of a platform. A 0.75 m margin above and beside the lip helps with quick flicks. Direct hits take priority over edge assistance. Any visible platform with a clear route is in range. On a rune you can aim, cast or redirect for 0.75 s before you fall.

An opponent burst normally stops 2.5 m short along the approach direction. On a narrow platform, land closer or to one side to keep both feet on the platform, leaving at least 1.25 m of separation. A route can rise early to clear a lower pillar. Opponent targeting and the route to the landing are limited to 26 m. The destination stays fixed if the opponent moves.

Spend the second charge during the approach to **vault** over the original target position and land on the far side. A clear route and a supported landing are required. Aim at a different ledge or rune to redirect instead. Vaulting reverses the direction of a landing Slam if the opponent stays put.

## Pyromancer

Choose a line to defend. Fire through it, blast an opponent across it or use it to escape.

- **Ember** travels at 27 m/s for 16 damage. Passing through your own Flame Wall splits it into a fan of three. Each target takes damage at most once per fan. Recharges in 0.42 s.
- **Fireball** takes 0.3 s to cast. Aim until release. It travels at 16 m/s, deals 36 direct damage or 24 splash damage within 2.5 m and pushes victims up to 6 m away from the explosion. Recharges in 3 s.
- **Flame Wall** links the selected rune to two nearby runes. Two curtains rise after 0.3 s and last 4 s. An opponent takes 16 damage on entry and must leave before taking damage again. Recharges in 6 s.
- **Backdraft** launches you backwards relative to the camera. Steer with WASD while aiming independently. Crossing your own active wall grants an extra upward impulse once per leap.

## Stormcaller

Predict a landing and sweep the opponent’s escape route while the storm arms.

- **Lightning Bolt** travels at 44 m/s for 18 damage. Shoot the ground inside an armed storm to trigger it early. Recharges in 0.45 s.
- **Thunderstorm** marks a circle with a 3 m radius on the floor or a platform. It erupts after 2 s for 24 damage and launches anyone still inside 3.5 m upward, including you. Recharges in 5 s.
- **Conduit** connects a rune to you. After 0.3 s the line becomes dangerous for 3 s, dealing 22 damage on contact. Separate the line and the target by more than 1.5 m to hit them again. Move to change the angle. Cover cuts the line short. Recharges in 5 s.
- **Orbit** swings you around a visible rune within 36 m horizontally for up to 1.25 s. Hold A or D at launch to choose the direction. If you have no rune under the crosshair, Space can use your visible Conduit rune. Press Space again to release early and carry momentum without spending a second charge.

### Timing a storm

Aim at a visible opponent’s torso or head to place the mark on the surface directly below them. A chevron under the crosshair confirms this. Aim past their legs or to one side to place a trap farther away. The mark stays where you cast it.

The rim turns gold after 0.5 s. A Lightning Bolt hitting exposed ground inside the circle starts a 0.25 s fuse if it would make the eruption happen sooner. In a mirror match, either Stormcaller can trigger either mark. A shot that hits a wizard, cover or another projectile first cannot trigger the mark. Aim at the floor beside your target.

## Spell interactions

Opposing Embers and Lightning Bolts cancel on direct contact. Two Fireballs do the same. A Fireball passes through a smaller projectile and destroys it. Slam’s brief block starts on impact and destroys incoming projectiles within reach without triggering an explosion.

Knockback can interrupt a movement ability or send a wizard off a ledge. Walls stop the push. A spell already placed stays active if its caster is displaced. Roll through a damaging line or a timed eruption, or spend a charge to get clear.

## Solo arenas

Select a mode before entering or switch with 1–4 at any time. Esc pauses combat. R restarts immediately. Each run begins with 100 HP and has no time limit.

### 1 · Free Practice

Press **C** to toggle spell cooldowns and unlimited mobility charges for any wizard. Switching cooldowns off immediately refills spells without resetting the fight. Cast times, Roll and dummy attacks keep their usual timing. The setting persists across resets and only applies to Free Practice.

Press **T** to cycle starts and **M** to change dummy behavior. The Architect and Battlemage use the experimental courtyard above. The Pyromancer and Stormcaller use the original training court with floating runes.

**Attacking** is the default. The stationary dummy fires every 2 seconds. It locks onto your position when the warning rune appears, 600 ms before release. Move out of the line of fire, roll through the bolt or take cover. Each bolt travels at 17 m/s and deals 15 damage. You start with 100 HP. Press R to retry immediately, including after defeat.

**Mobile** adds a predictable route between platforms. The dummy moves after every second shot so you can practice chasing it or aiming at its next landing. In **Passive** mode the dummy moves only when a spell displaces it. Changing modes resets the run.

### 2 · The Gauntlet

Survive as long as you can in the cathedral. The nave leaves you exposed. Six pillars break sightlines, wall balconies flank the aisle and suspended chandeliers give you a way across it. Three wizards attack from different heights. The ground wizard locks a bolt onto your position. The left balcony wizard leads your movement with splash damage. The right balcony wizard can mark the ground beneath you even behind cover. Watch the red circle and move before it erupts.

The wizards stay where they land. Thunderstorm can launch them and Slam can knock them off balconies. Deal 100 damage to defeat a wizard. Its spells already in flight remain dangerous, and it respawns at its original post after four seconds.

### 3 · The Hunt

Defeat a 100 HP runner inside a circular observatory. Follow its gold trail to intercept the next landing. The runner commits to a route 0.55 s before departure and leaves a delayed Rupture behind. When cornered it winds up a counter Slam for 0.45 s. Interrupt it, roll through it or burst away. Cut across the central ring, go underneath or use wall galleries to attack from above.

### 4 · The Duel

Fight a computer-controlled wizard in a 90 m circular hall. The central 40 m stays clear for long bursts. Four blocks provide cover off to the sides. Eight wall galleries and eleven floating runes offer high angles, spell combinations and escape routes. Both wizards have 100 HP. The first to reach zero HP loses. A simultaneous knockout is a draw.

- **Against a Battlemage**, watch for a red approach line and landing circle. The rival commits 0.45 s before a rushing Slam. Dodge late to earn a 4.5 s opening. Roll through the red Crush runes as they close. After two quick projectile hits, watch for the rival to roll sideways or spend a charge to attack from another angle.
- **Against a Pyromancer**, watch for Embers fanning out through a wall. Save a roll for the Fireball or close the gap after Backdraft.
- **Against a Stormcaller**, avoid circling in one direction. The rival leads shots and can mark the landing of a predictable rush. Change direction after the warning rune appears or take cover to force a new angle.

## Playtest order

1. **Battlemage versus Pyromancer.** Can you use Repulsion to close the gap after Backdraft? Switch sides. Can the Pyromancer hold a lane without retreating forever?
2. **Pyromancer versus Stormcaller.** Can Fireball force the Stormcaller across a wall? Can Orbit sweep Conduit behind cover as you change angles?
3. **Stormcaller versus Battlemage.** Can you bait a rush into Thunderstorm? Can the Battlemage break an Orbit and still have a charge to chase the landing?
4. **Mirror matches.** Try a vault against an incoming Slam, a Fireball through a fan of Embers and a Bolt into the other wizard’s storm. Can you tell whose spells are dangerous?

Compare the matchups before tuning damage. Look for unavoidable sequences, excessive downtime and situations where spending the second charge is always the right move.

## Later milestones

- Use Gauntlet, Hunt and Duel playtests to choose the sightlines, escape routes and elevation changes for the final 1v1 arena.
- Once the solo fights work, test online 1v1 on separate machines with shared arena spawns and a countdown.

## Technical direction

Use TypeScript and Three.js in the browser. Run movement, collision, spellcasting and combat at 120 fixed steps per second, independently of camera and input handling. Keep networking out of the solo playtest.
