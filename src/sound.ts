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

export function refractionSound() {
  tone(392, 784, 0, 0.26, 0.16)
  tone(1175, 587, 0.02, 0.37, 0.08)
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

export function splitSound() {
  tone(587, 880, 0, 0.24, 0.06)
  tone(1175, 1760, 0.04, 0.32, 0.05)
}

export function slamSound() {
  tone(165, 40, 0, 0.28, 0.5)
  tone(82, 55, 0.025, 0.44, 0.32)
  tone(988, 494, 0.04, 0.32, 0.11)
}
