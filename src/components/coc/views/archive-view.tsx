'use client'

// Archive module: honest player stage + virtual-playback control architecture
// + 24h timeline + real export workflow. No recording source exists yet, so
// nothing pretends to show footage.

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { api, formatDateTime } from '@/lib/api-client'
import { useSession } from 'next-auth/react'
import { hasPerm } from '@/lib/rbac'
import { useUI } from '@/lib/store'
import { PageHeader, CameraStatusBadge, ExportStatusBadge, IntegrationNotice } from '../kit'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CameraStatusBadge as CSB } from '../kit'
import { Loader2, Play, Pause, Square, Rewind, FastForward, SkipBack, SkipForward, Download, Search } from 'lucide-react'
import { PLAYBACK_SPEEDS, type StreamKind } from '@/lib/constants'
import { resolveStreamSource } from './live-view'
import type { CameraRecord } from '../camera-form'
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/use-toast'

interface ExportJobRow {
  id: string
  cameraId: string
  startAt: string
  endAt: string
  reason: string
  status: string
  createdAt: string
  downloadToken: string | null
  camera: { code: string; name: string }
  requestedBy: { name: string }
}

interface RequestRow {
  id: string
  cameraId: string
  startAt: string
  endAt: string
  reason: string
  incidentRef: string | null
  status: string
  createdAt: string
  camera: { code: string; name: string }
}

function hhmmss(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const pad = (n: number) => String(n % 60).padStart(2, '0')
  const m = Math.floor(s / 60)
  const h = Math.floor(m / 60)
  return `${String(h).padStart(2, '0')}:${pad(m)}:${pad(s)}`
}

// virtual playhead state machine: proves the control architecture while the
// recording source is not connected; the UI labels it honestly.
type PlayState = 'idle' | 'playing' | 'paused'
function playheadReducer(state: { state: PlayState; seconds: number; speed: number }, action: { type: string; speed?: number; seek?: number }): { state: PlayState; seconds: number; speed: number } {
  switch (action.type) {
    case 'play': return { ...state, state: 'playing' }
    case 'pause': return { ...state, state: 'paused' }
    case 'stop': return { ...state, state: 'idle', seconds: 0 }
    case 'speed': return { ...state, speed: action.speed ?? 1 }
    case 'seek': return { ...state, seconds: Math.max(0, action.seek ?? 0) }
    case 'tick': return state.state === 'playing' ? { ...state, seconds: state.seconds + state.speed * 0.25 } : state
    default: return state
  }
}

export function ArchiveView() {
  const { data: session } = useSession()
  const role = session?.user?.role
  const canExport = hasPerm(role, 'archive.export')
  const canRequest = hasPerm(role, 'archive.request')
  const { openCameraDetail } = useUI()

  const [cameras, setCameras] = useState<CameraRecord[] | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [exports, setExports] = useState<ExportJobRow[]>([])
  const [requests, setRequests] = useState<RequestRow[]>([])
  const [playhead, dispatch] = useReducer(playheadReducer, { state: 'idle' as PlayState, seconds: 0, speed: 1 })
  const [zoomHours, setZoomHours] = useState(24)
  const [exportStart, setExportStart] = useState('')
  const [exportEnd, setExportEnd] = useState('')
  const [exportReason, setExportReason] = useState('')
  const [exportBusy, setExportBusy] = useState(false)
  const raf = useRef<number | null>(null)
  const lastTick = useRef<number>(0)

  const selected = useMemo(() => cameras?.find((c) => c.id === selectedId) ?? null, [cameras, selectedId])

  const loadLists = useCallback(async (cameraId: string | null) => {
    const [ex, rq] = await Promise.all([
      api.get<{ jobs: ExportJobRow[] }>(`/api/exports?mine=1`),
      api.get<{ requests: RequestRow[] }>('/api/requests?scope=mine'),
    ])
    setExports(ex.jobs)
    setRequests(rq.requests)
    void cameraId
  }, [])

  useEffect(() => {
    api.get<CameraRecord[]>('/api/cameras').then((c) => { setCameras(c); setSelectedId(c[0]?.id ?? null) }).catch(() => setCameras([]))
  }, [])
  useEffect(() => { loadLists(selectedId).catch(() => {}) }, [loadLists, selectedId])

  // virtual playhead ticker
  useEffect(() => {
    if (playhead.state !== 'playing') {
      if (raf.current) cancelAnimationFrame(raf.current)
      raf.current = null
      return
    }
    lastTick.current = performance.now()
    const loop = (t: number) => {
      if (t - lastTick.current >= 250) {
        dispatch({ type: 'tick' })
        lastTick.current = t
      }
      raf.current = requestAnimationFrame(loop)
    }
    raf.current = requestAnimationFrame(loop)
    return () => { if (raf.current) cancelAnimationFrame(raf.current) }
  }, [playhead.state])

  const filteredCameras = useMemo(
    () => (cameras ?? []).filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()) || c.code.toLowerCase().includes(q.toLowerCase())),
    [cameras, q]
  )

  const dayStart = useMemo(() => new Date(`${date}T00:00:00`).getTime(), [date])
  const incidentMarkers = useMemo(() => requests.filter((r) => r.cameraId === selectedId), [requests, selectedId])
  const exportMarkers = useMemo(() => exports.filter((e) => e.cameraId === selectedId), [exports, selectedId])

  async function submitExport(e: React.FormEvent) {
    e.preventDefault()
    if (!selected) return
    setExportBusy(true)
    try {
      const startIso = new Date(exportStart).toISOString()
      const endIso = new Date(exportEnd).toISOString()
      if (canExport) {
        await api.post('/api/exports', { cameraId: selected.id, startAt: startIso, endAt: endIso, reason: exportReason })
        toast({ title: 'Export job created', description: 'Status: awaiting recording source. It becomes processable when the NVR gateway is connected.' })
      } else {
        await api.post('/api/requests', { cameraId: selected.id, startAt: startIso, endAt: endIso, reason: exportReason })
        toast({ title: 'Access request submitted', description: 'An approver must approve before any export is processed.' })
      }
      setExportReason('')
      await loadLists(selected.id)
    } catch (err) {
      toast({ title: 'Could not submit', description: err instanceof Error ? err.message : String(err), variant: 'destructive' })
    } finally {
      setExportBusy(false)
    }
  }

  const timelinePct = (ts: number) => Math.min(100, Math.max(0, ((ts - dayStart) / (zoomHours * 3600 * 1000)) * 100))

  return (
    <div className="workspace-dark flex h-full flex-col bg-background text-foreground p-4 md:p-6">
      <PageHeader title="Recording Archive" description="Timeline navigation, playback control architecture and the authorized export workflow. Playback operates on a virtual playhead until the recording gateway is connected: nothing here simulates footage." />

      <div className="mt-3 grid min-h-0 flex-1 gap-3 lg:grid-cols-[240px_1fr_300px]">
        {/* camera rail */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-card">
          <div className="border-b border-border p-2.5">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search cameras" className="h-8 pl-8 text-xs" />
            </div>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-2 h-8 text-xs" />
          </div>
          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
            {cameras === null ? (
              <div className="flex items-center justify-center py-10"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div>
            ) : (
              filteredCameras.map((c) => (
                <button key={c.id} onClick={() => { setSelectedId(c.id); dispatch({ type: 'stop' }) }}
                  className={cn('flex w-full items-center justify-between gap-2 border-b border-border/60 px-3 py-2 text-left transition-colors hover:bg-accent', selectedId === c.id && 'bg-accent')}>
                  <div className="min-w-0">
                    <div className="truncate text-[12px]"><span className="font-mono text-[10px] text-muted-foreground">{c.code}</span> {c.name}</div>
                  </div>
                  <CSB status={c.status} className="scale-75" />
                </button>
              ))
            )}
          </div>
        </div>

        {/* stage + timeline */}
        <div className="flex min-h-0 min-w-0 flex-col gap-3">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card">
            {selected ? (
              <>
                <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="font-mono text-[10px] text-muted-foreground">{selected.code}</span>
                    <span className="truncate text-sm font-medium">{selected.name}</span>
                    <CameraStatusBadge status={selected.status} />
                  </div>
                  <Button variant="ghost" size="sm" className="h-6 text-[10px]" onClick={() => openCameraDetail(selected.id)}>Details</Button>
                </div>
                <div className="relative min-h-0 flex-1">
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                    <div className="scan-sweep pointer-events-none absolute inset-x-0 top-0 h-1/4 bg-gradient-to-b from-transparent via-slate-400/5 to-transparent" />
                    <div className="pointer-events-none absolute inset-0 opacity-[0.06]" style={{ backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 15px, #94a3b8 15px, #94a3b8 16px), repeating-linear-gradient(90deg, transparent, transparent 15px, #94a3b8 15px, #94a3b8 16px)' }} />
                    <div className="text-sm font-medium text-slate-300">No recording source connected</div>
                    <p className="max-w-md px-6 text-center text-[11px] leading-relaxed text-slate-500">
                      {selected.status === 'awaiting_integration'
                        ? 'This camera is registered but has never been connected. Recorded footage will appear here once the college NVR/gateway integration goes live. The playback controls below operate a virtual playhead to keep the interface operational and testable.'
                        : resolveStreamSource(selected).reason}
                    </p>
                    <div className="mt-1 rounded border border-border bg-[#0b0f14] px-3 py-1 font-mono text-xs tabular-nums text-slate-300">
                      virtual playhead {hhmmss(playhead.seconds)} {playhead.speed}x {playhead.state !== 'idle' ? playhead.state : ''}
                    </div>
                  </div>
                </div>
                {/* playback bar */}
                <div className="border-t border-border px-3 py-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button variant="outline" size="icon" className="h-7 w-7" aria-label="Back 10 seconds" onClick={() => dispatch({ type: 'seek', seek: playhead.seconds - 10 })}><SkipBack className="h-3 w-3" /></Button>
                    <Button variant="outline" size="icon" className="h-7 w-7" aria-label="Rewind" onClick={() => { dispatch({ type: 'speed', speed: -playhead.speed }); dispatch({ type: 'play' }) }}><Rewind className="h-3 w-3" /></Button>
                    {playhead.state === 'playing' ? (
                      <Button variant="secondary" size="icon" className="h-7 w-7" aria-label="Pause" onClick={() => dispatch({ type: 'pause' })}><Pause className="h-3 w-3" /></Button>
                    ) : (
                      <Button variant="secondary" size="icon" className="h-7 w-7" aria-label="Play" onClick={() => dispatch({ type: 'play' })}><Play className="h-3 w-3" /></Button>
                    )}
                    <Button variant="outline" size="icon" className="h-7 w-7" aria-label="Stop" onClick={() => dispatch({ type: 'stop' })}><Square className="h-3 w-3" /></Button>
                    <Button variant="outline" size="icon" className="h-7 w-7" aria-label="Fast forward" onClick={() => dispatch({ type: 'speed', speed: Math.min(8, Math.abs(playhead.speed) * 2) })}><FastForward className="h-3 w-3" /></Button>
                    <Button variant="outline" size="icon" className="h-7 w-7" aria-label="Forward 10 seconds" onClick={() => dispatch({ type: 'seek', seek: playhead.seconds + 10 })}><SkipForward className="h-3 w-3" /></Button>
                    <div className="ml-1 flex items-center gap-0.5 rounded-md border border-border p-0.5">
                      {PLAYBACK_SPEEDS.map((s) => (
                        <button key={s} onClick={() => dispatch({ type: 'speed', speed: s })}
                          className={cn('rounded px-1.5 py-0.5 text-[10px] font-medium tabular-nums', Math.abs(playhead.speed) === s ? 'bg-slate-200 text-slate-900' : 'text-slate-400 hover:bg-accent')}>
                          {s}x
                        </button>
                      ))}
                    </div>
                    <span className="ml-2 font-mono text-xs tabular-nums text-slate-300">{hhmmss(playhead.seconds)}</span>
                    <span className="ml-auto text-[10px] text-slate-600">actual speeds depend on the recording source</span>
                  </div>
                  {/* seek bar */}
                  <input
                    type="range"
                    min={0}
                    max={zoomHours * 3600}
                    value={Math.min(playhead.seconds, zoomHours * 3600)}
                    onChange={(e) => dispatch({ type: 'seek', seek: Number(e.target.value) })}
                    className="mt-2 w-full accent-slate-300"
                    aria-label="Timeline position"
                  />
                </div>
                {/* 24h timeline */}
                <div className="border-t border-border px-3 py-3">
                  <div className="mb-1 flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>{date} timeline</span>
                    <div className="flex items-center gap-1">
                      {[2, 6, 12, 24].map((z) => (
                        <button key={z} onClick={() => setZoomHours(z)} className={cn('rounded px-1.5 py-0.5', zoomHours === z ? 'bg-slate-200 text-slate-900' : 'text-slate-400 hover:bg-accent')}>{z}h</button>
                      ))}
                    </div>
                  </div>
                  <div className="relative h-14 overflow-hidden rounded border border-border bg-[#0b0f14]">
                    {/* honest no-source band */}
                    <div className="absolute inset-x-0 top-6 h-6 border-y border-amber-900/40 bg-[repeating-linear-gradient(45deg,#1a1408_0px,#1a1408_8px,#241c0c_8px,#241c0c_16px)]">
                      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[9px] font-medium text-amber-500/90">no recording source connected - availability unknown until hardware integration</span>
                    </div>
                    {/* hour ticks */}
                    {Array.from({ length: zoomHours + 1 }, (_, i) => (
                      <div key={i} className="absolute top-0 h-full border-l border-slate-800" style={{ left: `${(i / zoomHours) * 100}%` }}>
                        <span className="absolute bottom-0 left-0.5 text-[8px] text-slate-600">{String(i).padStart(2, '0')}</span>
                      </div>
                    ))}
                    {/* request markers */}
                    {incidentMarkers.map((r) => (
                      <div key={r.id} title={`Access request ${r.status.replaceAll('_', ' ')}: ${r.reason}`}
                        className="absolute top-1 h-3 w-3 -translate-x-1/2 rotate-45 border border-slate-400 bg-sky-500"
                        style={{ left: `${timelinePct(new Date(r.startAt).getTime())}%` }} />
                    ))}
                    {/* export markers */}
                    {exportMarkers.map((e) => (
                      <div key={e.id} title={`Export: ${e.status.replaceAll('_', ' ')} ${e.reason}`}
                        className="absolute top-1 h-3 w-3 -translate-x-1/2 rounded-sm border border-slate-400 bg-emerald-600"
                        style={{ left: `${timelinePct(new Date(e.startAt).getTime())}%` }} />
                    ))}
                    {/* playhead line */}
                    <div className="absolute top-0 h-full w-px bg-red-400" style={{ left: `${timelinePct(dayStart + playhead.seconds * 1000)}%` }} />
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground">
                {cameras === null ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Select a camera from the rail'}
              </div>
            )}
          </div>
        </div>

        {/* export workflow + lists */}
        <div className="flex min-h-0 flex-col gap-3">
          {canRequest || canExport ? (
            <form onSubmit={submitExport} className="space-y-2.5 rounded-lg border border-border bg-card p-3">
              <div className="text-xs font-semibold">{canExport ? 'Export footage' : 'Request footage access'}</div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="ar-start" className="text-[10px]">From</Label>
                  <Input id="ar-start" type="datetime-local" required value={exportStart} onChange={(e) => setExportStart(e.target.value)} className="h-8 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ar-end" className="text-[10px]">To</Label>
                  <Input id="ar-end" type="datetime-local" required value={exportEnd} onChange={(e) => setExportEnd(e.target.value)} className="h-8 text-xs" />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="ar-reason" className="text-[10px]">Reason (required, logged)</Label>
                <Textarea id="ar-reason" required minLength={10} rows={2} value={exportReason} onChange={(e) => setExportReason(e.target.value)} className="text-xs" placeholder="Why this footage is needed" />
              </div>
              <Button type="submit" size="sm" className="w-full text-xs" disabled={exportBusy || !selected}>
                {exportBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}
                {canExport ? 'Create export job' : 'Submit access request'}
              </Button>
              <p className="text-[10px] leading-relaxed text-muted-foreground">
                Every export is audited with who, which camera, which period and why. Download links
                only ever appear for completed exports with valid tokens; no footage exists yet.
              </p>
            </form>
          ) : null}

          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto rounded-lg border border-border bg-card">
            <div className="border-b border-border px-3 py-2 text-xs font-semibold">My exports and requests</div>
            {exports.length === 0 && requests.length === 0 ? (
              <div className="px-3 py-8 text-center text-[11px] text-muted-foreground">Nothing yet.</div>
            ) : (
              <div className="divide-y divide-border/60">
                {exports.map((e) => (
                  <div key={`e-${e.id}`} className="px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-medium"><span className="font-mono text-[10px] text-muted-foreground">{e.camera.code}</span> export</span>
                      <ExportStatusBadge status={e.status} />
                    </div>
                    <div className="mt-0.5 text-[10px] text-muted-foreground">{formatDateTime(e.startAt)} to {formatDateTime(e.endAt)}</div>
                    <div className="mt-0.5 line-clamp-1 text-[10px] italic text-slate-500">{e.reason}</div>
                  </div>
                ))}
                {requests.map((r) => (
                  <div key={`r-${r.id}`} className="px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-medium"><span className="font-mono text-[10px] text-muted-foreground">{r.camera.code}</span> access request</span>
                      <span className="rounded-full border bg-slate-100 px-2 py-0.5 text-[9px] font-medium text-slate-600">{r.status.replaceAll('_', ' ')}</span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-muted-foreground">{formatDateTime(r.startAt)} to {formatDateTime(r.endAt)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <IntegrationNotice>
            Playback and downloads become live when the college connects its NVR or VMS through the
            secure gateway: the adapter layer ({'HLS / WebRTC / gateway'}) is already wired.
          </IntegrationNotice>
        </div>
      </div>
    </div>
  )
}
