const K = 32

function expected(eloA, eloB) {
  return 1 / (1 + Math.pow(10, (eloB - eloA) / 400))
}

export function computeElo1v1(eloA, eloB, outcome) {
  const e = expected(eloA, eloB)
  const s = outcome === 'win' ? 1 : outcome === 'loss' ? 0 : 0.5
  return Math.round(eloA + K * (s - e))
}

// ranked : [{id, elo}, ...] du 1er au dernier
// retourne un tableau de deltas dans le même ordre
export function computeEloMulti(ranked) {
  const n = ranked.length
  const deltas = new Array(n).fill(0)
  const kFactor = K / (n - 1)

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const e_ij = expected(ranked[i].elo, ranked[j].elo)
      const e_ji = expected(ranked[j].elo, ranked[i].elo)
      deltas[i] += Math.round(kFactor * (1 - e_ij))
      deltas[j] += Math.round(kFactor * (0 - e_ji))
    }
  }
  return deltas
}

export const DEFAULT_ELO = 1200

export const TIERS = [
  { label: 'ELITE',    min: 1800, color: '#FF3B30' },
  { label: 'PRO',      min: 1500, color: '#FF9500' },
  { label: 'ESPOIR',   min: 1350, color: '#38BDF8' },
  { label: 'DÉBUTANT', min: 0,    color: '#30D158' },
]

export function getTier(elo) {
  return TIERS.find(t => elo >= t.min) ?? TIERS[TIERS.length - 1]
}
