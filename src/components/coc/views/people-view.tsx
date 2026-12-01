'use client'

import { useCallback, useEffect, useState } from 'react'
import { api, formatDateTime } from '@/lib/api-client'
import { useSession } from 'next-auth/react'
import { hasPerm, ROLES, ROLE_LABELS, permsFor, type Role } from '@/lib/rbac'
import { PageHeader, EmptyState } from '../kit'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Loader2, UserPlus, Ban, CheckCircle2, KeyRound } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

interface UserRow {
  id: string
  email: string
  name: string
  role: Role
  status: string
  phone: string | null
  createdAt: string
  lastLoginAt: string | null
  perms: string[]
}

export function PeopleView() {
  const { data: session } = useSession()
  const myRole = (session?.user?.role ?? 'auditor') as Role
  const canManage = hasPerm(myRole, 'user.manage')
  const [users, setUsers] = useState<UserRow[] | null>(null)
  const [inviteOpen, setInviteOpen] = useState(false)

  const load = useCallback(() => {
    api.get<UserRow[]>('/api/users').then(setUsers).catch((e) => {
      setUsers([])
      toast({ title: 'Could not load users', description: e instanceof Error ? e.message : String(e), variant: 'destructive' })
    })
  }, [])

  useEffect(() => { load() }, [load])

  async function setUser(id: string, patch: Record<string, unknown>) {
    try {
      await api.patch(`/api/users?id=${id}`, patch)
      load()
    } catch (e) {
      toast({ title: 'Update failed', description: e instanceof Error ? e.message : String(e), variant: 'destructive' })
    }
  }

  if (!hasPerm(myRole, 'user.view')) {
    return (
      <div className="p-6"><PageHeader title="People" />
        <EmptyState title="Not permitted" body="Your role cannot view user management." /></div>
    )
  }

  return (
    <div className="space-y-4 p-6">
      <PageHeader
        title="People and roles"
        description="Six controlled roles with explicit permission sets. Least privilege by default: officers see assigned work, auditors see logs, only super administrators manage accounts."
        actions={canManage ? <Button size="sm" onClick={() => setInviteOpen(true)}><UserPlus className="h-4 w-4" /> Create user</Button> : null}
      />

      {users === null ? (
        <div className="flex items-center justify-center py-24"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <div className="max-h-[64vh] overflow-y-auto scroll-thin">
            <Table>
              <TableHeader className="sticky top-0 bg-card">
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last sign-in</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell>
                      <div className="text-sm font-medium">{u.name}{u.id === session?.user?.id ? ' (you)' : ''}</div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                    </TableCell>
                    <TableCell>
                      {canManage && !(u.role === 'super_admin' && myRole !== 'super_admin') && u.id !== session?.user?.id ? (
                        <Select value={u.role} onValueChange={(v) => setUser(u.id, { role: v })}>
                          <SelectTrigger className="h-8 w-44 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {ROLES.map((r) => {
                              const blocked = r === 'super_admin' && myRole !== 'super_admin'
                              return <SelectItem key={r} value={r} disabled={blocked}>{ROLE_LABELS[r]}{blocked ? ' (super admin only)' : ''}</SelectItem>
                            })}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Badge variant="outline" className="text-xs">{ROLE_LABELS[u.role]}</Badge>
                      )}
                      <div className="mt-1 text-[10px] text-muted-foreground">{u.perms.length} permissions</div>
                    </TableCell>
                    <TableCell>
                      <span className={cn('inline-flex items-center gap-1 text-xs', u.status === 'active' ? 'text-emerald-700' : 'text-red-700')}>
                        {u.status === 'active' ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
                        {u.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{formatDateTime(u.lastLoginAt)}</TableCell>
                    <TableCell className="text-right">
                      {canManage && u.id !== session?.user?.id ? (
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="outline" className="h-7 text-xs"
                            onClick={() => { const pw = prompt(`New password for ${u.email} (min 10 chars)`); if (pw && pw.length >= 10) setUser(u.id, { password: pw }) }}>
                            <KeyRound className="h-3 w-3" /> Reset
                          </Button>
                          <Button size="sm" variant="outline" className={cn('h-7 text-xs', u.status === 'active' ? 'text-red-700' : 'text-emerald-700')}
                            onClick={() => setUser(u.id, { status: u.status === 'active' ? 'suspended' : 'active' })}>
                            {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                          </Button>
                        </div>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      <InviteDialog open={inviteOpen} onClose={() => setInviteOpen(false)} onDone={load} myRole={myRole} />
    </div>
  )
}

function InviteDialog({ open, onClose, onDone, myRole }: { open: boolean; onClose: () => void; onDone: () => void; myRole: Role }) {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<string>('security_officer')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api.post('/api/users', { email, name, password, role })
      toast({ title: 'User created', description: `${name} can sign in immediately and must change the password on first use policy notice.` })
      onDone()
      onClose()
      setEmail(''); setName(''); setPassword('')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const perms = permsFor(role as Role)

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Create user account</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5"><Label htmlFor="iu-name">Full name</Label><Input id="iu-name" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="iu-email">Email</Label><Input id="iu-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="space-y-1.5">
            <Label htmlFor="iu-pw">Initial password (min 10 chars)</Label>
            <Input id="iu-pw" type="password" required minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} />
            <p className="text-[11px] text-muted-foreground">Share it through a secure channel. The account is flagged for a password change.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="iu-role">Role</Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger id="iu-role"><SelectValue /></SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => {
                  const blocked = r === 'super_admin' && myRole !== 'super_admin'
                  return <SelectItem key={r} value={r} disabled={blocked}>{ROLE_LABELS[r]}{blocked ? ' (super admin only)' : ''}</SelectItem>
                })}
              </SelectContent>
            </Select>
            <p className="text-[11px] leading-relaxed text-muted-foreground">This role grants: {perms.join(', ')}.</p>
          </div>
          {error ? <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{error}</div> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Create account</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
