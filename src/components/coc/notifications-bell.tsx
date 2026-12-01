'use client'

import { useEffect, useState } from 'react'
import { api, formatDateTime } from '@/lib/api-client'
import { Bell } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'

interface NotificationRow {
  id: string
  type: string
  title: string
  body: string
  readAt: string | null
  createdAt: string
}

export function NotificationsBell() {
  const [rows, setRows] = useState<NotificationRow[]>([])
  const [unread, setUnread] = useState(0)
  const [open, setOpen] = useState(false)

  async function load() {
    try {
      const res = await api.get<{ notifications: NotificationRow[]; unread: number }>('/api/notifications')
      setRows(res.notifications)
      setUnread(res.unread)
    } catch {
      // polling failure is non-fatal; bell hides errors silently by design
    }
  }

  useEffect(() => {
    // initial fetch deferred out of the synchronous effect body
    const first = setTimeout(load, 0)
    const t = setInterval(load, 30000)
    return () => {
      clearTimeout(first)
      clearInterval(t)
    }
  }, [])

  async function markAll() {
    try {
      await api.post('/api/notifications', { all: true })
      load()
    } catch {
      // ignore
    }
  }

  return (
    <Popover open={open} onOpenChange={(v) => { setOpen(v); if (v) load() }}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications, ${unread} unread`} title="Notifications">
          <Bell className="h-4 w-4" />
          {unread > 0 ? (
            <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-0.5 text-[9px] font-semibold text-white">
              {unread > 9 ? '9+' : unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between border-b px-4 py-2.5">
          <span className="text-sm font-medium">Notifications</span>
          {unread > 0 ? (
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={markAll}>
              Mark all read
            </Button>
          ) : null}
        </div>
        <ScrollArea className="max-h-96">
          {rows.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-muted-foreground">
              No notifications. You will be alerted here about incident assignments, request
              decisions and camera status changes.
            </div>
          ) : (
            <div className="divide-y">
              {rows.map((n) => (
                <div key={n.id} className={cn('px-4 py-3', !n.readAt && 'bg-sky-50/60')}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-semibold leading-snug">{n.title}</div>
                    {!n.readAt ? <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-500" /> : null}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{n.body}</p>
                  <div className="mt-1 text-[10px] text-muted-foreground/70">{formatDateTime(n.createdAt)}</div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  )
}
