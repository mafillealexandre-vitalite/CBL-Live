import { useState, useEffect, useRef } from 'react'
import { ref, onValue } from 'firebase/database'
import { db } from '../firebase'
import { G, rgb } from '../theme'
import { fmt } from '../utils'
import { DEFAULT_ELO, getTier, computeEloMulti, computeElo1v1 } from '../utils/elo'
import CircleProgress from '../components/CircleProgress'
import Loader from '../components/Loader'
import ResultsScreen from './ResultsScreen'

export default function MainScreen({ sessionId }) {
  const [session, setSession] = useState(null)
  const [elapsed, setElapsed] = useState(0)
  const [showResults, setShowResults] = useState(false)
  const rafRef = useRef(null)

  useEffect(() => {
    const unsub = onValue(ref(db, `sessions/${sessionId}`), (snap) => {
      if (snap.exists()) setSession(snap.val())
    })
    return unsub
  }, [sessionId])

  const athletes = Object.entries(session?.athletes || {}).map(([name, d]) => ({ name, ...d }))

  // Calcul ELO en jeu (estimé avant les résultats)
  const eloStake = (() => {
    const linked = athletes.filter(a => a.athleteId && a.eloAtStart)
    if (linked.length < 2) return {}
    const ranked = linked.map(a => ({ id: a.name, elo: a.eloAtStart ?? DEFAULT_ELO }))
    const deltas = ranked.length === 2
      ? [
          computeElo1v1(ranked[0].elo, ranked[1].elo, 'win') - ranked[0].elo,
          computeElo1v1(ranked[1].elo, ranked[0].elo, 'win') - ranked[1].elo,
        ]
      : computeEloMulti(ranked)
    const result = {}
    ranked.forEach((a, i) => { result[a.id] = deltas[i] })
    return result
  })()
  const allDone = athletes.length > 0 && athletes.every((a) => a.finishTime)
  const timeCap = session?.timeCap || null
  const capReached = !!(timeCap && session?.started && session?.startTime && elapsed >= timeCap * 1000)

  // Timer principal (requestAnimationFrame pour fluidité)
  useEffect(() => {
    cancelAnimationFrame(rafRef.current)
    if (!session?.started || !session?.startTime) return
    if (allDone || capReached) return
    const tick = () => {
      setElapsed(Date.now() - session.startTime)
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafRef.current)
  }, [session?.started, session?.startTime, allDone, capReached])

  useEffect(() => {
    if (allDone && session?.startTime) setElapsed(Date.now() - session.startTime)
  }, [allDone])

  if (!session) return <Loader />
  if (showResults)
    return (
      <ResultsScreen
        session={session}
        athletes={athletes}
        sessionId={sessionId}
        onClose={() => setShowResults(false)}
      />
    )

  const showFooter = allDone || capReached
  const displayElapsed = allDone
    ? athletes.reduce((max, a) => Math.max(max, a.finishTime || 0), 0)
    : capReached
    ? timeCap * 1000
    : elapsed

  return (
    <div style={{ height: '100vh', background: G.bg, display: 'flex', flexDirection: 'column' }}>

      {/* Header */}
      <div
        style={{
          padding: '8px 24px',
          borderBottom: `1px solid ${G.border}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: G.surface,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ fontSize: 9, letterSpacing: 4, color: G.muted }}>
            {(session.phase || 'BATTLE').toUpperCase()} · {sessionId}
          </div>
          <button
            onClick={() => (window.location.href = window.location.pathname)}
            style={{
              background: 'transparent',
              border: 'none',
              color: G.muted,
              fontFamily: "'Barlow Condensed',sans-serif",
              fontSize: 10,
              letterSpacing: 2,
              cursor: 'pointer',
              padding: 0,
              textAlign: 'left',
              opacity: 0.6,
            }}
          >
            ⌂ SETUP
          </button>
        </div>

        <div
          style={{
            fontFamily: "'Share Tech Mono',monospace",
            fontSize: 44,
            letterSpacing: 2,
            color: allDone ? '#30D158' : capReached ? '#FF3B30' : session.started ? G.text : G.muted,
            lineHeight: 1,
          }}
        >
          {fmt(displayElapsed)}
        </div>

        <div style={{ fontSize: 11, letterSpacing: 3, color: G.muted }}>
          {athletes.filter((a) => a.finishTime).length}/{athletes.length} FINIS
        </div>
      </div>

      {capReached && !allDone && (
        <div
          style={{
            background: 'rgba(255,59,48,0.12)',
            borderBottom: '2px solid #FF3B30',
            padding: '7px 20px',
            textAlign: 'center',
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 900, letterSpacing: 4, color: '#FF3B30' }}>
            ⏱ TEMPS CAP ATTEINT — BATTLE ARRÊTÉ
          </span>
        </div>
      )}

      {/* Grille des athlètes */}
      <div
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: `repeat(${athletes.length}, 1fr)`,
          gap: 1,
          background: G.border,
          overflow: 'hidden',
        }}
      >
        {athletes.map((a) => {
          const color = a.color
          const idx = a.currentExercise || 0
          const ex = a.exercises?.[idx]
          const finished = !!a.finishTime
          const exCount = a.exercises?.length || 5

          // Tailles dynamiques selon le nombre d'exercices
          const rowCalc = `(100vh - 215px) / ${exCount}`
          const nameFsCss = `calc(${rowCalc} * 0.36)`
          const scoreFsCss = `calc(${rowCalc} * 0.34)`
          const padVCss = `calc(${rowCalc} * 0.06)`
          const dotSzCss = `calc(${rowCalc} * 0.44)`
          const dotFsCss = `calc(${rowCalc} * 0.17)`

          const pct = ex ? Math.min(1, (ex.completedReps || 0) / ex.targetReps) : 1

          return (
            <div key={a.name} style={{ background: G.bg, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

              {/* En-tête athlète */}
              <div style={{
                background: color, padding: '8px 12px 8px 14px', flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
              }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontSize: 20, fontWeight: 900, color: '#000',
                    letterSpacing: 1, lineHeight: 1,
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>
                    {a.name.toUpperCase()}
                  </div>
                  <div style={{ fontSize: 11, color: 'rgba(0,0,0,0.65)', fontWeight: 700, letterSpacing: 1, marginTop: 2 }}>
                    {finished ? `✓ ${fmt(a.finishTime)}` : `EX ${idx + 1}/${a.exercises?.length}`}
                  </div>
                  {/* ELO en jeu (bataille officielle + athlète lié) */}
                  {session.official && a.eloAtStart && (
                    <div style={{ fontSize: 10, color: 'rgba(0,0,0,0.55)', fontWeight: 700, marginTop: 1 }}>
                      ELO {a.eloAtStart ?? DEFAULT_ELO}
                      {eloStake[a.name] !== undefined
                        ? ` · en jeu: ${eloStake[a.name] > 0 ? '+' : ''}${eloStake[a.name]}`
                        : ''}
                    </div>
                  )}
                </div>
                <CircleProgress
                  pct={finished ? 1 : pct}
                  label={finished ? '✓' : `#${idx + 1}`}
                  color="rgba(0,0,0,0.85)"
                  trackColor="rgba(0,0,0,0.2)"
                  size={52}
                  strokeW={3.5}
                />
              </div>

              {/* Exercice en cours */}
              <div
                style={{
                  padding: '10px 14px',
                  borderBottom: `1px solid ${G.border}`,
                  flexShrink: 0,
                  background: `rgba(${rgb(color)},0.05)`,
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    letterSpacing: 3,
                    color,
                    marginBottom: 2,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {ex?.name?.toUpperCase()}
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                  <div
                    style={{
                      fontFamily: "'Share Tech Mono',monospace",
                      fontSize: 38,
                      fontWeight: 700,
                      color,
                      lineHeight: 1,
                    }}
                  >
                    {/* Unbroken : on affiche 0 jusqu'à validation (les completedReps sont le compteur juge) */}
                    {ex?.isUnbroken ? 0 : (ex?.completedReps || 0)}
                    <span style={{ fontSize: 18, color: G.muted }}> / {ex?.targetReps}</span>
                  </div>
                  {ex?.isUnbroken && (
                    <div style={{ fontSize: 11, fontWeight: 900, color: '#FF9500', letterSpacing: 2 }}>⚡ UB</div>
                  )}
                  {(a.noReps || 0) > 0 ? (
                    <div
                      style={{
                        background: '#FF3B30',
                        color: '#fff',
                        borderRadius: 6,
                        padding: '3px 10px',
                        fontSize: 22,
                        fontWeight: 900,
                        letterSpacing: 1,
                        whiteSpace: 'nowrap',
                        boxShadow: '0 0 14px rgba(255,59,48,0.85)',
                      }}
                    >
                      🚩 {a.noReps}
                    </div>
                  ) : (
                    <div style={{ fontSize: 22, color: G.border }}>🚩 0</div>
                  )}
                </div>
              </div>

              {/* Liste des exercices */}
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                {(a.exercises || []).map((e, i) => (
                  <div
                    key={i}
                    style={{
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: `${padVCss} 14px`,
                      borderBottom: `1px solid ${G.border}`,
                      background: e.done
                        ? `rgba(${rgb(color)},0.10)`
                        : i === idx
                        ? `rgba(${rgb(color)},0.05)`
                        : 'transparent',
                      opacity: i > idx && !e.done ? 0.45 : 1,
                      minHeight: 0,
                    }}
                  >
                    <div
                      style={{
                        width: dotSzCss,
                        height: dotSzCss,
                        borderRadius: '50%',
                        border: `2px solid ${e.done || i === idx ? color : G.border}`,
                        background: e.done ? color : 'transparent',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: dotFsCss,
                        fontWeight: 900,
                        color: e.done ? '#000' : i === idx ? color : G.muted,
                        flexShrink: 0,
                      }}
                    >
                      {e.done ? '✓' : i + 1}
                    </div>
                    <div
                      style={{
                        flex: 1,
                        fontSize: nameFsCss,
                        fontWeight: i === idx ? 800 : 500,
                        color: e.done ? G.text : i === idx ? G.text : G.muted,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        lineHeight: 1.15,
                      }}
                    >
                      {e.name}
                    </div>
                    <div
                      style={{
                        fontFamily: "'Share Tech Mono',monospace",
                        fontSize: scoreFsCss,
                        color: e.done ? '#30D158' : i === idx ? '#FFD60A' : G.muted,
                        flexShrink: 0,
                      }}
                    >
                      {e.done
                        ? e.targetReps
                        : i < idx
                        ? e.targetReps
                        : i === idx && !e.isUnbroken
                        ? `${e.completedReps || 0}/${e.targetReps}`
                        : e.targetReps /* unbroken : affiche juste le total cible, pas le compteur juge */}
                    </div>
                    {e.noReps > 0 && (
                      <div
                        style={{
                          background: '#FF3B30',
                          color: '#fff',
                          borderRadius: 4,
                          padding: '2px 6px',
                          fontSize: 10,
                          fontWeight: 900,
                          lineHeight: 1.2,
                          boxShadow: '0 0 8px rgba(255,59,48,0.75)',
                          flexShrink: 0,
                        }}
                      >
                        🚩{e.noReps}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {finished && (
                <div
                  style={{
                    padding: 10,
                    background: `rgba(${rgb(color)},0.15)`,
                    borderTop: `2px solid ${color}`,
                    textAlign: 'center',
                    flexShrink: 0,
                  }}
                >
                  <div style={{ fontSize: 9, color, letterSpacing: 3 }}>TEMPS FINAL</div>
                  <div style={{ fontFamily: "'Share Tech Mono',monospace", fontSize: 24, color }}>
                    {fmt(a.finishTime)}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Footer résultats */}
      {showFooter && (
        <div
          style={{
            padding: '10px 16px',
            background: G.surface,
            borderTop: `2px solid ${allDone ? '#30D158' : '#FF3B30'}`,
            flexShrink: 0,
            display: 'flex',
            gap: 10,
            justifyContent: 'center',
          }}
        >
          <button
            onClick={() => setShowResults(true)}
            style={{
              flex: 1,
              maxWidth: 220,
              background: 'linear-gradient(135deg,#38BDF8,#0284C7)',
              border: 'none',
              borderRadius: 10,
              color: '#000',
              fontFamily: "'Barlow Condensed',sans-serif",
              fontSize: 15,
              fontWeight: 900,
              letterSpacing: 3,
              padding: '14px 16px',
              cursor: 'pointer',
            }}
          >
            🏆 RÉSULTATS
          </button>
          <button
            onClick={() => {
              window.location.href =
                window.location.pathname + (sessionId ? `?from=${sessionId}` : '')
            }}
            style={{
              flex: 1,
              maxWidth: 220,
              background: allDone ? 'rgba(48,209,88,0.15)' : 'rgba(255,59,48,0.12)',
              border: `1px solid ${allDone ? '#30D158' : '#FF3B30'}`,
              borderRadius: 10,
              color: allDone ? '#30D158' : '#FF3B30',
              fontFamily: "'Barlow Condensed',sans-serif",
              fontSize: 15,
              fontWeight: 900,
              letterSpacing: 3,
              padding: '14px 16px',
              cursor: 'pointer',
            }}
          >
            ← NOUVEAU BATTLE
          </button>
        </div>
      )}
    </div>
  )
}
