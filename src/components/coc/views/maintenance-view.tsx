'use client'

import { useCallback, useEffect, useState } from 'react'
import { api, formatDateTime, toDateTimeLocal } from '@/lib/api-client'
import { useSession } from 'next-auth/react'
import { hasPerm } from '@/lib/rbac'
import { PageHeader, EmptyState, MaintenanceStatusBadge } from '../kit'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Loader2, Plus, Wrench } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import { MAINTENANCE_TYPES, MAINTENANCE_TYPE_LABELS, MAINTENANCE_STATUSES, MAINTENANCE_STATUS_LABELS } from '@/lib/constants'

interface RecordRow {
  id: string
  targetType: string
  type: string
  status: string
  title: string
  detail: string | null
  technician: string | null
  scheduledAt: string | null
  completedAt: string | null
  result: string | null
  createdAt: string
  camera?: { code: string; name: string } | null
  nvr?: { name: string; deviceType: string } | null
  createdBy: { name: string }
}

export function MaintenanceView() {
  const { data: session } = useSession()
  const canManage = hasPerm(session?.user?.role, 'maintenance.manage')
  const [rows, setRows] = useState<RecordRow[] | null>(null)
  const [status, setStatus] = useState('all')
  const [targetType, setTargetType] = useState('all')
  const [formOpen, setFormOpen] = useState(false)

  const load = useCallback(async () => {
    const params = new URLSearchParams()
    if (status !== 'all') params.set('status', status)
    if (targetType !== 'all') params.set('targetType', targetType)
    const res = await api.get<{ records: RecordRow[] }>(`/api/maintenance?${params.toString()}`)
    setRows(res.records)
  }, [status, targetType])

  useEffect(() => {
    const t = setTimeout(() => { load().catch(() => setRows([])) }, 200)
    return () => clearTimeout(t)
  }, [load])

  async function transition(id: string, next: string) {
    const patch: Record<string, unknown> = { status: next }
    if (next === 'in_progress') patch.startedAt = new Date().toISOString()
    if (next === 'completed') {
      const result = prompt('Result of the maintenance (stored with the record)')
      if (result === null) return
      patch.result = result
      patch.completedAt = new Date().toISOString()
    }
    try {
      await api.patch(`/api/maintenance/${id}`, patch)
      load()
    } catch (e) {
      toast({ title: 'Update failed', description: e instanceof Error ? e.message : String(e), variant: 'destructive' })
    }
  }

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader
        title="Maintenance"
        description="Camera and device maintenance: inspections, repairs, replacements and network work. Moving a camera job in progress marks the camera under maintenance; completing it restores the honest awaiting-integration status until real connectivity data exists."
        actions={canManage ? <Button size="sm" onClick={() => setFormOpen(true)}><Plus className="h-4 w-4" /> New maintenance job</Button> : null}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {MAINTENANCE_STATUSES.map((s) => <SelectItem key={s} value={s}>{MAINTENANCE_STATUS_LABELS[s]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={targetType} onValueChange={setTargetType}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Cameras and devices</SelectItem>
            <SelectItem value="camera">Cameras only</SelectItem>
            <SelectItem value="nvr">Devices only</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {rows === null ? (
        <div className="flex items-center justify-center py-24"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : rows.length === 0 ? (
        <EmptyState title="No maintenance records" body="Technicians create maintenance jobs here; the camera-health picture on the Command Center reflects them honestly." />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <div className="max-h-[60vh] overflow-y-auto scroll-thin">
            <Table>
              <TableHeader className="sticky top-0 bg-card">
                <TableRow>
                  <TableHead>Job</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Technician</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Status</TableHead>
                  {canManage ? <TableHead className="text-right">Lifecycle</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="max-w-64">
                      <div className="truncate text-sm font-medium">{r.title}</div>
                      {r.detail ? <div className="truncate text-[11px] text-muted-foreground">{r.detail}</div> : null}
                    </TableCell>
                    <TableCell className="text-[11px] text-muted-foreground">
                      {r.camera ? `${r.camera.code} camera` : r.nvr ? r.nvr.name : '-'}
                    </TableCell>
                    <TableCell className="text-xs">{MAINTENANCE_TYPE_LABELS[r.type as keyof typeof MAINTENANCE_TYPE_LABELS] ?? r.type}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{r.technician ?? '-'}</TableCell>
                    <TableCell className="whitespace-nowrap text-[11px] text-muted-foreground">{formatDateTime(r.createdAt)}</TableCell>
                    <TableCell><MaintenanceStatusBadge status={r.status} /></TableCell>
                    {canManage ? (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {r.status === 'scheduled' ? <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => transition(r.id, 'in_progress')}>Start</Button> : null}
                          {r.status === 'in_progress' ? <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => transition(r.id, 'completed')}>Complete</Button> : null}
                          {r.status !== 'completed' && r.status !== 'cancelled' ? <Button size="sm" variant="outline" className="h-7 text-xs text-red-700" onClick={() => transition(r.id, 'cancelled')}>Cancel</Button> : null}
                        </div>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      <MaintenanceForm open={formOpen} onClose={() => setFormOpen(false)} onSaved={() => { setFormOpen(false); load() }} />
    </div>
  )
}

function MaintenanceForm({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ targetType: 'camera', cameraId: '', nvrId: '', type: 'inspection', title: '', detail: '', technician: '', scheduledAt: '' })
  const [cameras, setCameras] = useState<{ id: string; code: string; name: string }[]>([])
  const [nvrs, setNvrs] = useState<{ id: string; name: string }[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    api.get<{ id: string; code: string; name: string }[]>('/api/cameras').then(setCameras).catch(() => {})
    api.get<{ id: string; name: string }[]>('/api/nvrs').then(setNvrs).catch(() => {})
  }, [open])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api.post('/api/maintenance', {
        targetType: form.targetType,
        cameraId: form.targetType === 'camera' ? form.cameraId : null,
        nvrId: form.targetType === 'nvr' ? form.nvrId : null,
        type: form.type,
        status: 'scheduled',
        title: form.title,
        detail: form.detail || null,
        technician: form.technician || null,
        scheduledAt: form.scheduledAt ? new Date(form.scheduledAt).toISOString() : null,
      })
      onSaved()
      setForm({ targetType: 'camera', cameraId: '', nvrId: '', type: 'inspection', title: '', detail: '', technician: '', scheduledAt: '' })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><Wrench className="h-4 w-4" /> New maintenance job</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Target type</Label>
              <Select value={form.targetType} onValueChange={(v) => setForm({ ...form, targetType: v, cameraId: '', nvrId: '' })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="camera">Camera</SelectItem>
                  <SelectItem value="nvr">NVR / DVR device</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Type of work</Label>
              <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{MAINTENANCE_TYPES.map((t) => <SelectItem key={t} value={t}>{MAINTENANCE_TYPE_LABELS[t]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          {form.targetType === 'camera' ? (
            <div className="space-y-1.5">
              <Label>Camera *</Label>
              <Select value={form.cameraId || 'none'} onValueChange={(v) => setForm({ ...form, cameraId: v === 'none' ? '' : v })}>
                <SelectTrigger><SelectValue placeholder="Select camera" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Select camera</SelectItem>
                  {cameras.map((c) => <SelectItem key={c.id} value={c.id}>{c.code} | {c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label>Device *</Label>
              <Select value={form.nvrId || 'none'} onValueChange={(v) => setForm({ ...form, nvrId: v === 'none' ? '' : v })}>
                <SelectTrigger><SelectValue placeholder="Select device" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Select device</SelectItem>
                  {nvrs.map((n) => <SelectItem key={n.id} value={n.id}>{n.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1.5"><Label htmlFor="mf-title">Title *</Label><Input id="mf-title" required minLength={4} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Quarterly inspection" /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="mf-tech">Technician</Label><Input id="mf-tech" value={form.technician} onChange={(e) => setForm({ ...form, technician: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="mf-when">Scheduled for</Label><Input id="mf-when" type="datetime-local" value={form.scheduledAt} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} /></div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="mf-detail">Detail</Label><Textarea id="mf-detail" rows={2} value={form.detail} onChange={(e) => setForm({ ...form, detail: e.target.value })} /></div>
          {error ? <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{error}</div> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Schedule job</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function toLocal(d: Date): string { return toDateTimeLocal(d) }
