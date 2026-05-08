import { QRCodeCanvas } from 'qrcode.react'

export default function QRBlock({ url, color }) {
  return (
    <div
      style={{
        borderRadius: 8,
        overflow: 'hidden',
        border: `3px solid ${color || '#fff'}`,
        display: 'inline-block',
        lineHeight: 0,
      }}
    >
      <QRCodeCanvas value={url} size={140} bgColor="#FFFFFF" fgColor="#000000" level="M" />
    </div>
  )
}
