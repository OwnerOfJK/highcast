import { courtyard, duel, practice, type Arena } from './arena'
import { kits, playerKit, type Mage, type Wizard } from './spells'

const badges = {
  Architect: 'M16 2 29 10 29 23 16 30 3 23 3 10Z M3 10 16 18 29 10 M16 18V30 M10 14 10 7 16 4 22 7 22 14 M16 8 20 11 16 14 12 11Z',
  Battlemage: 'M16 2 28 8 26 21 16 30 6 21 4 8Z M16 7 22 15 16 23 10 15Z M4 8 10 15 M28 8 22 15',
  Pyromancer: 'M14 2Q26 10 21 16L26 12Q32 24 16 30Q1 26 6 14L10 17Q7 11 14 2Z M16 16Q25 23 16 29Q9 25 16 16Z',
  Stormcaller: 'M4 13A12 12 0 0 1 14 4M28 19A12 12 0 0 1 18 28 M21 1 6 18H15L11 31 26 13H17Z',
}

const tips = {
  Architect: ['Split a shot off a wall', 'Look down for closer walls', 'Dodge on foot', 'Dash into your wall'],
  Battlemage: ['Lead by 0.2 s · 10 m', 'Tap to block · Arm in air', 'Push from a rune', 'Tap again to vault'],
  Pyromancer: ['Split through fire', 'Blast them away', 'Link three runes', 'Leap backwards'],
  Stormcaller: ['Trigger your storm', 'Click to place', 'Sweep the line', 'A / D to swing'],
}

const tactics = {
  Architect: 'Right-click to build at the two marks. Shoot the wall to split your spell, or aim near it and press Space to shatter it. Each wall lasts 8 s.',
  Battlemage: 'Mint brackets show Crush range. Press Q and click a rune behind your rival, then cast Crush where they’ll land.',
  Pyromancer: 'Press Q and click a rune to link three. Backdraft through your wall for extra height.',
  Stormcaller: 'Press Q and click a rune. Orbit it to sweep the line. Tap Space again to release.',
}

export function setupRoster(onChange: () => void) {
  const player = document.querySelector<HTMLElement>('#playerPick')!
  const opponent = document.querySelector<HTMLElement>('#rivalPick')!
  const hint = document.querySelector<HTMLElement>('#hint')!
  const loadout = document.querySelector<HTMLElement>('#loadout')!
  const picks: { player: Mage; rival: Mage } = { player: 'Battlemage', rival: 'Pyromancer' }
  let architect = true

  function selectedPlayer(arena: Arena): Wizard {
    return architect && arena === practice ? 'Architect' : picks.player
  }

  function addChoices(container: HTMLElement, side: keyof typeof picks) {
    const choices: Wizard[] = Object.keys(kits) as Mage[]
    if (side === 'player') choices.unshift('Architect')
    for (const mage of choices) {
      const label = document.createElement('label')
      label.style.setProperty('--tint', '#' + playerKit(mage, false).color.toString(16))
      label.innerHTML = `<input type="radio" name="${side}" value="${mage}">
        <svg viewBox="0 0 32 32" width="27" height="27" aria-hidden="true">
          <path d="${badges[mage]}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
        </svg>${mage}`
      const option = label.querySelector('input')!
      option.checked = picks[side] === mage
      option.onchange = () => {
        if (side === 'player') architect = mage === 'Architect'
        if (mage !== 'Architect') picks[side] = mage
        onChange()
      }
      container.append(label)
    }
  }

  addChoices(player, 'player')
  addChoices(opponent, 'rival')

  function show(arena: Arena, mage: Wizard) {
    opponent.hidden = arena !== duel
    const court = arena === courtyard
    const training = court || arena === practice
    player.classList.toggle('practice', training)
    for (const option of player.querySelectorAll('input')) {
      option.parentElement!.hidden = option.value === 'Architect' && !training
      option.checked = option.value === mage
    }
    const kit = playerKit(mage, court)
    const actions = [kit.primary, kit.signature, court ? 'Roll' : kit.tactical, kit.mobility]
    const inputs = ['LMB', 'RMB', court ? 'Shift' : 'Q', 'Space']
    const battlemage = court && mage === 'Battlemage'
    const notes = battlemage ? ['Push 4 m · Stay within 14 m', 'Dive in flight', 'Dodge on foot', 'Look near a rival or ledge'] : tips[mage]
    document.querySelector('#charge strong')!.textContent = kit.mobility
    document.querySelector('#primary strong')!.textContent = kit.primary
    document.querySelector('#signature strong')!.textContent = kit.signature
    document.querySelector('#tactical strong')!.textContent = kit.tactical
    document.querySelector<HTMLElement>('#tactical')!.hidden = court
    document.documentElement.style.setProperty('--magic', '#' + kit.color.toString(16))
    loadout.innerHTML = actions.map((action, i) =>
      `<div><kbd>${inputs[i]}</kbd> ${action}<span>${notes[i]}</span></div>`).join('')
    hint.textContent = battlemage
      ? 'Cast Force Wave, give it a head start, then follow with Space. A/D + Space picks a side ledge. S + Space picks a rear ledge.'
      : tactics[mage]
  }
  return { picks, selectedPlayer, show }
}
