'use client'

// Recording archive workspace. Honest by design: no recording source exists
// yet, so the stage and timeline show a real no-source state, while the
// export and access-request workflows are fully functional database flows.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSession } from 'next-auth/react'
import { api, ApiClientError } from '@/lib/api-client'
import { hasPerm } from '@/lib/rbac'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CameraStatusBadge, IntegrationStatusBadge } from '@/components/coc/kit'
import { CameraRail } from '@/components/coc/archive/camera-rail'
import { Timeline } from '@/components/coc/archive/timeline'
import { PlaybackBar } from '@/components/coc/archive/playback-bar'
import { PlayerStage } from '@/components/coc/archive/player-stage'
import { ExportPanel } from '@/components/coc/archive/export-panel'
import { Archive, Clock } from 'lucide-react'
import {
  dayStart,
  todayStr,
  type ArchiveCamera,
  type ExportRow,
  type TimelineIncident,
  type TimelineWindow,
} from '@/components/coc/archive/types'

const FULL_DAY = 24 * 3600
const ZOOM_HOURS = [2, 6, 12, 24]

export function ArchiveView() {
  const { data: session } = useSession()
  const role = session?.user?.role
  const canApprove = hasPerm(role, 'archive.approve')

  // camera list
  const [cameras, setCameras] = useState<ArchiveCamera[]>([])
  const [camerasLoading, setCamerasLoading] = useState(true)
  const [camerasError, setCamerasError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  // timeline state
  const [dateStr, setDateStr] = useState<string>(todayStr())
  const [playheadSec, setPlayheadSec] = useState(0)
  const [seek, setSeek] = useState<{ sec: number; nonce: number }>({ sec: 0, nonce: 0 })
  const [win, setWin] = useState<TimelineWindow>({ startSec: 0, hoursSec: FULL_DAY })

  // incident markers (incidents module is built in parallel; tolerate absence)
  const incidentsKey = selectedId && dateStr ? `${selectedId}|${dateStr}` : 'none'
  const [incidentsState, setIncidentsState] = useState<{ key: string; incidents: TimelineIncident[]; error: string | null }>({
    key: 'none',
    incidents: [],
    error: null,
  })
  const incidentsLoading = incidentsState.key !== incidentsKey

  // export jobs lane
  const [exportJobs, setExportJobs] = useState<ExportRow[]>([])
  const [exportsError, setExportsError] = useState<string | null>(null)
  const [exportsNonce, setExportsNonce] = useState(0)

  const selected = useMemo(() => cameras.find((c) => c.id === selectedId) ?? null, [cameras, selectedId])

  useEffect(() => {
    let alive = true
    api
      .get<ArchiveCamera[]>('/api/cameras')
      .then((rows) => {
        if (!alive) return
        setCameras(rows)
        setSelectedId((cur) => cur ?? rows[0]?.id ?? null)
        setCamerasError(null)
        setCamerasLoading(false)
      })
      .catch((e: unknown) => {
        if (!alive) return
        setCamerasError(e instanceof Error ? e.message : 'camera list request failed')
        setCamerasLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  // incident markers for this camera + date; the endpoint may not exist yet
  useEffect(() => {
    if (!selectedId || !dateStr) return
    let alive = true
    const key = incidentsKey
    api
      .get<{ incidents: TimelineIncident[] }>(`/api/incidents?cameraId=${encodeURIComponent(selectedId)}&date=${encodeURIComponent(dateStr)}`)
      .then((res) => {
        if (!alive) return
        setIncidentsState({ key, incidents: Array.isArray(res.incidents) ? res.incidents : [], error: null })
      })
      .catch((e: unknown) => {
        if (!alive) return
        const message = e instanceof ApiClientError && (e.status === 404 || e.status === 405)
          ? 'Incident markers unavailable: the incidents API is not answering yet.'
          : `Incident markers unavailable: ${e instanceof Error ? e.message : 'unknown error'}`
        setIncidentsState({ key, incidents: [], error: message })
      })
    return () => {
      alive = false
    }
  }, [selectedId, dateStr, incidentsKey])

  // export jobs for the timeline lane
  useEffect(() => {
    if (!selectedId || !dateStr) return
    let alive = true
    const day0 = dayStart(dateStr)
    const from = day0.toISOString()
    const to = new Date(day0.getTime() + FULL_DAY * 1000).toISOString()
    api
      .get<{ exports: ExportRow[] }>(`/api/exports?cameraId=${encodeURIComponent(selectedId)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)
      .then((res) => {
        if (!alive) return
        setExportJobs(res.exports)
        setExportsError(null)
      })
      .catch((e: unknown) => {
        if (!alive) return
        setExportJobs([])
        setExportsError(`Export lane unavailable: ${e instanceof Error ? e.message : 'unknown error'}`)
      })
    return () => {
      alive = false
    }
  }, [selectedId, dateStr, exportsNonce])

  const handleSeek = useCallback((sec: number) => {
    const clamped = Math.min(FULL_DAY, Math.max(0, Math.round(sec)))
    setPlayheadSec(clamped)
    setSeek((s) => ({ sec: clamped, nonce: s.nonce + 1 }))
  }, [])

  const handlePlayhead = useCallback((sec: number) => setPlayheadSec(sec), [])

  const applyZoom = useCallback(
    (hours: number) => {
      const hs = hours * 3600
      let start = playheadSec - hs / 2
      if (start < 0) start = 0
      if (start + hs > FULL_DAY) start = FULL_DAY - hs
      setWin({ startSec: Math.round(start), hoursSec: hs })
    },
    [playheadSec]
  )

  return (
    <div className="workspace-dark min-h-full bg-background text-foreground">
      <div className="mx-auto w-full max-w-[1500px] space-y-4 p-4 md:p-5">
        {/* top strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <Archive className="h-4 w-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold text-foreground/90">{selected?.code ?? 'no camera'}</span>
                <span className="max-w-[280px] truncate text-sm font-medium">{selected?.name ?? 'Select a camera'}</span>
                {selected ? <CameraStatusBadge status={selected.status} /> : null}
                {selected ? <IntegrationStatusBadge status={selected.integrationStatus} /> : null}
              </div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">
                Recording archive · playback controls drive a virtual playhead until a recording source is connected
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
            <label htmlFor="archive-date" className="sr-only">Archive date</label>
            <Input
              id="archive-date"
              type="date"
              value={dateStr}
              onChange={(e) => {
                if (e.target.value) setDateStr(e.target.value)
              }}
              className="h-8 w-[150px] text-xs"
            />
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)_330px]">
          {/* left rail: camera selector */}
          <aside className="min-w-0 rounded-lg border bg-card p-3 lg:max-h-[620px]">
            <CameraRail
              cameras={cameras}
              selectedId={selectedId}
              onSelect={setSelectedId}
              loading={camerasLoading}
              error={camerasError}
            />
          </aside>

          {/* center: stage, playback, timeline */}
          <section className="min-w-0 space-y-4">
            <PlayerStage camera={selected} dateStr={dateStr} />

            <div className="rounded-lg border bg-card p-3">
              <PlaybackBar seek={seek} onPlayhead={handlePlayhead} />
            </div>

            <div className="rounded-lg border bg-card p-3">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">24h timeline</h2>
                <div className="flex items-center gap-1" role="group" aria-label="Timeline zoom window">
                  {ZOOM_HOURS.map((h) => (
                    <Button
                      key={h}
                      type="button"
                      size="sm"
                      variant={win.hoursSec === h * 3600 ? 'secondary' : 'ghost'}
                      className="h-7 px-2 text-[10px]"
                      aria-pressed={win.hoursSec === h * 3600}
                      onClick={() => applyZoom(h)}
                    >
                      {h}h
                    </Button>
                  ))}
                </div>
              </div>
              <Timeline
                dateStr={dateStr}
                incidents={incidentsState.incidents}
                incidentsError={incidentsState.error}
                incidentsLoading={incidentsLoading}
                exportJobs={exportJobs}
                exportsError={exportsError}
                window={win}
                playheadSec={playheadSec}
                onSeek={handleSeek}
              />
              {canApprove ? (
                <p className="mt-3 text-[10px] text-muted-foreground">
                  Approver view: the export lane shows every export job for this camera and date, not only yours.
                </p>
              ) : null}
            </div>
          </section>

          {/* right (xl) / below (smaller): export + request workflow */}
          <aside className="min-w-0 lg:col-span-2 xl:col-span-1">
            <ExportPanel camera={selected} defaultDateStr={dateStr} onJobsChanged={() => setExportsNonce((n) => n + 1)} />
          </aside>
        </div>
      </div>
    </div>
  )
}
