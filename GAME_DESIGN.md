# Highcast · 3D Wizard Duel

Highcast is a solo browser prototype for a wizard duel. Win openings by anticipating movement, manipulating space and choosing when to commit. A well-timed wall can cut a rush short. A Battlemage who saves a second charge can change angles and attack again.

## Controls

| Input | Battlemage | Architect |
| --- | --- | --- |
| Left click | Force Wave | Refraction |
| Right click | Ground Slam | Manifest |
| Space | Propulsion | Shatter |
| Shift | Arcane Reversal | Arcane Reversal |

Use WASD to move and the mouse to aim. You can cast in motion, including in the air. Press a primary spell or Ground Slam up to 100 ms early to queue one cast. Each hit shows its damage and spell beside the crosshair.

**Arcane Reversal.** Tap Shift in any direction, including mid-flight. The first hit in 150 ms is reversed. Force Wave goes back toward the caster. Refraction and practice bolts follow your crosshair at contact. Returned spells can be reversed again. Against Ground Slam or Shatter you hold your ground, deal 10 damage and throw the attacker back 5 m. Shatter still spends the wall.

A catch immediately restores casting and Reversal. A miss leaves you exposed for 500 ms. You can move, aim and use Space throughout, but you cannot cast with either mouse button or reverse again until the red outline fades.

The diamonds track Propulsion for the Battlemage and Manifest for the Architect. Both have two charges, refilling one every 5 seconds. Spending the second preserves progress on the first.

## Solo arenas

Press **1** or **2** to switch modes. **Esc** pauses and opens selection. **R** restarts immediately with the same choices. Both modes start at 100 HP and have no timer.

### 1 · Free Practice

Choose either wizard in the courtyard. **T** cycles between the 13 m start, high balcony and close start. **M** cycles the dummy’s behaviour and resets the run.

- **Attacking** starts by default. The stationary dummy fires every 2 seconds. It locks onto your position 600 ms before release. Each bolt travels at 17 m/s and deals 15 damage.
- **Mobile** adds a predictable route between ledges. The dummy moves after every second shot.
- **Passive** lets you practise combos. Only your spells move the dummy.

**C** toggles spell cooldowns and unlimited charges without resetting the fight. Reversal and dummy attacks keep their usual timing. The setting persists across resets and only applies in Free Practice. Shatter always requires a wall.

### 2 · Duel

Choose your wizard and opponent independently, including mirror matches. Fight in a 90 m circular hall with four blocks of cover, eight wall galleries and an open centre. The rival uses the same three spells, charges and cooldowns. Watch the red diamonds for remaining charges and the warning for the next cast. The first wizard to reach zero HP loses. A simultaneous knockout is a draw.

The rival leads sustained strafes, changes angles under repeated fire and can anticipate a long, visible rush. Delay Slam until the rival’s blue guard turns red. A red circle marks the expected impact of Ground Slam or Shatter. A Battlemage can follow a Force Wave with Propulsion, vault past you and Slam on landing. An Architect can place a wall ahead of your escape and Shatter it.

## Battlemage

**Space · Propulsion.** Look roughly toward an opponent within 26 m or a ledge anywhere in the arena. Gold marks a combat destination and mint marks a ledge. Fly at 24 m/s with free camera control. An opponent lock flies straight and follows ordinary steps for up to 26 m of travel. A dash or drop breaks tracking and leaves you headed for the last destination. A route blocked before launch costs nothing. Architect walls block flight and cannot be targeted or used as landing surfaces.

When Force Wave, Ground Slam or your Reversal pushes an opponent away, Propulsion aims for where the push will take them. You can press Space immediately, even at close range. A flight already heading toward the opponent adjusts to the push within its remaining range.

| Input | Movement |
| --- | --- |
| Space or W + Space | Fly to the aimed ledge or close to about 2.5 m from the opponent. Tap Space again during an approach to vault. |
| A or D + Space | Fly to the nearest reachable ledge on that side, level with you or ahead in the direction the camera faces. Ledges behind you are excluded. A mint arrow points to offscreen landings. If no ledge qualifies, keep the charge. |
| S + Space | Fly to the nearest reachable ledge behind you, including diagonally behind either shoulder. If none is reachable, keep the charge. |

**Left click · Force Wave.** It travels straight at 8 m/s and spans 4 m. The wave lasts as long as you stay within 14 m of its centre, including above or ahead of it. Standing still gives you 1.75 seconds. Walk or use Propulsion to keep it going for any distance. The wave dims near the limit and stops on cover or when it hits a wizard.

Walk behind the wave to block the first incoming projectile that crosses its face. The centre sigil disappears on a block. The wave keeps its full damage and push. A split Refraction can still land its second shot. Reversing a wave preserves its remaining block.

Mint brackets show when the opponent is in the wave’s path. It can still dodge. A hit deals 12 damage and pushes the opponent 4 m in the direction you cast, even if you’ve moved behind it. The cooldown is 2 seconds.

**Right click · Ground Slam.** It deals 32 damage within 3.5 m, interrupts a rival’s windup and pushes the opponent up to 5 m. It blocks incoming projectiles for 150 ms. During any Propulsion it turns your flight straight down and triggers on the first floor or ledge you hit. If you’re already at ground level, you stop and Slam immediately, even halfway through an approach. Wait for the gold circle to hit a nearby opponent. This Comet costs one Propulsion charge and the full 6-second Slam cooldown, even on a miss. You can spend the other charge after landing.

**Countering Shatter.** Watch for the red circle at the Architect’s wall. When **RMB · Interrupt** turns gold, Slam to catch the incoming Architect. If they enter the 3.5 m radius during Slam’s 150 ms guard, even on the impact frame, they take the normal 32 damage and knockback. The targeted wall disappears without exploding. Other walls and cover still block Slam.

**Try it.** From the 13 m start, walk backwards for a second, stop and cast Force Wave. Give it a one-second head start, then tap Space twice to vault past the dummy. Right-click just after landing to Slam it into the incoming wave. Press T for the high balcony and try a midair Slam over the dummy when the cue turns gold. Press T again for a close start. R retries the current start.

## Architect

The Architect builds temporary cover, turns a missed shot into two return paths and can trade a wall for an explosive dash. The two charge diamonds belong to Manifest. Shatter spends the wall you reach.

**Right click · Manifest.** Cast instantly at the two mint marks. The wall faces you and stays fixed. Looking down brings it as close as 2 m, looking level places it 12 m away and looking up extends placement to 30 m. You can cast in the air or during a dash. The floor or ledge beneath the centre supports the wall. Red marks mean the placement is blocked and costs nothing. Toggle Wall guides in Tune practice to hide the marks.

Each wall is 4 m wide and 3 m tall. It blocks movement, shots and Force Wave for 8 seconds. Your walls are mint and the rival’s are coral. The line along the top shows the time left. Each of the two charges takes 5 seconds to refill, one at a time. Building a third wall replaces your oldest available wall. A wall you are already dashing toward stays until impact.

**Left click · Refraction.** Fire a projectile at 18 m/s for 18 damage. Hit one of your walls to reflect two shots back from opposite ends. You can build the wall after firing. The pair can hit a given target once and cannot split again. Recharges in 1.5 seconds.

**Space · Shatter.** Look roughly toward your wall. A gold diamond marks the selected destination. A direct aim wins when two walls are close together. Dash to the wall to break it, dealing 30 damage within 4 m and pushing the opponent up to 5 m away. A blocked route costs nothing. Only the owner can Shatter a wall.

**Try it.** At the opening spawn, right-click, shoot the wall and press Space after the split. For a trickier hit, put a wall just behind the dummy with one edge lined up with its shoulder. Fire past that shoulder into the middle of the wall, then Shatter as the reflected shots return.

## What to test

- **Battlemage against Architect.** Advance behind Force Wave, press Space as it hits, then time Slam. Try reversing Shatter and immediately chasing with Space. Can a late wall or a second Shatter break the pursuit?
- **Battlemage mirror.** Try a vault against an incoming Slam. Is saving the second charge worth giving up the immediate combo?
- **Architect mirror.** Can you read wall ownership, split shots and choose a safe dash destination under pressure?

## Technical direction

Use TypeScript and Three.js in the browser. Run movement, collision, spellcasting and combat at 120 fixed steps per second, independently of camera and input handling. Keep networking out of the solo playtest.
