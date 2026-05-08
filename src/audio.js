let _actx = null

function getACtx() {
  if (!_actx) _actx = new (window.AudioContext || window.webkitAudioContext)()
  if (_actx.state === 'suspended') _actx.resume()
  return _actx
}

function osc(ctx, freq, type, t, dur, gain) {
  try {
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.connect(g)
    g.connect(ctx.destination)
    o.type = type
    o.frequency.value = freq
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(gain, t + 0.005)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.start(t)
    o.stop(t + dur + 0.01)
  } catch {}
}

// Doit être appelé sur un geste utilisateur pour débloquer l'AudioContext
export function initAudio() {
  getACtx()
}

export function soundNoRep() {
  try {
    const ctx = getACtx()
    const t = ctx.currentTime
    const len = Math.floor(ctx.sampleRate * 0.14)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let k = 0; k < len; k++) d[k] = (Math.random() * 2 - 1) * Math.exp((-k / len) * 7)
    const src = ctx.createBufferSource()
    src.buffer = buf
    const gn = ctx.createGain()
    src.connect(gn)
    gn.connect(ctx.destination)
    gn.gain.setValueAtTime(0.7, t)
    gn.gain.exponentialRampToValueAtTime(0.001, t + 0.14)
    src.start(t)
    const o2 = ctx.createOscillator()
    const g2 = ctx.createGain()
    o2.connect(g2)
    g2.connect(ctx.destination)
    o2.type = 'sine'
    o2.frequency.setValueAtTime(240, t)
    o2.frequency.exponentialRampToValueAtTime(55, t + 0.28)
    g2.gain.setValueAtTime(0.6, t)
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.3)
    o2.start(t)
    o2.stop(t + 0.31)
  } catch {}
}

export function soundVictory() {
  try {
    const ctx = getACtx()
    const t = ctx.currentTime
    ;[261.63, 329.63, 392, 523.25, 659.25, 783.99].forEach((f, i) =>
      osc(ctx, f, 'sine', t + i * 0.11, 0.48, 0.32)
    )
    ;[523.25, 659.25, 783.99, 1046.5].forEach((f) => osc(ctx, f, 'sine', t + 0.75, 1.1, 0.2))
  } catch {}
}
