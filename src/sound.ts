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

export function castSound() {
  tone(330, 988, 0, 0.18, 0.12)
  tone(660, 1320, 0.018, 0.2, 0.05)
  tone(294, 147, 0.045, 0.38, 0.24)
  tone(587, 587, 0.06, 0.55, 0.09)
  tone(880, 884, 0.085, 0.58, 0.06)
  tone(1175, 1169, 0.12, 0.62, 0.035)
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

export function hurtSound() {
  tone(145, 44, 0, 0.35, 0.35)
  tone(180, 60, 0.02, 0.3, 0.18)
}

export function rollSound() {
  tone(310, 110, 0, 0.25, 0.14)
}
