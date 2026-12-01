'use client'

// Searchable camera selector with building filter for the archive workspace.

import { useMemo, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ArchiveCamera } from './types'

interface CameraRailProps {
  cameras: ArchiveCamera[]
  selectedId: string | null
  onSelect: (id: string) => void
  loading: boolean
  error: string | null
}

export function CameraRail({ cameras, selectedId, onSelect, loading, error }: CameraRailProps) {
  const [query, setQuery] = useState('')
  const [buildingId, setBuildingId] = useState<string>('all')

  const buildings = useMemo(() => {
    const map = new Map<string, { id: string; name: string; code: string }>()
    for (const c of cameras) {
      if (c.building && !map.has(c.building.id)) map.set(c.building.id, c.building)
    }
    return [...map.values()].sort((a, b) => a.code.localeCompare(b.code))
  }, [cameras])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return cameras.filter((c) => {
      if (buildingId !== 'all' && c.buildingId !== buildingId) return false
      if (!q) return true
      return `${c.code} ${c.name}`.toLowerCase().includes(q)
    })
  }, [cameras, query, buildingId])

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search cameras"
          aria-label="Search cameras"
          className="h-8 pl-8 text-xs"
        />
      </div>
      <Select value={buildingId} onValueChange={setBuildingId}>
        <SelectTrigger className="h-8 text-xs" aria-label="Filter by building">
          <SelectValue placeholder="All buildings" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All buildings ({cameras.length})</SelectItem>
          {buildings.map((b) => (
            <SelectItem key={b.id} value={b.id}>
              {b.code} {b.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {loading ? (
        <div className="space-y-1.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-11 animate-pulse rounded-md bg-muted/60" />
          ))}
        </div>
      ) : error ? (
        <p className="rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-2 text-[11px] leading-relaxed text-red-300">
          Camera list unavailable: {error}
        </p>
      ) : (
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto lg:max-h-[380px]" role="listbox" aria-label="Camera list">
          {filtered.length === 0 ? (
            <p className="px-1 py-4 text-center text-[11px] text-muted-foreground">
              No cameras match the current search and building filter.
            </p>
          ) : (
            <ul className="space-y-1">
              {filtered.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={c.id === selectedId}
                    onClick={() => onSelect(c.id)}
                    className={cn(
                      'w-full rounded-md border px-2.5 py-1.5 text-left transition-colors',
                      c.id === selectedId
                        ? 'border-primary/60 bg-accent'
                        : 'border-transparent hover:bg-accent/60'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-foreground/90">{c.code}</span>
                      <span
                        className={cn(
                          'h-1.5 w-1.5 shrink-0 rounded-full',
                          c.status === 'connected' ? 'bg-emerald-500' : c.status === 'offline' ? 'bg-red-500' : 'bg-slate-400'
                        )}
                        aria-hidden
                      />
                    </div>
                    <div className="truncate text-xs text-foreground/80">{c.name}</div>
                    <div className="truncate text-[10px] text-muted-foreground">
                      {c.building ? `${c.building.code} · ` : ''}
                      {c.status.replaceAll('_', ' ')}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <p className="text-[10px] text-muted-foreground">
        {filtered.length} of {cameras.length} cameras shown
      </p>
    </div>
  )
}
