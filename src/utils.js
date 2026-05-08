export function fmt(ms) {
  if (!ms && ms !== 0) return '--:--.--'
  const m = Math.floor(ms / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  const cs = Math.floor((ms % 1000) / 10)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`
}

export function genId() {
  return Math.random().toString(36).slice(2, 7).toUpperCase()
}
