export const PALETTE = ['#FF3B30', '#0A84FF', '#30D158', '#FFD60A', '#FF9500']

export const ATLAS_BLUE = '#38BDF8'

export const G = {
  bg: '#111124',
  surface: '#1C1C38',
  border: '#2C2C50',
  text: '#F5F8FF',
  muted: '#8896AA',
}

export const rgb = (hex) =>
  `${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)}`
