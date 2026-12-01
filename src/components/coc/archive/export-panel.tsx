'use client'

// Export workflow panel: creates real ExportJob rows (status honestly
// awaiting_recording_source) and, for roles without archive.export, a linked
// FootageRequest for approval. Shows "My exports" with live status badges.

import { useCallback, useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { api, formatDateTime } from '@/lib/api-client'
import { hasPerm } from '@/lib/rbac'
import { toast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ExportStatusBadge } from '@/components/coc/kit'
import { Download, Loader2, ShieldQuestion } from 'lucide-react'
import type { ArchiveCamera, ExportRow } from './types'

interface ExportPanelProps {
  camera: ArchiveCamera | null
  defaultDateStr: string
  onJobsChanged: () => void
}

const MAX_CLIP_MS = 24 * 60 * 60 * 1000

export function ExportPanel({ camera, defaultDateStr, onJobsChanged }: ExportPanelProps) {
  const { data: session } = useSession()
  const role = session?.user?.role
  const hasExportPerm = hasPerm(role, 'archive.export')
  const hasApprovePerm = hasPerm(role, 'archive.approve')

  const [startAt, setStartAt] = useState(`${defaultDateStr}T08:00`)
  const [endAt, setEndAt] = useState(`${defaultDateStr}T08:30`)
  const [reason, setReason] = useState('')
  const [incidentRef, setIncidentRef] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [myExports, setMyExports] = useState<ExportRow[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)

  useEffect(() => {
    setStartAt(`${defaultDateStr}T08:00`)
    setEndAt(`${defaultDateStr}T08:30`)
  }, [defaultDateStr])

  const loadMine = useCallback(async () => {
    setListLoading(true)
    try {
      const res = await api.get<{ exports: ExportRow[] }>('/api/exports?mine=1')
      setMyExports(res.exports)
      setListError(null)
    } catch (e) {
      setListError(e instanceof Error ? e.message : 'Failed to load export jobs')
    } finally {
      setListLoading(false)
    }
  }, [])

  useEffect(() => {
    loadMine()
  }, [loadMine])

  async function submit() {
    setFormError(null)
    if (!camera) {
      setFormError('Select a camera first.')
      return
    }
    const s = new Date(startAt)
    const e = new Date(endAt)
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) {
      setFormError('Start and end times must be valid dates and times.')
      return
    }
    if (e.getTime() <= s.getTime()) {
      setFormError('End time must be after start time.')
      return
    }
    if (e.getTime() - s.getTime() > MAX_CLIP_MS) {
      setFormError('The requested period must not exceed 24 hours.')
      return
    }
    if (reason.trim().length < 10) {
      setFormError('A reason of at least 10 characters is required.')
      return
    }
    setSubmitting(true)
    try {
      const res = await api.post<{ linkedRequestId: string | null; directExport: boolean }>('/api/exports', {
        cameraId: camera.id,
        startAt: s.toISOString(),
        endAt: e.toISOString(),
        reason: reason.trim(),
        incidentRef: incidentRef.trim() || null,
      })
      if (res.directExport) {
        toast({
          title: 'Export job created',
          description: `${camera.code}: status awaiting_recording_source. It will queue against real recordings once the NVR gateway is integrated.`,
        })
      } else {
        toast({
          title: 'Export request submitted',
          description: `A footage access request was created for approval${res.linkedRequestId ? '' : ' (linked request could not be created, see the access requests view)'}.`,
        })
      }
      setReason('')
      setIncidentRef('')
      loadMine()
      onJobsChanged()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Export request failed'
      setFormError(message)
      toast({ title: 'Export request failed', description: message, variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-card p-4">
        <div className="mb-3 flex items-center gap-2">
          <ShieldQuestion className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold">Export workflow</h2>
        </div>

        {!hasExportPerm ? (
          <p className="mb-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-[11px] leading-relaxed text-amber-200">
            Your role requests footage through approval: submitting this form creates an export job AND a
            linked footage access request (status submitted) for an archive.approve holder to decide on.
          </p>
        ) : (
          <p className="mb-3 rounded-md border bg-muted/40 px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground">
            Your role can create export jobs directly. No recording source exists yet, so jobs are created
            with status awaiting_recording_source and stay there until the NVR gateway is integrated.
          </p>
        )}

        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
            <div className="space-y-1">
              <Label htmlFor="export-start" className="text-xs">Start</Label>
              <Input id="export-start" type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} className="h-8 w-full px-2 text-xs" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="export-end" className="text-xs">End</Label>
              <Input id="export-end" type="datetime-local" value={endAt} onChange={(e) => setEndAt(e.target.value)} className="h-8 w-full px-2 text-xs" />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="export-reason" className="text-xs">Reason (required, min 10 characters)</Label>
            <Textarea
              id="export-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              placeholder="Why is this footage needed?"
              className="text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="export-incident" className="text-xs">Incident reference (optional)</Label>
            <Input
              id="export-incident"
              value={incidentRef}
              onChange={(e) => setIncidentRef(e.target.value)}
              placeholder="e.g. INC-2026-0001"
              className="h-8 text-xs font-mono"
            />
          </div>
          <div className="text-[11px] text-muted-foreground">
            Camera: {camera ? <span className="font-mono font-semibold text-foreground/80">{camera.code}</span> : 'none selected'} · period max 24h · end must be after start
          </div>
          {formError ? <p className="text-[11px] text-red-400">{formError}</p> : null}
          <Button type="button" size="sm" className="w-full" disabled={submitting || !camera} onClick={submit}>
            {submitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
            {hasExportPerm ? 'Create export job' : 'Submit export request'}
          </Button>
        </div>
      </div>

      <div className="rounded-lg border bg-card p-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold">My exports</h2>
          <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={loadMine}>
            Refresh
          </Button>
        </div>
        {listLoading ? (
          <div className="space-y-2">
            {[0, 1].map((i) => <div key={i} className="h-10 animate-pulse rounded bg-muted/60" />)}
          </div>
        ) : listError ? (
          <p className="text-[11px] text-red-400">Export list unavailable: {listError}</p>
        ) : myExports.length === 0 ? (
          <p className="py-4 text-center text-[11px] text-muted-foreground">
            No export jobs yet. Submitted jobs appear here with their real status.
          </p>
        ) : (
          <ul className="scroll-thin max-h-72 space-y-2 overflow-y-auto pr-1">
            {myExports.map((j) => (
              <li key={j.id} className="rounded-md border px-2.5 py-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-mono text-[11px] font-semibold">{j.camera.code}</span>
                  <ExportStatusBadge status={j.status} />
                </div>
                <div className="mt-0.5 text-[10px] text-muted-foreground">
                  {formatDateTime(j.startAt)} to {formatDateTime(j.endAt)}
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-foreground/80">{j.reason}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="text-[10px] text-muted-foreground/70">Created {formatDateTime(j.createdAt)}</span>
                  {j.status === 'ready' && j.downloadToken != null ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[10px]"
                      onClick={() => toast({
                        title: 'Download not available',
                        description: 'A download token exists, but no recording source has produced the file yet.',
                      })}
                    >
                      <Download className="mr-1 h-3 w-3" /> Download
                    </Button>
                  ) : null}
                </div>
                {j.error ? <p className="mt-1 text-[10px] text-red-400">{j.error}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      {hasApprovePerm ? (
        <p className="text-[10px] leading-relaxed text-muted-foreground">
          Approver note: this list shows your own jobs. All export jobs are visible to archive.approve
          holders through GET /api/exports without the mine filter.
        </p>
      ) : null}
    </div>
  )
}
