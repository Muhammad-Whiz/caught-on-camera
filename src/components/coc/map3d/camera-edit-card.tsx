'use client'

// Floating edit card for the camera marker selected in edit mode: heading and
// FOV sliders with a live cone preview in the scene, remove-from-map action.

import { MapPinOff, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { CameraStatusBadge } from '@/components/coc/kit'
import type { CameraRec } from './types'

interface CameraEditCardProps {
  camera: CameraRec
  heading: number
  fovDeg: number
  busy: boolean
  onHeadingFov: (heading: number, fovDeg: number) => void
  onClose: () => void
  onOpenDetails: () => void
  onRemove: () => void
}

export function CameraEditCard({ camera, heading, fovDeg, busy, onHeadingFov, onClose, onOpenDetails, onRemove }: CameraEditCardProps) {
  return (
    <div className="w-[300px] max-w-[calc(100%-1rem)] rounded-lg border bg-card p-4 shadow-lg">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">{camera.code}</span>
            <CameraStatusBadge status={camera.status} />
          </div>
          <div className="mt-0.5 truncate text-xs text-muted-foreground">{camera.name}</div>
        </div>
        <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label="Close edit panel" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        Drag the marker to move it. The sliders update the coverage cone preview live and save after a short pause.
      </p>

      <div className="mt-3 grid gap-3">
        <div className="grid gap-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="cam-heading" className="text-xs">Rotate view direction</Label>
            <span className="text-xs tabular-nums text-muted-foreground">{Math.round(heading)} deg</span>
          </div>
          <Slider
            id="cam-heading"
            value={[heading]}
            min={0}
            max={360}
            step={1}
            onValueChange={(v) => onHeadingFov(v[0] ?? 0, fovDeg)}
            aria-label="Rotate view direction in degrees"
          />
        </div>
        <div className="grid gap-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="cam-fov" className="text-xs">Set FOV</Label>
            <span className="text-xs tabular-nums text-muted-foreground">{Math.round(fovDeg)} deg</span>
          </div>
          <Slider
            id="cam-fov"
            value={[fovDeg]}
            min={10}
            max={170}
            step={1}
            onValueChange={(v) => onHeadingFov(heading, v[0] ?? 90)}
            aria-label="Field of view in degrees"
          />
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <Button size="sm" variant="outline" className="flex-1" onClick={onOpenDetails}>
          Details
        </Button>
        <Button size="sm" variant="outline" className="flex-1 text-red-700 hover:text-red-800 hover:bg-red-50" disabled={busy} onClick={onRemove}>
          <MapPinOff className="mr-1 h-3.5 w-3.5" /> Remove
        </Button>
      </div>
    </div>
  )
}
