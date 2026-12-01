'use client'

// Camera rail: search, filters and the draggable camera inventory used to
// arm tiles in the live workspace. Rendered inside the desktop aside and
// inside the mobile Sheet with identical props.

import { useDraggable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { Search, RotateCw, MousePointerClick } from 'lucide-react'
import { CAMERA_STATUSES, CAMERA_STATUS_LABELS } from '@/lib/constants'
import type { CameraRecord, BuildingRow } from '../camera-form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

export type RailCamera = CameraRecord & {
  building?: { id: string; name: string; code: string } | null
  floor?: { id: string; name: string; level: number } | null
  nvr?: { id: string; name: string; deviceType: string } | null
}

export interface GroupSummary {
  id: string
  name: string
  color?: string | null
  description?: string | null
  members: { camera?: { id: string } | null }[]
}

export interface RailFilters {
  q: string
  buildingId: string
  floorId: string
  status: string
  groupId: string
}

export const DEFAULT_RAIL_FILTERS: RailFilters = { q: '', buildingId: 'all', floorId: 'all', status: 'all', groupId: 'all' }

export interface CameraRailProps {
  cameras: RailCamera[] | null
  loading: boolean
  error: string | null
  buildings: BuildingRow[]
  groups: GroupSummary[]
  filters: RailFilters
  onFiltersChange: (f: RailFilters) => void
  onPick: (camera: RailCamera) => void
  assignedTileOf: (cameraId: string) => number | null
  onRetry: () => void
}

const STATUS_DOT: Record<string, string> = {
  connected: 'bg-emerald-500',
  offline: 'bg-red-500',
  maintenance: 'bg-amber-500',
  awaiting_integration: 'bg-slate-400',
  archived: 'bg-zinc-400',
}

function RailItem({
  camera,
  tile,
  onPick,
}: {
  camera: RailCamera
  tile: number | null
  onPick: (camera: RailCamera) => void
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `rail-cam-${camera.id}`,
    data: { cameraId: camera.id },
  })
  const secondary = camera.building?.name ?? camera.locationNote ?? 'No building assigned'
  return (
    <button
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={() => onPick(camera)}
      data-testid={`rail-item-${camera.code}`}
      title={`${camera.code} ${camera.name}: click to fill the selected tile, drag onto any tile`}
      className={cn(
        'flex w-full items-center gap-2 rounded-md border bg-card px-2 py-1.5 text-left transition-colors hover:bg-accent',
        isDragging && 'cursor-grabbing opacity-50 shadow-lg',
        tile != null && 'border-ring/50'
      )}
      style={transform ? { transform: CSS.Transform.toString(transform) } : undefined}
    >
      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', STATUS_DOT[camera.status] ?? 'bg-slate-400')} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="font-mono text-[11px] font-semibold">{camera.code}</span>
          <span className="truncate text-[11px] text-muted-foreground">{camera.name}</span>
        </span>
        <span className="mt-0.5 flex items-center gap-1 text-[10px] text-muted-foreground/80">
          <span className="truncate">{secondary}</span>
          {camera.floor ? <span className="shrink-0">/ {camera.floor.name}</span> : null}
        </span>
      </span>
      {tile != null ? (
        <span className="shrink-0 rounded bg-foreground/10 px-1 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wide text-foreground/70">
          T{tile + 1}
        </span>
      ) : (
        <MousePointerClick className="h-3 w-3 shrink-0 text-muted-foreground/50" aria-hidden />
      )}
    </button>
  )
}

export function CameraRail({
  cameras,
  loading,
  error,
  buildings,
  groups,
  filters,
  onFiltersChange,
  onPick,
  assignedTileOf,
  onRetry,
}: CameraRailProps) {
  const building = buildings.find((b) => b.id === filters.buildingId)
  const floors = building?.floors ?? []
  const memberIds = new Set<string>()
  if (filters.groupId !== 'all') {
    const g = groups.find((x) => x.id === filters.groupId)
    for (const m of g?.members ?? []) if (m.camera?.id) memberIds.add(m.camera.id)
  }
  const visible = (cameras ?? []).filter((c) => filters.groupId === 'all' || memberIds.has(c.id))
  const filtered = filters.groupId !== 'all'

  function set<K extends keyof RailFilters>(key: K, value: RailFilters[K]) {
    const next: RailFilters = { ...filters, [key]: value }
    if (key === 'buildingId') next.floorId = 'all'
    onFiltersChange(next)
  }

  const filtersActive =
    filters.q.trim() !== '' || filters.buildingId !== 'all' || filters.floorId !== 'all' ||
    filters.status !== 'all' || filters.groupId !== 'all'

  return (
    <div className="flex min-h-0 flex-col gap-2.5" data-testid="camera-rail">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          value={filters.q}
          onChange={(e) => set('q', e.target.value)}
          placeholder="Search code, name, model..."
          aria-label="Search cameras"
          className="h-8 pl-7 text-xs"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="min-w-0 space-y-1">
          <Label className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Building</Label>
          <Select value={filters.buildingId} onValueChange={(v) => set('buildingId', v)}>
            <SelectTrigger size="sm" className="h-8 w-full text-xs" aria-label="Filter by building">
              <SelectValue placeholder="All buildings" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All buildings</SelectItem>
              {buildings.map((b) => (
                <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0 space-y-1">
          <Label className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Floor</Label>
          <Select value={filters.floorId} onValueChange={(v) => set('floorId', v)} disabled={filters.buildingId === 'all'}>
            <SelectTrigger size="sm" className="h-8 w-full text-xs" aria-label="Filter by floor">
              <SelectValue placeholder="All floors" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All floors</SelectItem>
              {floors.map((f) => (
                <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0 space-y-1">
          <Label className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Status</Label>
          <Select value={filters.status} onValueChange={(v) => set('status', v)}>
            <SelectTrigger size="sm" className="h-8 w-full text-xs" aria-label="Filter by status">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {CAMERA_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>{CAMERA_STATUS_LABELS[s]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0 space-y-1">
          <Label className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Group</Label>
          <Select value={filters.groupId} onValueChange={(v) => set('groupId', v)}>
            <SelectTrigger size="sm" className="h-8 w-full text-xs" aria-label="Filter by group">
              <SelectValue placeholder="All groups" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All groups</SelectItem>
              {groups.map((g) => (
                <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {filtersActive ? (
        <button
          className="text-left text-[10px] text-muted-foreground underline underline-offset-2 hover:text-foreground"
          onClick={() => onFiltersChange(DEFAULT_RAIL_FILTERS)}
        >
          Clear all filters
        </button>
      ) : null}

      <div className="scroll-thin -mx-0.5 min-h-0 flex-1 space-y-1 overflow-y-auto px-0.5 pt-0.5" aria-label="Camera list">
        {error ? (
          <div className="space-y-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs">
            <p className="leading-relaxed text-destructive">{error}</p>
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={onRetry}>
              <RotateCw className="mr-1.5 h-3 w-3" /> Retry
            </Button>
          </div>
        ) : cameras === null && loading ? (
          <div className="space-y-1" aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-11 animate-pulse rounded-md border bg-card/60" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-md border border-dashed p-3 text-[11px] leading-relaxed text-muted-foreground">
            {filtered
              ? 'No cameras match the active filters. Clear them to see the full inventory.'
              : 'No cameras are registered yet. Add cameras in the Cameras section.'}
          </div>
        ) : (
          visible.map((camera) => (
            <RailItem key={camera.id} camera={camera} tile={assignedTileOf(camera.id)} onPick={onPick} />
          ))
        )}
      </div>

      <div className="border-t pt-2 text-[10px] text-muted-foreground">
        {loading && cameras !== null ? 'Refreshing list...' : `${visible.length} camera${visible.length === 1 ? '' : 's'} shown`}
        <span className="mt-0.5 block">Click a camera to fill the selected tile, or drag it onto any tile.</span>
      </div>
    </div>
  )
}
