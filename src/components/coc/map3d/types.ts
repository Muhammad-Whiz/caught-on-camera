// Domain types and geometry helpers for the 3D campus map.
// Campus plan coordinates are meters: x grows east, y grows north.
// Three.js mapping: world x = plan x, world z = -plan y (north points -z),
// world y = height. 1 unit = 1 meter.

export interface FloorRec {
  id: string
  buildingId: string
  level: number
  name: string
  description?: string | null
}

export interface BuildingRec {
  id: string
  name: string
  code: string
  description?: string | null
  footprint: string // JSON string of [[x, y], ...] closed polygon (plan meters)
  heightM: number
  color: string
  baseRotation: number
  floors: FloorRec[]
  _count?: { cameras: number }
}

export interface BuildingRef {
  id: string
  name: string
  code: string
}

export interface FloorRef {
  id: string
  name: string
  level: number
}

export interface CameraRec {
  id: string
  code: string
  name: string
  description?: string | null
  buildingId?: string | null
  floorId?: string | null
  locationNote?: string | null
  category: string
  status: string
  integrationStatus?: string
  mapX?: number | null
  mapY?: number | null
  heading?: number | null
  fovDeg?: number | null
  mountHeightM?: number | null
  building?: BuildingRef | null
  floor?: FloorRef | null
  redacted?: boolean
}

export interface PlanPoint {
  x: number
  y: number
}

export interface PlanBounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

export type ViewMode = '3d' | 'top'

export type NavKind = 'reset3d' | 'top' | 'focus'

export interface NavRequest {
  token: number
  kind: NavKind
  x?: number
  y?: number
  distance?: number
}

// Marker + cone colors per camera status (kept in sync with the legend UI).
export const STATUS_COLORS: Record<string, string> = {
  connected: '#059669',
  awaiting_integration: '#64748b',
  offline: '#dc2626',
  maintenance: '#d97706',
  archived: '#71717a',
}

export function statusColor(status: string): string {
  return STATUS_COLORS[status] ?? '#64748b'
}

export const STATUS_SHORT: Record<string, string> = {
  connected: 'Connected',
  awaiting_integration: 'Awaiting',
  offline: 'Offline',
  maintenance: 'Maintenance',
  archived: 'Archived',
}

// Parse the footprint JSON column into plan-meter points. Returns [] when the
// polygon is missing or malformed so callers can skip the building honestly.
export function parseFootprint(raw: string | null | undefined): [number, number][] {
  if (!raw) return []
  try {
    const arr: unknown = JSON.parse(raw)
    if (!Array.isArray(arr)) return []
    const pts: [number, number][] = []
    for (const p of arr) {
      if (Array.isArray(p) && p.length >= 2 && typeof p[0] === 'number' && typeof p[1] === 'number' && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
        pts.push([p[0], p[1]])
      }
    }
    return pts.length >= 3 ? pts : []
  } catch {
    return []
  }
}

export function footprintCentroid(pts: [number, number][]): PlanPoint {
  if (pts.length === 0) return { x: 0, y: 0 }
  let sx = 0
  let sy = 0
  for (const [x, y] of pts) {
    sx += x
    sy += y
  }
  return { x: sx / pts.length, y: sy / pts.length }
}

// Bounds covering building footprints and placed camera markers, padded so the
// default framing never clips data at the edges.
export function computeBounds(buildings: BuildingRec[], cameras: CameraRec[]): PlanBounds {
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  let has = false
  for (const b of buildings) {
    for (const [x, y] of parseFootprint(b.footprint)) {
      has = true
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  for (const c of cameras) {
    if (typeof c.mapX !== 'number' || typeof c.mapY !== 'number') continue
    has = true
    if (c.mapX < minX) minX = c.mapX
    if (c.mapX > maxX) maxX = c.mapX
    if (c.mapY < minY) minY = c.mapY
    if (c.mapY > maxY) maxY = c.mapY
  }
  if (!has) return { minX: -160, maxX: 160, minY: -140, maxY: 140 }
  const pad = 55
  return { minX: minX - pad, maxX: maxX + pad, minY: minY - pad, maxY: maxY + pad }
}

export function boundsSize(b: PlanBounds): { w: number; d: number } {
  return { w: b.maxX - b.minX, d: b.maxY - b.minY }
}

// World-space position of a plan point (ground level).
export function planToWorld(p: PlanPoint): [number, number, number] {
  return [p.x, 0, -p.y]
}

// Compass heading (deg, 0 = north = +plan y) to rotation about Y for objects
// modeled facing north (-z).
export function headingToRotY(headingDeg: number): number {
  return (-headingDeg * Math.PI) / 180
}

export function clampToGround(p: PlanPoint, b: PlanBounds): PlanPoint {
  return {
    x: Math.min(Math.max(p.x, b.minX + 4), b.maxX - 4),
    y: Math.min(Math.max(p.y, b.minY + 4), b.maxY - 4),
  }
}
