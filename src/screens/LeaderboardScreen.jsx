import { useState, useEffect } from 'react'
import { ref, get } from 'firebase/database'
import { db } from '../firebase'
import { G } from '../theme'
import { DEFAULT_ELO, getTier, TIERS } from '../utils/elo'

export default function LeaderboardScreen() {
  const [athletes, setAthletes] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('ALL')

  useEffect(() => {
    get(ref(db, 'athletes')).then(snap => {
      if (snap.exists()) {
        const list = Object.entries(snap.val()).map(([id, v]) => ({ id, ...v }))
        list.sort((a, b) => (b.elo ?? DEFAULT_ELO) - (a.elo ?? DEFAULT_ELO))
        setAthletes(list)
      }
      setLoading(false)
    })
  }, [])

  const filtered = filter === 'ALL'
    ? athletes
    : athletes.filter(a => getTier(a.elo ?? DEFAULT_ELO).label === filter)

  return (
    <div style={{ minHeight: '100vh', background: G.bg, padding: '28px 20px' }}>
      <div style={{ maxWidth: 600, margin: '0 auto' }}>

        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{ fontSize: 10, letterSpacing: 6, color: G.muted, marginBottom: 6 }}>
            CALISTHENICS BATTLE LEAGUE
          </div>
          <div style={{
            fontSize: 36, fontWeight: 900, letterSpacing: 4,
            color: G.text, fontFamily: "'Barlow Condensed',sans-serif",
          }}>
            CLASSEMENT NATIONAL
          </div>
          <div style={{ fontSize: 10, color: G.muted, letterSpacing: 3, marginTop: 4 }}>
            ELO GLOBAL · {athletes.length} ATHLÈTES
          </div>
        </div>

        {/* Filtres par tier */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20, justifyContent: 'center' }}>
          {['ALL', ...TIERS.map(t => t.label)].map(label => {
            const tier = TIERS.find(t => t.label === label)
            const active = filter === label
            return (
              <button key={label} onClick={() => setFilter(label)} style={{
                padding: '5px 14px', borderRadius: 20, cursor: 'pointer',
                border: `1px solid ${active ? (tier?.color ?? G.text) : G.border}`,
                background: active ? `${(tier?.color ?? G.text)}15` : G.surface,
                color: active ? (tier?.color ?? G.text) : G.muted,
                fontFamily: "'Barlow Condensed',sans-serif",
                fontSize: 11, fontWeight: 700, letterSpacing: 2,
              }}>
                {label === 'ALL' ? 'TOUS' : label}
              </button>
            )
          })}
        </div>

        {/* Podium top 3 */}
        {filter === 'ALL' && athletes.length >= 3 && (
          <div style={{
            display: 'flex', justifyContent: 'center', alignItems: 'flex-end',
            gap: 10, marginBottom: 28,
          }}>
            {[athletes[1], athletes[0], athletes[2]].map((a, pos) => {
              if (!a) return <div key={pos} style={{ width: 100 }} />
              const rank = pos === 1 ? 0 : pos === 0 ? 1 : 2
              const heights = [90, 120, 70]
              const tier = getTier(a.elo ?? DEFAULT_ELO)
              return (
                <div key={a.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 110 }}>
                  <div style={{ fontSize: 26, marginBottom: 4 }}>{['🥇','🥈','🥉'][rank]}</div>
                  <div style={{
                    fontSize: 13, fontWeight: 900, color: tier.color,
                    letterSpacing: 1, textAlign: 'center',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%',
                  }}>
                    {a.name.toUpperCase()}
                  </div>
                  <div style={{
                    fontFamily: "'Share Tech Mono',monospace", fontSize: 18,
                    color: tier.color, margin: '4px 0 8px',
                  }}>
                    {a.elo ?? DEFAULT_ELO}
                  </div>
                  <div style={{
                    width: '100%', height: heights[pos],
                    background: `${tier.color}15`, border: `2px solid ${tier.color}`,
                    borderRadius: '6px 6px 0 0',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <span style={{ fontSize: 30, fontWeight: 900, color: tier.color,
                      fontFamily: "'Share Tech Mono',monospace" }}>{rank + 1}</span>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Liste */}
        {loading && (
          <div style={{ textAlign: 'center', padding: 40, color: G.muted, fontSize: 12, letterSpacing: 2 }}>
            CHARGEMENT…
          </div>
        )}

        {!loading && filtered.length === 0 && (
          <div style={{ textAlign: 'center', padding: 40, color: G.muted, fontSize: 12, letterSpacing: 2 }}>
            AUCUN ATHLÈTE DANS CE TIER
          </div>
        )}

        <div style={{ display: 'grid', gap: 6 }}>
          {filtered.map((a, i) => {
            const globalRank = athletes.indexOf(a) + 1
            const tier = getTier(a.elo ?? DEFAULT_ELO)
            const winRate = a.battles > 0 ? Math.round((a.wins / a.battles) * 100) : null

            return (
              <div key={a.id} style={{
                display: 'flex', alignItems: 'center', gap: 12,
                padding: '12px 14px', marginBottom: 0,
                background: globalRank <= 3 ? `${tier.color}08` : G.surface,
                border: `1px solid ${globalRank <= 3 ? tier.color + '30' : G.border}`,
                borderRadius: 10,
                borderLeft: `3px solid ${tier.color}`,
              }}>
                {/* Rang */}
                <div style={{
                  fontFamily: "'Share Tech Mono',monospace",
                  fontSize: globalRank <= 3 ? 18 : 13,
                  color: globalRank === 1 ? '#FFD60A' : globalRank === 2 ? '#94A3B8' : globalRank === 3 ? '#CD7C36' : G.muted,
                  minWidth: 28, textAlign: 'center',
                }}>
                  {globalRank <= 3 ? ['🥇','🥈','🥉'][globalRank - 1] : globalRank}
                </div>

                {/* Nom + stats */}
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, color: G.text, letterSpacing: 1 }}>
                    {a.name}
                  </div>
                  <div style={{ fontSize: 9, color: G.muted, marginTop: 2, letterSpacing: 1 }}>
                    {a.battles ?? 0} battles
                    {a.wins > 0 || a.losses > 0 ? ` · ${a.wins ?? 0}V ${a.losses ?? 0}D` : ''}
                    {winRate !== null ? ` · ${winRate}% victoires` : ''}
                  </div>
                </div>

                {/* Tier badge */}
                <span style={{
                  padding: '2px 8px', borderRadius: 20, fontSize: 8, fontWeight: 700, letterSpacing: 2,
                  border: `1px solid ${tier.color}40`, color: tier.color, background: `${tier.color}15`,
                }}>
                  {tier.label}
                </span>

                {/* ELO */}
                <div style={{ textAlign: 'right' }}>
                  <div style={{
                    fontFamily: "'Share Tech Mono',monospace",
                    fontSize: 22, color: tier.color, lineHeight: 1,
                  }}>
                    {a.elo ?? DEFAULT_ELO}
                  </div>
                  <div style={{ fontSize: 8, color: G.muted, letterSpacing: 1, marginTop: 2 }}>ELO</div>
                </div>
              </div>
            )
          })}
        </div>

        {/* Liens */}
        <div style={{ textAlign: 'center', marginTop: 32, display: 'flex', justifyContent: 'center', gap: 20 }}>
          <a href="/" style={{ color: G.muted, fontSize: 11, letterSpacing: 3 }}>← SETUP</a>
          <a href="/?mode=admin" style={{ color: G.muted, fontSize: 11, letterSpacing: 3 }}>ADMIN →</a>
        </div>
      </div>
    </div>
  )
}
