import { useState, useEffect, useRef } from 'react'
import { ref, update, get } from 'firebase/database'
import { db } from '../firebase'
import { G, rgb } from '../theme'
import { fmt } from '../utils'
import { computeEloMulti, computeElo1v1, DEFAULT_ELO, getTier } from '../utils/elo'

const medals = ['🥇', '🥈', '🥉']
const podiumH = [110, 145, 90] // hauteurs 2e, 1er, 3e

function exScore(e) {
  return e.done ? e.targetReps : `${e.completedReps || 0}/${e.targetReps}`
}

function generatePrintHTML(ranked, sessionId, phase, timeCap) {
  const dateStr = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
  const ps = [ranked[1] || null, ranked[0] || null, ranked[2] || null]
  const psRank = [1, 0, 2]

  const podHtml = `<div class="podium">${ps
    .map((a, pos) => {
      if (!a) return `<div class="podium-slot"></div>`
      const r = psRank[pos]
      const bColors = ['#E8F0FE', '#FFFBEB', '#FFF3E0']
      const bBorder = ['#94A3B8', '#F59E0B', '#D97706']
      return `<div class="podium-slot">
        <div class="p-medal">${medals[r] || r + 1}</div>
        <div class="p-name">${a.name.toUpperCase()}</div>
        <div class="p-time">${a.finishTime ? fmt(a.finishTime) : 'DNF'}</div>
        <div class="p-bar" style="height:${podiumH[pos]}px;background:${bColors[pos]};border-color:${bBorder[pos]}">
          <span class="p-rank">${r + 1}</span>
        </div>
      </div>`
    })
    .join('')}</div>`

  const tableHtml = `<table><thead><tr><th>#</th><th>ATHLÈTE</th><th>TEMPS FINAL</th><th>NO-REPS</th><th>EXERCICES</th></tr></thead><tbody>
    ${ranked
      .map(
        (a, i) => `<tr class="${i < 3 ? `top-${i + 1}` : ''}">
      <td><b>${i + 1}</b></td>
      <td><b>${a.name.toUpperCase()}</b></td>
      <td class="${a.finishTime ? 'time' : 'dnf'}">${a.finishTime ? fmt(a.finishTime) : 'DNF'}</td>
      <td class="${(a.noReps || 0) > 0 ? 'nr' : ''}">${a.noReps || 0}</td>
      <td>${a.exercises?.filter((e) => e.done).length || 0}/${a.exercises?.length || 0}</td>
    </tr>`
      )
      .join('')}</tbody></table>`

  const detailsHtml = ranked
    .map(
      (a, rank) => `
    <div class="a-block">
      <div class="a-head">
        <span>${medals[rank] || `#${rank + 1}`} ${a.name.toUpperCase()}</span>
        <span class="${a.finishTime ? 'time' : 'dnf'}">${a.finishTime ? fmt(a.finishTime) : 'DNF'} · 🚩${a.noReps || 0}</span>
      </div>
      ${(a.exercises || [])
        .map(
          (e, i) => `
        <div class="ex-row">
          <span class="ex-num">${String(i + 1).padStart(2, '0')}</span>
          <span class="ex-st ${e.done ? 'ok' : 'skip'}">${e.done ? '✓' : '○'}</span>
          <span class="ex-name">${e.name}</span>
          <span class="ex-qty">${exScore(e)}</span>
          ${(e.noReps || 0) > 0 ? `<span class="nr">🚩×${e.noReps}</span>` : ''}
        </div>`
        )
        .join('')}
    </div>`
    )
    .join('')

  return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8">
<title>CBL Cup — ${phase} — ${sessionId}</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:Arial,sans-serif;background:#fff;color:#111;padding:14mm 12mm;font-size:10pt}
.header{text-align:center;border-bottom:3px solid #111;padding-bottom:12px;margin-bottom:22px}
.logo{font-size:26pt;font-weight:900;letter-spacing:8px;font-family:'Arial Black',Arial,sans-serif}
.meta{font-size:9pt;letter-spacing:3px;color:#666;margin-top:4px}
.podium{display:flex;justify-content:center;align-items:flex-end;gap:12px;margin:20px 0 28px}
.podium-slot{text-align:center;width:115px}
.p-medal{font-size:22pt;line-height:1.1}
.p-name{font-size:9pt;font-weight:900;letter-spacing:1px;margin:3px 0 2px}
.p-time{font-size:8.5pt;font-family:monospace;color:#555;margin-bottom:5px}
.p-bar{display:flex;align-items:center;justify-content:center;border:2px solid;border-radius:5px 5px 0 0}
.p-rank{font-size:26pt;font-weight:900;color:#111}
.section{font-size:8pt;font-weight:700;letter-spacing:4px;color:#666;border-left:3px solid #111;padding:3px 0 3px 9px;margin:20px 0 10px}
table{width:100%;border-collapse:collapse;font-size:9pt}
th{background:#111;color:#fff;padding:6px 10px;font-size:7.5pt;letter-spacing:2px;text-align:left}
td{padding:6px 10px;border-bottom:1px solid #E2E8F0}
.top-1 td{background:#FFFBEB;font-weight:700}.top-2 td{background:#F8FAFC}
.time{font-family:monospace;font-weight:700}.dnf{color:#DC2626;font-weight:700}.nr{color:#DC2626;font-weight:700}
.a-block{margin-top:12px;border:1px solid #CBD5E1;border-radius:6px;overflow:hidden;page-break-inside:avoid}
.a-head{padding:7px 12px;background:#111;color:#fff;display:flex;justify-content:space-between;align-items:center;font-size:10pt;font-weight:700;letter-spacing:1px}
.ex-row{display:flex;align-items:center;padding:4px 12px;border-bottom:1px solid #F1F5F9;font-size:8.5pt;gap:8px}
.ex-row:last-child{border-bottom:none}
.ex-num{color:#94A3B8;font-size:7pt;width:18px;flex-shrink:0}
.ex-st{width:14px;flex-shrink:0;font-weight:700}.ok{color:#16A34A}.skip{color:#CBD5E1}
.ex-name{flex:1}.ex-qty{font-family:monospace;font-size:7.5pt;color:#64748B;white-space:nowrap}
@media print{@page{size:A4 portrait;margin:12mm 10mm}.pb{page-break-before:always}}
</style></head><body>
<div class="header">
  <div class="logo">CBL CUP</div>
  <div class="meta">${phase.toUpperCase()} · SESSION ${sessionId} · ${dateStr}</div>
  ${timeCap ? `<div class="meta" style="margin-top:3px">⏱ TIME CAP ${Math.floor(timeCap / 60)} MIN</div>` : ''}
</div>
${podHtml}
<div class="section">CLASSEMENT FINAL</div>
${tableHtml}
<div class="pb"></div>
<div class="section">DÉTAIL PAR ATHLÈTE</div>
${detailsHtml}
</body></html>`
}

export default function ResultsScreen({ session, athletes, sessionId, onClose }) {
  const ranked = [...athletes].sort((a, b) => {
    if (a.finishTime && b.finishTime) return a.finishTime - b.finishTime
    if (a.finishTime) return -1
    if (b.finishTime) return 1
    return (
      (b.exercises?.filter((e) => e.done).length || 0) -
      (a.exercises?.filter((e) => e.done).length || 0)
    )
  })

  const phase = session.phase || 'Battle'
  const timeCap = session.timeCap || null
  const dateStr = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })

  // Calcul et sauvegarde ELO pour les battles officiels
  const [eloDeltas, setEloDeltas] = useState(null)
  const [eloSaved, setEloSaved] = useState(false)
  const savedRef = useRef(false)

  useEffect(() => {
    if (!session.official || savedRef.current) return
    // Vérifier si l'ELO a déjà été calculé pour cette session
    get(ref(db, `sessions/${sessionId}/eloUpdated`)).then(snap => {
      if (snap.val() === true) { setEloSaved(true); return }

      const linked = ranked.filter(a => a.athleteId)
      if (linked.length < 2) return

      const rankedLinked = ranked.map(a => ({
        id: a.athleteId,
        elo: a.eloAtStart ?? DEFAULT_ELO,
        name: a.name,
        hasId: !!a.athleteId,
      }))

      let deltas
      if (rankedLinked.filter(a => a.hasId).length === 2) {
        const [first, second] = rankedLinked.filter(a => a.hasId)
        const d1 = computeElo1v1(first.elo, second.elo, 'win') - first.elo
        const d2 = computeElo1v1(second.elo, first.elo, 'loss') - second.elo
        deltas = rankedLinked.map(a => a.id === first.id ? d1 : a.id === second.id ? d2 : 0)
      } else {
        deltas = computeEloMulti(rankedLinked)
      }

      // Construire map nom → delta
      const deltaMap = {}
      ranked.forEach((a, i) => { deltaMap[a.name] = deltas[i] ?? 0 })
      setEloDeltas(deltaMap)

      if (savedRef.current) return
      savedRef.current = true

      // Mettre à jour Firebase athlètes + marquer session
      const updates = {}
      ranked.forEach((a, i) => {
        if (!a.athleteId) return
        const delta = deltas[i] ?? 0
        const oldElo = a.eloAtStart ?? DEFAULT_ELO
        updates[`athletes/${a.athleteId}/elo`] = oldElo + delta
        updates[`athletes/${a.athleteId}/battles`] = (a.battles ?? 0) + 1
        if (delta > 0) updates[`athletes/${a.athleteId}/wins`] = (a.wins ?? 0) + 1
        else if (delta < 0) updates[`athletes/${a.athleteId}/losses`] = (a.losses ?? 0) + 1
      })
      updates[`sessions/${sessionId}/eloUpdated`] = true

      update(ref(db), updates).then(() => setEloSaved(true))
    })
  }, [])

  const isOfficial = !!session.official

  // Podium [2e, 1er, 3e]
  const ps = [ranked[1] || null, ranked[0] || null, ranked[2] || null]
  const psRank = [1, 0, 2]

  const exportPDF = () => {
    const w = window.open('', '_blank')
    if (!w) return
    w.document.write(generatePrintHTML(ranked, sessionId, phase, timeCap))
    w.document.close()
    setTimeout(() => { w.focus(); w.print() }, 600)
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 300,
        background: G.bg,
        display: 'flex',
        flexDirection: 'column',
        animation: 'slideInRight .22s ease',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '12px 16px',
          background: G.surface,
          borderBottom: `1px solid ${G.border}`,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          flexShrink: 0,
        }}
      >
        <button
          onClick={onClose}
          style={{
            background: 'transparent',
            border: 'none',
            color: G.muted,
            fontFamily: "'Barlow Condensed',sans-serif",
            fontSize: 13,
            fontWeight: 700,
            letterSpacing: 2,
            cursor: 'pointer',
            padding: 0,
          }}
        >
          ← RETOUR
        </button>
        <div style={{ flex: 1, fontSize: 15, fontWeight: 900, letterSpacing: 5, color: G.text }}>
          RÉSULTATS
        </div>
        <button
          onClick={exportPDF}
          style={{
            background: 'linear-gradient(135deg,#38BDF8,#0284C7)',
            border: 'none',
            borderRadius: 8,
            color: '#000',
            fontFamily: "'Barlow Condensed',sans-serif",
            fontSize: 13,
            fontWeight: 900,
            letterSpacing: 2,
            padding: '8px 16px',
            cursor: 'pointer',
          }}
        >
          📄 EXPORTER PDF
        </button>
      </div>

      {/* Contenu scrollable */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 16px' }}>

        {/* Info session */}
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div style={{ fontSize: 10, letterSpacing: 6, color: G.muted, marginBottom: 4 }}>
            {phase.toUpperCase()} · {sessionId} · {dateStr}
          </div>
          {timeCap && (
            <div style={{ fontSize: 11, color: '#FFD60A', letterSpacing: 3, fontWeight: 700 }}>
              ⏱ TIME CAP {Math.floor(timeCap / 60)} MIN
            </div>
          )}
          {isOfficial && (
            <div style={{ marginTop: 8, display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '4px 12px', borderRadius: 20, background: 'rgba(255,214,10,0.1)',
              border: '1px solid rgba(255,214,10,0.3)' }}>
              <span style={{ fontSize: 10, color: '#FFD60A', letterSpacing: 3, fontWeight: 700 }}>
                ★ BATTLE OFFICIEL · ELO MIS À JOUR
              </span>
            </div>
          )}
        </div>

        {/* Podium */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'flex-end',
            gap: 10,
            marginBottom: 28,
          }}
        >
          {ps.map((a, pos) => {
            if (!a) return <div key={pos} style={{ width: 100 }} />
            const r = psRank[pos]
            const color = a.color
            return (
              <div
                key={a.name}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 104 }}
              >
                <div style={{ fontSize: 28, lineHeight: 1.1, marginBottom: 4 }}>{medals[r] || r + 1}</div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 900,
                    color,
                    letterSpacing: 1,
                    marginBottom: 2,
                    textAlign: 'center',
                    width: '100%',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {a.name.toUpperCase()}
                </div>
                <div style={{
                  fontFamily: "'Share Tech Mono',monospace", fontSize: 10,
                  color: a.finishTime ? '#30D158' : '#FF3B30', marginBottom: 4,
                }}>
                  {a.finishTime ? fmt(a.finishTime) : 'DNF'}
                </div>
                {/* Delta ELO */}
                {isOfficial && eloDeltas && eloDeltas[a.name] !== undefined && (
                  <div style={{
                    fontFamily: "'Share Tech Mono',monospace", fontSize: 13, fontWeight: 700,
                    color: eloDeltas[a.name] > 0 ? '#30D158' : eloDeltas[a.name] < 0 ? '#FF3B30' : G.muted,
                    marginBottom: 6,
                  }}>
                    {eloDeltas[a.name] > 0 ? '+' : ''}{eloDeltas[a.name]} ELO
                  </div>
                )}
                {isOfficial && !eloDeltas && a.athleteId && (
                  <div style={{ fontSize: 10, color: G.muted, marginBottom: 6 }}>calcul ELO…</div>
                )}
                <div
                  style={{
                    width: '100%',
                    height: podiumH[pos],
                    background: `rgba(${rgb(color)},0.15)`,
                    border: `2px solid ${color}`,
                    borderRadius: '6px 6px 0 0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <div style={{ fontSize: 36, fontWeight: 900, color, fontFamily: "'Share Tech Mono',monospace" }}>
                    {r + 1}
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {/* Classement 4e et plus */}
        {ranked.length > 3 && (
          <div
            style={{
              background: G.surface,
              border: `1px solid ${G.border}`,
              borderRadius: 10,
              overflow: 'hidden',
              marginBottom: 24,
            }}
          >
            {ranked.slice(3).map((a, i) => (
              <div
                key={a.name}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '10px 14px',
                  borderBottom: i < ranked.length - 4 ? `1px solid ${G.border}` : 'none',
                  gap: 12,
                }}
              >
                <div style={{ width: 24, fontSize: 12, fontWeight: 700, color: G.muted, textAlign: 'center' }}>
                  {i + 4}
                </div>
                <div style={{ width: 10, height: 10, borderRadius: '50%', background: a.color, flexShrink: 0 }} />
                <div style={{ flex: 1, fontSize: 14, fontWeight: 700, color: G.text, letterSpacing: 1 }}>
                  {a.name.toUpperCase()}
                </div>
                <div
                  style={{
                    fontFamily: "'Share Tech Mono',monospace",
                    fontSize: 13,
                    color: a.finishTime ? '#30D158' : '#FF3B30',
                  }}
                >
                  {a.finishTime ? fmt(a.finishTime) : 'DNF'}
                </div>
                <div style={{ fontSize: 11, color: '#FF3B30', fontWeight: 700 }}>🚩{a.noReps || 0}</div>
              </div>
            ))}
          </div>
        )}

        {/* Détail par athlète */}
        {ranked.map((a, rank) => {
          const color = a.color
          return (
            <div
              key={a.name}
              style={{
                background: G.surface,
                border: `1px solid ${G.border}`,
                borderRadius: 10,
                overflow: 'hidden',
                marginBottom: 12,
              }}
            >
              <div
                style={{
                  padding: '10px 14px',
                  background: `rgba(${rgb(color)},0.12)`,
                  borderBottom: `2px solid ${color}`,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div style={{ fontSize: 20 }}>{medals[rank] || `#${rank + 1}`}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 16, fontWeight: 900, color, letterSpacing: 2 }}>
                    {a.name.toUpperCase()}
                  </div>
                  <div style={{ fontSize: 10, color: G.muted, marginTop: 1, display: 'flex', gap: 12 }}>
                    <span
                      style={{
                        fontFamily: "'Share Tech Mono',monospace",
                        color: a.finishTime ? '#30D158' : '#FF3B30',
                      }}
                    >
                      {a.finishTime ? fmt(a.finishTime) : 'DNF'}
                    </span>
                    {(a.noReps || 0) > 0 && (
                      <span style={{ color: '#FF3B30' }}>
                        🚩 {a.noReps} no-rep{a.noReps > 1 ? 's' : ''}
                      </span>
                    )}
                    <span>
                      {a.exercises?.filter((e) => e.done).length || 0}/{a.exercises?.length || 0} exercices
                    </span>
                  </div>
                </div>
              </div>

              {(a.exercises || []).map((e, i) => (
                <div
                  key={i}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    padding: '7px 14px',
                    borderBottom: `1px solid ${G.border}`,
                    background: e.noReps > 0
                      ? 'rgba(255,59,48,0.04)'
                      : e.done
                      ? `rgba(${rgb(color)},0.04)`
                      : 'transparent',
                    gap: 10,
                  }}
                >
                  <div style={{ width: 18, fontSize: 8, color: G.muted, fontFamily: 'monospace', flexShrink: 0 }}>
                    {String(i + 1).padStart(2, '0')}
                  </div>
                  <div
                    style={{
                      fontSize: 15,
                      fontWeight: 700,
                      color: e.done ? '#30D158' : G.muted,
                      width: 16,
                      flexShrink: 0,
                    }}
                  >
                    {e.done ? '✓' : '○'}
                  </div>
                  <div
                    style={{
                      flex: 1,
                      fontSize: 12,
                      color: e.done ? G.text : G.muted,
                      fontWeight: e.done ? 600 : 400,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {e.name}
                  </div>
                  <div
                    style={{
                      fontFamily: "'Share Tech Mono',monospace",
                      fontSize: 10,
                      color: e.done ? color : G.muted,
                      flexShrink: 0,
                    }}
                  >
                    {exScore(e)}
                  </div>
                  {e.noReps > 0 && (
                    <div style={{ fontSize: 10, color: '#FF3B30', fontWeight: 700, flexShrink: 0 }}>
                      🚩×{e.noReps}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )
        })}

        <button
          onClick={exportPDF}
          style={{
            width: '100%',
            marginTop: 8,
            padding: 16,
            background: 'linear-gradient(135deg,#38BDF8,#0284C7)',
            border: 'none',
            borderRadius: 10,
            color: '#000',
            fontFamily: "'Barlow Condensed',sans-serif",
            fontSize: 18,
            fontWeight: 900,
            letterSpacing: 4,
            cursor: 'pointer',
          }}
        >
          📄 EXPORTER PDF
        </button>
        <div style={{ height: 20 }} />
      </div>
    </div>
  )
}
