import { G } from '../theme'

export default function CircleProgress({ pct, label, color, trackColor, size = 60, strokeW = 4 }) {
  const r = Math.max(1, (size - strokeW * 2 - 2) / 2)
  const circ = 2 * Math.PI * r
  const dash = Math.max(0, Math.min(1, pct || 0)) * circ

  return (
    <svg width={size} height={size} style={{ flexShrink: 0, display: 'block' }}>
      <circle
        cx={size / 2} cy={size / 2} r={r}
        fill="none" stroke={trackColor || G.border} strokeWidth={strokeW}
      />
      <circle
        cx={size / 2} cy={size / 2} r={r}
        fill="none" stroke={color} strokeWidth={strokeW}
        strokeDasharray={`${dash} ${circ}`} strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: 'stroke-dasharray .25s ease' }}
      />
      <text
        x={size / 2} y={size / 2}
        textAnchor="middle" dominantBaseline="central"
        fill={color} fontSize={size * 0.28} fontWeight="900"
        fontFamily="'Share Tech Mono',monospace"
      >
        {label}
      </text>
    </svg>
  )
}
