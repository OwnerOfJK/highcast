import { duel, type Arena } from './arena'
import { kits, type Wizard } from './spells'

const badges = {
  Architect: 'M16 2 29 10 29 23 16 30 3 23 3 10Z M3 10 16 18 29 10 M16 18V30 M10 14 10 7 16 4 22 7 22 14 M16 8 20 11 16 14 12 11Z',
  Battlemage: 'M16 2 28 8 26 21 16 30 6 21 4 8Z M16 7 22 15 16 23 10 15Z M4 8 10 15 M28 8 22 15',
}

const tips = {
  Architect: ['Split off your wall', 'Look down to build closer', 'Tap just before impact', 'Dash into your wall'],
  Battlemage: ['Three arcs · Block one shot', 'Dive in flight', 'Tap just before impact', 'Marked rival or ledge'],
}

const tactics = {
  Architect: 'Right-click to build at the two marks. Shoot your wall to split a spell or press Space to shatter it. Your walls last 8 s.',
  Battlemage: 'Centre pushes away. Sides push inward. Damage marks a rival for 2.5 s. Press Space to chase the gold seal. A/D + Space picks a side ledge. S + Space goes back.',
}

export function setupRoster(onChange: () => void) {
  const player = document.querySelector<HTMLElement>('#playerPick')!
  const opponent = document.querySelector<HTMLElement>('#rivalPick')!
  const hint = document.querySelector<HTMLElement>('#hint')!
  const loadout = document.querySelector<HTMLElement>('#loadout')!
  const picks: { player: Wizard; rival: Wizard } = { player: 'Architect', rival: 'Battlemage' }

  function addChoices(container: HTMLElement, side: keyof typeof picks) {
    for (const mage of Object.keys(kits) as Wizard[]) {
      const label = document.createElement('label')
      label.style.setProperty('--tint', '#' + kits[mage].color.toString(16))
      label.innerHTML = `<input type="radio" name="${side}" value="${mage}">
        <svg viewBox="0 0 32 32" width="27" height="27" aria-hidden="true">
          <path d="${badges[mage]}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
        </svg>${mage}`
      const option = label.querySelector('input')!
      option.checked = picks[side] === mage
      option.onchange = () => {
        picks[side] = mage
        onChange()
      }
      container.append(label)
    }
  }

  addChoices(player, 'player')
  addChoices(opponent, 'rival')

  function show(arena: Arena) {
    opponent.hidden = arena !== duel
    const mage = picks.player
    const kit = kits[mage]
    const actions = [kit.primary, kit.signature, 'Reversal', kit.mobility]
    const inputs = ['LMB', 'RMB', 'Shift', 'Space']
    const notes = tips[mage]
    document.querySelector('#charge strong')!.textContent = kit.mobility
    document.querySelector('#primary strong')!.textContent = kit.primary
    document.querySelector('#signature strong')!.textContent = kit.signature
    document.documentElement.style.setProperty('--magic', '#' + kit.color.toString(16))
    loadout.innerHTML = actions.map((action, i) =>
      `<div><kbd>${inputs[i]}</kbd> ${action}<span>${notes[i]}</span></div>`).join('')
    hint.textContent = tactics[mage] + ' Shift catches a spell for 150 ms. Miss and casting locks for 0.5 s.'
  }
  return { picks, show }
}
