'use client'

import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api-client'
import { useSession } from 'next-auth/react'
import { hasPerm, ROLE_LABELS, ROLES, permsFor, type Role } from '@/lib/rbac'
import { PageHeader, EmptyState, IntegrationNotice } from '../kit'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Loader2, Save, Trash2, Database, Download } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

interface SettingRow { key: string; value: unknown; updatedAt: string }

export function SettingsView() {
  const { data: session } = useSession()
  const role = session?.user?.role as Role
  const canManage = hasPerm(role, 'settings.manage')
  const [settings, setSettings] = useState<SettingRow[] | null>(null)
  const [institution, setInstitution] = useState('')
  const [retentionDays, setRetentionDays] = useState('30')
  const [exportPolicy, setExportPolicy] = useState('All exports require a logged reason; approvals audited')
  const [busy, setBusy] = useState(false)
  const [sampleBusy, setSampleBusy] = useState(false)

  const load = useCallback(async () => {
    const rows = await api.get<SettingRow[]>('/api/settings')
    setSettings(rows)
    const inst = rows.find((r) => r.key === 'institution_name')
    if (inst && typeof inst.value === 'string') setInstitution(inst.value)
    const ret = rows.find((r) => r.key === 'retention_days')
    if (ret) setRetentionDays(String(ret.value))
    const pol = rows.find((r) => r.key === 'export_policy')
    if (pol && typeof pol.value === 'string') setExportPolicy(pol.value)
  }, [])

  useEffect(() => { load().catch((e) => toast({ title: 'Could not load settings', description: e instanceof Error ? e.message : String(e), variant: 'destructive' })) }, [load])

  async function save() {
    setBusy(true)
    try {
      await api.put('/api/settings', {
        settings: [
          { key: 'institution_name', value: institution },
          { key: 'retention_days', value: Number(retentionDays) || 30 },
          { key: 'export_policy', value: exportPolicy },
        ],
      })
      toast({ title: 'Settings saved', description: 'Changes are audited.' })
      await load()
    } catch (e) {
      toast({ title: 'Save failed', description: e instanceof Error ? e.message : String(e), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  async function sampleAction(action: 'install' | 'purge') {
    const verb = action === 'install' ? 'Install' : 'Permanently delete'
    if (!confirm(`${verb} the sample campus data? ${action === 'purge' ? 'All [Sample] cameras, groups, NVRs, incidents and maintenance records are removed along with the sample buildings.' : 'A fresh demonstration layout is created.'}`)) return
    setSampleBusy(true)
    try {
      const res = await api.post<{ action: string; affected: number }>('/api/sample', { action })
      toast({ title: action === 'install' ? 'Sample campus installed' : 'Sample data purged', description: `${res.affected} record(s) affected.` })
      await load()
    } catch (e) {
      toast({ title: 'Operation failed', description: e instanceof Error ? e.message : String(e), variant: 'destructive' })
    } finally {
      setSampleBusy(false)
    }
  }

  if (!canManage) {
    return (
      <div className="space-y-4 p-6">
        <PageHeader title="Settings" />
        <EmptyState title="Not permitted" body="Settings are restricted to super administrators." />
      </div>
    )
  }

  const sampleInstalled = settings?.some((s) => s.key === 'sample_data_installed' && s.value === true)

  return (
    <div className="space-y-5 p-4 md:p-6">
      <PageHeader
        title="Settings"
        description="Institution profile, data lifecycle and integration configuration. The system is configurable by design: nothing about the campus is hardcoded."
      />

      <section className="max-w-2xl space-y-3 rounded-lg border bg-card p-4">
        <div className="text-sm font-semibold">Institution and policies</div>
        <div className="space-y-1.5">
          <Label htmlFor="st-inst">Institution name</Label>
          <Input id="st-inst" value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="Government Degree College" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="st-ret">Recording retention target (days)</Label>
          <Input id="st-ret" type="number" min={1} max={365} value={retentionDays} onChange={(e) => setRetentionDays(e.target.value)} />
          <p className="text-[11px] text-muted-foreground">Applied by the recording gateway once hardware is connected; stored now as the official policy.</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="st-pol">Export policy statement</Label>
          <Input id="st-pol" value={exportPolicy} onChange={(e) => setExportPolicy(e.target.value)} />
        </div>
        <Button size="sm" onClick={save} disabled={busy}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save settings
        </Button>
      </section>

      <section className="max-w-2xl space-y-3 rounded-lg border bg-card p-4">
        <div className="text-sm font-semibold">Sample data lifecycle</div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          The sample campus demonstrates every feature before the real survey arrives. It is clearly
          labeled, fully editable and purgeable. {sampleInstalled ? 'Sample data is currently installed.' : 'No sample data is installed.'}
        </p>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => sampleAction('install')} disabled={sampleBusy}>
            {sampleBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Database className="h-3.5 w-3.5" />} Install sample campus
          </Button>
          <Button size="sm" variant="outline" className="text-red-700" onClick={() => sampleAction('purge')} disabled={sampleBusy}>
            {sampleBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />} Purge sample data
          </Button>
        </div>
      </section>

      <section className="max-w-2xl space-y-3 rounded-lg border bg-card p-4">
        <div className="text-sm font-semibold">Role and permission reference</div>
        <p className="text-xs text-muted-foreground">Live from the RBAC matrix enforced on every API route.</p>
        <div className="space-y-1.5">
          {ROLES.map((r) => (
            <div key={r} className="rounded border px-3 py-2">
              <div className="text-xs font-semibold">{ROLE_LABELS[r]}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {permsFor(r).map((p) => (
                  <span key={p} className={cn('rounded bg-muted px-1.5 py-0.5 font-mono text-[9px]', p === 'settings.manage' && 'bg-amber-100 text-amber-900')}>{p}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-2xl space-y-3 rounded-lg border bg-card p-4">
        <div className="text-sm font-semibold">Hardware integration readiness</div>
        <IntegrationNotice>
          The portal is ready for real cameras: register devices in Infrastructure, seal their
          credentials here, then point the secure local gateway at this deployment. No camera is
          ever shown as connected before the gateway confirms it.
        </IntegrationNotice>
        <div className="flex gap-2">
          <a href="/api/health" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs hover:bg-accent">
            <Download className="h-3 w-3" /> System health (JSON)
          </a>
        </div>
      </section>
    </div>
  )
}
