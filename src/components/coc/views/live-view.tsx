'use client'

// Modular stream architecture (src/lib/stream/*) + the dark live workspace.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, formatDateTime } from '@/lib/api-client'
import { useUI } from '@/lib/store'
import { CameraStatusBadge } from '../kit'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { CameraStatusBadge as CSB } from '../kit'
import { Loader2, Maximize2, Minimize2, Menu, RefreshCw, Search, X, Camera as CameraIcon } from 'lucide-react'
import { GRID_LAYOUTS, GRID_CLASS, type GridLayout, type StreamKind } from '@/lib/constants'
import { cn } from '@/lib/utils'
import type { CameraRecord } from '../camera-form'

// ---------- stream source resolution (honest, modular) ----------

export interface StreamSource {
  kind: 'hls' | 'webrtc' | 'rtsp_gateway' | 'none'
  url?: string
  reason: string
}

export function resolveStreamSource(camera: CameraRecord): StreamSource {
  if (camera.integrationStatus === 'live' && camera.streamKind === 'hls') {
    return { kind: 'hls', url: camera.streamPath ?? undefined, reason: 'HLS source configured' }
  }
  if (camera.integrationStatus === 'live' && camera.streamKind === 'webrtc') {
    return { kind: 'webrtc', url: camera.streamPath ?? undefined, reason: 'WebRTC WHEP endpoint configured' }
  }
  if (camera.integrationStatus === 'testing' || camera.integrationStatus === 'gateway_pending') {
    return { kind: 'rtsp_gateway', reason: 'Integration gateway pending for this camera' }
  }
  return { kind: 'none', reason: 'Connection not configured. Registered, awaiting hardware integration.' }
}

export type StreamPlayerHandle = { destroy: () => void }

export function createPlayer(source: StreamSource, el: HTMLElement): StreamPlayerHandle {
  // Adapter registry. Real protocol code activates only when a source exists;
  // every failure surfaces verbatim instead of pretending.
  if (source.kind === 'hls') {
    let handle: StreamPlayerHandle | null = null
    let cancelled = false
    import('hls.js')
      .then((mod) => {
        if (cancelled) return
        const Hls = mod.default
        if (!source.url) throw new Error('HLS source has no URL configured')
        const video = document.createElement('video')
        video.autoplay = true
        video.muted = true
        video.className = 'h-full w-full object-contain'
        el.appendChild(video)
        const hls = new Hls()
        hls.loadSource(source.url)
        hls.attachMedia(video)
        handle = { destroy: () => { hls.destroy(); video.remove() } }
      })
      .catch((e) => {
        if (!cancelled) el.dataset.streamError = e instanceof Error ? e.message : String(e)
      })
    return { destroy: () => { cancelled = true; handle?.destroy() } }
  }
  if (source.kind === 'webrtc' && source.url) {
    const whepUrl = source.url
    const pc = new RTCPeerConnection()
    let cancelled = false
    ;(async () => {
      try {
        const video = document.createElement('video')
        video.autoplay = true
        video.playsInline = true
        video.muted = true
        video.className = 'h-full w-full object-contain'
        el.appendChild(video)
        pc.addTransceiver('video', { direction: 'recvonly' })
        pc.addTransceiver('audio', { direction: 'recvonly' })
        pc.ontrack = (ev) => { video.srcObject = ev.streams[0] }
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        const res = await fetch(whepUrl, { method: 'POST', headers: { 'Content-Type': 'application/sdp' }, body: offer.sdp ?? '' })
        if (!res.ok) throw new Error(`WHEP endpoint answered ${res.status}`)
        await pc.setRemoteDescription({ type: 'answer', sdp: await res.text() })
      } catch (e) {
        if (!cancelled) el.dataset.streamError = e instanceof Error ? e.message : String(e)
      }
    })()
    return { destroy: () => { cancelled = true; pc.close() } }
  }
  el.dataset.streamError = source.reason
  return { destroy: () => {} }
}

// ---------- live workspace ----------

interface RailRow { camera: CameraRecord; buildingName: string }

const emptySlots = (n: number) => Array.from({ length: n }, () => null as string | null)

export function LiveView() {
  const { openCameraDetail } = useUI()
  const [cameras, setCameras] = useState<CameraRecord[] | null>(null)
  // persisted layout: restore synchronously in the initializer (client-only view)
  const [restored] = useState(() => {
    try {
      const raw = localStorage.getItem('coc-live-state')
      if (!raw) return null
      const s = JSON.parse(raw) as { layout: GridLayout; slots: (string | null)[] }
      if (s.layout && Array.isArray(s.slots)) return s
      return null
    } catch { return null }
  })
  const [layout, setLayout] = useState<GridLayout>(restored?.layout ?? 4)
  const [slots, setSlots] = useState<(string | null)[]>(() => restored?.slots ?? emptySlots(16))
  const [selectedSlot, setSelectedSlot] = useState(0)
  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [railOpen, setRailOpen] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const gridRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    api.get<CameraRecord[]>('/api/cameras').then(setCameras).catch(() => setCameras([]))
  }, [])

  // persisted layout: restore synchronously in the initializer (client-only view)
  useEffect(() => {
    localStorage.setItem('coc-live-state', JSON.stringify({ layout, slots }))
  }, [layout, slots])

  const [clock, setClock] = useState(() => new Date().toLocaleTimeString('en-GB'))
  useEffect(() => {
    const t = setInterval(() => setClock(new Date().toLocaleTimeString('en-GB')), 1000)
    return () => clearInterval(t)
  }, [])

  const byId = useMemo(() => new Map((cameras ?? []).map((c) => [c.id, c])), [cameras])
  const railRows = useMemo(() => {
    const rows: RailRow[] = (cameras ?? []).map((c) => ({ camera: c, buildingName: c.buildingId?.slice(0, 6) ?? '' }))
    return rows.filter(
      ({ camera: c }) =>
        (statusFilter === 'all' || c.status === statusFilter) &&
        (!q || c.name.toLowerCase().includes(q.toLowerCase()) || c.code.toLowerCase().includes(q.toLowerCase()))
    )
  }, [cameras, q, statusFilter])

  const assignedCount = slots.slice(0, layout).filter(Boolean).length

  const assign = useCallback((slotIndex: number, cameraId: string | null) => {
    setSlots((prev) => {
      const next = [...prev]
      next[slotIndex] = cameraId
      return next
    })
  }, [])

  async function toggleFullscreen() {
    if (!gridRef.current) return
    if (!document.fullscreenElement) {
      await gridRef.current.requestFullscreen().catch(() => {})
      setFullscreen(true)
    } else {
      await document.exitFullscreen().catch(() => {})
      setFullscreen(false)
    }
  }

  const rail = (
    <Rail
      rows={railRows}
      loading={cameras === null}
      q={q}
      setQ={setQ}
      statusFilter={statusFilter}
      setStatusFilter={setStatusFilter}
      onPick={(id) => { assign(selectedSlot, id); setRailOpen(false); setSelectedSlot(Math.min(selectedSlot + 1, layout - 1)) }}
      assignedIds={slots.slice(0, layout).filter(Boolean) as string[]}
    />
  )

  return (
    <div className="workspace-dark flex h-full flex-col bg-background text-foreground">
      {/* command strip */}
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-widest text-muted-foreground">
            LIVE OPERATIONS
            {assignedCount > 0 ? <span className="rec-dot h-2 w-2 rounded-full bg-red-500" /> : null}
          </div>
          <span className="font-mono text-sm tabular-nums text-slate-200">{clock}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="hidden items-center gap-1 rounded-md border border-border p-0.5 md:flex">
            {GRID_LAYOUTS.map((l) => (
              <button
                key={l}
                onClick={() => { setLayout(l); setSelectedSlot(0) }}
                className={cn('rounded px-2 py-1 text-[11px] font-medium', layout === l ? 'bg-slate-200 text-slate-900' : 'text-slate-400 hover:bg-accent')}
              >
                {l}
              </button>
            ))}
          </div>
          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={toggleFullscreen}>
            {fullscreen ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />} Fullscreen
          </Button>
          <Sheet open={railOpen} onOpenChange={setRailOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm" className="h-7 text-xs lg:hidden"><Menu className="h-3 w-3" /> Cameras</Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-80 p-0">
              <SheetHeader className="border-b px-4 py-3"><SheetTitle className="text-sm">Camera rail</SheetTitle></SheetHeader>
              {rail}
            </SheetContent>
          </Sheet>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className="hidden w-72 shrink-0 border-r border-border lg:block">{rail}</div>

        <div className={cn('grid min-h-0 min-w-0 flex-1 gap-1.5 overflow-y-auto scroll-thin p-1.5', GRID_CLASS[layout], fullscreen && 'content-center')}>
          {slots.slice(0, layout).map((cameraId, i) => (
            <StreamTile
              key={`${layout}-${i}`}
              index={i}
              camera={cameraId ? byId.get(cameraId) ?? null : null}
              selected={selectedSlot === i}
              onSelect={() => setSelectedSlot(i)}
              onClear={() => assign(i, null)}
              onOpenDetail={openCameraDetail}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

function Rail({
  rows, loading, q, setQ, statusFilter, setStatusFilter, onPick, assignedIds,
}: {
  rows: RailRow[]
  loading: boolean
  q: string
  setQ: (v: string) => void
  statusFilter: string
  setStatusFilter: (v: string) => void
  onPick: (id: string) => void
  assignedIds: string[]
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="space-y-2 border-b border-border p-3">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search cameras" className="h-8 pl-8 text-xs" />
        </div>
        <div className="flex gap-1">
          {['all', 'connected', 'awaiting_integration', 'offline', 'maintenance'].map((s) => (
            <button key={s} onClick={() => setStatusFilter(s)}
              className={cn('rounded px-1.5 py-1 text-[10px] font-medium', statusFilter === s ? 'bg-slate-200 text-slate-900' : 'text-slate-400 hover:bg-accent')}>
              {s === 'all' ? 'All' : s === 'awaiting_integration' ? 'Awaiting' : s}
            </button>
          ))}
        </div>
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center py-10"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div>
        ) : rows.length === 0 ? (
          <div className="px-3 py-8 text-center text-[11px] text-muted-foreground">No cameras match.</div>
        ) : (
          rows.map(({ camera: c }) => (
            <button key={c.id} onClick={() => onPick(c.id)}
              className="group flex w-full items-center justify-between gap-2 border-b border-border/60 px-3 py-2 text-left transition-colors hover:bg-accent">
              <div className="min-w-0">
                <div className="truncate text-[12px] text-slate-200"><span className="font-mono text-[10px] text-slate-500">{c.code}</span> {c.name}</div>
                <div className="text-[10px] text-slate-500">{c.locationNote ?? 'Unassigned'}</div>
              </div>
              {assignedIds.includes(c.id) ? (
                <span className="rounded bg-emerald-900/60 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">ON GRID</span>
              ) : (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: c.status === 'connected' ? '#059669' : c.status === 'offline' ? '#dc2626' : c.status === 'maintenance' ? '#d97706' : '#64748b' }} />
              )}
            </button>
          ))
        )}
      </div>
      <div className="border-t border-border px-3 py-2 text-[10px] leading-relaxed text-slate-500">
        Click a camera to place it in the selected tile. Tiles with no camera show an empty slot.
      </div>
    </div>
  )
}

function StreamTile({
  index, camera, selected, onSelect, onClear, onOpenDetail,
}: {
  index: number
  camera: CameraRecord | null
  selected: boolean
  onSelect: () => void
  onClear: () => void
  onOpenDetail: (id: string) => void
}) {
  const stageRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<{ camId: string; msg: string } | null>(null)

  useEffect(() => {
    const el = stageRef.current
    if (!el || !camera) return
    const source = resolveStreamSource(camera)
    if (source.kind === 'none') return // placeholder state, no adapter needed
    const handle = createPlayer(source, el)
    const t = setInterval(() => {
      if (el.dataset.streamError) {
        setError({ camId: camera.id, msg: el.dataset.streamError })
        clearInterval(t)
      }
    }, 300)
    return () => { clearInterval(t); handle.destroy() }
  }, [camera])

  return (
    <div
      onClick={onSelect}
      className={cn(
        'group relative flex aspect-video min-h-[180px] flex-col overflow-hidden rounded-md border bg-[#0e1319]',
        selected ? 'ring-1 ring-slate-300' : 'ring-0'
      )}
    >
      {camera ? (
        <>
          <div ref={stageRef} className="relative min-h-0 flex-1">
            {resolveStreamSource(camera).kind === 'none' ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 overflow-hidden">
                <div className="scan-sweep pointer-events-none absolute inset-x-0 h-1/4 bg-gradient-to-b from-transparent via-slate-400/5 to-transparent" />
                <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 15px, #94a3b8 15px, #94a3b8 16px)' }} />
                <CameraIcon className="h-5 w-5 text-slate-600" />
                <div className="text-[11px] font-medium text-slate-300">Registered - awaiting hardware integration</div>
                <div className="text-[10px] text-slate-500">{resolveStreamSource(camera).reason}</div>
                <div className="text-[9px] text-slate-600">
                  {camera.lastSeenAt ? `Last seen ${formatDateTime(camera.lastSeenAt)}` : 'Never connected'}
                </div>
              </div>
            ) : error && error.camId === camera.id ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center">
                <div className="text-[11px] font-medium text-red-300">Stream error</div>
                <div className="text-[10px] leading-relaxed text-slate-400">{error.msg}</div>
                <Button variant="outline" size="sm" className="h-6 text-[10px]" onClick={(e) => { e.stopPropagation(); setError(null) }}>
                  <RefreshCw className="h-2.5 w-2.5" /> Retry
                </Button>
              </div>
            ) : null}
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-border/70 bg-[#0b0f14] px-2 py-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="font-mono text-[9px] text-slate-500">{camera.code}</span>
              <span className="truncate text-[11px] text-slate-300">{camera.name}</span>
            </div>
            <div className="flex items-center gap-1">
              <CSB status={camera.status} className="scale-90" />
              <button
                aria-label="Open camera details"
                onClick={(e) => { e.stopPropagation(); onOpenDetail(camera.id) }}
                className="hidden rounded px-1.5 py-0.5 text-[9px] text-slate-400 hover:bg-accent group-hover:block"
              >
                DETAILS
              </button>
              <button
                aria-label={`Clear tile ${index + 1}`}
                onClick={(e) => { e.stopPropagation(); onClear() }}
                className="rounded p-0.5 text-slate-500 hover:bg-accent hover:text-slate-200"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
        </>
      ) : (
        <button className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-slate-600 transition-colors hover:text-slate-400" onClick={(e) => { e.stopPropagation(); onSelect() }}>
          <span className="text-[11px]">Slot {index + 1}</span>
          <span className="text-[10px] text-slate-700">Select a camera from the rail</span>
        </button>
      )}
    </div>
  )
}
