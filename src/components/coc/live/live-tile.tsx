'use client'

// LiveTile: one cell of the monitoring grid. Owns the tile chrome: empty
// state, hover label, clear button, honest timestamp overlay, footer with
// camera identity, status badge, connection state and actions.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { Camera as CameraIcon, CameraOff, Info, X } from 'lucide-react'
import type { CameraRecord } from '@/components/coc/camera-form'
import { CameraStatusBadge } from '@/components/coc/kit'
import { resolveStreamSource } from '@/lib/stream'
import type { ConnectionState, PlayerStateUpdate } from '@/lib/stream'
import { formatDateTime } from '@/lib/api-client'
import { useUI } from '@/lib/store'
import { toast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { StreamPlayer } from './stream-player'

const CONN_META: Record<ConnectionState, { label: string; dot: string }> = {
  idle: { label: 'No feed source', dot: 'bg-slate-400' },
  connecting: { label: 'Connecting', dot: 'bg-amber-400 animate-pulse' },
  connected: { label: 'Live', dot: 'bg-emerald-500' },
  error: { label: 'Error', dot: 'bg-red-500' },
  unsupported: { label: 'Unavailable', dot: 'bg-zinc-400' },
}

function ConnChip({ conn }: { conn: PlayerStateUpdate }) {
  const meta = CONN_META[conn.state]
  return (
    <span className="flex shrink-0 items-center gap-1 rounded border border-border/60 bg-secondary/50 px-1 py-0.5 text-[9px] font-medium text-foreground/75" data-testid="tile-conn-state">
      <span className={cn('h-1 w-1 rounded-full', meta.dot)} aria-hidden />
      {conn.state === 'error' || conn.state === 'unsupported' ? 'Route issue' : meta.label}
    </span>
  )
}

/**
 * Bottom-right overlay. Honest by rule: placeholder tiles show the camera's
 * real lastSeenAt (or "Never seen"); adapter tiles show a live wall clock
 * because a connected source would stamp frames itself.
 */
function TileTimestamp({ camera }: { camera: CameraRecord }) {
  const source = useMemo(() => resolveStreamSource(camera), [camera])
  const live = source.kind !== 'none'
  const [now, setNow] = useState(() => new Date().toLocaleTimeString('en-GB', { hour12: false }))
  useEffect(() => {
    if (!live) return
    const timer = setInterval(() => setNow(new Date().toLocaleTimeString('en-GB', { hour12: false })), 1000)
    return () => clearInterval(timer)
  }, [live])
  const text = live
    ? now
    : camera.lastSeenAt
      ? `Last seen ${formatDateTime(camera.lastSeenAt)}`
      : 'Never seen'
  return (
    <div className="pointer-events-none absolute bottom-1.5 right-1.5 rounded bg-black/65 px-1.5 py-0.5 font-mono text-[9px] tabular-nums text-white/85" data-testid="tile-timestamp">
      {text}
    </div>
  )
}

export interface LiveTileProps {
  index: number
  camera: CameraRecord | null
  /** Assignment points at an id whose record cannot be loaded (deleted?). */
  missing: boolean
  /** Assignment exists but the record is still being fetched. */
  loadingCamera: boolean
  selected: boolean
  onSelect: () => void
  onClear: () => void
}

export function LiveTile({ index, camera, missing, loadingCamera, selected, onSelect, onClear }: LiveTileProps) {
  const { setNodeRef, isOver } = useDroppable({ id: `live-tile-${index}`, data: { index } })
  const { openCameraDetail } = useUI()
  const [conn, setConn] = useState<PlayerStateUpdate>({ state: 'idle' })
  const rootRef = useRef<HTMLDivElement | null>(null)
  const source = useMemo(() => (camera ? resolveStreamSource(camera) : null), [camera])
  const noFeed = !source || source.kind === 'none'

  function snapshot() {
    if (!camera) return
    const video = rootRef.current?.querySelector('video')
    const media = video instanceof HTMLVideoElement ? video : null
    if (!media || !media.videoWidth || !media.videoHeight) {
      toast({ title: 'Snapshot unavailable', description: 'No video frames are available from this camera right now.' })
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = media.videoWidth
    canvas.height = media.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      toast({ title: 'Snapshot unavailable', description: 'This browser refused a 2D canvas context.' })
      return
    }
    ctx.drawImage(media, 0, 0)
    const link = document.createElement('a')
    link.href = canvas.toDataURL('image/png')
    link.download = `${camera.code}-snapshot-${Date.now()}.png`
    link.click()
    toast({ title: 'Snapshot saved', description: `${camera.code}: frame captured from the live video element.` })
  }

  return (
    <div
      ref={(node) => {
        setNodeRef(node)
        rootRef.current = node
      }}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`Tile ${index + 1}${camera ? `, ${camera.code} ${camera.name}` : ', empty'}`}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect()
        }
      }}
      data-testid={`live-tile-${index + 1}`}
      className={cn(
        'group relative flex cursor-pointer flex-col overflow-hidden rounded-md border bg-card outline-none transition-shadow focus-visible:ring-1 focus-visible:ring-ring',
        selected && 'ring-1 ring-ring',
        isOver && 'ring-1 ring-emerald-400'
      )}
    >
      <div className="relative aspect-video w-full bg-black/50">
        {camera ? (
          <StreamPlayer camera={camera} onStateChange={setConn} />
        ) : missing ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-black/40 px-4 text-center">
            <CameraOff className="h-5 w-5 text-muted-foreground/60" aria-hidden />
            <p className="text-[10px] leading-relaxed text-muted-foreground">
              Assigned camera record could not be loaded. It may have been deleted. Clear this tile to release the slot.
            </p>
          </div>
        ) : loadingCamera ? (
          <div className="flex h-full w-full items-center justify-center bg-black/40">
            <span className="text-[10px] text-muted-foreground">Loading camera record...</span>
          </div>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-none border border-dashed border-border/70 bg-black/20 px-3 text-center">
            <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-widest text-muted-foreground">
              Tile {index + 1}
            </span>
            <p className="text-[10px] leading-relaxed text-muted-foreground" data-testid="tile-empty">
              Select a camera from the rail
            </p>
          </div>
        )}

        {camera ? (
          <>
            <div className="pointer-events-none absolute left-1.5 top-1.5 flex items-center gap-1 rounded bg-black/65 px-1.5 py-0.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-visible:opacity-100">
              <span className="font-mono text-[9px] font-semibold text-white/90">{camera.code}</span>
              <span className="max-w-[180px] truncate text-[9px] text-white/70">{camera.name}</span>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={`Clear ${camera.code} from tile ${index + 1}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    onClear()
                  }}
                  className="absolute right-1.5 top-1.5 rounded bg-black/65 p-0.5 text-white/85 opacity-0 transition-opacity duration-150 hover:text-white focus-visible:opacity-100 group-hover:opacity-100"
                >
                  <X className="h-3 w-3" aria-hidden />
                </button>
              </TooltipTrigger>
              <TooltipContent>Unassign tile</TooltipContent>
            </Tooltip>
            <TileTimestamp camera={camera} />
          </>
        ) : null}
      </div>

      <footer className="flex items-center justify-between gap-1.5 border-t px-1.5 py-1">
        {camera ? (
          <>
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 font-mono text-[10px] font-semibold" data-testid="tile-code">{camera.code}</span>
              <span className="min-w-0 truncate text-[10px] text-muted-foreground" data-testid="tile-name">{camera.name}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <CameraStatusBadge status={camera.status} className="hidden px-1.5 py-0 text-[9px] sm:inline-flex" />
              <ConnChip conn={conn} />
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-5 w-5"
                    aria-label={`Open detail for ${camera.code}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      openCameraDetail(camera.id)
                    }}
                  >
                    <Info className="h-3 w-3" aria-hidden />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Open camera detail</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex" tabIndex={noFeed ? 0 : undefined}>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-5 w-5"
                      aria-label={`Snapshot ${camera.code}`}
                      disabled={noFeed}
                      onClick={(e) => {
                        e.stopPropagation()
                        snapshot()
                      }}
                    >
                      <CameraIcon className="h-3 w-3" aria-hidden />
                    </Button>
                  </span>
                </TooltipTrigger>
                {noFeed ? <TooltipContent>Snapshot requires a live feed</TooltipContent> : <TooltipContent>Capture video frame</TooltipContent>}
              </Tooltip>
            </div>
          </>
        ) : (
          <span className="text-[10px] text-muted-foreground">
            Tile {index + 1}
            {missing ? ' | record unavailable' : ''}
          </span>
        )}
      </footer>
    </div>
  )
}
