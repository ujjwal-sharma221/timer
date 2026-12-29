let sharedAudioContext: AudioContext | null = null

function getContext() {
  if (typeof window === 'undefined') return null
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  sharedAudioContext ??= new Ctx()
  if (sharedAudioContext.state === 'suspended') {
    void sharedAudioContext.resume().catch(() => undefined)
  }
  return sharedAudioContext
}

export function playCompletionChime() {
  const ctx = getContext()
  if (!ctx) return
  const now = ctx.currentTime
  const notes = [523.25, 659.25, 783.99]

  notes.forEach((frequency, index) => {
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(frequency, now + index * 0.14)

    gain.gain.setValueAtTime(0.0001, now + index * 0.14)
    gain.gain.exponentialRampToValueAtTime(0.08, now + index * 0.14 + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.14 + 0.65)

    oscillator.connect(gain)
    gain.connect(ctx.destination)
    oscillator.start(now + index * 0.14)
    oscillator.stop(now + index * 0.14 + 0.7)
  })
}
