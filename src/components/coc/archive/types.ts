// Shared types for the archive module. Shapes mirror the API responses under
// /api/exports, /api/requests and the /api/cameras contract.

export interface ArchiveCamera {
  id: string
  code: string
  name: string
  status: string
  integrationStatus: string
  buildingId: string | null
  building: { id: string; name: string; code: string } | null
  streamKind: string
  redacted?: boolean
}

export interface TimelineIncident {
  id: string
  code: string
  title: string
  severity: string
  occurredAt: string
}

export interface ExportRow {
  id: string
  cameraId: string
  startAt: string
  endAt: string
  reason: string
  incidentRef?: string | null
  status: string
  downloadToken: string | null
  downloadExpiresAt: string | null
  sizeBytes: number | null
  error: string | null
  createdAt: string
  camera: { id: string; code: string; name: string; status: string }
  requestedBy: { id: string; name: string; email: string }
  approvedBy: { id: string; name: string } | null
}

export interface RequestRow {
  id: string
  cameraId: string
  requesterId: string
  startAt: string
  endAt: string
  reason: string
  incidentRef: string | null
  status: string
  approvalNotes: string | null
  exportJobId: string | null
  createdAt: string
  camera: { id: string; code: string; name: string }
  requester: { id: string; name: string; email: string }
  approver: { id: string; name: string } | null
}

export type PlaybackPhase = 'idle' | 'playing' | 'paused' | 'stopped'

// Visible slice of the 24h timeline axis.
export interface TimelineWindow {
  startSec: number
  hoursSec: number
}

// Format seconds-since-midnight as HH:MM:SS (clamped to a 24h range).
export function fmtHMS(totalSeconds: number): string {
  const s = Math.max(0, Math.min(Math.floor(totalSeconds), 24 * 3600))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(h)}:${pad(m)}:${pad(sec)}`
}

// Midnight (local) of the given yyyy-mm-dd date, in seconds offset and Date form.
export function dayStart(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map((p) => Number(p))
  return new Date(y || 1970, (m || 1) - 1, d || 1, 0, 0, 0, 0)
}

export function todayStr(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
