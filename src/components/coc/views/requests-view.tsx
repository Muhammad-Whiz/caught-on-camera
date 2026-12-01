'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, formatDateTime } from '@/lib/api-client'
import { useSession } from 'next-auth/react'
import { hasPerm } from '@/lib/rbac'
import { PageHeader, EmptyState, RequestStatusBadge } from '../kit'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Loader2, Check, X, Eye } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

interface RequestRow {
  id: string
  camera: { code: string; name: string }
  requester: { name: string; email: string }
  approver?: { name: string } | null
  startAt: string
  endAt: string
  reason: string
  incidentRef: string | null
  status: string
  createdAt: string
  approvalNotes: string | null
}

export function RequestsView() {
  const { data: session } = useSession()
  const role = session?.user?.role
  const canApprove = hasPerm(role, 'archive.approve')
  const [rows, setRows] = useState<RequestRow[] | null>(null)
  const [scope, setScope] = useState<'all' | 'mine'>('all')
  const [status, setStatus] = useState('all')
  const [decisionFor, setDecisionFor] = useState<RequestRow | null>(null)
  const [decision, setDecision] = useState<'approved' | 'rejected'>('approved')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const params = new URLSearchParams()
    if (canApprove && scope === 'all') params.set('scope', 'all')
    else params.set('scope', 'mine')
    if (status !== 'all') params.set('status', status)
    const res = await api.get<{ requests: RequestRow[] }>(`/api/requests?${params.toString()}`)
    setRows(res.requests)
  }, [canApprove, scope, status])

  useEffect(() => { load().catch((e) => { setRows([]); toast({ title: 'Could not load requests', description: e instanceof Error ? e.message : String(e), variant: 'destructive' }) }) }, [load])

  async function decide() {
    if (!decisionFor) return
    setBusy(true)
    try {
      await api.patch(`/api/requests/${decisionFor.id}`, { status: decision, approvalNotes: notes || null })
      setDecisionFor(null)
      setNotes('')
      await load()
      toast({ title: `Request ${decision}`, description: 'The requester has been notified and the decision is audited.' })
    } catch (e) {
      toast({ title: 'Decision failed', description: e instanceof Error ? e.message : String(e), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  const pending = useMemo(() => rows?.filter((r) => r.status === 'submitted' || r.status === 'under_review').length ?? 0, [rows])

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader
        title="Footage access requests"
        description="Every request to view or export recorded footage flows through this workflow. Approvers see the full queue; other roles see their own requests. Every decision is audited and the requester is notified."
      />

      <div className="flex flex-wrap items-center gap-2">
        {canApprove ? (
          <div className="flex items-center gap-1 rounded-md border p-0.5">
            <Button variant={scope === 'all' ? 'secondary' : 'ghost'} size="sm" className="h-7 text-xs" onClick={() => setScope('all')}>All requests</Button>
            <Button variant={scope === 'mine' ? 'secondary' : 'ghost'} size="sm" className="h-7 text-xs" onClick={() => setScope('mine')}>Mine</Button>
          </div>
        ) : null}
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {['submitted', 'under_review', 'approved', 'rejected', 'processing', 'completed', 'expired'].map((s) => (
              <SelectItem key={s} value={s}>{s.replaceAll('_', ' ')}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {pending > 0 ? <span className="text-xs text-muted-foreground">{pending} awaiting decision</span> : null}
      </div>

      {rows === null ? (
        <div className="flex items-center justify-center py-24"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : rows.length === 0 ? (
        <EmptyState title="No footage requests" body="Requests submitted from the Archive section appear here with their full approval trail." />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <div className="max-h-[62vh] overflow-y-auto scroll-thin">
            <Table>
              <TableHeader className="sticky top-0 bg-card">
                <TableRow>
                  <TableHead>Camera</TableHead>
                  {canApprove && scope === 'all' ? <TableHead>Requester</TableHead> : null}
                  <TableHead>Period</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Status</TableHead>
                  {canApprove ? <TableHead className="text-right">Decision</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-mono text-[10px] text-muted-foreground">{r.camera.code}</div>
                      <div className="max-w-44 truncate text-sm">{r.camera.name}</div>
                    </TableCell>
                    {canApprove && scope === 'all' ? (
                      <TableCell>
                        <div className="text-xs font-medium">{r.requester.name}</div>
                        <div className="text-[10px] text-muted-foreground">{r.requester.email}</div>
                      </TableCell>
                    ) : null}
                    <TableCell className="text-[11px] text-muted-foreground">
                      {formatDateTime(r.startAt)}
                      <br />to {formatDateTime(r.endAt)}
                    </TableCell>
                    <TableCell className="max-w-64">
                      <div className="truncate text-xs">{r.reason}</div>
                      {r.incidentRef ? <div className="text-[10px] text-muted-foreground">ref: {r.incidentRef}</div> : null}
                      {r.approvalNotes ? <div className="mt-0.5 text-[10px] italic text-muted-foreground">note: {r.approvalNotes}</div> : null}
                    </TableCell>
                    <TableCell><RequestStatusBadge status={r.status} /></TableCell>
                    {canApprove ? (
                      <TableCell className="text-right">
                        {r.status === 'submitted' || r.status === 'under_review' ? (
                          <div className="flex justify-end gap-1">
                            <Button size="sm" variant="outline" className="h-7 text-xs text-emerald-700"
                              onClick={() => { setDecisionFor(r); setDecision('approved'); setNotes('') }}>
                              <Check className="h-3 w-3" /> Approve
                            </Button>
                            <Button size="sm" variant="outline" className="h-7 text-xs text-red-700"
                              onClick={() => { setDecisionFor(r); setDecision('rejected'); setNotes('') }}>
                              <X className="h-3 w-3" /> Reject
                            </Button>
                          </div>
                        ) : (
                          <span className={cn('text-[10px] text-muted-foreground', r.approver && '')}>
                            {r.approver ? `by ${r.approver.name}` : ''}
                          </span>
                        )}
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
        <Eye className="h-3 w-3" />
        Approved access still requires a connected recording source: approval grants workflow
        permission, not imaginary footage.
      </div>
    </div>
  )
}
