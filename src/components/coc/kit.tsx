'use client'

import { cn } from '@/lib/utils'
import {
  CAMERA_STATUS_LABELS,
  INCIDENT_SEVERITY_LABELS,
  INCIDENT_STATUS_LABELS,
  REQUEST_STATUS_LABELS,
  NVR_STATUS_LABELS,
  MAINTENANCE_STATUS_LABELS,
  INTEGRATION_STATUS_LABELS,
  type CameraStatus,
  type IncidentSeverity,
  type IncidentStatus,
  type RequestStatus,
  type NvrStatus,
  type MaintenanceStatus,
  type IntegrationStatus,
} from '@/lib/constants'
import { Inbox } from 'lucide-react'

const CAMERA_STATUS_STYLE: Record<CameraStatus, string> = {
  connected: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  offline: 'bg-red-50 text-red-800 border-red-200',
  maintenance: 'bg-amber-50 text-amber-800 border-amber-200',
  awaiting_integration: 'bg-slate-100 text-slate-600 border-slate-200',
  archived: 'bg-zinc-100 text-zinc-500 border-zinc-200',
}

export function CameraStatusBadge({ status, className }: { status: string; className?: string }) {
  const s = (CAMERA_STATUS_LABELS[status as CameraStatus] ? status : 'awaiting_integration') as CameraStatus
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium', CAMERA_STATUS_STYLE[s], className)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', s === 'connected' ? 'bg-emerald-500' : s === 'offline' ? 'bg-red-500' : s === 'maintenance' ? 'bg-amber-500' : 'bg-slate-400', s === 'connected' && 'rec-dot')} />
      {CAMERA_STATUS_LABELS[s]}
    </span>
  )
}

export function IntegrationStatusBadge({ status }: { status: string }) {
  const label = INTEGRATION_STATUS_LABELS[status as IntegrationStatus] ?? status
  const style =
    status === 'live'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : status === 'error'
        ? 'bg-red-50 text-red-800 border-red-200'
        : status === 'testing'
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-slate-100 text-slate-600 border-slate-200'
  return <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium', style)}>{label}</span>
}

const SEV_STYLE: Record<IncidentSeverity, string> = {
  low: 'bg-slate-100 text-slate-600 border-slate-200',
  medium: 'bg-sky-50 text-sky-800 border-sky-200',
  high: 'bg-orange-50 text-orange-800 border-orange-200',
  critical: 'bg-red-50 text-red-800 border-red-200',
}

export function SeverityBadge({ severity }: { severity: string }) {
  const s = (severity as IncidentSeverity) in INCIDENT_SEVERITY_LABELS ? (severity as IncidentSeverity) : 'medium'
  return <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium', SEV_STYLE[s])}>{INCIDENT_SEVERITY_LABELS[s]}</span>
}

const GENERIC_STYLE: Record<string, string> = {
  open: 'bg-red-50 text-red-800 border-red-200',
  assigned: 'bg-amber-50 text-amber-800 border-amber-200',
  in_review: 'bg-sky-50 text-sky-800 border-sky-200',
  resolved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  closed: 'bg-zinc-100 text-zinc-500 border-zinc-200',
  submitted: 'bg-sky-50 text-sky-800 border-sky-200',
  under_review: 'bg-amber-50 text-amber-800 border-amber-200',
  approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  rejected: 'bg-red-50 text-red-800 border-red-200',
  processing: 'bg-sky-50 text-sky-800 border-sky-200',
  completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  expired: 'bg-zinc-100 text-zinc-500 border-zinc-200',
  awaiting_recording_source: 'bg-slate-100 text-slate-600 border-slate-200',
  queued: 'bg-sky-50 text-sky-800 border-sky-200',
  ready: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  failed: 'bg-red-50 text-red-800 border-red-200',
  cancelled: 'bg-zinc-100 text-zinc-500 border-zinc-200',
  scheduled: 'bg-sky-50 text-sky-800 border-sky-200',
  in_progress: 'bg-amber-50 text-amber-800 border-amber-200',
  awaiting_config: 'bg-slate-100 text-slate-600 border-slate-200',
  online: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  error: 'bg-red-50 text-red-800 border-red-200',
}

function GenericBadge({ value, label, className }: { value: string; label: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium', GENERIC_STYLE[value] ?? 'bg-slate-100 text-slate-600 border-slate-200', className)}>
      {label}
    </span>
  )
}

export function IncidentStatusBadge({ status }: { status: string }) {
  return <GenericBadge value={status} label={INCIDENT_STATUS_LABELS[status as IncidentStatus] ?? status} />
}

export function RequestStatusBadge({ status }: { status: string }) {
  return <GenericBadge value={status} label={REQUEST_STATUS_LABELS[status as RequestStatus] ?? status} />
}

export function NvrStatusBadge({ status }: { status: string }) {
  return <GenericBadge value={status} label={NVR_STATUS_LABELS[status as NvrStatus] ?? status} />
}

export function MaintenanceStatusBadge({ status }: { status: string }) {
  return <GenericBadge value={status} label={MAINTENANCE_STATUS_LABELS[status as MaintenanceStatus] ?? status} />
}

export function ExportStatusBadge({ status }: { status: string }) {
  return <GenericBadge value={status} label={status.replaceAll('_', ' ')} />
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export function StatCard({
  label,
  value,
  hint,
  tone = 'neutral',
  icon,
}: {
  label: string
  value: React.ReactNode
  hint?: string
  tone?: 'neutral' | 'good' | 'bad' | 'warn'
  icon?: React.ReactNode
}) {
  const toneDot =
    tone === 'good' ? 'bg-emerald-500' : tone === 'bad' ? 'bg-red-500' : tone === 'warn' ? 'bg-amber-500' : 'bg-slate-400'
  return (
    <div className="rounded-lg border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
        {icon ?? <span className={cn('h-2 w-2 rounded-full', toneDot)} />}
      </div>
      <div className="mt-2 text-2xl font-semibold tabular-nums">{value}</div>
      {hint ? <div className="mt-1 text-xs text-muted-foreground">{hint}</div> : null}
    </div>
  )
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-card px-6 py-12 text-center">
      <Inbox className="h-8 w-8 text-muted-foreground/50" />
      <div className="text-sm font-medium">{title}</div>
      {body ? <p className="max-w-md text-xs leading-relaxed text-muted-foreground">{body}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}

export function IntegrationNotice({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
      <div>{children}</div>
    </div>
  )
}
