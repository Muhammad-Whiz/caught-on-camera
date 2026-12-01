'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useThree, useFrame, type ThreeEvent } from '@react-three/fiber'
import { OrbitControls, Html, ContactShadows } from '@react-three/drei'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { api } from '@/lib/api-client'
import { useSession } from 'next-auth/react'
import { hasPerm } from '@/lib/rbac'
import { useUI } from '@/lib/store'
import { PageHeader, CameraStatusBadge, IntegrationNotice } from '../kit'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { CameraForm, type CameraRecord } from '../camera-form'
import { Loader2, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

interface BuildingRow {
  id: string
  name: string
  code: string
  description?: string | null
  footprint: string
  heightM: number
  color: string
  floors: { id: string; level: number; name: string }[]
  _count?: { cameras: number }
}

const STATUS_COLOR: Record<string, string> = {
  connected: '#059669',
  offline: '#dc2626',
  maintenance: '#d97706',
  archived: '#a1a1aa',
  awaiting_integration: '#64748b',
}

function headingToTheta(headingDeg: number): number {
  // plan coords: x east, y north; heading 0 = north (+y). R3F plane is xy,
  // but we render ground on xz: north = -z. thetaStart measured from +x axis CCW.
  // heading h (deg) -> angle from -z toward +x = 90 - h.
  return THREE.MathUtils.degToRad(90 - headingDeg)
}

function footprintToShape(footprint: [number, number][]): THREE.Shape {
  const shape = new THREE.Shape()
  footprint.forEach(([x, y], i) => {
    if (i === 0) shape.moveTo(x, -y)
    else shape.lineTo(x, -y)
  })
  shape.closePath()
  return shape
}

function CameraMarker({
  camera,
  selected,
  showCone,
  onSelect,
  onDragEnd,
  draggable,
}: {
  camera: CameraRecord
  selected: boolean
  showCone: boolean
  onSelect: () => void
  onDragEnd?: (x: number, y: number) => void
  draggable?: boolean
}) {
  const group = useRef<THREE.Group>(null)
  const [dragging, setDragging] = useState(false)
  const { raycaster } = useThree()
  const groundPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), [])

  const x = camera.mapX ?? 0
  const y = camera.mapY ?? 0
  const z = -y
  const color = STATUS_COLOR[camera.status] ?? STATUS_COLOR.awaiting_integration

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (draggable) {
      setDragging(true)
      ;(e.target as Element)?.setPointerCapture?.(e.pointerId)
    } else {
      onSelect()
    }
  }

  const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (!dragging) return
    e.stopPropagation()
    const pt = new THREE.Vector3()
    if (e.ray.intersectPlane(groundPlane, pt) && group.current) {
      group.current.position.set(pt.x, 0, pt.z)
    }
  }

  const onPointerUp = (e: ThreeEvent<PointerEvent>) => {
    if (!dragging) return
    e.stopPropagation()
    setDragging(false)
    if (group.current && onDragEnd) {
      onDragEnd(Number(group.current.position.x.toFixed(2)), Number((-group.current.position.z).toFixed(2)))
    }
  }

  const cone = useMemo(() => {
    if (!showCone || camera.heading == null) return null
    const fov = camera.fovDeg ?? 70
    const thetaStart = headingToTheta(camera.heading) - THREE.MathUtils.degToRad(fov / 2)
    const geo = new THREE.CircleGeometry(12, 24, thetaStart, THREE.MathUtils.degToRad(fov))
    return geo
  }, [showCone, camera.heading, camera.fovDeg])

  return (
    <group ref={group} position={[x, 0, z]}>
      {/* pole */}
      <mesh position={[0, 1.6, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.1, 3.2, 8]} />
        <meshStandardMaterial color="#3f4a56" />
      </mesh>
      {/* head */}
      <mesh
        position={[0, 3.3, 0]}
        castShadow
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerOver={() => { document.body.style.cursor = draggable ? 'grab' : 'pointer' }}
        onPointerOut={() => { document.body.style.cursor = 'auto' }}
      >
        <boxGeometry args={[0.5, 0.28, 0.7]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={selected ? 0.7 : 0.25} />
      </mesh>
      {selected ? (
        <Html center position={[0, 4.2, 0]} zIndexRange={[20, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-[10px] font-medium shadow-md">
            {camera.code} | {camera.name}
          </div>
        </Html>
      ) : null}
      {cone ? (
        <mesh geometry={cone} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
          <meshBasicMaterial color={color} transparent opacity={0.16} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ) : null}
    </group>
  )
}

function BuildingMesh({
  building,
  selected,
  onSelect,
  showLabel,
}: {
  building: BuildingRow
  selected: boolean
  onSelect: () => void
  showLabel: boolean
}) {
  const footprint = useMemo(() => JSON.parse(building.footprint) as [number, number][], [building.footprint])
  const geometry = useMemo(() => {
    const shape = footprintToShape(footprint)
    return new THREE.ExtrudeGeometry(shape, { depth: building.heightM, bevelEnabled: false })
  }, [footprint, building.heightM])

  const labelPos = useMemo(() => {
    const cx = footprint.reduce((s, p) => s + p[0], 0) / footprint.length
    const cy = footprint.reduce((s, p) => s + p[1], 0) / footprint.length
    return new THREE.Vector3(cx, building.heightM + 1.5, -cy)
  }, [footprint, building.heightM])

  return (
    <group>
      <mesh
        geometry={geometry}
        castShadow
        receiveShadow
        onPointerDown={(e) => { e.stopPropagation(); onSelect() }}
        onPointerOver={() => { document.body.style.cursor = 'pointer' }}
        onPointerOut={() => { document.body.style.cursor = 'auto' }}
      >
        <meshStandardMaterial color={building.color} transparent opacity={selected ? 0.95 : 0.88} />
      </mesh>
      {/* roof outline */}
      <lineSegments>
        <edgesGeometry args={[geometry]} />
        <lineBasicMaterial color={selected ? '#0f172a' : '#334155'} transparent opacity={selected ? 0.9 : 0.35} />
      </lineSegments>
      {showLabel ? (
        <Html position={labelPos} center distanceFactor={90} zIndexRange={[10, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded border bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-700 shadow-sm">
            {building.name}
          </div>
        </Html>
      ) : null}
    </group>
  )
}

function Ground({ onPick, pickMode }: { onPick?: (x: number, y: number) => void; pickMode: boolean }) {
  const ref = useRef<THREE.Mesh>(null)
  return (
    <mesh
      ref={ref}
      rotation={[-Math.PI / 2, 0, 0]}
      receiveShadow
      onPointerDown={(e) => {
        if (!pickMode || !onPick) return
        e.stopPropagation()
        onPick(Number(e.point.x.toFixed(2)), Number((-e.point.z).toFixed(2)))
      }}
    >
      <planeGeometry args={[560, 440]} />
      <meshStandardMaterial color={pickMode ? '#dfe5df' : '#e8eae3'} />
    </mesh>
  )
}

function PathWays() {
  const paths = useMemo(
    () => [
      [[-6, 88], [-6, 60], [-20, 60]] as [number, number][],
      [[-6, 60], [40, 60], [64, 60]] as [number, number][],
      [[-92, 56], [-92, 60], [-20, 60]] as [number, number][],
      [[-6, 16], [-6, -9], [2, -9]] as [number, number][],
      [[-6, -9], [-84, -9], [-84, -54]] as [number, number][],
      [[2, -9], [74, -9], [74, -27]] as [number, number][],
      [[28, -9], [28, -59]] as [number, number][],
      [[86, -9], [86, -58]] as [number, number][],
      [[-98, 24], [-98, -30]] as [number, number][],
    ],
    []
  )
  return (
    <group>
      {paths.map((pts, i) => {
        const segs: React.ReactNode[] = []
        for (let j = 0; j < pts.length - 1; j++) {
          const [x1, y1] = pts[j]
          const [x2, y2] = pts[j + 1]
          const mx = (x1 + x2) / 2
          const mz = -(y1 + y2) / 2
          const len = Math.hypot(x2 - x1, y2 - y1)
          const horizontal = Math.abs(x2 - x1) > Math.abs(y2 - y1)
          segs.push(
            <mesh key={`${i}-${j}`} position={[mx, 0.02, mz]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={horizontal ? [len + 3, 3] : [3, len + 3]} />
              <meshStandardMaterial color="#d4d7cd" />
            </mesh>
          )
        }
        return <group key={i}>{segs}</group>
      })}
    </group>
  )
}

function CameraRig({ view, target }: { view: '3d' | 'top'; target: THREE.Vector3 | null }) {
  const controls = useRef<OrbitControlsImpl>(null)
  const { camera } = useThree()
  const anim = useRef<{ pos: THREE.Vector3; tgt: THREE.Vector3 } | null>(null)

  useEffect(() => {
    if (view === 'top') {
      anim.current = { pos: new THREE.Vector3(0, 320, 0.01), tgt: new THREE.Vector3(0, 0, 0) }
    }
  }, [view])

  useFrame(() => {
    if (anim.current && controls.current) {
      camera.position.lerp(anim.current.pos, 0.08)
      controls.current.target.lerp(anim.current.tgt, 0.08)
      controls.current.update()
      if (camera.position.distanceTo(anim.current.pos) < 1) anim.current = null
    } else if (target && controls.current) {
      controls.current.target.lerp(target, 0.1)
      controls.current.update()
    }
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      maxPolarAngle={view === 'top' ? 0.001 : Math.PI / 2.15}
      minDistance={20}
      maxDistance={420}
      target={[0, 0, 0]}
      onStart={() => { anim.current = null }}
    />
  )
}

export function MapView() {
  const { data: session } = useSession()
  const role = session?.user?.role
  const canEdit = hasPerm(role, 'map.edit')
  const { openCameraDetail } = useUI()

  const [buildings, setBuildings] = useState<BuildingRow[] | null>(null)
  const [cameras, setCameras] = useState<CameraRecord[]>([])
  const [selectedBuilding, setSelectedBuilding] = useState<string | null>(null)
  const [selectedCamera, setSelectedCamera] = useState<string | null>(null)
  const [view, setView] = useState<'3d' | 'top'>('3d')
  const [showLabels, setShowLabels] = useState(true)
  const [showCones, setShowCones] = useState(true)
  const [editMode, setEditMode] = useState(false)
  const [statusFilter, setStatusFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [flyTarget, setFlyTarget] = useState<THREE.Vector3 | null>(null)
  const [addBuildingOpen, setAddBuildingOpen] = useState(false)
  const [placingCameraId, setPlacingCameraId] = useState('')
  const [busy, setBusy] = useState(false)
  const [headingDraft, setHeadingDraft] = useState(0)
  const [fovDraft, setFovDraft] = useState(70)
  const [formOpen, setFormOpen] = useState(false)

  const load = useCallback(async () => {
    const [b, c] = await Promise.all([api.get<BuildingRow[]>('/api/buildings'), api.get<CameraRecord[]>('/api/cameras')])
    setBuildings(b)
    setCameras(c)
  }, [])

  useEffect(() => { load().catch((e) => toast({ title: 'Map data failed to load', description: e instanceof Error ? e.message : String(e), variant: 'destructive' })) }, [load])

  const selectedCam = cameras.find((c) => c.id === selectedCamera) ?? null

  useEffect(() => {
    if (selectedCam?.heading != null) setHeadingDraft(selectedCam.heading)
    if (selectedCam?.fovDeg != null) setFovDraft(selectedCam.fovDeg)
  }, [selectedCam])

  const visibleCameras = useMemo(
    () =>
      cameras.filter(
        (c) =>
          (statusFilter === 'all' || c.status === statusFilter) &&
          (categoryFilter === 'all' || c.category === categoryFilter) &&
          c.mapX != null && c.mapY != null
      ),
    [cameras, statusFilter, categoryFilter]
  )
  const unplacedCameras = useMemo(() => cameras.filter((c) => c.mapX == null || c.mapY == null), [cameras])

  function flyToSearch(q: string) {
    setQuery(q)
    if (!q.trim()) return
    const needle = q.toLowerCase()
    const cam = cameras.find((c) => c.code.toLowerCase().includes(needle) || c.name.toLowerCase().includes(needle))
    const bld = buildings?.find((b) => b.name.toLowerCase().includes(needle) || b.code.toLowerCase().includes(needle))
    if (cam && cam.mapX != null && cam.mapY != null) {
      setSelectedCamera(cam.id)
      setFlyTarget(new THREE.Vector3(cam.mapX, 0, -cam.mapY))
    } else if (bld) {
      setSelectedBuilding(bld.id)
      const fp = JSON.parse(bld.footprint) as [number, number][]
      const cx = fp.reduce((s, p) => s + p[0], 0) / fp.length
      const cy = fp.reduce((s, p) => s + p[1], 0) / fp.length
      setFlyTarget(new THREE.Vector3(cx, 0, -cy))
    }
  }

  async function patchCamera(id: string, data: Record<string, unknown>, message: string) {
    setBusy(true)
    try {
      await api.patch(`/api/cameras/${id}`, data)
      await load()
      toast({ title: message })
    } catch (e) {
      toast({ title: 'Update failed', description: e instanceof Error ? e.message : String(e), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  const [rectFirst, setRectFirst] = useState<[number, number] | null>(null)

  async function groundClick(x: number, y: number) {
    if (editMode && placingCameraId) {
      await patchCamera(placingCameraId, { mapX: x, mapY: y }, 'Camera placed on the map')
      setPlacingCameraId('')
      return
    }
    if (editMode && addBuildingOpen) {
      if (!rectFirst) {
        setRectFirst([x, y])
        toast({ title: 'First corner set', description: `(${x}, ${y}). Click the opposite corner.` })
      } else {
        const [x1, y1] = rectFirst
        const [x2, y2] = [x, y]
        setRectFirst(null)
        setAddBuildingOpen(false)
        try {
          const footprint: [number, number][] = [
            [Math.min(x1, x2), Math.min(y1, y2)],
            [Math.max(x1, x2), Math.min(y1, y2)],
            [Math.max(x1, x2), Math.max(y1, y2)],
            [Math.min(x1, x2), Math.max(y1, y2)],
          ]
          if (Math.abs(x2 - x1) < 6 || Math.abs(y2 - y1) < 6) {
            toast({ title: 'Footprint too small', description: 'Draw at least a 6 m by 6 m rectangle.', variant: 'destructive' })
            return
          }
          await api.post('/api/buildings', {
            name: 'New Building',
            code: `NEW-${Date.now().toString().slice(-4)}`,
            description: 'Drawn on the campus map. Rename it from the building editor.',
            footprint,
            heightM: 10,
            color: '#94a3b8',
          })
          await load()
          toast({ title: 'Building added', description: 'Edit its name and code from the camera form or API.' })
        } catch (e) {
          toast({ title: 'Could not add building', description: e instanceof Error ? e.message : String(e), variant: 'destructive' })
        }
      }
    }
  }

  const selBuilding = buildings?.find((b) => b.id === selectedBuilding) ?? null
  const buildingCameras = selectedBuilding ? cameras.filter((c) => c.buildingId === selectedBuilding) : []

  return (
    <div className="flex h-full flex-col p-4 md:p-6">
      <PageHeader
        title="Campus Map"
        description="The campus in three dimensions: buildings, floors, camera positions and coverage. Fully editable - the sample layout gets replaced with the surveyed campus plan."
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Input value={query} onChange={(e) => flyToSearch(e.target.value)} placeholder="Search building or camera" className="w-56" />
        <div className="flex items-center gap-1 rounded-md border p-0.5">
          {['all', 'connected', 'awaiting_integration', 'offline', 'maintenance'].map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={cn(
                'rounded px-2 py-1 text-[11px] font-medium capitalize transition-colors',
                statusFilter === s ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'
              )}
            >
              {s === 'all' ? 'All' : s === 'awaiting_integration' ? 'Awaiting' : s}
            </button>
          ))}
        </div>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            <SelectItem value="entrance">Entrance</SelectItem>
            <SelectItem value="exit">Exit</SelectItem>
            <SelectItem value="corridor">Corridor</SelectItem>
            <SelectItem value="parking">Parking</SelectItem>
            <SelectItem value="exterior">Exterior</SelectItem>
            <SelectItem value="other">Other</SelectItem>
          </SelectContent>
        </Select>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Switch checked={showLabels} onCheckedChange={setShowLabels} /> Labels
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Switch checked={showCones} onCheckedChange={setShowCones} /> Coverage
        </label>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-md border p-0.5">
            <Button variant={view === '3d' ? 'secondary' : 'ghost'} size="sm" className="h-7 text-xs" onClick={() => setView('3d')}>3D</Button>
            <Button variant={view === 'top' ? 'secondary' : 'ghost'} size="sm" className="h-7 text-xs" onClick={() => setView('top')}>Top down</Button>
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => { setFlyTarget(null); setView('3d'); setSelectedCamera(null); setSelectedBuilding(null) }}>
              <RotateCcw className="h-3 w-3" /> Reset
            </Button>
          </div>
          {canEdit ? (
            <Button variant={editMode ? 'default' : 'outline'} size="sm" className="h-7 text-xs" onClick={() => { setEditMode(!editMode); setRectFirst(null); setPlacingCameraId('') }}>
              <Pencil className="h-3 w-3" /> {editMode ? 'Editing' : 'Edit map'}
            </Button>
          ) : null}
        </div>
      </div>

      {editMode ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs">
          <span className="font-semibold text-amber-900">Edit mode:</span>
          <Select value={placingCameraId || 'none'} onValueChange={(v) => setPlacingCameraId(v === 'none' ? '' : v)}>
            <SelectTrigger className="h-7 w-64 text-xs"><SelectValue placeholder="Place an unplaced camera" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Place an unplaced camera</SelectItem>
              {unplacedCameras.map((c) => <SelectItem key={c.id} value={c.id}>{c.code} | {c.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setAddBuildingOpen(true); setRectFirst(null) }}>
            <Plus className="h-3 w-3" /> Draw new building
          </Button>
          {selectedCamera ? (
            <>
              <span className="text-amber-900">Selected {selectedCam?.code}:</span>
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground">Heading</span>
                <Slider value={[headingDraft]} min={0} max={359} className="w-28"
                  onValueChange={(v) => setHeadingDraft(v[0])}
                  onValueCommit={(v) => patchCamera(selectedCamera, { heading: v[0] }, 'Viewing direction updated')} />
                <span className="w-10 tabular-nums">{headingDraft} deg</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground">FOV</span>
                <Slider value={[fovDraft]} min={20} max={170} className="w-24"
                  onValueChange={(v) => setFovDraft(v[0])}
                  onValueCommit={(v) => patchCamera(selectedCamera, { fovDeg: v[0] }, 'Field of view updated')} />
                <span className="w-12 tabular-nums">{fovDraft} deg</span>
              </div>
              <Button size="sm" variant="outline" className="h-7 text-xs text-red-700"
                onClick={() => patchCamera(selectedCamera, { mapX: null, mapY: null }, 'Camera removed from the map')}>
                <Trash2 className="h-3 w-3" /> Unplace
              </Button>
            </>
          ) : (
            <span className="text-muted-foreground">Drag camera heads to move them. Click one for direction controls.</span>
          )}
        </div>
      ) : null}

      <div className="relative mt-3 min-h-0 flex-1 overflow-hidden rounded-lg border bg-[#eef0e9]">
        {buildings === null ? (
          <div className="flex h-full items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : (
          <>
            <Canvas
              shadows
              dpr={[1, 1.5]}
              camera={{ position: [90, 130, 150], fov: 42, near: 0.5, far: 2000 }}
              onPointerMissed={() => { setSelectedCamera(null); setSelectedBuilding(null) }}
            >
              <ambientLight intensity={0.75} />
              <directionalLight position={[120, 180, 80]} intensity={1.1} castShadow shadow-mapSize={[1024, 1024]} />
              <Ground pickMode={editMode && (Boolean(placingCameraId) || addBuildingOpen)} onPick={groundClick} />
              <PathWays />
              {buildings.map((b) => (
                <BuildingMesh
                  key={b.id}
                  building={b}
                  selected={b.id === selectedBuilding}
                  showLabel={showLabels}
                  onSelect={() => setSelectedBuilding(b.id)}
                />
              ))}
              {visibleCameras.map((c) => (
                <CameraMarker
                  key={c.id}
                  camera={c}
                  selected={c.id === selectedCamera}
                  showCone={showCones}
                  onSelect={() => setSelectedCamera(c.id)}
                  draggable={editMode}
                  onDragEnd={(x, y) => patchCamera(c.id, { mapX: x, mapY: y }, `${c.code} moved to ${x}, ${y}`)}
                />
              ))}
              <ContactShadows position={[0, 0.01, 0]} opacity={0.25} scale={600} blur={2.5} far={40} resolution={512} />
              <CameraRig view={view} target={flyTarget} />
            </Canvas>

            {/* legend */}
            <div className="absolute bottom-3 left-3 rounded-lg border bg-white/95 px-3 py-2 text-[10px] shadow-sm">
              <div className="mb-1 font-semibold text-slate-700">Legend</div>
              {[
                ['#64748b', 'Awaiting integration'],
                ['#059669', 'Connected'],
                ['#dc2626', 'Offline'],
                ['#d97706', 'Maintenance'],
              ].map(([c, l]) => (
                <div key={c} className="flex items-center gap-1.5 text-slate-600">
                  <span className="h-2 w-2 rounded-sm" style={{ background: c }} />
                  {l}
                </div>
              ))}
              <div className="mt-1 text-slate-500">Shaded sector = viewing direction and FOV</div>
            </div>

            {/* building panel */}
            {selBuilding ? (
              <div className="absolute right-3 top-3 max-h-[70%] w-72 overflow-hidden rounded-lg border bg-white/97 shadow-lg">
                <div className="border-b px-3 py-2">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-semibold">{selBuilding.name}</div>
                    <Button variant="ghost" size="sm" className="h-6 px-2 text-[10px]" onClick={() => setSelectedBuilding(null)}>Close</Button>
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground">
                    {selBuilding.code} | {selBuilding.floors.length} floor(s) | {buildingCameras.length} camera(s)
                  </div>
                </div>
                <div className="max-h-56 overflow-y-auto scroll-thin">
                  {buildingCameras.length === 0 ? (
                    <div className="px-3 py-6 text-center text-[11px] text-muted-foreground">No cameras registered in this building.</div>
                  ) : (
                    buildingCameras.map((c) => (
                      <button key={c.id} onClick={() => openCameraDetail(c.id)}
                        className="flex w-full items-center justify-between gap-2 border-b px-3 py-2 text-left text-[11px] last:border-0 hover:bg-accent">
                        <span className="min-w-0 truncate"><span className="font-mono text-muted-foreground">{c.code}</span> {c.name}</span>
                        <CameraStatusBadge status={c.status} />
                      </button>
                    ))
                  )}
                </div>
              </div>
            ) : null}

            {/* placement hint */}
            {editMode && (placingCameraId || addBuildingOpen) ? (
              <div className="absolute left-1/2 top-3 -translate-x-1/2 rounded-full border bg-amber-50/95 px-4 py-1.5 text-xs font-medium text-amber-900 shadow">
                {placingCameraId ? 'Click the ground to place the selected camera' : addBuildingOpen ? (rectFirst ? 'Click the opposite corner' : 'Click the first corner of the building rectangle') : ''}
              </div>
            ) : null}
          </>
        )}
      </div>

      {unplacedCameras.length > 0 ? (
        <IntegrationNotice>
          {unplacedCameras.length} camera(s) are registered but have no map position yet. Enter edit mode
          to place them: drag markers or use the placement selector above the map.
        </IntegrationNotice>
      ) : null}

      <CameraForm open={formOpen} onClose={() => setFormOpen(false)} onSaved={load} existing={selectedCam} />
    </div>
  )
}
