'use client'

import { useEffect, useState } from 'react'
import { api, formatDateTime } from '@/lib/api-client'
import { useSession } from 'next-auth/react'
import { hasPerm } from '@/lib/rbac'
import { PageHeader, EmptyState } from '../kit'
import { Button } from '@/components/ui/button'
import { Download, FileBarChart } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ReportStats {
  cameras: { total: number; connected: number; offline: number; maintenance: number; awaiting: number }
  locations: { buildings: number; floors: number }
  infrastructure: { nvrs: number; nvrAwaiting: number }
  security: { openIncidents: number; criticalIncidents: number; openRequests: number; scheduledMaintenance: number }
  users: number
}

const REPORTS = [
  { kind: 'camera-inventory', title: 'Camera inventory', desc: 'Full register with locations, models and statuses. Sensitive fields excluded from exports.' },
  { kind: 'building-distribution', title: 'Camera distribution', desc: 'Cameras per building and floor, coverage gaps visible at a glance.' },
  { kind: 'incidents', title: 'Incident report', desc: 'All incidents with categories, severities, cameras and resolution state.' },
  { kind: 'maintenance', title: 'Maintenance report', desc: 'Job history, technicians, outcomes and completion dates.' },
  { kind: 'export-audit', title: 'Export audit report', desc: 'Every footage export request with requester, period, reason and decision trail.' },
  { kind: 'access-requests', title: 'Access request report', desc: 'Request queue with decisions, approvers and notes.' },
  { kind: 'user-activity', title: 'User activity report', desc: 'Sign-in history with success and failure results for the selected window.' },
] as const

export function ReportsView() {
  const { data: session } = useSession()
  const role = session?.user?.role
  const [stats, setStats] = useState<ReportStats | null>(null)

  useEffect(() => {
    api.get<ReportStats>('/api/stats').then(setStats).catch(() => setStats(null))
  }, [])

  function download(kind: string) {
    const a = document.createElement('a')
    a.href = `/api/reports/${kind}`
    a.download = `${kind}-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
  }

  if (!hasPerm(role, 'report.view')) {
    return <div className="p-6"><PageHeader title="Reports" /><EmptyState title="Not permitted" body="Reporting is limited to management, auditors, security administrators and super administrators." /></div>
  }

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader
        title="Reports"
        description="Administrative CSV exports generated from live database records. Restricted footage is never part of reports: these carry inventory, workflow and audit data only."
      />

      {stats ? (
        <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {[
            ['Cameras', stats.cameras.total],
            ['Buildings', stats.locations.buildings],
            ['Floors', stats.locations.floors],
            ['Devices', stats.infrastructure.nvrs],
            ['Open incidents', stats.security.openIncidents],
            ['Users', stats.users],
          ].map(([label, value]) => (
            <div key={label as string} className="rounded-lg border bg-card p-3 text-center">
              <div className="text-lg font-semibold tabular-nums">{value}</div>
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
            </div>
          ))}
        </div>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2">
        {REPORTS.map((r) => (
          <div key={r.kind} className="flex items-start justify-between gap-3 rounded-lg border bg-card p-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-medium"><FileBarChart className="h-4 w-4 text-muted-foreground" /> {r.title}</div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{r.desc}</p>
            </div>
            <Button size="sm" variant="outline" className="h-8 shrink-0 text-xs" onClick={() => download(r.kind)}>
              <Download className="h-3 w-3" /> CSV
            </Button>
          </div>
        ))}
      </div>
    </div>
  )
}
