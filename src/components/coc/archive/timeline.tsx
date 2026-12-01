'use client'

// 24h archive timeline for the selected date and camera window.
// Honest lanes: incident markers only when the incidents API answers, export
// jobs as real database rows, and a striped "no recording source" band because
// availability is genuinely unknown until hardware integration.

import { useMemo, useRef } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { dayStart, fmtHMS, type ExportRow, type TimelineIncident, type TimelineWindow } from './types'

interface TimelineProps {
  dateStr: string
  incidents: TimelineIncident[]
  incidentsError: string | null
  incidentsLoading: boolean
  exportJobs: ExportRow[]
  exportsError: string | null
  window: TimelineWindow
  playheadSec: number
  onSeek: (sec: number) => void
}

const FULL_DAY = 24 * 3600

function tickStepHours(windowHours: number): number {
  if (windowHours <= 2) return 0.25
  if (windowHours <= 6) return 1
  if (windowHours <= 12) return 2
  return 3
}

export function Timeline(props: TimelineProps) {
  const { dateStr, incidents, incidentsError, incidentsLoading, exportJobs, exportsError, window: win, playheadSec, onSeek } = props
  const trackRef = useRef<HTMLDivElement>(null)

  const day0 = useMemo(() => dayStart(dateStr).getTime(), [dateStr])
  const isToday = useMemo(() => {
    const now = new Date()
    return todayStrMatches(now, dateStr)
  }, [dateStr])
  const nowSec = isToday ? (Date.now() - day0) / 1000 : null

  const windowHours = win.hoursSec / 3600
  const step = tickStepHours(windowHours)

  const ticks = useMemo(() => {
    const out: number[] = []
    const first = Math.floor(win.startSec / (step * 3600)) * step * 3600
    for (let t = first; t <= win.startSec + win.hoursSec; t += step * 3600) {
      if (t >= 0 && t <= FULL_DAY) out.push(t)
    }
    return out
  }, [win.startSec, win.hoursSec, step])

  const pct = (sec: number) => ((sec - win.startSec) / win.hoursSec) * 100

  function handleTrackClick(e: React.MouseEvent<HTMLDivElement>) {
    const el = trackRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
    const sec = win.startSec + frac * win.hoursSec
    onSeek(Math.round(sec))
  }

  const inWindow = (sec: number) => sec >= win.startSec && sec <= win.startSec + win.hoursSec

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Timeline {dateStr} · {windowHours}h window · {fmtHMS(win.startSec)} to {fmtHMS(win.startSec + win.hoursSec)}</div>
        {incidentsLoading ? (
          <span className="text-[10px] text-muted-foreground">Checking incident markers...</span>
        ) : incidentsError ? (
          <span className="text-[10px] text-amber-300/90">{incidentsError}</span>
        ) : (
          <span className="text-[10px] text-muted-foreground">{incidents.length} incident marker{incidents.length === 1 ? '' : 's'} from the incidents module</span>
        )}
      </div>

      {/* hour axis */}
      <div className="relative h-5 select-none" aria-hidden>
        {ticks.map((t) => (
          <div key={t} className="absolute top-0 flex h-full flex-col items-start" style={{ left: `${pct(t)}%` }}>
            <div className="h-2 w-px bg-border" />
            <div className="pl-1 font-mono text-[9px] leading-none text-muted-foreground">{fmtHMS(t).slice(0, 5)}</div>
          </div>
        ))}
      </div>

      {/* main track: incidents + exports markers over an availability band */}
      <div
        ref={trackRef}
        role="slider"
        aria-label="Timeline seek: click to move the playhead"
        aria-valuemin={0}
        aria-valuemax={FULL_DAY}
        aria-valuenow={Math.round(playheadSec)}
        aria-valuetext={fmtHMS(playheadSec)}
        tabIndex={0}
        onClick={handleTrackClick}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') onSeek(Math.min(FULL_DAY, Math.round(playheadSec) + 60))
          if (e.key === 'ArrowLeft') onSeek(Math.max(0, Math.round(playheadSec) - 60))
        }}
        className="relative cursor-crosshair space-y-1 rounded-md border bg-muted/30 p-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
      >
        {/* incident lane */}
        <div className="relative h-7 rounded bg-background/60">
          <span className="pointer-events-none absolute left-1.5 top-1 z-10 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">incidents</span>
          {incidents
            .map((i) => ({ i, sec: (new Date(i.occurredAt).getTime() - day0) / 1000 }))
            .filter(({ sec }) => Number.isFinite(sec) && inWindow(sec))
            .map(({ i, sec }) => (
              <Tooltip key={i.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={`Incident ${i.code}: ${i.title} at ${fmtHMS(sec)}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      onSeek(Math.round(sec))
                    }}
                    className="absolute bottom-0.5 h-0 w-0 border-b-[10px] border-l-[5px] border-r-[5px] border-b-red-500 border-l-transparent border-r-transparent"
                    style={{ left: `${Math.min(100, Math.max(0, pct(sec)))}%` }}
                  />
                </TooltipTrigger>
                <TooltipContent>
                  <span className="font-mono">{i.code}</span> · {i.title} · severity {i.severity} · {fmtHMS(sec)}
                </TooltipContent>
              </Tooltip>
            ))}
        </div>

        {/* export lane */}
        <div className="relative h-7 rounded bg-background/60">
          <span className="pointer-events-none absolute left-1.5 top-1 z-10 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">exports</span>
          {exportJobs
            .map((j) => ({ j, sec: (new Date(j.startAt).getTime() - day0) / 1000 }))
            .filter(({ sec }) => Number.isFinite(sec) && inWindow(sec))
            .map(({ j, sec }) => (
              <Tooltip key={j.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={`Export job for ${j.camera.code} starting ${fmtHMS(sec)}, status ${j.status}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      onSeek(Math.round(sec))
                    }}
                    className="absolute bottom-1 h-5 w-1.5 rounded-sm bg-amber-400/90"
                    style={{ left: `${Math.min(100, Math.max(0, pct(sec)))}%` }}
                  />
                </TooltipTrigger>
                <TooltipContent>
                  {j.camera.code} export {fmtHMS((new Date(j.startAt).getTime() - day0) / 1000)} to {fmtHMS((new Date(j.endAt).getTime() - day0) / 1000)} · {j.status.replaceAll('_', ' ')}
                </TooltipContent>
              </Tooltip>
            ))}
          {exportsError ? (
            <span className="absolute right-1.5 top-1 text-[9px] text-amber-300/90">{exportsError}</span>
          ) : null}
        </div>

        {/* no-recording-source lane: full width striped honesty band */}
        <div
          className="relative h-7 overflow-hidden rounded border border-dashed"
          style={{
            backgroundImage:
              'repeating-linear-gradient(135deg, rgba(148,163,184,0.16) 0px, rgba(148,163,184,0.16) 6px, transparent 6px, transparent 12px)',
          }}
          aria-label="No recording source connected: availability unknown until hardware integration"
        >
          <span className="absolute inset-0 flex items-center justify-center px-2 text-center text-[10px] font-medium text-muted-foreground">
            No recording source connected - availability unknown until hardware integration
          </span>
        </div>

        {/* current time indicator when viewing today */}
        {nowSec !== null && inWindow(nowSec) ? (
          <div className="pointer-events-none absolute inset-y-0 z-20 w-px bg-emerald-400" style={{ left: `${pct(nowSec)}%` }} aria-hidden>
            <span className="absolute -top-0.5 left-0.5 rounded bg-emerald-500/90 px-1 py-px font-mono text-[8px] font-semibold text-black">now</span>
          </div>
        ) : null}

        {/* playhead */}
        {inWindow(playheadSec) ? (
          <div
            className="pointer-events-none absolute inset-y-0 z-30 w-0.5 bg-red-400"
            style={{ left: `${pct(playheadSec)}%` }}
            aria-hidden
          >
            <span className="absolute -top-1 left-0 h-2 w-2 -translate-x-1/2 rotate-45 bg-red-400" />
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 border-b-[6px] border-l-[4px] border-r-[4px] border-b-red-500 border-l-transparent border-r-transparent" /> incident marker</span>
        <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-1.5 rounded-sm bg-amber-400" /> export job</span>
        <span className="inline-flex items-center gap-1"><span className="inline-block h-3 w-px bg-emerald-400" /> current time (today)</span>
        <span className="inline-flex items-center gap-1"><span className="inline-block h-3 w-0.5 bg-red-400" /> playhead {fmtHMS(playheadSec)}</span>
        <span className="ml-auto hidden sm:inline">Click or keyboard-arrows move the playhead.</span>
      </div>
    </div>
  )
}

function todayStrMatches(now: Date, dateStr: string): boolean {
  const pad = (n: number) => String(n).padStart(2, '0')
  const s = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  return s === dateStr
}
