'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { signOut, useSession } from 'next-auth/react'
import dynamic from 'next/dynamic'
import * as Icons from 'lucide-react'
import { useUI, SECTIONS, type SectionId } from '@/lib/store'
import { hasPerm, ROLE_LABELS, permsFor, type Role } from '@/lib/rbac'
import { cn } from '@/lib/utils'
import { BrandLockup } from './brand'
import { NotificationsBell } from './notifications-bell'
import { Button } from '@/components/ui/button'
import { CameraDetailDrawer } from './camera-detail'
import { Skeleton } from '@/components/ui/skeleton'

// Section registry: every section is a lazily imported client view. One
// section is mounted at a time; switching never reloads the app shell.
const SECTION_VIEW: Record<SectionId, React.ComponentType> = {
  dashboard: dynamic(() => import('./dashboard').then((m) => m.DashboardView), { ssr: false, loading: SectionSkeleton }),
  map: dynamic(() => import('./views/map-view').then((m) => m.MapView), { ssr: false, loading: SectionSkeleton }),
  live: dynamic(() => import('./views/live-view').then((m) => m.LiveView), { ssr: false, loading: SectionSkeleton }),
  archive: dynamic(() => import('./views/archive-view').then((m) => m.ArchiveView), { ssr: false, loading: SectionSkeleton }),
  cameras: dynamic(() => import('./views/cameras-view').then((m) => m.CamerasView), { ssr: false, loading: SectionSkeleton }),
  incidents: dynamic(() => import('./views/incidents-view').then((m) => m.IncidentsView), { ssr: false, loading: SectionSkeleton }),
  requests: dynamic(() => import('./views/requests-view').then((m) => m.RequestsView), { ssr: false, loading: SectionSkeleton }),
  maintenance: dynamic(() => import('./views/maintenance-view').then((m) => m.MaintenanceView), { ssr: false, loading: SectionSkeleton }),
  infrastructure: dynamic(() => import('./views/infrastructure-view').then((m) => m.InfrastructureView), { ssr: false, loading: SectionSkeleton }),
  people: dynamic(() => import('./views/people-view').then((m) => m.PeopleView), { ssr: false, loading: SectionSkeleton }),
  audit: dynamic(() => import('./views/audit-view').then((m) => m.AuditView), { ssr: false, loading: SectionSkeleton }),
  reports: dynamic(() => import('./views/reports-view').then((m) => m.ReportsView), { ssr: false, loading: SectionSkeleton }),
  settings: dynamic(() => import('./views/settings-view').then((m) => m.SettingsView), { ssr: false, loading: SectionSkeleton }),
}

function SectionSkeleton() {
  return (
    <div className="space-y-4 p-6">
      <Skeleton className="h-8 w-64" />
      <div className="grid gap-4 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}
      </div>
      <Skeleton className="h-96" />
    </div>
  )
}

function Icon({ name, className }: { name: string; className?: string }) {
  const Cmp = (Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[name]
  return Cmp ? <Cmp className={className} /> : <Icons.Circle className={className} />
}

export function AppShell() {
  const { data: session } = useSession()
  const { section, setSection, sidebarOpen, setSidebarOpen } = useUI()
  const role = (session?.user?.role ?? 'auditor') as Role
  const perms = useMemo(() => permsFor(role), [role])

  useEffect(() => {
    document.title = `${SECTIONS.find((s) => s.id === section)?.label ?? 'Command Center'} | Caught on Camera`
  }, [section])

  const groups: { key: 'operations' | 'security' | 'administration'; label: string }[] = [
    { key: 'operations', label: 'Operations' },
    { key: 'security', label: 'Security' },
    { key: 'administration', label: 'Administration' },
  ]

  const Active = SECTION_VIEW[section]

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar: permanent on desktop, drawer on mobile */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r bg-sidebar transition-transform lg:static lg:translate-x-0',
          sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        )}
      >
        <div className="border-b px-4 py-4">
          <BrandLockup size="sm" />
        </div>
        <nav className="scroll-thin flex-1 overflow-y-auto px-2 py-3" aria-label="Sections">
          {groups.map((g) => (
            <div key={g.key} className="mb-3">
              <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70">{g.label}</div>
              {SECTIONS.filter((s) => s.group === g.key).map((s) => {
                const allowed = sectionAllowed(s.id, role)
                return (
                  <button
                    key={s.id}
                    onClick={() => allowed && setSection(s.id)}
                    disabled={!allowed}
                    title={allowed ? s.hint : `${s.hint} (not permitted for your role)`}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[13px] transition-colors',
                      section === s.id
                        ? 'bg-primary text-primary-foreground font-medium'
                        : 'text-foreground/80 hover:bg-accent',
                      !allowed && 'cursor-not-allowed opacity-35 hover:bg-transparent'
                    )}
                  >
                    <Icon name={s.icon} className="h-4 w-4 shrink-0 stroke-[1.75]" />
                    <span className="truncate">{s.label}</span>
                  </button>
                )
              })}
            </div>
          ))}
        </nav>
        <div className="border-t px-4 py-3 text-[10px] leading-relaxed text-muted-foreground">
          <div>{ROLE_LABELS[role]} session</div>
          <div className="mt-0.5">
            Built by <Link href="https://muhammadwhiz.vercel.app" target="_blank" className="underline underline-offset-2 hover:text-foreground">MuhammadWhiz</Link>
          </div>
        </div>
      </aside>

      {sidebarOpen ? (
        <button
          aria-label="Close menu"
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b bg-background px-4">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu" onClick={() => setSidebarOpen(!sidebarOpen)}>
              <Icons.Menu className="h-5 w-5" />
            </Button>
            <div className="hidden items-center gap-2 text-sm md:flex">
              <span className="font-medium">{SECTIONS.find((s) => s.id === section)?.label}</span>
              <span className="text-muted-foreground">|</span>
              <span className="text-xs text-muted-foreground">{SECTIONS.find((s) => s.id === section)?.hint}</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <NotificationsBell />
            <div className="mx-1 h-6 w-px bg-border" />
            <div className="flex items-center gap-2">
              <div className="hidden text-right sm:block">
                <div className="text-xs font-medium leading-tight">{session?.user?.name}</div>
                <div className="text-[10px] text-muted-foreground">{ROLE_LABELS[role]}</div>
              </div>
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                {initials(session?.user?.name ?? 'U')}
              </div>
            </div>
            <Button variant="ghost" size="sm" className="text-xs" onClick={() => signOut({ callbackUrl: '/' })}>
              Sign out
            </Button>
          </div>
        </header>

        <main className="scroll-thin flex-1 overflow-y-auto bg-background">
          <Active />
        </main>

        <footer className="flex h-8 shrink-0 items-center justify-between border-t px-4 text-[10px] text-muted-foreground">
          <span>CAUGHT ON CAMERA v1.0 | {perms.length} permissions granted to your role</span>
          <span>Built by MuhammadWhiz | All access is audited</span>
        </footer>
      </div>

      <CameraDetailDrawer />
    </div>
  )
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

function sectionAllowed(id: SectionId, role: Role): boolean {
  switch (id) {
    case 'dashboard': return hasPerm(role, 'dashboard.view')
    case 'map': return hasPerm(role, 'map.view')
    case 'live': return hasPerm(role, 'live.view')
    case 'archive': return hasPerm(role, 'archive.view')
    case 'cameras': return hasPerm(role, 'camera.view')
    case 'incidents': return hasPerm(role, 'incident.view')
    case 'requests': return hasPerm(role, 'archive.request') || hasPerm(role, 'archive.approve')
    case 'maintenance': return hasPerm(role, 'maintenance.view')
    case 'infrastructure': return hasPerm(role, 'nvr.view')
    case 'people': return hasPerm(role, 'user.view')
    case 'audit': return hasPerm(role, 'audit.view')
    case 'reports': return hasPerm(role, 'report.view')
    case 'settings': return hasPerm(role, 'settings.manage')
    default: return false
  }
}
