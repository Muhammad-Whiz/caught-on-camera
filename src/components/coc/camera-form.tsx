'use client'

import { useEffect, useMemo, useState } from 'react'
import { api, toDateInput, toDateTimeLocal } from '@/lib/api-client'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Loader2 } from 'lucide-react'
import {
  CAMERA_CATEGORIES, CAMERA_CATEGORY_LABELS, CAMERA_STATUSES, CAMERA_STATUS_LABELS,
  STREAM_KINDS, STREAM_KIND_LABELS,
} from '@/lib/constants'

export interface CameraRecord {
  id: string
  code: string
  name: string
  description?: string | null
  buildingId?: string | null
  floorId?: string | null
  room?: string | null
  locationNote?: string | null
  category: string
  manufacturer?: string | null
  model?: string | null
  serialNumber?: string | null
  installedAt?: string | null
  technician?: string | null
  purpose?: string | null
  streamKind: string
  status: string
  integrationStatus: string
  nvrId?: string | null
  ip?: string | null
  port?: number | null
  protocol?: string | null
  streamPath?: string | null
  hasCredentials?: boolean
  integrationError?: string | null
  lastSeenAt?: string | null
  mapX?: number | null
  mapY?: number | null
  heading?: number | null
  fovDeg?: number | null
  mountHeightM?: number | null
  notes?: string | null
  redacted?: boolean
}

export interface BuildingRow {
  id: string
  name: string
  code: string
  floors: { id: string; level: number; name: string }[]
}

export function useBuildings(): BuildingRow[] {
  const [buildings, setBuildings] = useState<BuildingRow[]>([])
  useEffect(() => {
    api.get<BuildingRow[]>('/api/buildings').then(setBuildings).catch(() => {})
  }, [])
  return buildings
}

interface Props {
  open: boolean
  onClose: () => void
  onSaved: () => void
  existing?: CameraRecord | null
}

const empty = {
  code: '', name: '', description: '', buildingId: '', floorId: '', room: '', locationNote: '',
  category: 'other', manufacturer: '', model: '', serialNumber: '', installedAt: '', technician: '',
  purpose: '', streamKind: 'unknown', status: 'awaiting_integration', nvrId: '', ip: '', port: '',
  protocol: '', streamPath: '', notes: '', mapX: '', mapY: '', heading: '', fovDeg: '', mountHeightM: '',
}

export function CameraForm({ open, onClose, onSaved, existing }: Props) {
  const buildings = useBuildings()
  const [form, setForm] = useState<typeof empty>(empty)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (existing) {
      setForm({
        code: existing.code, name: existing.name, description: existing.description ?? '',
        buildingId: existing.buildingId ?? '', floorId: existing.floorId ?? '', room: existing.room ?? '',
        locationNote: existing.locationNote ?? '', category: existing.category,
        manufacturer: existing.manufacturer ?? '', model: existing.model ?? '',
        serialNumber: existing.serialNumber ?? '', installedAt: toDateInput(existing.installedAt),
        technician: existing.technician ?? '', purpose: existing.purpose ?? '',
        streamKind: existing.streamKind, status: existing.status, nvrId: existing.nvrId ?? '',
        ip: existing.redacted ? '' : existing.ip ?? '', port: existing.port ? String(existing.port) : '',
        protocol: existing.protocol ?? '', streamPath: existing.redacted ? '' : existing.streamPath ?? '',
        notes: existing.notes ?? '',
        mapX: existing.mapX != null ? String(existing.mapX) : '',
        mapY: existing.mapY != null ? String(existing.mapY) : '',
        heading: existing.heading != null ? String(existing.heading) : '',
        fovDeg: existing.fovDeg != null ? String(existing.fovDeg) : '',
        mountHeightM: existing.mountHeightM != null ? String(existing.mountHeightM) : '',
      })
    } else {
      setForm(empty)
    }
  }, [open, existing])

  const floors = useMemo(() => {
    const b = buildings.find((x) => x.id === form.buildingId)
    return b?.floors ?? []
  }, [buildings, form.buildingId])

  function set<K extends keyof typeof empty>(k: K, v: (typeof empty)[K]) {
    setForm((f) => ({ ...f, [k]: v }))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const num = (s: string): number | null => (s === '' ? null : Number(s))
      const payload: Record<string, unknown> = {
        code: form.code.trim(),
        name: form.name.trim(),
        description: form.description || null,
        buildingId: form.buildingId || null,
        floorId: form.floorId || null,
        room: form.room || null,
        locationNote: form.locationNote || null,
        category: form.category,
        manufacturer: form.manufacturer || null,
        model: form.model || null,
        serialNumber: form.serialNumber || null,
        installedAt: form.installedAt ? new Date(form.installedAt).toISOString() : null,
        technician: form.technician || null,
        purpose: form.purpose || null,
        streamKind: form.streamKind,
        status: form.status,
        nvrId: form.nvrId || null,
        ip: form.ip || null,
        port: num(form.port),
        protocol: form.protocol || null,
        streamPath: form.streamPath || null,
        notes: form.notes || null,
        mapX: num(form.mapX),
        mapY: num(form.mapY),
        heading: num(form.heading),
        fovDeg: num(form.fovDeg),
        mountHeightM: num(form.mountHeightM),
      }
      if (existing) {
        await api.patch(`/api/cameras/${existing.id}`, payload)
      } else {
        await api.post('/api/cameras', payload)
      }
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto scroll-thin">
        <DialogHeader>
          <DialogTitle>{existing ? `Edit camera ${existing.code}` : 'Register camera'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <section className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cf-code">Camera code *</Label>
              <Input id="cf-code" required value={form.code} onChange={(e) => set('code', e.target.value)} placeholder="CAM-0101" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-name">Name *</Label>
              <Input id="cf-name" required minLength={2} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Main gate approach" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-cat">Category</Label>
              <Select value={form.category} onValueChange={(v) => set('category', v)}>
                <SelectTrigger id="cf-cat"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CAMERA_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{CAMERA_CATEGORY_LABELS[c]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-status">Status</Label>
              <Select value={form.status} onValueChange={(v) => set('status', v)}>
                <SelectTrigger id="cf-status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CAMERA_STATUSES.map((s) => <SelectItem key={s} value={s}>{CAMERA_STATUS_LABELS[s]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-building">Building</Label>
              <Select value={form.buildingId || 'none'} onValueChange={(v) => { set('buildingId', v === 'none' ? '' : v); set('floorId', '') }}>
                <SelectTrigger id="cf-building"><SelectValue placeholder="Not assigned" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not assigned</SelectItem>
                  {buildings.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-floor">Floor</Label>
              <Select value={form.floorId || 'none'} onValueChange={(v) => set('floorId', v === 'none' ? '' : v)} disabled={!form.buildingId}>
                <SelectTrigger id="cf-floor"><SelectValue placeholder={form.buildingId ? 'Select floor' : 'Pick a building first'} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Whole building / exterior</SelectItem>
                  {floors.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-room">Room</Label>
              <Input id="cf-room" value={form.room} onChange={(e) => set('room', e.target.value)} placeholder="Room 204" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-loc">Location note</Label>
              <Input id="cf-loc" value={form.locationNote} onChange={(e) => set('locationNote', e.target.value)} placeholder="NE corner, above door frame" />
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cf-mfr">Manufacturer</Label>
              <Input id="cf-mfr" value={form.manufacturer} onChange={(e) => set('manufacturer', e.target.value)} placeholder="Hikvision, Dahua, Axis" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-model">Model</Label>
              <Input id="cf-model" value={form.model} onChange={(e) => set('model', e.target.value)} placeholder="DS-2CD2143G2" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-serial">Serial number</Label>
              <Input id="cf-serial" value={form.serialNumber} onChange={(e) => set('serialNumber', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-inst">Installation date</Label>
              <Input id="cf-inst" type="date" value={form.installedAt} onChange={(e) => set('installedAt', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-tech">Installation technician</Label>
              <Input id="cf-tech" value={form.technician} onChange={(e) => set('technician', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-purpose">Purpose</Label>
              <Input id="cf-purpose" value={form.purpose} onChange={(e) => set('purpose', e.target.value)} placeholder="Entrance monitoring" />
            </div>
          </section>

          <section className="rounded-lg border bg-muted/40 p-3">
            <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Network and stream (protected fields)</div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cf-stream">Stream kind</Label>
                <Select value={form.streamKind} onValueChange={(v) => set('streamKind', v)}>
                  <SelectTrigger id="cf-stream"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STREAM_KINDS.map((s) => <SelectItem key={s} value={s}>{STREAM_KIND_LABELS[s]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cf-int">Integration status</Label>
                <Input id="cf-int" disabled value={existing ? existing.integrationStatus : 'not_configured'} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cf-ip">IP address {existing?.redacted ? '(hidden for your role)' : ''}</Label>
                <Input id="cf-ip" value={form.ip} onChange={(e) => set('ip', e.target.value)} placeholder="10.20.30.40" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cf-port">Port</Label>
                <Input id="cf-port" type="number" min={1} max={65535} value={form.port} onChange={(e) => set('port', e.target.value)} placeholder="554" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cf-proto">Protocol</Label>
                <Input id="cf-proto" value={form.protocol} onChange={(e) => set('protocol', e.target.value)} placeholder="rtsp / onvif / hls" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cf-path">Stream path</Label>
                <Input id="cf-path" value={form.streamPath} onChange={(e) => set('streamPath', e.target.value)} placeholder="/Streaming/Channels/101" />
              </div>
              <div className="sm:col-span-2 text-[11px] leading-relaxed text-muted-foreground">
                Passwords are never stored in this form. Use the credential vault in the camera
                detail panel: secrets are sealed with AES-256-GCM and can never be read back
                through the API.
              </div>
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="cf-mapx">Map position X (m)</Label>
              <Input id="cf-mapx" type="number" step="0.5" value={form.mapX} onChange={(e) => set('mapX', e.target.value)} placeholder="-20" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-mapy">Map position Y (m)</Label>
              <Input id="cf-mapy" type="number" step="0.5" value={form.mapY} onChange={(e) => set('mapY', e.target.value)} placeholder="60" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-heading">Viewing heading (deg)</Label>
              <Input id="cf-heading" type="number" min={0} max={360} value={form.heading} onChange={(e) => set('heading', e.target.value)} placeholder="180 = south" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-fov">Field of view (deg)</Label>
              <Input id="cf-fov" type="number" min={10} max={360} value={form.fovDeg} onChange={(e) => set('fovDeg', e.target.value)} placeholder="90" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-mh">Mount height (m)</Label>
              <Input id="cf-mh" type="number" step="0.1" value={form.mountHeightM} onChange={(e) => set('mountHeightM', e.target.value)} placeholder="3.2" />
            </div>
          </section>

          <section className="space-y-1.5">
            <Label htmlFor="cf-notes">Technical notes</Label>
            <Textarea id="cf-notes" rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
          </section>

          {error ? <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{error}</div> : null}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {existing ? 'Save changes' : 'Register camera'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
