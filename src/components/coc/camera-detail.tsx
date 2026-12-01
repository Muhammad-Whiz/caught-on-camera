'use client'

import { useCallback, useEffect, useState } from 'react'
import { api, formatDateTime } from '@/lib/api-client'
import { useSession } from 'next-auth/react'
import { hasPerm } from '@/lib/rbac'
import { useUI } from '@/lib/store'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CameraStatusBadge, IntegrationStatusBadge } from './kit'
import { CameraForm, type CameraRecord, useBuildings } from './camera-form'
import { Loader2, Pencil, KeyRound, Trash2, MapPin } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import { CAMERA_CATEGORY_LABELS, STREAM_KIND_LABELS, type CameraCategory, type StreamKind } from '@/lib/constants'

export function CameraDetailDrawer() {
  const { cameraDetailId, openCameraDetail, setSection } = useUI()
  const { data: session } = useSession()
  const role = session?.user?.role
  const [camera, setCamera] = useState<CameraRecord | null>(null)
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState(false)
  const [credUser, setCredUser] = useState('')
  const [credPass, setCredPass] = useState('')
  const [credBusy, setCredBusy] = useState(false)
  const canSensitive = hasPerm(role, 'camera.view_sensitive')
  const canManage = hasPerm(role, 'camera.manage')
  const canDelete = hasPerm(role, 'camera.delete')

  const load = useCallback(async () => {
    if (!cameraDetailId) return
    setLoading(true)
    try {
      setCamera(await api.get<CameraRecord>(`/api/cameras/${cameraDetailId}`))
    } catch (e) {
      toast({ title: 'Could not load camera', description: e instanceof Error ? e.message : String(e), variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }, [cameraDetailId])

  useEffect(() => {
    if (cameraDetailId) load()
    else setCamera(null)
  }, [cameraDetailId, load])

  async function saveCredentials(e: React.FormEvent) {
    e.preventDefault()
    if (!camera) return
    setCredBusy(true)
    try {
      await api.put(`/api/cameras/${camera.id}/credentials`, { username: credUser, password: credPass })
      setCredPass('')
      await load()
      toast({ title: 'Credentials sealed', description: 'Stored encrypted. They can never be read back through the API.' })
    } catch (err) {
      toast({ title: 'Could not store credentials', description: err instanceof Error ? err.message : String(err), variant: 'destructive' })
    } finally {
      setCredBusy(false)
    }
  }

  async function removeCredentials() {
    if (!camera) return
    setCredBusy(true)
    try {
      await api.delete(`/api/cameras/${camera.id}/credentials`)
      await load()
      toast({ title: 'Credentials removed' })
    } catch (err) {
      toast({ title: 'Could not remove credentials', description: err instanceof Error ? err.message : String(err), variant: 'destructive' })
    } finally {
      setCredBusy(false)
    }
  }

  async function deleteCamera() {
    if (!camera) return
    if (!confirm(`Delete camera ${camera.code} permanently? Incidents and maintenance records keep their references but lose the link.`)) return
    try {
      await api.delete(`/api/cameras/${camera.id}`)
      openCameraDetail(null)
      toast({ title: 'Camera deleted', description: `${camera.code} removed from the inventory.` })
    } catch (err) {
      toast({ title: 'Could not delete', description: err instanceof Error ? err.message : String(err), variant: 'destructive' })
    }
  }

  const buildings = useBuildings()
  const building = buildings.find((b) => b.id === camera?.buildingId)

  return (
    <>
      <Sheet open={Boolean(cameraDetailId)} onOpenChange={(v) => { if (!v) openCameraDetail(null) }}>
        <SheetContent className="w-full overflow-y-auto scroll-thin sm:max-w-lg" side="right">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <span className="font-mono text-sm text-muted-foreground">{camera?.code}</span>
              {camera?.name}
            </SheetTitle>
          </SheetHeader>
          {loading && !camera ? (
            <div className="flex items-center justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
          ) : camera ? (
            <div className="space-y-5 pb-8">
              <div className="flex flex-wrap items-center gap-2">
                <CameraStatusBadge status={camera.status} />
                <IntegrationStatusBadge status={camera.integrationStatus} />
                <span className="rounded-full border bg-slate-50 px-2 py-0.5 text-xs text-slate-600">{CAMERA_CATEGORY_LABELS[camera.category as CameraCategory] ?? camera.category}</span>
              </div>

              {camera.status === 'awaiting_integration' ? (
                <div className="rounded-lg border bg-muted/40 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                  This camera is registered but not yet connected. The video tile in Live View and
                  Archive will show the honest pending state until the college hardware is linked
                  through the secure integration gateway. No feed is faked.
                </div>
              ) : null}

              <Tabs defaultValue="details">
                <TabsList className="w-full">
                  <TabsTrigger value="details" className="flex-1">Details</TabsTrigger>
                  <TabsTrigger value="network" className="flex-1">Network</TabsTrigger>
                  <TabsTrigger value="credentials" className="flex-1">Credentials</TabsTrigger>
                </TabsList>

                <TabsContent value="details" className="space-y-3 pt-2">
                  <Detail label="Location">
                    {[camera.locationNote, camera.room, building?.name].filter(Boolean).join(' | ') || 'Not assigned'}
                  </Detail>
                  <Detail label="Floor">{camera.floorId ? (building?.floors.find((f) => f.id === camera.floorId)?.name ?? '-') : 'Whole building / exterior'}</Detail>
                  <Detail label="Purpose">{camera.purpose ?? '-'}</Detail>
                  <Detail label="Manufacturer / model">{[camera.manufacturer, camera.model].filter(Boolean).join(' ') || '-'}</Detail>
                  <Detail label="Serial">{camera.redacted ? 'Hidden for your role' : camera.serialNumber ?? '-'}</Detail>
                  <Detail label="Installed">{formatDateTime(camera.installedAt)}{camera.technician ? ` by ${camera.technician}` : ''}</Detail>
                  <Detail label="Map position">
                    {camera.mapX != null && camera.mapY != null ? `${camera.mapX.toFixed(1)}, ${camera.mapY.toFixed(1)} m` : 'Not placed on map'}
                  </Detail>
                  <Detail label="Viewing direction">
                    {camera.heading != null ? `${Math.round(camera.heading)} deg${camera.fovDeg ? `, ${Math.round(camera.fovDeg)} deg FOV` : ''}` : '-'}
                  </Detail>
                  <Detail label="Stream kind">{STREAM_KIND_LABELS[camera.streamKind as StreamKind] ?? camera.streamKind}</Detail>
                  {camera.notes ? <Detail label="Notes">{camera.notes}</Detail> : null}
                  {camera.description ? <Detail label="Description">{camera.description}</Detail> : null}
                </TabsContent>

                <TabsContent value="network" className="space-y-3 pt-2">
                  <Detail label="IP address">{camera.redacted ? 'Hidden (requires sensitive view permission)' : camera.ip ?? 'Not set'}</Detail>
                  <Detail label="Port">{camera.redacted ? 'Hidden' : camera.port ?? 'Not set'}</Detail>
                  <Detail label="Protocol">{camera.protocol ?? 'Not set'}</Detail>
                  <Detail label="Stream path">{camera.redacted ? 'Hidden' : camera.streamPath ?? 'Not set'}</Detail>
                  <Detail label="Last seen">{formatDateTime(camera.lastSeenAt)}</Detail>
                  <Detail label="Integration">{camera.integrationError ?? 'No connection attempts recorded'}</Detail>
                </TabsContent>

                <TabsContent value="credentials" className="space-y-4 pt-2">
                  <div className="rounded-lg border bg-muted/40 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                    Secrets are sealed with AES-256-GCM at rest. The API can verify a stored secret
                    unseals correctly but can never return it. The future integration gateway is
                    the only intended consumer.
                  </div>
                  {camera.hasCredentials ? (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-sm"><KeyRound className="h-4 w-4 text-emerald-600" /> Credentials stored</div>
                      {canManage ? (
                        <>
                          <form onSubmit={saveCredentials} className="space-y-3 rounded-lg border p-3">
                            <div className="text-xs font-medium">Replace stored credentials</div>
                            <div className="space-y-1.5"><Label htmlFor="cd-cu">Username</Label><Input id="cd-cu" required value={credUser} onChange={(e) => setCredUser(e.target.value)} /></div>
                            <div className="space-y-1.5"><Label htmlFor="cd-cp">Password</Label><Input id="cd-cp" type="password" required value={credPass} onChange={(e) => setCredPass(e.target.value)} /></div>
                            <Button type="submit" size="sm" disabled={credBusy}>{credBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Re-seal</Button>
                          </form>
                          <Button type="button" variant="outline" size="sm" className="text-red-700" onClick={removeCredentials} disabled={credBusy}>
                            <Trash2 className="h-3.5 w-3.5" /> Remove stored credentials
                          </Button>
                        </>
                      ) : null}
                    </div>
                  ) : canManage ? (
                    <form onSubmit={saveCredentials} className="space-y-3 rounded-lg border p-3">
                      <div className="text-xs font-medium">Store device credentials</div>
                      <div className="space-y-1.5"><Label htmlFor="cd-cu">Username</Label><Input id="cd-cu" required value={credUser} onChange={(e) => setCredUser(e.target.value)} /></div>
                      <div className="space-y-1.5"><Label htmlFor="cd-cp">Password</Label><Input id="cd-cp" type="password" required value={credPass} onChange={(e) => setCredPass(e.target.value)} /></div>
                      <Button type="submit" size="sm" disabled={credBusy}>{credBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />} Seal credentials</Button>
                    </form>
                  ) : (
                    <div className="text-xs text-muted-foreground">No credentials stored.</div>
                  )}
                </TabsContent>
              </Tabs>

              <Separator />
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setSection('live')}><MapPin className="h-3.5 w-3.5" /> Open live grid</Button>
                {canManage ? <Button size="sm" variant="outline" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" /> Edit</Button> : null}
                {canDelete ? <Button size="sm" variant="outline" className="text-red-700" onClick={deleteCamera}><Trash2 className="h-3.5 w-3.5" /> Delete</Button> : null}
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      <CameraForm
        open={editing}
        onClose={() => setEditing(false)}
        onSaved={() => { setEditing(false); load() }}
        existing={camera}
      />
    </>
  )
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <span className="shrink-0 text-xs text-muted-foreground">{label}</span>
      <span className="text-right text-[13px] leading-snug">{children}</span>
    </div>
  )
}
