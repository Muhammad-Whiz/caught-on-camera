'use client'

// Footage access requests: real approval workflow over the FootageRequest
// table. Regular users see their own requests; archive.approve holders see
// all and decide. Every decision is audited server side and notifies the
// requester.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSession } from 'next-auth/react'
import { api, formatDateTime } from '@/lib/api-client'
import { hasPerm } from '@/lib/rbac'
import { REQUEST_STATUSES, REQUEST_STATUS_LABELS, type RequestStatus } from '@/lib/constants'
import { toast } from '@/hooks/use-toast'
import { PageHeader, RequestStatusBadge, EmptyState } from '@/components/coc/kit'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Loader2, RefreshCw } from 'lucide-react'
import type { RequestRow } from '@/components/coc/archive/types'

export function RequestsView() {
  const { data: session } = useSession()
  const role = session?.user?.role
  const canApprove = hasPerm(role, 'archive.approve')
  const canRequest = hasPerm(role, 'archive.request')

  const [rows, setRows] = useState<RequestRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [scope, setScope] = useState<'all' | 'mine'>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [nonce, setNonce] = useState(0)
  const [actingId, setActingId] = useState<string | null>(null)

  // reject dialog state
  const [rejecting, setRejecting] = useState<RequestRow | null>(null)
  const [rejectNotes, setRejectNotes] = useState('')
  const [rejectingBusy, setRejectingBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (scope === 'mine') params.set('mine', '1')
      if (statusFilter !== 'all') params.set('status', statusFilter)
      const qs = params.toString()
      const res = await api.get<{ requests: RequestRow[] }>(`/api/requests${qs ? `?${qs}` : ''}`)
      setRows(res.requests)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load footage access requests')
    } finally {
      setLoading(false)
    }
  }, [scope, statusFilter])

  useEffect(() => {
    load()
  }, [load, nonce])

  async function decide(row: RequestRow, status: 'approved' | 'under_review', approvalNotes?: string) {
    setActingId(row.id)
    try {
      await api.patch(`/api/requests/${row.id}`, { status, ...(approvalNotes !== undefined ? { approvalNotes } : {}) })
      toast({
        title: status === 'approved' ? 'Request approved' : 'Moved to under review',
        description: `${row.camera.code}: the requester has been notified.`,
      })
      setNonce((n) => n + 1)
    } catch (e) {
      toast({
        title: 'Decision failed',
        description: e instanceof Error ? e.message : 'Unknown error',
        variant: 'destructive',
      })
    } finally {
      setActingId(null)
    }
  }

  async function confirmReject() {
    if (!rejecting) return
    setRejectingBusy(true)
    try {
      await api.patch(`/api/requests/${rejecting.id}`, {
        status: 'rejected',
        approvalNotes: rejectNotes.trim() || null,
      })
      toast({
        title: 'Request rejected',
        description: `${rejecting.camera.code}: the requester has been notified.`,
      })
      setRejecting(null)
      setRejectNotes('')
      setNonce((n) => n + 1)
    } catch (e) {
      toast({
        title: 'Rejection failed',
        description: e instanceof Error ? e.message : 'Unknown error',
        variant: 'destructive',
      })
    } finally {
      setRejectingBusy(false)
    }
  }

  const summary = useMemo(() => {
    const counts = { submitted: 0, under_review: 0, approved: 0, rejected: 0 }
    for (const r of rows) {
      if (r.status === 'submitted') counts.submitted += 1
      if (r.status === 'under_review') counts.under_review += 1
      if (r.status === 'approved') counts.approved += 1
      if (r.status === 'rejected') counts.rejected += 1
    }
    return counts
  }, [rows])

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader
        title="Access Requests"
        description="Footage access request and approval workflow. Requests are stored as real database rows; approvals and rejections notify the requester and are written to the audit trail."
        actions={
          <Button type="button" variant="outline" size="sm" onClick={() => setNonce((n) => n + 1)}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={scope} onValueChange={(v) => setScope(v === 'mine' ? 'mine' : 'all')}>
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="mine">Mine</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex items-center gap-2">
          <label htmlFor="request-status-filter" className="text-xs text-muted-foreground">Status</label>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger id="request-status-filter" className="h-8 w-[170px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {REQUEST_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>{REQUEST_STATUS_LABELS[s]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {canApprove ? (
        <p className="text-xs text-muted-foreground">
          Approver scope: all requests are listed. Current view: {summary.submitted} submitted, {summary.under_review} under review, {summary.approved} approved, {summary.rejected} rejected.
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Your requests only. Approvers (archive.approve) see and decide on every request.
        </p>
      )}

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-md bg-muted" />)}
        </div>
      ) : error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="No footage access requests"
          body={
            scope === 'mine'
              ? 'You have not submitted any footage access requests yet. Use the Archive section to submit one.'
              : 'No requests match the current filters.'
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <p className="border-b bg-muted/50 px-3 py-1.5 text-[10px] text-muted-foreground sm:hidden">
            Swipe the table horizontally to reach status, decision and action columns.
          </p>
          <Table className="min-w-[880px]">
            <TableHeader>
              <TableRow>
                <TableHead>Camera</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Requester</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead>Decision</TableHead>
                {canApprove ? <TableHead className="text-right">Actions</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => {
                const pending = actingId === r.id
                const decidable = r.status !== 'approved' && r.status !== 'rejected' && r.status !== 'completed' && r.status !== 'expired'
                return (
                  <TableRow key={r.id} className={pending ? 'opacity-60' : undefined}>
                    <TableCell>
                      <div className="font-mono text-xs font-semibold">{r.camera.code}</div>
                      <div className="max-w-[160px] truncate text-[11px] text-muted-foreground">{r.camera.name}</div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {formatDateTime(r.startAt)}
                      <span className="text-muted-foreground"> to </span>
                      {formatDateTime(r.endAt)}
                    </TableCell>
                    <TableCell className="max-w-[220px]">
                      <p className="line-clamp-2 text-xs leading-snug">{r.reason}</p>
                      {r.incidentRef ? <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground">ref {r.incidentRef}</span> : null}
                      {r.exportJobId ? <span className="mt-0.5 block text-[10px] text-muted-foreground">linked export job</span> : null}
                    </TableCell>
                    <TableCell>
                      <div className="text-xs font-medium">{r.requester.name}</div>
                      <div className="max-w-[150px] truncate text-[10px] text-muted-foreground">{r.requester.email}</div>
                    </TableCell>
                    <TableCell><RequestStatusBadge status={r.status} /></TableCell>
                    <TableCell className="whitespace-nowrap text-[11px] text-muted-foreground">{formatDateTime(r.createdAt)}</TableCell>
                    <TableCell>
                      {r.approver ? (
                        <div>
                          <div className="text-xs">{r.approver.name}</div>
                          {r.approvalNotes ? <div className="max-w-[160px] truncate text-[10px] text-muted-foreground">{r.approvalNotes}</div> : null}
                        </div>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    {canApprove ? (
                      <TableCell className="text-right">
                        {decidable && !pending ? (
                          <div className="flex justify-end gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => decide(r, 'approved')}
                              disabled={!canApprove}
                            >
                              Approve
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => decide(r, 'under_review')}
                              disabled={!canApprove}
                            >
                              Review
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => {
                                setRejecting(r)
                                setRejectNotes('')
                              }}
                              disabled={!canApprove}
                            >
                              Reject
                            </Button>
                          </div>
                        ) : pending ? (
                          <Loader2 className="ml-auto h-3.5 w-3.5 animate-spin text-muted-foreground" />
                        ) : (
                          <span className="text-[11px] text-muted-foreground">decided</span>
                        )}
                      </TableCell>
                    ) : null}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {!canRequest && canApprove ? (
        <p className="text-[11px] text-muted-foreground">
          Your role can decide on requests but cannot submit new ones (no archive.request permission).
        </p>
      ) : null}

      <Dialog open={rejecting !== null} onOpenChange={(v) => (!v ? setRejecting(null) : undefined)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject footage request</DialogTitle>
            <DialogDescription>
              {rejecting ? `${rejecting.camera.code}, ${formatDateTime(rejecting.startAt)} to ${formatDateTime(rejecting.endAt)}. ` : ''}
              Optional notes are stored with the decision and included in the requester notification.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="reject-notes" className="text-xs">Approval notes (optional)</Label>
            <Textarea
              id="reject-notes"
              rows={3}
              value={rejectNotes}
              onChange={(e) => setRejectNotes(e.target.value)}
              placeholder="Why is this request rejected?"
              className="text-xs"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setRejecting(null)} disabled={rejectingBusy}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" size="sm" onClick={confirmReject} disabled={rejectingBusy}>
              {rejectingBusy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
              Reject request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <p className="sr-only">
        Request statuses: {REQUEST_STATUSES.map((s: RequestStatus) => REQUEST_STATUS_LABELS[s]).join(', ')}
      </p>
    </div>
  )
}
