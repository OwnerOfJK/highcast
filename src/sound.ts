import type { Mage, Wizard } from './spells'

let context: AudioContext | undefined
export const sound = { volume: 0.4 }

export function enableSound() {
  context ??= new AudioContext()
  if (context.state === 'suspended') void context.resume()
}

function tone(start: number, end: number, delay: number, duration: number, level: number) {
  if (!context || !sound.volume) return
  const at = context.currentTime + delay
  const oscillator = context.createOscillator()
  const envelope = context.createGain()
  oscillator.frequency.setValueAtTime(start, at)
  oscillator.frequency.exponentialRampToValueAtTime(end, at + duration * 0.55)
  envelope.gain.setValueAtTime(0, at)
  envelope.gain.linearRampToValueAtTime(level * sound.volume, at + 0.018)
  envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration)
  oscillator.connect(envelope).connect(context.destination)
  oscillator.start(at)
  oscillator.stop(at + duration)
}

export function castSound(mage: Wizard) {
  if (mage === 'Architect') {
    tone(392, 784, 0, 0.26, 0.16)
    tone(1175, 587, 0.02, 0.37, 0.08)
    return
  }
  if (mage === 'Battlemage') {
    tone(294, 587, 0, 0.26, 0.16)
    tone(880, 587, 0.012, 0.25, 0.105)
    tone(440, 880, 0.045, 0.24, 0.08)
    return
  }
  if (mage === 'Pyromancer') {
    tone(196, 494, 0, 0.15, 0.16)
    tone(330, 66, 0.025, 0.28, 0.18)
    tone(523, 784, 0.07, 0.33, 0.08)
    return
  }
  tone(330, 988, 0, 0.18, 0.12)
  tone(660, 1320, 0.018, 0.2, 0.05)
  tone(294, 147, 0.045, 0.38, 0.24)
  tone(587, 587, 0.06, 0.55, 0.09)
  tone(880, 884, 0.085, 0.58, 0.06)
  tone(1175, 1169, 0.12, 0.62, 0.035)
}

export function manifestSound() {
  tone(146, 294, 0, 0.3, 0.22)
  tone(440, 880, 0.025, 0.36, 0.1)
  tone(587, 1175, 0.06, 0.4, 0.08)
}

export function shatterSound() {
  tone(196, 49, 0, 0.4, 0.4)
  tone(1175, 1760, 0.01, 0.36, 0.12)
  tone(1568, 1319, 0.04, 0.46, 0.08)
}

export function forceWaveSound() {
  tone(180, 55, 0, 0.42, 0.24)
  tone(440, 220, 0.012, 0.34, 0.12)
  tone(880, 660, 0.026, 0.26, 0.07)
}

export function crushSound() {
  tone(220, 55, 0, 0.25, 0.35)
  tone(1175, 880, 0, 0.27, 0.075)
  tone(1760, 1762, 0.02, 0.37, 0.04)
}

export function runeSound(mage: Mage) {
  const root = mage === 'Battlemage' ? 294 : mage === 'Pyromancer' ? 220 : 440
  tone(root, root * 2, 0, 0.26, 0.14)
  tone(root * 1.5, root * 3, 0.04, 0.33, 0.1)
  tone(root * 2, root / 3, 0.23, 0.32, 0.22)
}

export function impactSound(hit: boolean) {
  tone(196, 74, 0, 0.24, 0.16)
  if (hit) {
    tone(1175, 1175, 0, 0.42, 0.1)
    tone(1760, 1756, 0.04, 0.38, 0.065)
  }
}

export function warningSound() {
  tone(220, 550, 0, 0.55, 0.15)
  tone(330, 660, 0.1, 0.45, 0.08)
}

export function duelCueSound() {
  tone(233, 466, 0, 0.23, 0.12)
  tone(349, 698, 0.025, 0.22, 0.07)
}

export function hurtSound() {
  tone(145, 44, 0, 0.35, 0.35)
  tone(180, 60, 0.02, 0.3, 0.18)
}

export function rollSound() {
  tone(310, 110, 0, 0.25, 0.14)
}

export function burstSound() {
  tone(165, 660, 0, 0.23, 0.14)
  tone(330, 988, 0.03, 0.32, 0.07)
}

export function queueSound() {
  tone(294, 440, 0, 0.16, 0.09)
  tone(587, 880, 0.015, 0.23, 0.06)
}

export function unavailableSound() {
  tone(174, 123, 0, 0.1, 0.08)
}

export function clashSound() {
  tone(880, 1760, 0, 0.16, 0.13)
  tone(1318, 1318, 0.02, 0.32, 0.09)
  tone(1976, 1964, 0.04, 0.35, 0.05)
}

export function markSound() {
  tone(392, 785, 0, 0.5, 0.13)
  tone(587, 1175, 0.06, 0.72, 0.1)
}

export function armSound() {
  tone(587, 880, 0, 0.24, 0.06)
  tone(1175, 1760, 0.04, 0.32, 0.05)
}

export function detonationSound() {
  tone(1480, 196, 0, 0.12, 0.19)
  tone(110, 880, 0.02, 0.24, 0.22)
  tone(220, 1760, 0.03, 0.21, 0.09)
}

export function eruptionSound() {
  tone(78, 312, 0, 0.35, 0.32)
  tone(440, 1320, 0.03, 0.46, 0.16)
}

export function fireSound() {
  tone(146, 586, 0, 0.3, 0.18)
  tone(220, 880, 0, 0.3, 0.11)
  tone(510, 93, 0.3, 0.38, 0.29)
}

export function explosionSound() {
  tone(110, 30, 0, 0.45, 0.38)
  tone(294, 80, 0.01, 0.24, 0.2)
}

export function slamSound() {
  tone(165, 40, 0, 0.28, 0.5)
  tone(82, 55, 0.025, 0.44, 0.32)
  tone(988, 494, 0.04, 0.32, 0.11)
}
