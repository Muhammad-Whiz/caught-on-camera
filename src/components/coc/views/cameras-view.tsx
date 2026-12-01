'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '@/lib/api-client'
import { useSession } from 'next-auth/react'
import { hasPerm } from '@/lib/rbac'
import { useUI } from '@/lib/store'
import { PageHeader, CameraStatusBadge, EmptyState } from '../kit'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CameraForm, type CameraRecord, useBuildings } from '../camera-form'
import { CameraStatusBadge as CSB } from '../kit'
import { Loader2, Plus, Search, LayoutGrid, List } from 'lucide-react'
import { CAMERA_CATEGORIES, CAMERA_CATEGORY_LABELS, CAMERA_STATUSES, CAMERA_STATUS_LABELS } from '@/lib/constants'
import { cn } from '@/lib/utils'

type View = 'table' | 'grid'

export function CamerasView() {
  const { data: session } = useSession()
  const role = session?.user?.role
  const { openCameraDetail } = useUI()
  const [cameras, setCameras] = useState<CameraRecord[] | null>(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const [buildingId, setBuildingId] = useState('all')
  const [category, setCategory] = useState('all')
  const [view, setView] = useState<View>('table')
  const [formOpen, setFormOpen] = useState(false)
  const buildings = useBuildings()
  const canManage = hasPerm(role, 'camera.manage')

  const load = useCallback(async () => {
    const params = new URLSearchParams()
    if (q) params.set('q', q)
    if (status !== 'all') params.set('status', status)
    if (buildingId !== 'all') params.set('buildingId', buildingId)
    if (category !== 'all') params.set('category', category)
    setCameras(await api.get<CameraRecord[]>(`/api/cameras?${params.toString()}`))
  }, [q, status, buildingId, category])

  useEffect(() => {
    const t = setTimeout(() => { load().catch(() => setCameras([])) }, 200)
    return () => clearTimeout(t)
  }, [load])

  const buildingName = useMemo(() => {
    const m = new Map<string, string>()
    for (const b of buildings) m.set(b.id, b.name)
    return m
  }, [buildings])

  return (
    <div className="space-y-4 p-6">
      <PageHeader
        title="Camera inventory"
        description="Every registered camera with its location, status and network profile. Sensitive network fields are visible only to roles with the sensitive-view permission."
        actions={canManage ? <Button size="sm" onClick={() => setFormOpen(true)}><Plus className="h-4 w-4" /> Register camera</Button> : null}
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, code, model" className="w-56 pl-8" />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {CAMERA_STATUSES.map((s) => <SelectItem key={s} value={s}>{CAMERA_STATUS_LABELS[s]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={buildingId} onValueChange={setBuildingId}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All buildings</SelectItem>
            {buildings.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {CAMERA_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{CAMERA_CATEGORY_LABELS[c]}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="ml-auto flex items-center gap-1 rounded-md border p-0.5">
          <Button variant={view === 'table' ? 'secondary' : 'ghost'} size="icon" className="h-7 w-7" aria-label="Table view" onClick={() => setView('table')}>
            <List className="h-3.5 w-3.5" />
          </Button>
          <Button variant={view === 'grid' ? 'secondary' : 'ghost'} size="icon" className="h-7 w-7" aria-label="Card view" onClick={() => setView('grid')}>
            <LayoutGrid className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {cameras === null ? (
        <div className="flex items-center justify-center py-24"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : cameras.length === 0 ? (
        <EmptyState
          title="No cameras match"
          body={q || status !== 'all' || buildingId !== 'all' || category !== 'all'
            ? 'Adjust the filters to see more of the inventory.'
            : 'No cameras are registered yet. Register the first camera to begin building the inventory.'}
          action={canManage ? <Button size="sm" variant="outline" onClick={() => setFormOpen(true)}><Plus className="h-3.5 w-3.5" /> Register camera</Button> : undefined}
        />
      ) : view === 'table' ? (
        <div className="overflow-hidden rounded-lg border bg-card">
          <div className="max-h-[62vh] overflow-y-auto scroll-thin">
            <Table>
              <TableHeader className="sticky top-0 bg-card">
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Integration</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cameras.map((c) => (
                  <TableRow key={c.id} className="cursor-pointer" onClick={() => openCameraDetail(c.id)}>
                    <TableCell className="font-mono text-xs text-muted-foreground">{c.code}</TableCell>
                    <TableCell className="max-w-56 truncate font-medium">{c.name}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {[buildingName.get(c.buildingId ?? '') ?? c.locationNote, c.room].filter(Boolean).join(' | ') || 'Unassigned'}
                    </TableCell>
                    <TableCell className="text-xs">{CAMERA_CATEGORY_LABELS[c.category as keyof typeof CAMERA_CATEGORY_LABELS] ?? c.category}</TableCell>
                    <TableCell><CSB status={c.status} /></TableCell>
                    <TableCell className="text-right text-[11px] text-muted-foreground">{c.integrationStatus.replaceAll('_', ' ')}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {cameras.map((c) => (
            <button
              key={c.id}
              onClick={() => openCameraDetail(c.id)}
              className={cn(
                'rounded-lg border bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono text-[10px] text-muted-foreground">{c.code}</div>
                  <div className="truncate text-sm font-medium">{c.name}</div>
                </div>
                <CameraStatusBadge status={c.status} />
              </div>
              <div className="mt-2 text-xs text-muted-foreground">
                {[buildingName.get(c.buildingId ?? '') ?? c.locationNote, c.room].filter(Boolean).join(' | ') || 'Unassigned'}
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
                <span>{CAMERA_CATEGORY_LABELS[c.category as keyof typeof CAMERA_CATEGORY_LABELS] ?? c.category}</span>
                <span>{c.hasCredentials ? 'credentials sealed' : 'no credentials'}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      <CameraForm open={formOpen} onClose={() => setFormOpen(false)} onSaved={load} />
    </div>
  )
}
