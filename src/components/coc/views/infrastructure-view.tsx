'use client'

import { useCallback, useEffect, useState } from 'react'
import { api, formatDateTime } from '@/lib/api-client'
import { useSession } from 'next-auth/react'
import { hasPerm } from '@/lib/rbac'
import { PageHeader, EmptyState, NvrStatusBadge, IntegrationNotice } from '../kit'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Loader2, Plus, KeyRound, Server } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import { NVR_TYPES, NVR_TYPE_LABELS, NVR_STATUSES, NVR_STATUS_LABELS } from '@/lib/constants'
import { cn } from '@/lib/utils'

interface NvrRow {
  id: string
  name: string
  deviceType: string
  manufacturer: string | null
  model: string | null
  serialNumber: string | null
  location: string | null
  ip: string | null
  port: number | null
  protocol: string | null
  status: string
  storageSpec: string | null
  channels: number | null
  notes: string | null
  redacted?: boolean
  _count?: { cameras: number }
}

export function InfrastructureView() {
  const { data: session } = useSession()
  const canManage = hasPerm(session?.user?.role, 'nvr.manage')
  const [rows, setRows] = useState<NvrRow[] | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [detail, setDetail] = useState<NvrRow | null>(null)
  const [credOpen, setCredOpen] = useState<NvrRow | null>(null)

  const load = useCallback(() => {
    api.get<NvrRow[]>('/api/nvrs').then(setRows).catch(() => setRows([]))
  }, [])

  useEffect(() => { load() }, [load])

  async function removeCred(nvr: NvrRow) {
    try {
      await api.delete(`/api/nvrs/${nvr.id}/credentials`)
      toast({ title: 'Credentials removed' })
      setCredOpen(null)
      load()
    } catch (e) {
      toast({ title: 'Failed', description: e instanceof Error ? e.message : String(e), variant: 'destructive' })
    }
  }

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader
        title="Infrastructure"
        description="The NVR, DVR, VMS and gateway fleet that will record and serve footage. Registering real devices here is the first step of hardware integration; the secure local gateway bridges the private campus network to this portal."
        actions={canManage ? <Button size="sm" onClick={() => setFormOpen(true)}><Plus className="h-4 w-4" /> Register device</Button> : null}
      />

      <IntegrationNotice>
        No NVR is connected yet. Device records hold the inventory; the credential vault stores
        secrets encrypted (AES-256-GCM) for the future gateway. Network fields are visible only to
        roles with device-management permission.
      </IntegrationNotice>

      {rows === null ? (
        <div className="flex items-center justify-center py-24"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : rows.length === 0 ? (
        <EmptyState title="No devices registered" body="Register NVR, DVR or gateway devices to build the recording infrastructure inventory." />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <div className="max-h-[58vh] overflow-y-auto scroll-thin">
            <Table>
              <TableHeader className="sticky top-0 bg-card">
                <TableRow>
                  <TableHead>Device</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Manufacturer / model</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Channels</TableHead>
                  <TableHead>Cameras</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((n) => (
                  <TableRow key={n.id}>
                    <TableCell>
                      <button className="text-left" onClick={() => setDetail(n)}>
                        <div className="text-sm font-medium hover:underline">{n.name}</div>
                        <div className="text-[10px] text-muted-foreground">{n.redacted ? 'network fields hidden' : `${n.ip ?? 'no ip'}:${n.port ?? '-'}`}</div>
                      </button>
                    </TableCell>
                    <TableCell className="text-xs">{NVR_TYPE_LABELS[n.deviceType as keyof typeof NVR_TYPE_LABELS] ?? n.deviceType}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{[n.manufacturer, n.model].filter(Boolean).join(' ') || '-'}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{n.location ?? '-'}</TableCell>
                    <TableCell className="text-xs tabular-nums">{n.channels ?? '-'}</TableCell>
                    <TableCell className="text-xs tabular-nums">{n._count?.cameras ?? 0}</TableCell>
                    <TableCell><NvrStatusBadge status={n.status} /></TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {canManage ? (
                          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setCredOpen(n)}>
                            <KeyRound className="h-3 w-3" /> Credentials
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      <NvrForm open={formOpen} onClose={() => setFormOpen(false)} onSaved={() => { setFormOpen(false); load() }} />
      <NvrCredentialDialog nvr={credOpen} onClose={() => setCredOpen(null)} onSaved={() => { setCredOpen(null); load() }} onRemove={removeCred} />

      <Dialog open={Boolean(detail)} onOpenChange={(v) => { if (!v) setDetail(null) }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{detail?.name}</DialogTitle></DialogHeader>
          {detail ? (
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2"><NvrStatusBadge status={detail.status} /><span className="text-xs text-muted-foreground">{NVR_TYPE_LABELS[detail.deviceType as keyof typeof NVR_TYPE_LABELS] ?? detail.deviceType}</span></div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div><span className="text-muted-foreground">Location: </span>{detail.location ?? '-'}</div>
                <div><span className="text-muted-foreground">Serial: </span>{detail.redacted ? 'hidden' : detail.serialNumber ?? '-'}</div>
                <div><span className="text-muted-foreground">IP: </span>{detail.redacted ? 'hidden' : detail.ip ?? '-'}</div>
                <div><span className="text-muted-foreground">Port: </span>{detail.redacted ? 'hidden' : detail.port ?? '-'}</div>
                <div><span className="text-muted-foreground">Protocol: </span>{detail.protocol ?? '-'}</div>
                <div><span className="text-muted-foreground">Storage: </span>{detail.storageSpec ?? '-'}</div>
                <div><span className="text-muted-foreground">Channels: </span>{detail.channels ?? '-'}</div>
                <div><span className="text-muted-foreground">Cameras attached: </span>{detail._count?.cameras ?? 0}</div>
              </div>
              {detail.notes ? <div className="rounded border bg-muted/40 px-2.5 py-1.5 text-xs">{detail.notes}</div> : null}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function NvrForm({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ name: '', deviceType: 'nvr', manufacturer: '', model: '', serialNumber: '', location: '', ip: '', port: '', protocol: '', status: 'awaiting_config', storageSpec: '', channels: '', notes: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api.post('/api/nvrs', {
        name: form.name,
        deviceType: form.deviceType,
        manufacturer: form.manufacturer || null,
        model: form.model || null,
        serialNumber: form.serialNumber || null,
        location: form.location || null,
        ip: form.ip || null,
        port: form.port ? Number(form.port) : null,
        protocol: form.protocol || null,
        status: form.status,
        storageSpec: form.storageSpec || null,
        channels: form.channels ? Number(form.channels) : null,
        notes: form.notes || null,
      })
      onSaved()
      setForm({ name: '', deviceType: 'nvr', manufacturer: '', model: '', serialNumber: '', location: '', ip: '', port: '', protocol: '', status: 'awaiting_config', storageSpec: '', channels: '', notes: '' })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto scroll-thin">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><Server className="h-4 w-4" /> Register device</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="nf-name">Name *</Label><Input id="nf-name" required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="NVR Main Block" /></div>
            <div className="space-y-1.5">
              <Label>Device type</Label>
              <Select value={form.deviceType} onValueChange={(v) => setForm({ ...form, deviceType: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{NVR_TYPES.map((t) => <SelectItem key={t} value={t}>{NVR_TYPE_LABELS[t]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label htmlFor="nf-mfr">Manufacturer</Label><Input id="nf-mfr" value={form.manufacturer} onChange={(e) => setForm({ ...form, manufacturer: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="nf-model">Model</Label><Input id="nf-model" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="nf-serial">Serial</Label><Input id="nf-serial" value={form.serialNumber} onChange={(e) => setForm({ ...form, serialNumber: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="nf-loc">Location</Label><Input id="nf-loc" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Server room rack 2" /></div>
            <div className="space-y-1.5"><Label htmlFor="nf-ip">IP address</Label><Input id="nf-ip" value={form.ip} onChange={(e) => setForm({ ...form, ip: e.target.value })} placeholder="10.20.0.10" /></div>
            <div className="space-y-1.5"><Label htmlFor="nf-port">Port</Label><Input id="nf-port" type="number" value={form.port} onChange={(e) => setForm({ ...form, port: e.target.value })} placeholder="8000" /></div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{NVR_STATUSES.map((s) => <SelectItem key={s} value={s}>{NVR_STATUS_LABELS[s]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label htmlFor="nf-chan">Channels</Label><Input id="nf-chan" type="number" value={form.channels} onChange={(e) => setForm({ ...form, channels: e.target.value })} placeholder="32" /></div>
            <div className="space-y-1.5"><Label htmlFor="nf-stor">Storage spec</Label><Input id="nf-stor" value={form.storageSpec} onChange={(e) => setForm({ ...form, storageSpec: e.target.value })} placeholder="4x 8TB WD Purple" /></div>
            <div className="space-y-1.5"><Label htmlFor="nf-proto">Protocol</Label><Input id="nf-proto" value={form.protocol} onChange={(e) => setForm({ ...form, protocol: e.target.value })} placeholder="hikvision / onvif" /></div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="nf-notes">Notes</Label><Textarea id="nf-notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          {error ? <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{error}</div> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Register</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function NvrCredentialDialog({ nvr, onClose, onSaved, onRemove }: { nvr: NvrRow | null; onClose: () => void; onSaved: () => void; onRemove: (n: NvrRow) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [hasCreds, setHasCreds] = useState<boolean | null>(null)

  useEffect(() => {
    if (nvr) { setUsername(''); setPassword(''); setHasCreds(null) }
  }, [nvr])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!nvr) return
    setBusy(true)
    try {
      await api.put(`/api/nvrs/${nvr.id}/credentials`, { username, password })
      toast({ title: 'Credentials sealed' })
      onSaved()
    } catch (err) {
      toast({ title: 'Failed to store', description: err instanceof Error ? err.message : String(err), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={Boolean(nvr)} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Credential vault | {nvr?.name}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="rounded-lg border bg-muted/40 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
            Sealed with AES-256-GCM. The plaintext can never be read back through the API; only the
            future integration gateway consumes it server-side.
          </div>
          <div className="space-y-1.5"><Label htmlFor="nc-u">Device username</Label><Input id="nc-u" required value={username} onChange={(e) => setUsername(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="nc-p">Device password</Label><Input id="nc-p" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          <div className="flex justify-between gap-2">
            {nvr && hasCreds !== false ? (
              <Button type="button" variant="outline" size="sm" className="text-red-700" onClick={() => nvr && onRemove(nvr)}>Remove stored</Button>
            ) : <span />}
            <Button type="submit" size="sm" disabled={busy}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />} Seal credentials</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
