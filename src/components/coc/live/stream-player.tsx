'use client'

// StreamPlayer: the honest heart of every tile. Receives a CameraRecord,
// resolves its real playback route, and either renders the registration
// placeholder (kind none) or drives a real adapter against a live mount
// element. Errors are surfaced verbatim, never prettified into success.

import { useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, RotateCw } from 'lucide-react'
import type { CameraRecord } from '@/components/coc/camera-form'
import { CameraStatusBadge, IntegrationStatusBadge } from '@/components/coc/kit'
import { INTEGRATION_STATUS_LABELS, STREAM_KIND_LABELS, type IntegrationStatus, type StreamKind } from '@/lib/constants'
import { createPlayer, resolveStreamSource } from '@/lib/stream'
import type { PlayerStateUpdate, StreamSource } from '@/lib/stream'
import { Button } from '@/components/ui/button'

const KIND_CHIP: Record<Exclude<StreamSource['kind'], 'none'>, string> = {
  hls: 'HLS',
  webrtc: 'WHEP',
  rtsp_gateway: 'Gateway',
}

function integrationLabel(camera: CameraRecord): string {
  return INTEGRATION_STATUS_LABELS[camera.integrationStatus as IntegrationStatus] ?? camera.integrationStatus
}

function streamKindLabel(camera: CameraRecord): string {
  return STREAM_KIND_LABELS[camera.streamKind as StreamKind] ?? camera.streamKind
}

/**
 * Registration placeholder for cameras with no playback route. Dark tile,
 * faint grid, slow scan sweep, and explicit honest copy: nothing here is a
 * simulated feed.
 */
function RegistrationPlaceholder({ camera }: { camera: CameraRecord }) {
  return (
    <div
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-black/40 px-3 text-center"
      data-testid="stream-placeholder"
    >
      <div
        className="pointer-events-none absolute inset-0 text-foreground opacity-[0.055]"
        style={{
          backgroundImage:
            'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
          backgroundSize: '26px 26px',
        }}
        aria-hidden
      />
      <div className="scan-sweep pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-transparent via-foreground/[0.045] to-transparent" aria-hidden />
      <div className="relative z-10 flex max-w-[92%] flex-col items-center gap-1.5">
        <span className="font-mono text-xs font-semibold tracking-wide text-foreground/90">{camera.code}</span>
        <span className="text-[11px] text-muted-foreground">{camera.name}</span>
        <span className="mt-0.5 flex items-center gap-1.5">
          <CameraStatusBadge status={camera.status} />
          <IntegrationStatusBadge status={camera.integrationStatus} />
        </span>
        <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
          {integrationLabel(camera)} | Transport: {streamKindLabel(camera)}
        </p>
        <p className="text-[10px] font-medium leading-relaxed text-foreground/70">
          Registered. Awaiting hardware integration. No feed is available and none is simulated.
        </p>
        {camera.integrationError ? (
          <p className="mt-1 rounded border border-destructive/40 bg-destructive/10 px-1.5 py-0.5 text-[10px] leading-relaxed text-destructive">
            {camera.integrationError}
          </p>
        ) : null}
      </div>
    </div>
  )
}

/**
 * Adapter-backed pane for cameras with a resolved playback route. Creates the
 * player against a real mount element, reports state upward so the tile
 * footer can mirror it, and offers Retry after any failure.
 */
function AdapterFeed({
  source,
  camera,
  onStateChange,
}: {
  source: StreamSource
  camera: CameraRecord
  onStateChange?: (u: PlayerStateUpdate) => void
}) {
  const mountRef = useRef<HTMLDivElement | null>(null)
  const [conn, setConn] = useState<PlayerStateUpdate>({ state: 'idle' })
  const [attempt, setAttempt] = useState(0)
  const { kind, url, cameraId } = source

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return
    const player = createPlayer({ kind, url, cameraId }, mount, {
      onState: (u) => {
        setConn(u)
        onStateChange?.(u)
      },
    })
    return () => player.destroy()
    // camera identity + route fields drive reconnects; attempt drives Retry.
  }, [kind, url, cameraId, attempt, onStateChange])

  const busy = conn.state === 'connecting' || conn.state === 'idle'
  const failed = conn.state === 'error' || conn.state === 'unsupported'
  const chip = KIND_CHIP[kind]

  return (
    <div className="relative h-full w-full bg-black/50" data-testid="stream-live-area">
      <div ref={mountRef} className="absolute inset-0" />
      {!failed ? (
        <div className="pointer-events-none absolute right-1.5 top-1.5 rounded bg-black/65 px-1.5 py-0.5 font-mono text-[10px] tracking-wide text-white/85">
          {chip}
        </div>
      ) : null}
      {busy ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-center">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden />
          <span className="text-[10px] text-muted-foreground">Connecting via {chip.toLowerCase()} route...</span>
        </div>
      ) : null}
      {failed ? (
        <div className="absolute inset-1.5 flex flex-col items-center justify-center gap-2 rounded border border-destructive/40 bg-destructive/10 px-3 text-center">
          <p className="text-[10px] leading-relaxed text-destructive" data-testid="stream-error">
            {conn.message ?? 'Connection failed without a specific error message.'}
          </p>
          <p className="text-[10px] text-muted-foreground">
            {camera.code} | transport {streamKindLabel(camera)} | {integrationLabel(camera)}
          </p>
          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setAttempt((a) => a + 1)}>
            <RotateCw className="mr-1.5 h-3 w-3" /> Retry
          </Button>
        </div>
      ) : null}
    </div>
  )
}

export interface StreamPlayerProps {
  camera: CameraRecord
  onStateChange?: (u: PlayerStateUpdate) => void
}

/**
 * Render the resolved route for one camera. The parent tile owns chrome
 * (footer, overlays); this component only renders the feed area and keeps
 * the parent informed about the connection state.
 */
export function StreamPlayer({ camera, onStateChange }: StreamPlayerProps) {
  const source = useMemo(() => resolveStreamSource(camera), [camera])
  const observerRef = useRef(onStateChange)
  useEffect(() => {
    observerRef.current = onStateChange
  }, [onStateChange])

  const handleStateChange = useMemo(() => {
    return (u: PlayerStateUpdate) => observerRef.current?.(u)
  }, [])

  useEffect(() => {
    if (source.kind !== 'none') return
    observerRef.current?.({ state: 'idle', message: 'No feed source' })
  }, [source.kind])

  if (source.kind === 'none') return <RegistrationPlaceholder camera={camera} />
  return <AdapterFeed source={source} camera={camera} onStateChange={handleStateChange} />
}
