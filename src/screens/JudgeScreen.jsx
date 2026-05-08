import { useState, useEffect, useRef } from 'react'
import { ref, onValue, update, get } from 'firebase/database'
import { db } from '../firebase'
import { G, rgb } from '../theme'
import { fmt } from '../utils'
import { initAudio, soundNoRep, soundVictory } from '../audio'
import Loader from '../components/Loader'

export default function JudgeScreen({ sessionId, initAthlete }) {
  const [session, setSession] = useState(null)
  const [started, setStarted] = useState(false)
  const [selected, setSelected] = useState(initAthlete || null)
  const [athlete, setAthlete] = useState(null)
  const [flash, setFlash] = useState(false)
  const [flashNR, setFlashNR] = useState(false)

  const prevFinished = useRef(false)

  // Écoute la session (pour la liste des athlètes + statut démarré)
  useEffect(() => {
    const unsub = onValue(ref(db, `sessions/${sessionId}`), (snap) => {
      if (snap.exists()) setSession(snap.val())
    })
    const unsubStarted = onValue(ref(db, `sessions/${sessionId}/started`), (snap) =>
      setStarted(!!snap.val())
    )
    return () => { unsub(); unsubStarted() }
  }, [sessionId])

  // Écoute l'athlète sélectionné
  useEffect(() => {
    if (!selected) { setAthlete(null); return }
    const unsub = onValue(ref(db, `sessions/${sessionId}/athletes/${selected}`), (snap) => {
      if (snap.exists()) setAthlete(snap.val())
    })
    return unsub
  }, [selected, sessionId])

  // Son de victoire quand l'athlète termine
  useEffect(() => {
    const finished = !!athlete?.finishTime
    if (finished && !prevFinished.current) soundVictory()
    prevFinished.current = finished
  }, [athlete?.finishTime])

  const startAll = () =>
    update(ref(db, `sessions/${sessionId}`), { started: true, startTime: Date.now() })

  // + : valide une répétition.
  // Pour les exercices unbroken, judgeTarget=2 (sécurité anti-appui accidentel).
  // Pour les autres, judgeTarget=targetReps (comptage normal).
  const addRep = async () => {
    if (!athlete || athlete.finishTime) return
    setFlash(true)
    setTimeout(() => setFlash(false), 100)

    const i = athlete.currentExercise || 0
    const ex = athlete.exercises[i]
    const next = (ex.completedReps || 0) + 1
    const judgeTarget = ex.judgeTarget ?? ex.targetReps
    const athleteRef = ref(db, `sessions/${sessionId}/athletes/${selected}`)

    if (next >= judgeTarget) {
      const upd = {
        [`exercises/${i}/completedReps`]: next,
        [`exercises/${i}/done`]: true,
      }
      if (i + 1 >= athlete.exercises.length) {
        // Dernier exercice → enregistre le temps final
        const startSnap = await get(ref(db, `sessions/${sessionId}/startTime`))
        upd.finishTime = Date.now() - startSnap.val()
      } else {
        upd.currentExercise = i + 1
      }
      await update(athleteRef, upd)
    } else {
      await update(athleteRef, { [`exercises/${i}/completedReps`]: next })
    }
  }

  // 🚩 : enregistre un no-rep
  const addNoRep = async () => {
    if (!athlete || athlete.finishTime) return
    soundNoRep()
    setFlashNR(true)
    setTimeout(() => setFlashNR(false), 120)

    const i = athlete.currentExercise || 0
    await update(ref(db, `sessions/${sessionId}/athletes/${selected}`), {
      noReps: (athlete.noReps || 0) + 1,
      [`exercises/${i}/noReps`]: (athlete.exercises[i]?.noReps || 0) + 1,
    })
  }

  // ── Sélecteur d'athlète ───────────────────────────────────────────────────
  if (!selected) {
    if (!session) return <Loader />
    const list = Object.entries(session.athletes || {}).map(([name, d]) => ({ name, ...d }))

    return (
      <div
        style={{
          minHeight: '100vh',
          background: G.bg,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
          padding: 28,
        }}
      >
        <div style={{ fontSize: 9, letterSpacing: 6, color: G.muted }}>SESSION {sessionId}</div>
        <div style={{ fontSize: 28, fontWeight: 900, letterSpacing: 2, color: G.text, marginBottom: 8 }}>
          QUI JUGEZ-VOUS ?
        </div>
        <div style={{ width: '100%', maxWidth: 420, display: 'grid', gap: 12 }}>
          {list.map((a) => (
            <button
              key={a.name}
              onClick={() => { initAudio(); setSelected(a.name) }}
              style={{
                background: G.surface,
                border: `2px solid ${a.color}`,
                borderRadius: 14,
                padding: '22px 28px',
                cursor: 'pointer',
                color: a.color,
                fontFamily: "'Barlow Condensed',sans-serif",
                fontSize: 30,
                fontWeight: 900,
                letterSpacing: 3,
                textAlign: 'center',
              }}
            >
              {a.name.toUpperCase()}
            </button>
          ))}
        </div>
        {!started && (
          <button
            onClick={startAll}
            style={{
              marginTop: 8,
              background: '#30D158',
              border: 'none',
              borderRadius: 10,
              color: '#000',
              fontFamily: "'Barlow Condensed',sans-serif",
              fontSize: 16,
              fontWeight: 900,
              letterSpacing: 3,
              padding: '14px 32px',
              cursor: 'pointer',
            }}
          >
            ▶ DÉMARRER LE BATTLE
          </button>
        )}
      </div>
    )
  }

  if (!athlete) return <Loader />

  const color = athlete.color
  const idx = athlete.currentExercise || 0
  const ex = athlete.exercises?.[idx]
  const finished = !!athlete.finishTime

  // ── Écran de fin ──────────────────────────────────────────────────────────
  if (finished) {
    return (
      <div
        className="full-screen"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: G.bg,
          gap: 16,
        }}
      >
        <div style={{ fontSize: 64, animation: 'victory-pop .5s cubic-bezier(.34,1.56,.64,1) both' }}>
          🏆
        </div>
        <div
          style={{
            fontSize: 36,
            fontWeight: 900,
            letterSpacing: 6,
            background: 'linear-gradient(135deg,#FFD60A,#30D158)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            animation: 'victory-pop .5s .12s cubic-bezier(.34,1.56,.64,1) both',
          }}
        >
          CIRCUIT TERMINÉ !
        </div>
        <div style={{ fontFamily: "'Share Tech Mono',monospace", fontSize: 44, color }}>
          {fmt(athlete.finishTime)}
        </div>
        <button
          onClick={() => setSelected(null)}
          style={{
            marginTop: 12,
            background: G.surface,
            border: `1px solid ${G.border}`,
            borderRadius: 8,
            color: G.muted,
            fontFamily: "'Barlow Condensed',sans-serif",
            fontSize: 13,
            letterSpacing: 2,
            padding: '10px 20px',
            cursor: 'pointer',
          }}
        >
          ← CHANGER D'ATHLÈTE
        </button>
      </div>
    )
  }

  // ── Vue juge : 2 boutons ──────────────────────────────────────────────────
  return (
    <div
      className="full-screen"
      style={{
        display: 'flex',
        flexDirection: 'column',
        background: flash ? `rgba(${rgb(color)},0.12)` : G.bg,
        transition: 'background .08s',
        userSelect: 'none',
        WebkitUserSelect: 'none',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '10px 14px',
          background: G.surface,
          borderBottom: `1px solid ${G.border}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
        }}
      >
        <button
          onClick={() => setSelected(null)}
          style={{
            background: 'transparent',
            border: 'none',
            color: G.muted,
            fontFamily: "'Barlow Condensed',sans-serif",
            fontSize: 12,
            letterSpacing: 2,
            cursor: 'pointer',
            padding: 0,
          }}
        >
          ← ATHLÈTE
        </button>
        <div style={{ fontSize: 9, letterSpacing: 3, color: G.muted }}>JUGE · {sessionId}</div>
        {!started ? (
          <button
            onClick={startAll}
            style={{
              background: '#30D158',
              border: 'none',
              borderRadius: 8,
              color: '#000',
              fontFamily: "'Barlow Condensed',sans-serif",
              fontSize: 13,
              fontWeight: 900,
              letterSpacing: 2,
              padding: '8px 14px',
              cursor: 'pointer',
            }}
          >
            ▶ START
          </button>
        ) : (
          <div style={{ width: 60 }} />
        )}
      </div>

      {/* 10% — Compteur compact */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 16px',
          background: `rgba(${rgb(color)},0.05)`,
          borderBottom: `1px solid ${G.border}`,
          gap: 12,
          flexShrink: 0,
          minHeight: 0,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 900, color, letterSpacing: 1, lineHeight: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {selected.toUpperCase()}
          </div>
          <div style={{ fontSize: 11, color: G.muted, letterSpacing: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {ex?.name?.toUpperCase()}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          {(athlete.noReps || 0) > 0 && (
            <div style={{ fontSize: 13, color: '#FF3B30', fontWeight: 700 }}>
              🚩 {athlete.noReps}
            </div>
          )}
          {ex?.isUnbroken && (
            <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: 2, color: '#FF9500' }}>
              ⚡ UB
            </div>
          )}
          <div style={{ fontFamily: "'Share Tech Mono',monospace", fontSize: 22, fontWeight: 700, color, lineHeight: 1 }}>
            {ex?.completedReps || 0}
            <span style={{ fontSize: 14, color: G.muted }}>/{ex?.judgeTarget ?? ex?.targetReps}</span>
          </div>
          <div style={{ fontSize: 10, color: G.muted, letterSpacing: 2 }}>
            EX {idx + 1}/{athlete.exercises?.length}
          </div>
        </div>
      </div>

      {/* 40% — Bouton NO-REP */}
      <button
        onClick={addNoRep}
        style={{
          flex: 4,
          background: flashNR ? 'rgba(255,59,48,0.28)' : 'rgba(255,59,48,0.08)',
          border: 'none',
          borderBottom: `1px solid ${G.border}`,
          color: '#FF3B30',
          fontFamily: "'Barlow Condensed',sans-serif",
          fontSize: 72,
          fontWeight: 900,
          lineHeight: 1,
          cursor: 'pointer',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          transition: 'background .08s',
          WebkitUserSelect: 'none',
          userSelect: 'none',
          flexShrink: 0,
          minHeight: 0,
        }}
      >
        🚩
        <span style={{ fontSize: 18, letterSpacing: 3, fontWeight: 700 }}>NO-REP</span>
      </button>

      {/* 50% — Bouton + */}
      <div style={{ flex: 5, display: 'flex', flexShrink: 0, minHeight: 0 }}>
        <button
          className="plus-btn"
          onClick={addRep}
          style={{
            flex: 1,
            background: flash ? `rgba(${rgb(color)},0.3)` : `rgba(${rgb(color)},0.1)`,
            border: 'none',
            borderTop: `3px solid ${color}`,
            color,
            fontFamily: "'Barlow Condensed',sans-serif",
            fontSize: 140,
            fontWeight: 900,
            lineHeight: 1,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'background .08s',
            WebkitUserSelect: 'none',
            userSelect: 'none',
          }}
        >
          +
        </button>
      </div>

    </div>
  )
}
