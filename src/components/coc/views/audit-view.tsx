'use client'

import { useCallback, useEffect, useState } from 'react'
import { api, formatDateTime } from '@/lib/api-client'
import { useSession } from 'next-auth/react'
import { hasPerm } from '@/lib/rbac'
import { PageHeader, EmptyState } from '../kit'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Loader2, Search } from 'lucide-react'
import { cn } from '@/lib/utils'

interface AuditRow {
  id: string
  userId: string | null
  actorEmail: string | null
  action: string
  entityType: string | null
  entityId: string | null
  result: string
  detail: string | null
  ip: string | null
  createdAt: string
}

export function AuditView() {
  const { data: session } = useSession()
  const myRole = session?.user?.role
  const [logs, setLogs] = useState<AuditRow[] | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const [action, setAction] = useState('all')
  const [result, setResult] = useState('all')
  const [loadingMore, setLoadingMore] = useState(false)

  const load = useCallback(async (nextCursor?: string) => {
    const params = new URLSearchParams({ take: '100' })
    if (action !== 'all') params.set('action', action)
    if (result !== 'all') params.set('result', result)
    if (nextCursor) params.set('cursor', nextCursor)
    const res = await api.get<{ logs: AuditRow[]; nextCursor: string | null }>(`/api/audit?${params.toString()}`)
    setLogs((prev) => (nextCursor && prev ? [...prev, ...res.logs] : res.logs))
    setCursor(res.nextCursor)
  }, [action, result])

  useEffect(() => {
    const t = setTimeout(() => { load().catch(() => setLogs([])) }, 200)
    return () => clearTimeout(t)
  }, [load])

  if (!hasPerm(myRole, 'audit.view')) {
    return (
      <div className="p-6"><PageHeader title="Audit logs" />
        <EmptyState title="Not permitted" body="Audit logs are restricted to super administrators, security administrators and auditors." /></div>
    )
  }

  return (
    <div className="space-y-4 p-6">
      <PageHeader
        title="Audit logs"
        description="Every security-sensitive action: sign-ins, camera changes, permission changes, credential seals, exports and approvals. Secrets are never present in any entry."
      />
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={action === 'all' ? '' : action} onChange={(e) => setAction(e.target.value || 'all')} placeholder="Filter by action, e.g. camera_" className="w-64 pl-8" />
        </div>
        <Select value={result} onValueChange={setResult}>
          <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All results</SelectItem>
            <SelectItem value="ok">Success</SelectItem>
            <SelectItem value="denied">Denied</SelectItem>
            <SelectItem value="error">Error</SelectItem>
          </SelectContent>
        </Select>
        <span className="ml-auto text-xs text-muted-foreground">{logs?.length ?? 0} entries</span>
      </div>

      {logs === null ? (
        <div className="flex items-center justify-center py-24"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : logs.length === 0 ? (
        <EmptyState title="No audit entries match" body="Audit entries appear as soon as sensitive actions occur." />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <div className="max-h-[60vh] overflow-y-auto scroll-thin">
            <Table>
              <TableHeader className="sticky top-0 bg-card">
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(l.createdAt)}</TableCell>
                    <TableCell>
                      <span className="font-mono text-xs">{l.action}</span>
                      {l.detail ? <div className="mt-0.5 max-w-md truncate text-[10px] text-muted-foreground">{l.detail}</div> : null}
                    </TableCell>
                    <TableCell className="text-xs">{l.actorEmail ?? 'system'}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{l.entityType ?? '-'}{l.entityId ? ` | ${l.entityId.slice(0, 10)}...` : ''}</TableCell>
                    <TableCell>
                      <span className={cn('text-xs font-medium', l.result === 'ok' ? 'text-emerald-700' : l.result === 'denied' ? 'text-red-700' : 'text-amber-700')}>{l.result}</span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {cursor && logs ? (
        <div className="flex justify-center">
          <Button variant="outline" size="sm" disabled={loadingMore}
            onClick={async () => { setLoadingMore(true); try { await load(cursor) } finally { setLoadingMore(false) } }}>
            {loadingMore ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Load older entries
          </Button>
        </div>
      ) : null}
    </div>
  )
}
