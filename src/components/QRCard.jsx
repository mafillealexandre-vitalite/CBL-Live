import { useState } from 'react'
import { G } from '../theme'
import QRBlock from './QRBlock'

export default function QRCard({ name, color, url }) {
  const [copied, setCopied] = useState(false)

  const copy = () => {
    navigator.clipboard?.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div
      style={{
        background: G.surface,
        border: `1px solid ${G.border}`,
        borderTop: `3px solid ${color}`,
        borderRadius: 12,
        padding: 16,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 10,
      }}
    >
      <div style={{ fontSize: 18, fontWeight: 900, color, letterSpacing: 2 }}>
        {name.toUpperCase()}
      </div>
      <QRBlock url={url} color={color} />
      <div style={{ fontSize: 9, letterSpacing: 2, color: G.muted, textAlign: 'center' }}>
        SESSION · JUGE
      </div>
      <button
        onClick={copy}
        style={{
          width: '100%',
          background: copied ? 'rgba(48,209,88,0.15)' : G.border,
          border: `1px solid ${copied ? '#30D158' : G.border}`,
          borderRadius: 6,
          color: copied ? '#30D158' : G.muted,
          fontFamily: "'Barlow Condensed',sans-serif",
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: 2,
          padding: '7px',
          cursor: 'pointer',
        }}
      >
        {copied ? '✓ COPIÉ' : 'COPIER LE LIEN'}
      </button>
    </div>
  )
}
