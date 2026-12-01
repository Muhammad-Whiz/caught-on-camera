'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, formatDateTime, toDateTimeLocal } from '@/lib/api-client'
import { useSession } from 'next-auth/react'
import { hasPerm } from '@/lib/rbac'
import { useUI } from '@/lib/store'
import { PageHeader, EmptyState, SeverityBadge, IncidentStatusBadge } from '../kit'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Loader2, Plus, Search, ShieldAlert } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import {
  INCIDENT_CATEGORIES, INCIDENT_CATEGORY_LABELS,
  INCIDENT_SEVERITIES, INCIDENT_SEVERITY_LABELS,
  INCIDENT_STATUSES, INCIDENT_STATUS_LABELS,
} from '@/lib/constants'
import type { BuildingRow } from '../camera-form'

interface IncidentRow {
  id: string
  code: string
  title: string
  description: string
  category: string
  severity: string
  status: string
  occurredAt: string
  camera?: { id: string; code: string; name: string } | null
  building?: { name: string } | null
  reporter: { name: string }
  assignee?: { name: string } | null
  resolution: string | null
  recordingRef: string | null
  _count?: { notes: number }
}

interface IncidentDetail extends IncidentRow {
  notes: { id: string; body: string; createdAt: string; author: { name: string } }[]
}

export function IncidentsView() {
  const { data: session } = useSession()
  const role = session?.user?.role
  const canCreate = hasPerm(role, 'incident.create')
  const canManage = hasPerm(role, 'incident.manage')
  const { openCameraDetail } = useUI()
  const [rows, setRows] = useState<IncidentRow[] | null>(null)
  const [status, setStatus] = useState('all')
  const [severity, setSeverity] = useState('all')
  const [category, setCategory] = useState('all')
  const [q, setQ] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [detail, setDetail] = useState<IncidentDetail | null>(null)

  const load = useCallback(async () => {
    const params = new URLSearchParams()
    if (status !== 'all') params.set('status', status)
    if (severity !== 'all') params.set('severity', severity)
    if (category !== 'all') params.set('category', category)
    if (q) params.set('q', q)
    const res = await api.get<{ incidents: IncidentRow[] }>(`/api/incidents?${params.toString()}`)
    setRows(res.incidents)
  }, [status, severity, category, q])

  useEffect(() => {
    const t = setTimeout(() => { load().catch(() => setRows([])) }, 200)
    return () => clearTimeout(t)
  }, [load])

  async function openDetail(id: string) {
    try {
      setDetail(await api.get<IncidentDetail>(`/api/incidents/${id}`))
    } catch (e) {
      toast({ title: 'Could not load incident', description: e instanceof Error ? e.message : String(e), variant: 'destructive' })
    }
  }

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader
        title="Incidents"
        description="Security incidents linked to cameras, buildings and recordings. Assignment, notes and resolutions are tracked and audited."
        actions={canCreate ? <Button size="sm" onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Report incident</Button> : null}
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title or code" className="w-56 pl-8" />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {INCIDENT_STATUSES.map((s) => <SelectItem key={s} value={s}>{INCIDENT_STATUS_LABELS[s]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={severity} onValueChange={setSeverity}>
          <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All severities</SelectItem>
            {INCIDENT_SEVERITIES.map((s) => <SelectItem key={s} value={s}>{INCIDENT_SEVERITY_LABELS[s]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {INCIDENT_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{INCIDENT_CATEGORY_LABELS[c]}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {rows === null ? (
        <div className="flex items-center justify-center py-24"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="No incidents"
          body="Reported incidents will appear here. The sample incidents are visible on the Command Center until purged."
          action={canCreate ? <Button size="sm" variant="outline" onClick={() => setCreateOpen(true)}><ShieldAlert className="h-3.5 w-3.5" /> Report the first incident</Button> : undefined}
        />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <div className="max-h-[60vh] overflow-y-auto scroll-thin">
            <Table>
              <TableHeader className="sticky top-0 bg-card">
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Camera</TableHead>
                  <TableHead>Occurred</TableHead>
                  <TableHead>Severity</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Assigned</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id} className="cursor-pointer" onClick={() => openDetail(r.id)}>
                    <TableCell className="font-mono text-[10px] text-muted-foreground">{r.code}</TableCell>
                    <TableCell className="max-w-72">
                      <div className="truncate text-sm font-medium">{r.title}</div>
                      <div className="truncate text-[11px] text-muted-foreground">{r.building?.name ?? 'No building'} | reported by {r.reporter.name}</div>
                    </TableCell>
                    <TableCell className="text-[11px] text-muted-foreground">{r.camera?.code ?? '-'}</TableCell>
                    <TableCell className="whitespace-nowrap text-[11px] text-muted-foreground">{formatDateTime(r.occurredAt)}</TableCell>
                    <TableCell><SeverityBadge severity={r.severity} /></TableCell>
                    <TableCell><IncidentStatusBadge status={r.status} /></TableCell>
                    <TableCell className="text-right text-[11px] text-muted-foreground">{r.assignee?.name ?? 'Unassigned'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      <IncidentForm open={createOpen} onClose={() => setCreateOpen(false)} onSaved={() => { setCreateOpen(false); load() }} />
      <IncidentDetailDialog detail={detail} onClose={() => { setDetail(null); load() }} canManage={canManage} onOpenCamera={(id) => { setDetail(null); openCameraDetail(id) }} />
    </div>
  )
}

function IncidentForm({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ title: '', description: '', category: 'security', severity: 'medium', occurredAt: '', cameraId: '', assigneeId: '', buildingId: '', recordingRef: '' })
  const [cameras, setCameras] = useState<{ id: string; code: string; name: string }[]>([])
  const [users, setUsers] = useState<{ id: string; name: string; role: string }[]>([])
  const [buildings, setBuildings] = useState<BuildingRow[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setForm((f) => ({ ...f, occurredAt: toDateTimeLocal(new Date()) }))
    api.get<{ id: string; code: string; name: string }[]>('/api/cameras').then(setCameras).catch(() => {})
    api.get<{ id: string; name: string; role: string }[]>('/api/users').then(setUsers).catch(() => {})
    api.get<BuildingRow[]>('/api/buildings').then(setBuildings).catch(() => {})
  }, [open])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api.post('/api/incidents', {
        title: form.title,
        description: form.description,
        category: form.category,
        severity: form.severity,
        occurredAt: new Date(form.occurredAt).toISOString(),
        cameraId: form.cameraId || null,
        assigneeId: form.assigneeId || null,
        buildingId: form.buildingId || null,
        recordingRef: form.recordingRef || null,
      })
      onSaved()
      setForm({ title: '', description: '', category: 'security', severity: 'medium', occurredAt: '', cameraId: '', assigneeId: '', buildingId: '', recordingRef: '' })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto scroll-thin">
        <DialogHeader><DialogTitle>Report incident</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="if-title">Title *</Label><Input id="if-title" required minLength={4} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="if-desc">Description *</Label><Textarea id="if-desc" required minLength={10} rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{INCIDENT_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{INCIDENT_CATEGORY_LABELS[c]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Severity</Label>
              <Select value={form.severity} onValueChange={(v) => setForm({ ...form, severity: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{INCIDENT_SEVERITIES.map((s) => <SelectItem key={s} value={s}>{INCIDENT_SEVERITY_LABELS[s]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="if-occ">Occurred at *</Label>
              <Input id="if-occ" type="datetime-local" required value={form.occurredAt} onChange={(e) => setForm({ ...form, occurredAt: e.target.value })} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Camera</Label>
              <Select value={form.cameraId || 'none'} onValueChange={(v) => setForm({ ...form, cameraId: v === 'none' ? '' : v })}>
                <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not linked</SelectItem>
                  {cameras.map((c) => <SelectItem key={c.id} value={c.id}>{c.code} | {c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Building</Label>
              <Select value={form.buildingId || 'none'} onValueChange={(v) => setForm({ ...form, buildingId: v === 'none' ? '' : v })}>
                <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not linked</SelectItem>
                  {buildings.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Assign to</Label>
              <Select value={form.assigneeId || 'none'} onValueChange={(v) => setForm({ ...form, assigneeId: v === 'none' ? '' : v })}>
                <SelectTrigger><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {users.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="if-ref">Recording reference</Label><Input id="if-ref" value={form.recordingRef} onChange={(e) => setForm({ ...form, recordingRef: e.target.value })} placeholder="e.g. NVR clip id, export job, or 'pending integration'" /></div>
          {error ? <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{error}</div> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} File incident</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function IncidentDetailDialog({ detail, onClose, canManage, onOpenCamera }: { detail: IncidentDetail | null; onClose: () => void; canManage: boolean; onOpenCamera: (id: string) => void }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const users = useMemo(() => [] as { id: string; name: string }[], [])

  async function addNote(e: React.FormEvent) {
    e.preventDefault()
    if (!detail) return
    setBusy(true)
    try {
      await api.post(`/api/incidents/${detail.id}/notes`, { body: note })
      setNote('')
      onClose()
    } catch (err) {
      toast({ title: 'Could not add note', description: err instanceof Error ? err.message : String(err), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  async function patch(fields: Record<string, unknown>) {
    if (!detail) return
    setBusy(true)
    try {
      await api.patch(`/api/incidents/${detail.id}`, fields)
      onClose()
    } catch (err) {
      toast({ title: 'Update failed', description: err instanceof Error ? err.message : String(err), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={Boolean(detail)} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto scroll-thin">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="font-mono text-xs text-muted-foreground">{detail?.code}</span>
            {detail?.title}
          </DialogTitle>
        </DialogHeader>
        {detail ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge severity={detail.severity} />
              <IncidentStatusBadge status={detail.status} />
              <span className="text-xs text-muted-foreground">{INCIDENT_CATEGORY_LABELS[detail.category as keyof typeof INCIDENT_CATEGORY_LABELS] ?? detail.category}</span>
              <span className="text-xs text-muted-foreground">{formatDateTime(detail.occurredAt)}</span>
            </div>
            <p className="text-sm leading-relaxed">{detail.description}</p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div><span className="text-muted-foreground">Camera: </span>{detail.camera ? (
                <button className="underline underline-offset-2" onClick={() => onOpenCamera(detail.camera!.id)}>{detail.camera!.code}</button>
              ) : 'Not linked'}</div>
              <div><span className="text-muted-foreground">Building: </span>{detail.building?.name ?? '-'}</div>
              <div><span className="text-muted-foreground">Reported by: </span>{detail.reporter.name}</div>
              <div><span className="text-muted-foreground">Assigned: </span>{detail.assignee?.name ?? 'Unassigned'}</div>
              <div><span className="text-muted-foreground">Recording: </span>{detail.recordingRef ?? '-'}</div>
              {detail.resolution ? <div><span className="text-muted-foreground">Resolution: </span>{detail.resolution}</div> : null}
            </div>

            {canManage ? (
              <div className="flex flex-wrap gap-2 rounded-lg border p-2.5">
                <Select value={detail.status} onValueChange={(v) => patch({ status: v })}>
                  <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>{INCIDENT_STATUSES.map((s) => <SelectItem key={s} value={s}>{INCIDENT_STATUS_LABELS[s]}</SelectItem>)}</SelectContent>
                </Select>
                <Button size="sm" variant="outline" className="h-8 text-xs" disabled={busy} onClick={() => patch({ resolution: prompt('Resolution details') ?? detail.resolution })}>Set resolution</Button>
              </div>
            ) : null}

            <div>
              <div className="mb-2 text-xs font-semibold">Notes ({detail.notes.length})</div>
              <div className="max-h-48 space-y-2 overflow-y-auto scroll-thin rounded-lg border p-2.5">
                {detail.notes.length === 0 ? <div className="text-xs text-muted-foreground">No notes yet.</div> : detail.notes.map((n) => (
                  <div key={n.id} className="rounded border bg-muted/40 px-2.5 py-1.5">
                    <div className="text-[10px] text-muted-foreground">{n.author.name} | {formatDateTime(n.createdAt)}</div>
                    <div className="mt-0.5 text-xs leading-relaxed">{n.body}</div>
                  </div>
                ))}
              </div>
              <form onSubmit={addNote} className="mt-2 flex gap-2">
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note" required minLength={2} className="text-xs" />
                <Button type="submit" size="sm" disabled={busy || note.length < 2}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Add</Button>
              </form>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
