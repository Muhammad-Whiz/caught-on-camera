'use client'

// Map edit dialogs: place an unplaced camera at a clicked ground point, and
// create a building whose footprint is drawn as a two-click rectangle.

import { useEffect, useMemo, useState } from 'react'
import { MapPin, Loader2 } from 'lucide-react'
import { api } from '@/lib/api-client'
import { CAMERA_CATEGORY_LABELS, type CameraCategory } from '@/lib/constants'
import { toast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { CameraRec, PlanPoint } from './types'

// ---------------- place camera ----------------

export function PlaceCameraDialog({ point, onClose, onPlaced }: { point: PlanPoint | null; onClose: () => void; onPlaced: () => void }) {
  const [cameras, setCameras] = useState<CameraRec[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [placingId, setPlacingId] = useState<string | null>(null)

  useEffect(() => {
    if (!point) return
    let alive = true
    setCameras(null)
    setError(null)
    api
      .get<CameraRec[]>('/api/cameras')
      .then((cs) => {
        if (alive) setCameras(cs)
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : String(e))
      })
    return () => {
      alive = false
    }
  }, [point])

  const unplaced = useMemo(
    () => (cameras ?? []).filter((c) => typeof c.mapX !== 'number' || typeof c.mapY !== 'number'),
    [cameras]
  )

  async function place(cam: CameraRec) {
    if (!point) return
    setPlacingId(cam.id)
    try {
      await api.patch(`/api/cameras/${cam.id}`, { mapX: Math.round(point.x * 10) / 10, mapY: Math.round(point.y * 10) / 10 })
      toast({ title: `${cam.code} placed`, description: `Map position set to (${point.x.toFixed(1)}, ${point.y.toFixed(1)}) m.` })
      onPlaced()
      onClose()
    } catch (e) {
      toast({ title: 'Could not place camera', description: e instanceof Error ? e.message : String(e), variant: 'destructive' })
    } finally {
      setPlacingId(null)
    }
  }

  return (
    <Dialog open={point !== null} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Place a camera{point ? ` at (${point.x.toFixed(0)}, ${point.y.toFixed(0)}) m` : ''}</DialogTitle>
          <DialogDescription>Pick an unplaced camera from the inventory. Its campus plan position will be set to the clicked point.</DialogDescription>
        </DialogHeader>

        {error ? <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</div> : null}

        {!error && cameras === null ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading camera inventory...
          </div>
        ) : null}

        {cameras !== null && unplaced.length === 0 ? (
          <div className="rounded-lg border border-dashed px-4 py-6 text-sm leading-relaxed text-muted-foreground">
            Every camera in the inventory already has a position on the map. To free one up, select its marker in edit mode and use Remove from map, then try again.
          </div>
        ) : null}

        {unplaced.length > 0 ? (
          <div className="scroll-thin max-h-72 overflow-y-auto rounded-lg border">
            {unplaced.map((cam) => (
              <button
                key={cam.id}
                onClick={() => void place(cam)}
                disabled={placingId !== null}
                className="flex w-full items-center justify-between gap-3 border-b px-3 py-2.5 text-left text-sm last:border-b-0 hover:bg-accent disabled:opacity-50"
              >
                <span className="min-w-0 truncate">
                  <span className="font-medium">{cam.code}</span>
                  <span className="ml-1.5 text-muted-foreground">{cam.name}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                  {CAMERA_CATEGORY_LABELS[cam.category as CameraCategory] ?? cam.category}
                  {placingId === cam.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MapPin className="h-3.5 w-3.5" />}
                </span>
              </button>
            ))}
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------- add building ----------------

export interface BuildingDraft {
  name: string
  code: string
  heightM: number
  color: string
}

export function AddBuildingDialog({ open, onClose, onStartDraw }: { open: boolean; onClose: () => void; onStartDraw: (d: BuildingDraft) => void }) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [heightM, setHeightM] = useState('12')
  const [color, setColor] = useState('#8fa3b8')
  const [error, setError] = useState<string | null>(null)

  function reset() {
    setName('')
    setCode('')
    setHeightM('12')
    setColor('#8fa3b8')
    setError(null)
  }

  function submit() {
    const n = name.trim()
    const c = code.trim().toUpperCase()
    if (n.length < 2) return setError('Name must be at least 2 characters.')
    if (c.length < 2 || c.length > 12) return setError('Code must be 2 to 12 characters.')
    const h = Number(heightM)
    if (!Number.isFinite(h) || h < 1 || h > 120) return setError('Height must be between 1 and 120 meters.')
    setError(null)
    onStartDraw({ name: n, code: c, heightM: Math.round(h * 10) / 10, color })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          reset()
          onClose()
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add building</DialogTitle>
          <DialogDescription>Describe the building, then click two corners on the map to draw its rectangular footprint.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="bld-name">Name</Label>
            <Input id="bld-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. New Science Annex" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="bld-code">Code</Label>
              <Input id="bld-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="NSA" maxLength={12} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="bld-height">Height (m)</Label>
              <Input id="bld-height" type="number" min={1} max={120} step={0.5} value={heightM} onChange={(e) => setHeightM(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="bld-color">Color</Label>
            <div className="flex items-center gap-2">
              <input
                id="bld-color"
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-9 w-14 cursor-pointer rounded-md border bg-background p-1"
                aria-label="Building color"
              />
              <Input value={color} onChange={(e) => setColor(e.target.value)} className="w-32 font-mono text-xs" />
            </div>
          </div>
          {error ? <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</div> : null}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              reset()
              onClose()
            }}
          >
            Cancel
          </Button>
          <Button onClick={submit}>Draw footprint on map</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
