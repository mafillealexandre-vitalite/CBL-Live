import { useState, useEffect } from 'react'
import { ref, get, set, update, remove } from 'firebase/database'
import { db } from '../firebase'
import { G } from '../theme'
import { DEFAULT_ELO, getTier, TIERS } from '../utils/elo'

function genAthleteId() {
  return Math.random().toString(36).slice(2, 9)
}

function TierBadge({ elo }) {
  const t = getTier(elo)
  return (
    <span style={{
      padding: '2px 8px', borderRadius: 20, fontSize: 9, fontWeight: 700,
      letterSpacing: 2, border: `1px solid ${t.color}40`,
      color: t.color, background: `${t.color}15`,
    }}>
      {t.label}
    </span>
  )
}

export default function AdminScreen() {
  const [athletes, setAthletes] = useState([])
  const [loading, setLoading] = useState(true)
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(null) // {id, elo}

  const load = () => {
    get(ref(db, 'athletes')).then(snap => {
      if (snap.exists()) {
        const data = snap.val()
        const list = Object.entries(data).map(([id, v]) => ({ id, ...v }))
        list.sort((a, b) => (b.elo ?? DEFAULT_ELO) - (a.elo ?? DEFAULT_ELO))
        setAthletes(list)
      } else {
        setAthletes([])
      }
      setLoading(false)
    })
  }

  useEffect(() => { load() }, [])

  const addAthlete = async () => {
    const name = newName.trim()
    if (!name) return
    setAdding(true)
    const id = genAthleteId()
    await set(ref(db, `athletes/${id}`), {
      name,
      elo: DEFAULT_ELO,
      wins: 0,
      losses: 0,
      battles: 0,
    })
    setNewName('')
    setAdding(false)
    load()
  }

  const deleteAthlete = async (id) => {
    if (!window.confirm('Supprimer cet athlète du registre ?')) return
    await remove(ref(db, `athletes/${id}`))
    load()
  }

  const saveElo = async (id, elo) => {
    await update(ref(db, `athletes/${id}`), { elo: Number(elo) })
    setEditing(null)
    load()
  }

  return (
    <div style={{ minHeight: '100vh', background: G.bg, padding: '28px 20px' }}>
      <div style={{ maxWidth: 600, margin: '0 auto' }}>

        {/* Header */}
        <div style={{ marginBottom: 28 }}>
          <div style={{ fontSize: 10, letterSpacing: 6, color: G.muted, marginBottom: 4 }}>
            CBL LIVE · ADMIN
          </div>
          <div style={{ fontSize: 28, fontWeight: 900, letterSpacing: 2, color: G.text }}>
            REGISTRE NATIONAL
          </div>
          <div style={{ fontSize: 11, color: G.muted, marginTop: 4 }}>
            {athletes.length} athlète{athletes.length > 1 ? 's' : ''} enregistré{athletes.length > 1 ? 's' : ''}
          </div>
        </div>

        {/* Légende tiers */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
          {TIERS.map(t => (
            <div key={t.label} style={{
              padding: '3px 10px', borderRadius: 20, fontSize: 9, fontWeight: 700, letterSpacing: 2,
              border: `1px solid ${t.color}40`, color: t.color, background: `${t.color}15`,
            }}>
              {t.label} {t.min > 0 ? `${t.min}+` : `<1350`}
            </div>
          ))}
        </div>

        {/* Ajouter un athlète */}
        <div style={{
          background: G.surface, border: `1px solid ${G.border}`,
          borderRadius: 10, padding: 16, marginBottom: 20,
        }}>
          <div style={{ fontSize: 10, letterSpacing: 4, color: G.muted, marginBottom: 10 }}>
            AJOUTER UN ATHLÈTE
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              value={newName}
              onChange={e => setNewName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && addAthlete()}
              placeholder="Prénom Nom"
              style={{
                flex: 1, background: G.bg, border: `1px solid ${G.border}`,
                borderRadius: 6, color: G.text,
                fontFamily: "'Barlow Condensed',sans-serif", fontSize: 16,
                padding: '10px 12px', outline: 'none',
              }}
            />
            <button
              onClick={addAthlete}
              disabled={!newName.trim() || adding}
              style={{
                background: newName.trim() ? '#30D158' : G.border,
                border: 'none', borderRadius: 6,
                color: newName.trim() ? '#000' : G.muted,
                fontFamily: "'Barlow Condensed',sans-serif",
                fontSize: 14, fontWeight: 900, letterSpacing: 2,
                padding: '10px 18px', cursor: newName.trim() ? 'pointer' : 'not-allowed',
              }}
            >
              + AJOUTER
            </button>
          </div>
          <div style={{ fontSize: 10, color: G.muted, marginTop: 6 }}>
            ELO de départ : {DEFAULT_ELO} (Débutant)
          </div>
        </div>

        {/* Liste */}
        {loading && (
          <div style={{ textAlign: 'center', padding: 40, color: G.muted, fontSize: 12 }}>
            CHARGEMENT…
          </div>
        )}

        {!loading && athletes.length === 0 && (
          <div style={{ textAlign: 'center', padding: 40, color: G.muted, fontSize: 12, letterSpacing: 2 }}>
            AUCUN ATHLÈTE — ajoutez le premier ci-dessus
          </div>
        )}

        <div style={{ display: 'grid', gap: 8 }}>
          {athletes.map((a, i) => {
            const isEditing = editing?.id === a.id
            return (
              <div key={a.id} style={{
                background: G.surface, border: `1px solid ${G.border}`,
                borderLeft: `3px solid ${getTier(a.elo ?? DEFAULT_ELO).color}`,
                borderRadius: 8, padding: '12px 14px',
                display: 'flex', alignItems: 'center', gap: 12,
              }}>
                {/* Rang */}
                <div style={{
                  fontFamily: "'Share Tech Mono',monospace",
                  fontSize: i < 3 ? 18 : 13,
                  color: i === 0 ? '#FFD60A' : i === 1 ? '#94A3B8' : i === 2 ? '#CD7C36' : G.muted,
                  minWidth: 24, textAlign: 'center',
                }}>
                  {i < 3 ? ['🥇','🥈','🥉'][i] : i + 1}
                </div>

                {/* Nom + stats */}
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, color: G.text, letterSpacing: 1 }}>
                    {a.name}
                  </div>
                  <div style={{ fontSize: 10, color: G.muted, marginTop: 2 }}>
                    {a.battles ?? 0} battles · {a.wins ?? 0}V {a.losses ?? 0}D
                  </div>
                </div>

                {/* Tier badge */}
                <TierBadge elo={a.elo ?? DEFAULT_ELO} />

                {/* ELO */}
                {isEditing ? (
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <input
                      type="number"
                      defaultValue={a.elo ?? DEFAULT_ELO}
                      onChange={e => setEditing({ id: a.id, elo: e.target.value })}
                      style={{
                        width: 70, background: G.bg, border: `1px solid ${G.border}`,
                        borderRadius: 4, color: '#FFD60A',
                        fontFamily: "'Share Tech Mono',monospace", fontSize: 14,
                        padding: '4px 8px', outline: 'none', textAlign: 'center',
                      }}
                    />
                    <button onClick={() => saveElo(a.id, editing.elo)}
                      style={{ background: '#30D158', border: 'none', borderRadius: 4, color: '#000', padding: '4px 8px', cursor: 'pointer', fontSize: 12, fontWeight: 700 }}>
                      OK
                    </button>
                    <button onClick={() => setEditing(null)}
                      style={{ background: G.border, border: 'none', borderRadius: 4, color: G.muted, padding: '4px 8px', cursor: 'pointer', fontSize: 12 }}>
                      ✕
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setEditing({ id: a.id, elo: a.elo ?? DEFAULT_ELO })}
                    style={{
                      fontFamily: "'Share Tech Mono',monospace", fontSize: 20,
                      fontWeight: 700, color: getTier(a.elo ?? DEFAULT_ELO).color,
                      background: 'transparent', border: 'none', cursor: 'pointer', padding: 0,
                    }}
                    title="Cliquer pour modifier l'ELO"
                  >
                    {a.elo ?? DEFAULT_ELO}
                  </button>
                )}

                {/* Supprimer */}
                <button
                  onClick={() => deleteAthlete(a.id)}
                  style={{
                    background: 'transparent', border: 'none',
                    color: '#FF3B30', cursor: 'pointer', fontSize: 14, padding: '2px 4px',
                  }}
                  title="Supprimer du registre"
                >
                  ✕
                </button>
              </div>
            )
          })}
        </div>

        {/* Lien retour */}
        <div style={{ textAlign: 'center', marginTop: 32 }}>
          <a href="/" style={{ color: G.muted, fontSize: 11, letterSpacing: 3 }}>
            ← RETOUR AU SETUP
          </a>
          <span style={{ color: G.border, margin: '0 12px' }}>·</span>
          <a href="/?mode=leaderboard" style={{ color: G.muted, fontSize: 11, letterSpacing: 3 }}>
            CLASSEMENT NATIONAL →
          </a>
        </div>
      </div>
    </div>
  )
}
