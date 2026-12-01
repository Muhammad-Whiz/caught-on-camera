'use client'

// 16:9 player stage. There is no recording source yet, so this renders the
// honest no-source state: camera identity, camera status, and a clear
// explanation. Grid + scan-sweep texture only; never a fake video frame.

import { CameraStatusBadge, IntegrationStatusBadge } from '@/components/coc/kit'
import { VideoOff } from 'lucide-react'
import type { ArchiveCamera } from './types'

interface PlayerStageProps {
  camera: ArchiveCamera | null
  dateStr: string
}

export function PlayerStage({ camera, dateStr }: PlayerStageProps) {
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-border bg-black/50">
      {/* subtle grid texture */}
      <div
        className="absolute inset-0 opacity-[0.06]"
        aria-hidden
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
        }}
      />
      {/* scan sweep */}
      <div className="pointer-events-none absolute inset-x-0 h-20 scan-sweep bg-gradient-to-b from-transparent via-white/[0.05] to-transparent" aria-hidden />

      {!camera ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
          <VideoOff className="h-7 w-7 text-muted-foreground/60" />
          <p className="text-sm text-muted-foreground">Select a camera on the left to load its archive workspace.</p>
        </div>
      ) : (
        <div className="absolute inset-0 flex flex-col justify-between p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="font-mono text-xs font-semibold text-foreground/90">{camera.code}</div>
              <div className="truncate text-sm font-medium text-foreground">{camera.name}</div>
              {camera.building ? (
                <div className="mt-0.5 text-[11px] text-muted-foreground">{camera.building.code} {camera.building.name}</div>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <CameraStatusBadge status={camera.status} />
              <IntegrationStatusBadge status={camera.integrationStatus} />
            </div>
          </div>

          <div className="max-w-xl space-y-1.5">
            <p className="text-xs font-semibold text-foreground/90">No recording source connected</p>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Recording playback requires a connected recording source. The interface below is operational
              and will drive the real player once the NVR gateway is integrated.
            </p>
            <p className="text-[10px] text-muted-foreground/70">Archive date selected: {dateStr}</p>
          </div>
        </div>
      )}
    </div>
  )
}
