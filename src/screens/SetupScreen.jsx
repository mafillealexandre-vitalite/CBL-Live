import { useState, useEffect } from 'react'
import { ref, set, get } from 'firebase/database'
import { db } from '../firebase'
import { PALETTE, ATLAS_BLUE, G } from '../theme'
import { genId, fmt } from '../utils'
import { initAudio } from '../audio'
import QRBlock from '../components/QRBlock'
import QRCard from '../components/QRCard'
import { DEFAULT_ELO, getTier } from '../utils/elo'

// Exercices par défaut (circuit d'exemple)
const DEF_EX = [
  { name: '1 Muscle-up + 10 Push-up', isChain: true, reps: 1 },
  { name: '1 Muscle-up + 15 Push-up', isChain: true, reps: 1 },
  { name: '1 Muscle-up + 20 Push-up', isChain: true, reps: 1 },
  { name: '6 Pull-up + 6 Goblet Squat @16kg', isChain: true, reps: 1 },
  { name: '8 Pull-up + 9 Goblet Squat @16kg', isChain: true, reps: 1 },
  { name: '10 Pull-up + 12 Goblet Squat @16kg', isChain: true, reps: 1 },
  { name: '8 Pull-up + 9 Goblet Squat @16kg', isChain: true, reps: 1 },
  { name: '6 Pull-up + 6 Goblet Squat @16kg', isChain: true, reps: 1 },
]

// Mots-clés à ignorer lors du parsing d'un circuit collé
const SKIP =
  /(time\s*cap|qualifier|division|espoir|amateur|routine|wod\s*type|exemple|cbl\s*cup|^cbl$|^cbe$|finale|paris|open\s*qualifier|causthene|bater|^unbroken$)/i

function parseCircuit(text) {
  const rawLines = text.split(/\n/).map((l) => l.trim()).filter(Boolean)
  // Fusionner les lignes qui commencent par "+"
  const merged = []
  for (const line of rawLines) {
    if (line.startsWith('+') && merged.length > 0) merged[merged.length - 1] += ' ' + line
    else merged.push(line)
  }
  const items = []
  for (const line of merged) {
    const parts = line.split(/,\s+/)
    items.push(...parts.map((p) => p.trim()).filter(Boolean))
  }

  const parseSeg = (seg) => {
    seg = seg.trim()
    if (!seg) return null
    // Format : "30s Planche" ou "Planche 30s"
    const tS = seg.match(/^(\d+)s\s+(.+)$/i)
    if (tS) {
      const dur = parseInt(tS[1]), nm = tS[2].replace(/\s+/g, ' ').trim()
      if (nm.length > 1 && dur >= 1 && dur <= 3600) return { name: nm, isTime: true, reps: dur }
    }
    const tE = seg.match(/^(.+?)\s+(\d+)s$/i)
    if (tE) {
      const dur = parseInt(tE[2]), nm = tE[1].replace(/\s+/g, ' ').trim()
      if (nm.length > 1 && dur >= 1 && dur <= 3600) return { name: nm, isTime: true, reps: dur }
    }
    // Format normal : "15 Dips"
    const m = seg.match(/^(\d+)\s+(.+)$/)
    if (m) {
      const reps = parseInt(m[1])
      if (reps >= 1 && reps <= 500) {
        let name = m[2].replace(/\s+/g, ' ').trim()
        if (name.length > 1) return { name, reps }
      }
    }
    return null
  }

  const result = []
  for (let line of items) {
    if (SKIP.test(line)) continue
    line = line
      .replace(/\be(\d+)\s*[kK][gG]/g, '@$1 KG')
      .replace(/"/g, 's')
      .replace(/[#ơ]/g, '')
      .trim()
    if (!line) continue

    if (line.startsWith('*') && result.length > 0) {
      const s = parseSeg(line.slice(1).trim())
      if (s && !s.isTime) result[result.length - 1].fallback = { name: s.name, reps: s.reps }
      continue
    }

    // Détecter "unbroken" sur toute la ligne avant de splitter
    const isUnbroken = /\bunbroken\b/i.test(line)
    if (isUnbroken) line = line.replace(/\bunbroken\b/gi, '').replace(/\s+/g, ' ').trim()
    if (!line) continue

    // Exercice entre crochets : "[1 MU + 10 PU] x3"
    const bm = line.match(/^[\[\(]([^\]\)]+)[\]\)](.*)$/i)
    if (bm) {
      const inside = bm[1].trim()
      const after = bm[2]
      const multM = after.match(/[xX×]\s*(\d+)/)
      const reps = multM ? parseInt(multM[1]) : 1
      if (inside.includes(' + ')) {
        const steps = inside.split(/\s+\+\s+/).map(parseSeg).filter(Boolean)
        if (steps.length > 1) {
          const chainName = steps
            .map((s) => (s.isTime ? `${s.reps}s ${s.name}` : `${s.reps} ${s.name}`))
            .join(' + ')
          result.push({ name: chainName, isChain: true, reps, ...(isUnbroken ? { unbroken: true } : {}) })
          continue
        }
      }
      const wM = after.match(/@[\d.,]+\s*[kK][gG]/i)
      const name = (inside + (wM ? ' ' + wM[0].toUpperCase() : '')).replace(/\s+/g, ' ').trim()
      if (name.length > 1) result.push({ name, reps, ...(isUnbroken ? { unbroken: true } : {}) })
      continue
    }

    // Exercice composé : "1 MU + 10 PU"
    const segs = line.split(/\s+\+\s+/)
    if (segs.length > 1) {
      const steps = segs.map(parseSeg).filter(Boolean)
      if (steps.length > 0) {
        const chainName = steps
          .map((s) => (s.isTime ? `${s.reps}s ${s.name}` : `${s.reps} ${s.name}`))
          .join(' + ')
        result.push({ name: chainName, isChain: true, reps: 1, ...(isUnbroken ? { unbroken: true } : {}) })
      }
    } else {
      const s = parseSeg(segs[0])
      if (s) result.push({ ...s, ...(isUnbroken ? { unbroken: true } : {}) })
    }
  }
  return result.slice(0, 12)
}

function Label({ children }) {
  return (
    <div
      style={{
        fontSize: 11,
        letterSpacing: 4,
        color: G.muted,
        fontWeight: 700,
        borderLeft: `3px solid ${G.border}`,
        paddingLeft: 10,
        marginBottom: 14,
      }}
    >
      {children}
    </div>
  )
}

const CAP_OPTIONS = [
  { label: 'AUCUN', val: null },
  { label: '6 MIN', val: 360 },
  { label: '8 MIN', val: 480 },
  { label: '10 MIN', val: 600 },
]

const params = new URLSearchParams(window.location.search)
const urlFrom = params.get('from')

export default function SetupScreen() {
  const [n, setN] = useState(4)
  const [phase, setPhase] = useState('')
  const [athletes, setAthletes] = useState(PALETTE.map((c) => ({ name: '', color: c, athleteId: null, elo: DEFAULT_ELO })))
  const [exercises, setExercises] = useState(DEF_EX)
  const [newName, setNewName] = useState('')
  const [newReps, setNewReps] = useState(10)
  const [sessionId, setSessionId] = useState(null)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')
  const [pasteText, setPasteText] = useState('')
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasteError, setPasteError] = useState('')
  const [timeCap, setTimeCap] = useState(null)
  const [customCap, setCustomCap] = useState('')
  const [official, setOfficial] = useState(false)
  const [registre, setRegistre] = useState([])
  const [pickerOpen, setPickerOpen] = useState(null) // index de l'athlète en cours de sélection
  const [pickerSearch, setPickerSearch] = useState('')

  useEffect(() => {
    get(ref(db, 'athletes')).then(snap => {
      if (snap.exists()) {
        const list = Object.entries(snap.val()).map(([id, v]) => ({ id, ...v }))
        list.sort((a, b) => (b.elo ?? DEFAULT_ELO) - (a.elo ?? DEFAULT_ELO))
        setRegistre(list)
      }
    })
  }, [])

  // Charger les exercices de la session précédente si ?from=ID
  useEffect(() => {
    if (!urlFrom) return
    get(ref(db, `sessions/${urlFrom}/exercises`)).then((snap) => {
      if (snap.exists()) {
        const arr = snap.val()
        if (Array.isArray(arr) && arr.length > 0) setExercises(arr)
      }
    })
  }, [])

  const active = athletes.slice(0, n).filter((a) => a.name.trim())
  const canCreate = active.length >= 2 && exercises.length >= 1

  const importCircuit = () => {
    const result = parseCircuit(pasteText)
    if (result.length === 0) {
      setPasteError('Aucun exercice détecté. Vérifie que chaque ligne commence par un nombre.')
      return
    }
    setExercises(result)
    setPasteOpen(false)
    setPasteText('')
    setPasteError('')
  }

  const create = async () => {
    if (!canCreate) return
    setCreating(true)
    setCreateError('')
    try {
      const id = genId()

      // Modèle de données par exercice :
      //   targetReps  = objectif affiché sur l'écran principal (vraies reps)
      //   judgeTarget = nombre d'appuis sur + requis pour valider côté juge
      //                 → 2 si unbroken (sécurité anti-appui accidentel), sinon = targetReps
      //   isUnbroken  = flag pour différencier l'affichage
      const athleteData = Object.fromEntries(
        active.map((a) => [
          a.name,
          {
            color: a.color,
            athleteId: a.athleteId ?? null,
            eloAtStart: a.elo ?? DEFAULT_ELO,
            currentExercise: 0,
            finishTime: null,
            noReps: 0,
            exercises: exercises.map((ex) => {
              const targetReps = ex.isChain || ex.isTime ? 1 : Number(ex.reps)
              const judgeTarget = ex.unbroken ? 2 : targetReps
              return {
                name: ex.isTime ? `${ex.reps}s ${ex.name}` : ex.name,
                targetReps,
                judgeTarget,
                isUnbroken: !!ex.unbroken,
                completedReps: 0,
                done: false,
                noReps: 0,
              }
            }),
          },
        ])
      )

      await set(ref(db, `sessions/${id}`), {
        id,
        phase: phase || 'Battle',
        started: false,
        startTime: null,
        timeCap: timeCap || null,
        official: official,
        exercises,
        athletes: athleteData,
      })

      setSessionId(id)
    } catch (err) {
      setCreateError(
        'Erreur Firebase : ' + (err.message || 'vérifiez les règles de sécurité du projet cbl-cup')
      )
    } finally {
      setCreating(false)
    }
  }

  // ── Écran QR codes après création ─────────────────────────────────────────
  if (sessionId) {
    const base = window.location.origin + window.location.pathname
    const judgeUrl = (name) =>
      `${base}?mode=judge&session=${sessionId}&athlete=${encodeURIComponent(name)}`
    const screenUrl = `${base}?mode=screen&session=${sessionId}`

    return (
      <div style={{ minHeight: '100vh', background: G.bg, padding: '28px 20px', animation: 'fadein .4s ease' }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div style={{ fontSize: 10, letterSpacing: 6, color: G.muted, marginBottom: 6 }}>SESSION CRÉÉE</div>
          <div
            style={{
              fontSize: 56,
              fontWeight: 900,
              letterSpacing: 10,
              color: '#30D158',
              fontFamily: "'Share Tech Mono',monospace",
            }}
          >
            {sessionId}
          </div>
        </div>

        <div style={{ maxWidth: 760, margin: '0 auto', display: 'grid', gap: 16 }}>
          <Label>📱 QR CODES JUGES — scanne avec le téléphone</Label>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${Math.min(active.length, 3)}, 1fr)`,
              gap: 12,
            }}
          >
            {active.map((a) => (
              <QRCard key={a.name} name={a.name} color={a.color} url={judgeUrl(a.name)} />
            ))}
          </div>

          <div
            style={{
              background: G.surface,
              border: `1px solid ${G.border}`,
              borderRadius: 12,
              padding: 20,
              display: 'flex',
              alignItems: 'center',
              gap: 20,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ flexShrink: 0 }}>
              <div style={{ fontSize: 11, letterSpacing: 4, color: G.muted, marginBottom: 10 }}>
                🖥️ ÉCRAN PRINCIPAL
              </div>
              <QRBlock url={screenUrl} color={PALETTE[1]} />
            </div>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div
                style={{
                  fontFamily: 'monospace',
                  fontSize: 10,
                  color: PALETTE[1],
                  wordBreak: 'break-all',
                  marginBottom: 12,
                }}
              >
                {screenUrl}
              </div>
              <a
                href={screenUrl}
                style={{
                  display: 'inline-block',
                  background: `linear-gradient(135deg,#FF3B30,#0A84FF)`,
                  borderRadius: 10,
                  color: '#fff',
                  fontSize: 18,
                  fontWeight: 900,
                  letterSpacing: 4,
                  padding: '14px 32px',
                  textDecoration: 'none',
                }}
              >
                OUVRIR L'ÉCRAN →
              </a>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ── Formulaire de setup ────────────────────────────────────────────────────
  return (
    <div style={{ minHeight: '100vh', background: G.bg, padding: '28px 20px' }}>
      <div style={{ textAlign: 'center', marginBottom: 28 }}>
        <div style={{ fontSize: 10, letterSpacing: 6, color: G.muted, marginBottom: 6 }}>
          CALISTHENICS BATTLE LEAGUE
        </div>
        <div
          style={{
            fontSize: 36,
            fontWeight: 900,
            letterSpacing: 2,
            background: `linear-gradient(135deg,${PALETTE[0]},${PALETTE[1]},${PALETTE[2]})`,
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}
        >
          BATTLE SETUP
        </div>
      </div>

      <div style={{ maxWidth: 760, margin: '0 auto', display: 'grid', gap: 24 }}>

        {/* ① Nombre d'athlètes + phase */}
        <section>
          <Label>① ATHLÈTES &amp; PHASE</Label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8, marginBottom: 12 }}>
            {[2, 3, 4, 5].map((v) => (
              <button
                key={v}
                onClick={() => setN(v)}
                style={{
                  background: n === v ? `rgba(10,132,255,0.15)` : G.surface,
                  border: `1px solid ${n === v ? PALETTE[1] : G.border}`,
                  borderRadius: 8,
                  padding: 12,
                  cursor: 'pointer',
                  color: G.text,
                  fontFamily: "'Barlow Condensed',sans-serif",
                }}
              >
                <div style={{ fontSize: 26, fontWeight: 900, color: n === v ? PALETTE[1] : G.text }}>{v}</div>
                <div style={{ fontSize: 10, color: G.muted, letterSpacing: 1 }}>ATHLÈTES</div>
              </button>
            ))}
          </div>
          <input
            value={phase}
            onChange={(e) => setPhase(e.target.value)}
            placeholder="Phase (ex: Poule A, Finale…)"
            style={{
              width: '100%',
              background: G.surface,
              border: `1px solid ${G.border}`,
              borderRadius: 6,
              color: G.text,
              fontFamily: "'Barlow Condensed',sans-serif",
              fontSize: 14,
              padding: '10px 12px',
              outline: 'none',
            }}
          />
        </section>

        {/* ② Noms des athlètes */}
        <section>
          <Label>② NOM DES ATHLÈTES</Label>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(n, 3)},1fr)`, gap: 10 }}>
            {athletes.slice(0, n).map((a, i) => {
              const tier = getTier(a.elo ?? DEFAULT_ELO)
              return (
                <div key={i} style={{
                  background: G.surface, border: `1px solid ${G.border}`,
                  borderTop: `3px solid ${a.color}`, borderRadius: 8, padding: 14,
                }}>
                  <input
                    value={a.name}
                    onChange={(e) =>
                      setAthletes((prev) => prev.map((x, j) => (j === i ? { ...x, name: e.target.value, athleteId: null, elo: DEFAULT_ELO } : x)))
                    }
                    placeholder={`Athlète ${i + 1}`}
                    style={{
                      width: '100%', background: 'transparent', border: 'none',
                      borderBottom: `1px solid ${G.border}`, color: G.text,
                      fontFamily: "'Barlow Condensed',sans-serif", fontSize: 18,
                      fontWeight: 700, outline: 'none', paddingBottom: 4, marginBottom: 8,
                    }}
                  />
                  {/* ELO + picker registre */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    {a.athleteId ? (
                      <span style={{
                        fontSize: 10, color: tier.color, letterSpacing: 1, fontWeight: 700,
                        fontFamily: "'Share Tech Mono',monospace",
                      }}>
                        ELO {a.elo ?? DEFAULT_ELO} · {tier.label}
                      </span>
                    ) : (
                      <span style={{ fontSize: 9, color: G.muted, letterSpacing: 1 }}>
                        Non lié au registre
                      </span>
                    )}
                    {registre.length > 0 && (
                      <button
                        onClick={() => { setPickerOpen(i); setPickerSearch('') }}
                        style={{
                          background: `rgba(56,189,248,0.1)`, border: `1px solid ${ATLAS_BLUE}40`,
                          borderRadius: 4, color: ATLAS_BLUE,
                          fontFamily: "'Barlow Condensed',sans-serif", fontSize: 10,
                          fontWeight: 700, letterSpacing: 1, padding: '3px 8px', cursor: 'pointer',
                        }}
                      >
                        REGISTRE
                      </button>
                    )}
                  </div>
                  <input
                    type="color" value={a.color}
                    onChange={(e) =>
                      setAthletes((prev) => prev.map((x, j) => (j === i ? { ...x, color: e.target.value } : x)))
                    }
                  />
                </div>
              )
            })}
          </div>
        </section>

        {/* Modal picker registre */}
        {pickerOpen !== null && (
          <div style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)',
            zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
          }}>
            <div style={{
              background: G.surface, border: `1px solid ${G.border}`,
              borderRadius: 14, padding: 20, width: '100%', maxWidth: 400,
            }}>
              <div style={{ fontSize: 10, letterSpacing: 4, color: G.muted, marginBottom: 12 }}>
                CHOISIR DANS LE REGISTRE — Athlète {pickerOpen + 1}
              </div>
              <input
                autoFocus
                value={pickerSearch}
                onChange={e => setPickerSearch(e.target.value)}
                placeholder="Rechercher…"
                style={{
                  width: '100%', background: G.bg, border: `1px solid ${G.border}`,
                  borderRadius: 6, color: G.text,
                  fontFamily: "'Barlow Condensed',sans-serif", fontSize: 15,
                  padding: '8px 12px', outline: 'none', marginBottom: 12,
                }}
              />
              <div style={{ maxHeight: 300, overflowY: 'auto', display: 'grid', gap: 6 }}>
                {registre
                  .filter(r => r.name.toLowerCase().includes(pickerSearch.toLowerCase()))
                  .map(r => {
                    const t = getTier(r.elo ?? DEFAULT_ELO)
                    return (
                      <button key={r.id} onClick={() => {
                        setAthletes(prev => prev.map((x, j) => j === pickerOpen
                          ? { ...x, name: r.name, athleteId: r.id, elo: r.elo ?? DEFAULT_ELO }
                          : x
                        ))
                        setPickerOpen(null)
                      }} style={{
                        display: 'flex', alignItems: 'center', gap: 10,
                        background: G.bg, border: `1px solid ${G.border}`,
                        borderLeft: `3px solid ${t.color}`, borderRadius: 6,
                        padding: '10px 12px', cursor: 'pointer', textAlign: 'left',
                      }}>
                        <div style={{ flex: 1, fontSize: 14, fontWeight: 700, color: G.text }}>
                          {r.name}
                        </div>
                        <span style={{ fontSize: 9, color: t.color, letterSpacing: 1 }}>{t.label}</span>
                        <span style={{
                          fontFamily: "'Share Tech Mono',monospace", fontSize: 16,
                          color: t.color, fontWeight: 700,
                        }}>
                          {r.elo ?? DEFAULT_ELO}
                        </span>
                      </button>
                    )
                  })}
              </div>
              <button
                onClick={() => setPickerOpen(null)}
                style={{
                  marginTop: 12, width: '100%', background: G.border, border: 'none',
                  borderRadius: 6, color: G.muted,
                  fontFamily: "'Barlow Condensed',sans-serif", fontSize: 14,
                  fontWeight: 700, padding: 10, cursor: 'pointer',
                }}
              >
                ANNULER
              </button>
            </div>
          </div>
        )}

        {/* Modal coller un circuit */}
        {pasteOpen && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.8)',
              zIndex: 100,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
            }}
          >
            <div
              style={{
                background: G.surface,
                border: `1px solid ${G.border}`,
                borderRadius: 14,
                padding: 24,
                width: '100%',
                maxWidth: 520,
                display: 'grid',
                gap: 14,
              }}
            >
              <div style={{ fontSize: 11, letterSpacing: 4, color: G.muted }}>COLLER LE CIRCUIT</div>
              <div style={{ fontSize: 12, color: G.muted, lineHeight: 1.6 }}>
                Copie le texte de ton PDF et colle-le ici.
                <br />
                <span style={{ color: '#FFD60A' }}>Format attendu :</span> une ligne par exercice avec le nombre de reps.
                <br />
                <span style={{ fontFamily: 'monospace', fontSize: 11 }}>15 Dips | 1 Muscle-up + 10 Push-up | 30s Planche</span>
              </div>
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={'15 Dips\n1 Muscle-up + 10 Push-up\n30s Planche'}
                style={{
                  width: '100%',
                  height: 180,
                  background: G.bg,
                  border: `1px solid ${G.border}`,
                  borderRadius: 8,
                  color: G.text,
                  fontFamily: "'Barlow Condensed',sans-serif",
                  fontSize: 14,
                  padding: '10px 12px',
                  outline: 'none',
                  resize: 'vertical',
                }}
              />
              {pasteError && <div style={{ fontSize: 12, color: '#FF3B30' }}>{pasteError}</div>}
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  onClick={() => { setPasteOpen(false); setPasteText(''); setPasteError('') }}
                  style={{
                    flex: 1,
                    background: G.border,
                    border: 'none',
                    borderRadius: 8,
                    color: G.muted,
                    fontFamily: "'Barlow Condensed',sans-serif",
                    fontSize: 14,
                    fontWeight: 700,
                    padding: 12,
                    cursor: 'pointer',
                  }}
                >
                  ANNULER
                </button>
                <button
                  onClick={importCircuit}
                  disabled={!pasteText.trim()}
                  style={{
                    flex: 2,
                    background: pasteText.trim() ? `linear-gradient(135deg,${ATLAS_BLUE},#0284C7)` : G.border,
                    border: 'none',
                    borderRadius: 8,
                    color: pasteText.trim() ? '#000' : G.muted,
                    fontFamily: "'Barlow Condensed',sans-serif",
                    fontSize: 14,
                    fontWeight: 900,
                    letterSpacing: 2,
                    padding: 12,
                    cursor: pasteText.trim() ? 'pointer' : 'not-allowed',
                  }}
                >
                  IMPORTER →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ③ Circuit */}
        <section>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <Label>③ CIRCUIT ({exercises.length}/12)</Label>
            <button
              onClick={() => setPasteOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: `rgba(56,189,248,0.12)`,
                border: `1px solid ${ATLAS_BLUE}`,
                borderRadius: 6,
                padding: '6px 14px',
                cursor: 'pointer',
                color: ATLAS_BLUE,
                fontFamily: "'Barlow Condensed',sans-serif",
                fontSize: 12,
                fontWeight: 700,
                letterSpacing: 2,
                whiteSpace: 'nowrap',
              }}
            >
              📋 COLLER UN CIRCUIT
            </button>
          </div>

          <div style={{ display: 'grid', gap: 6 }}>
            {exercises.map((ex, i) => (
              <div
                key={i}
                style={{
                  background: G.surface,
                  border: `1px solid ${G.border}`,
                  borderLeft: `3px solid ${ex.fallback ? '#FF9500' : G.border}`,
                  borderRadius: 6,
                  padding: '8px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <span style={{ fontFamily: 'monospace', fontSize: 10, color: G.muted, width: 20 }}>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <div style={{ flex: 1 }}>
                  <input
                    value={ex.name}
                    onChange={(e) =>
                      setExercises((prev) => prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))
                    }
                    style={{
                      width: '100%',
                      background: 'transparent',
                      border: 'none',
                      color: G.text,
                      fontFamily: "'Barlow Condensed',sans-serif",
                      fontSize: 15,
                      fontWeight: 600,
                      outline: 'none',
                    }}
                  />
                  {ex.fallback && (
                    <div style={{ fontSize: 10, color: '#FF9500', marginTop: 2 }}>
                      ↳ Fallback : {ex.fallback.reps} {ex.fallback.name}
                    </div>
                  )}
                </div>
                {ex.isChain ? (
                  <span style={{ fontFamily: "'Share Tech Mono',monospace", fontSize: 10, color: '#FF9500' }}>
                    ⛓ CHAÎNE
                  </span>
                ) : (
                  <>
                    <button
                      onClick={() =>
                        setExercises((prev) =>
                          prev.map((x, j) => (j === i ? { ...x, reps: Math.max(1, x.reps - 1) } : x))
                        )
                      }
                      style={{ background: G.border, border: 'none', borderRadius: 4, color: G.text, width: 26, height: 26, cursor: 'pointer', fontSize: 16, fontFamily: 'monospace' }}
                    >
                      −
                    </button>
                    <span
                      style={{
                        fontFamily: "'Share Tech Mono',monospace",
                        fontSize: ex.isTime ? 11 : 16,
                        fontWeight: 700,
                        color: ex.isTime ? '#0A84FF' : '#FFD60A',
                        width: ex.isTime ? 52 : 34,
                        textAlign: 'center',
                      }}
                    >
                      {ex.isTime ? `⏱ ${ex.reps}s` : ex.reps}
                    </span>
                    <button
                      onClick={() =>
                        setExercises((prev) =>
                          prev.map((x, j) => (j === i ? { ...x, reps: x.reps + 1 } : x))
                        )
                      }
                      style={{ background: G.border, border: 'none', borderRadius: 4, color: G.text, width: 26, height: 26, cursor: 'pointer', fontSize: 16, fontFamily: 'monospace' }}
                    >
                      +
                    </button>
                  </>
                )}
                <button
                  onClick={() => setExercises((prev) => prev.filter((_, j) => j !== i))}
                  style={{ background: 'transparent', border: 'none', color: '#FF3B30', cursor: 'pointer', fontSize: 13, padding: '2px 4px' }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>

          {exercises.length < 12 && (
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newName.trim()) {
                    setExercises((prev) => [...prev, { name: newName.trim(), reps: newReps }])
                    setNewName('')
                  }
                }}
                placeholder="Nouvel exercice…"
                style={{
                  flex: 1,
                  background: G.surface,
                  border: `1px solid ${G.border}`,
                  borderRadius: 6,
                  color: G.text,
                  fontFamily: "'Barlow Condensed',sans-serif",
                  fontSize: 14,
                  padding: '8px 12px',
                  outline: 'none',
                }}
              />
              <input
                type="number"
                value={newReps}
                onChange={(e) => setNewReps(parseInt(e.target.value) || 1)}
                min="1"
                style={{
                  width: 68,
                  background: G.surface,
                  border: `1px solid ${G.border}`,
                  borderRadius: 6,
                  color: '#FFD60A',
                  fontFamily: "'Share Tech Mono',monospace",
                  fontSize: 14,
                  fontWeight: 700,
                  padding: 8,
                  outline: 'none',
                  textAlign: 'center',
                }}
              />
              <button
                onClick={() => {
                  if (!newName.trim()) return
                  setExercises((prev) => [...prev, { name: newName.trim(), reps: newReps }])
                  setNewName('')
                }}
                style={{
                  background: G.border,
                  border: 'none',
                  borderRadius: 6,
                  color: G.text,
                  fontFamily: "'Barlow Condensed',sans-serif",
                  fontSize: 14,
                  fontWeight: 700,
                  padding: '8px 16px',
                  cursor: 'pointer',
                }}
              >
                + ADD
              </button>
            </div>
          )}
        </section>

        {/* ④ Time cap */}
        <section>
          <Label>④ TIME CAP</Label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8, marginBottom: 10 }}>
            {CAP_OPTIONS.map(({ label, val }) => (
              <button
                key={label}
                onClick={() => { setTimeCap(val); setCustomCap('') }}
                style={{
                  background: timeCap === val && customCap === '' ? 'rgba(255,214,10,0.18)' : G.surface,
                  border: `1px solid ${timeCap === val && customCap === '' ? PALETTE[3] : G.border}`,
                  borderRadius: 8,
                  padding: '12px 6px',
                  cursor: 'pointer',
                  color: timeCap === val && customCap === '' ? PALETTE[3] : G.text,
                  fontFamily: "'Barlow Condensed',sans-serif",
                  fontSize: 14,
                  fontWeight: 700,
                  letterSpacing: 1,
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input
              type="number"
              value={customCap}
              onChange={(e) => {
                setCustomCap(e.target.value)
                setTimeCap(e.target.value ? parseInt(e.target.value) * 60 || null : null)
              }}
              placeholder="Autre (minutes)"
              style={{
                flex: 1,
                background: G.surface,
                border: `1px solid ${customCap ? PALETTE[3] : G.border}`,
                borderRadius: 6,
                color: customCap ? PALETTE[3] : G.text,
                fontFamily: "'Barlow Condensed',sans-serif",
                fontSize: 14,
                padding: '10px 12px',
                outline: 'none',
              }}
            />
            {timeCap && (
              <div style={{ fontSize: 12, color: PALETTE[3], fontWeight: 700, whiteSpace: 'nowrap' }}>
                ⏱ {Math.floor(timeCap / 60)} MIN
              </div>
            )}
          </div>
        </section>

        {/* ⑤ Battle officiel */}
        <section>
          <Label>⑤ STATUT ELO</Label>
          <button
            onClick={() => setOfficial(v => !v)}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              background: official ? 'rgba(255,214,10,0.1)' : G.surface,
              border: `1px solid ${official ? '#FFD60A' : G.border}`,
              borderRadius: 8, padding: '14px 16px', cursor: 'pointer',
            }}
          >
            <div style={{ textAlign: 'left' }}>
              <div style={{
                fontFamily: "'Barlow Condensed',sans-serif", fontSize: 16, fontWeight: 900,
                letterSpacing: 2, color: official ? '#FFD60A' : G.muted,
              }}>
                {official ? '★ BATTLE OFFICIEL' : 'BATTLE AMICAL'}
              </div>
              <div style={{ fontSize: 11, color: G.muted, marginTop: 2 }}>
                {official
                  ? 'Ce résultat sera comptabilisé dans le classement ELO national'
                  : 'Ce battle ne modifie pas l\'ELO des athlètes'}
              </div>
            </div>
            <div style={{
              width: 44, height: 24, borderRadius: 12,
              background: official ? '#FFD60A' : G.border,
              position: 'relative', transition: 'background .2s', flexShrink: 0,
            }}>
              <div style={{
                position: 'absolute', top: 3, left: official ? 23 : 3,
                width: 18, height: 18, borderRadius: '50%', background: '#fff',
                transition: 'left .2s',
              }} />
            </div>
          </button>
        </section>

        {!canCreate && (
          <div style={{ textAlign: 'center', fontSize: 13, color: G.muted, letterSpacing: 1 }}>
            👥 Remplis au moins 2 noms d'athlètes pour continuer
          </div>
        )}

        <button
          onClick={() => { initAudio(); create() }}
          disabled={!canCreate || creating}
          style={{
            width: '100%',
            padding: 18,
            background: canCreate ? `linear-gradient(135deg,${ATLAS_BLUE},#0284C7)` : G.surface,
            border: 'none',
            borderRadius: 10,
            color: canCreate ? '#000' : G.muted,
            fontFamily: "'Barlow Condensed',sans-serif",
            fontSize: 22,
            fontWeight: 900,
            letterSpacing: 6,
            cursor: canCreate ? 'pointer' : 'not-allowed',
          }}
        >
          {creating ? 'CRÉATION…' : 'CRÉER LA SESSION →'}
        </button>

        {createError && (
          <div style={{
            background: 'rgba(255,59,48,0.1)', border: '2px solid #FF3B30',
            borderRadius: 8, padding: '14px 16px', fontSize: 14, color: '#FF3B30', fontWeight: 700,
          }}>
            {createError}
          </div>
        )}

        {/* Liens ELO */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 20, paddingTop: 4 }}>
          <a href="/?mode=leaderboard" style={{ color: G.muted, fontSize: 10, letterSpacing: 3 }}>
            🏆 CLASSEMENT NATIONAL
          </a>
          <a href="/?mode=admin" style={{ color: G.muted, fontSize: 10, letterSpacing: 3 }}>
            ⚙ REGISTRE ATHLÈTES
          </a>
        </div>
      </div>
    </div>
  )
}
