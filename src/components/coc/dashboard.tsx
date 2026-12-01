'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { api, formatDateTime } from '@/lib/api-client'
import { useUI } from '@/lib/store'
import { PageHeader, StatCard, CameraStatusBadge, IncidentStatusBadge, SeverityBadge, IntegrationNotice, MaintenanceStatusBadge } from './kit'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface Stats {
  cameras: { total: number; connected: number; offline: number; maintenance: number; awaiting: number }
  locations: { buildings: number; floors: number }
  infrastructure: { nvrs: number; nvrAwaiting: number; nvrHealthy: number }
  security: { openIncidents: number; criticalIncidents: number; openRequests: number; scheduledMaintenance: number }
  users: number
  sampleInstalled: boolean
  institution: string | null
  recentIncidents: { id: string; code: string; title: string; severity: string; status: string; occurredAt: string; camera?: { code: string } | null; assignee?: { name: string } | null }[]
  recentMaintenance: { id: string; title: string; status: string; createdAt: string; camera?: { code: string } | null; nvr?: { name: string } | null }[]
  recentAudit: { id: string; action: string; actorEmail: string | null; createdAt: string; result: string }[]
  recentCameras: { id: string; code: string; name: string; status: string; updatedAt: string; building?: { name: string } | null }[]
  integrationNote: string | null
}

export function DashboardView() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { setSection, openCameraDetail } = useUI()

  useEffect(() => {
    let cancelled = false
    api.get<Stats>('/api/stats')
      .then((s) => { if (!cancelled) setStats(s) })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : String(e)) })
    return () => { cancelled = true }
  }, [])

  if (error) {
    return (
      <div className="p-6">
        <PageHeader title="Command Center" />
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">{error}</div>
      </div>
    )
  }

  if (!stats) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-8 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </div>
    )
  }

  const infrastructureTruth =
    stats.cameras.total === 0
      ? 'No cameras are registered yet. Register cameras in the Cameras section to begin.'
      : stats.integrationNote

  return (
    <div className="space-y-5 p-6">
      <PageHeader
        title="Command Center"
        description={
          stats.institution
            ? `${stats.institution} surveillance infrastructure at a glance.`
            : 'Campus surveillance infrastructure at a glance.'
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setSection('live')}>
              Open live grid
            </Button>
            <Button size="sm" onClick={() => setSection('map')}>
              Open campus map
            </Button>
          </>
        }
      />

      {stats.sampleInstalled ? (
        <IntegrationNotice>
          Sample campus data is installed for demonstration. Camera names are prefixed
          <span className="mx-1 font-mono text-[10px]">[Sample]</span>
          and no camera is connected: every status shown below is the real state of these sample
          records. Replace the sample layout with the surveyed campus from Settings when ready.
        </IntegrationNotice>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Cameras registered" value={stats.cameras.total} hint={`${stats.cameras.awaiting} awaiting integration`} tone="neutral" />
        <StatCard label="Connected" value={stats.cameras.connected} hint={stats.cameras.total > 0 && stats.cameras.connected === 0 ? 'No live feeds yet: hardware integration pending' : 'Live feeds'} tone={stats.cameras.connected > 0 ? 'good' : 'neutral'} />
        <StatCard label="Offline" value={stats.cameras.offline} hint="Reported by operations, not fabricated" tone={stats.cameras.offline > 0 ? 'bad' : 'neutral'} />
        <StatCard label="Under maintenance" value={stats.cameras.maintenance} hint={`${stats.security.scheduledMaintenance} maintenance jobs scheduled or in progress`} tone={stats.cameras.maintenance > 0 ? 'warn' : 'neutral'} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Buildings" value={stats.locations.buildings} hint={`${stats.locations.floors} floors mapped`} />
        <StatCard label="NVR / DVR devices" value={stats.infrastructure.nvrs} hint={`${stats.infrastructure.nvrAwaiting} awaiting configuration`} />
        <StatCard label="Open incidents" value={stats.security.openIncidents} hint={stats.security.criticalIncidents > 0 ? `${stats.security.criticalIncidents} critical` : 'None critical'} tone={stats.security.criticalIncidents > 0 ? 'bad' : 'neutral'} />
        <StatCard label="Footage requests" value={stats.security.openRequests} hint="Submitted or under review" />
      </div>

      {infrastructureTruth ? <IntegrationNotice>{infrastructureTruth}</IntegrationNotice> : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border bg-card shadow-sm">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <span className="text-sm font-medium">Recent incidents</span>
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setSection('incidents')}>View all</Button>
          </div>
          {stats.recentIncidents.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-muted-foreground">No incidents recorded.</div>
          ) : (
            <div className="divide-y">
              {stats.recentIncidents.map((i) => (
                <div key={i.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-muted-foreground">{i.code}</span>
                      <SeverityBadge severity={i.severity} />
                    </div>
                    <div className="mt-0.5 truncate text-sm">{i.title}</div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      {formatDateTime(i.occurredAt)}
                      {i.camera ? ` | ${i.camera.code}` : ''}
                      {i.assignee ? ` | assigned to ${i.assignee.name}` : ''}
                    </div>
                  </div>
                  <IncidentStatusBadge status={i.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-lg border bg-card shadow-sm">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <span className="text-sm font-medium">Maintenance activity</span>
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setSection('maintenance')}>View all</Button>
          </div>
          {stats.recentMaintenance.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-muted-foreground">No maintenance records.</div>
          ) : (
            <div className="divide-y">
              {stats.recentMaintenance.map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm">{m.title}</div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      {m.camera ? `${m.camera.code} | ` : ''}{m.nvr ? `${m.nvr.name} | ` : ''}{formatDateTime(m.createdAt)}
                    </div>
                  </div>
                  <MaintenanceStatusBadge status={m.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-lg border bg-card shadow-sm">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <span className="text-sm font-medium">Recently accessed cameras</span>
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setSection('cameras')}>Camera inventory</Button>
          </div>
          <div className="divide-y">
            {stats.recentCameras.map((c) => (
              <button
                key={c.id}
                onClick={() => openCameraDetail(c.id)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-accent"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-muted-foreground">{c.code}</span>
                    <span className="truncate text-sm">{c.name}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground">{c.building?.name ?? 'No building assigned'} | updated {formatDateTime(c.updatedAt)}</div>
                </div>
                <CameraStatusBadge status={c.status} />
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-lg border bg-card shadow-sm">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <span className="text-sm font-medium">Security trail</span>
            <span className="text-[11px] text-muted-foreground">Latest audited actions</span>
          </div>
          <div className="divide-y">
            {stats.recentAudit.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <span className={cn('font-mono text-[11px]', a.result === 'ok' ? 'text-emerald-700' : a.result === 'denied' ? 'text-red-700' : 'text-muted-foreground')}>{a.action}</span>
                  {a.actorEmail ? <span className="ml-2 text-[11px] text-muted-foreground">{a.actorEmail}</span> : null}
                </div>
                <span className="text-[10px] text-muted-foreground">{formatDateTime(a.createdAt)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
