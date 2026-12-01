'use client'

// Camera markers: pole + compact head glyph colored by status, translucent
// coverage cone (heading + fov sector on the ground), click to open/select,
// drag-to-move in edit mode with raycast onto the ground plane.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Html } from '@react-three/drei'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { DoubleSide, Raycaster, Vector2 } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { headingToRotY, statusColor, type CameraRec, type PlanPoint } from './types'

export interface ConePreview {
  id: string
  heading: number
  fovDeg: number
}

interface MarkersLayerProps {
  cameras: CameraRec[]
  editMode: boolean
  conesOn: boolean
  selectedCameraId: string | null
  preview: ConePreview | null
  bounds: { minX: number; maxX: number; minY: number; maxY: number }
  onCameraClick: (cam: CameraRec) => void
  onEditSelect: (cam: CameraRec) => void
  onCommitMove: (id: string, x: number, y: number) => void
}

const POLE_H = 6

function degToRad(d: number): number {
  return (d * Math.PI) / 180
}

export function MarkersLayer(props: MarkersLayerProps) {
  const { cameras, editMode } = props
  const controlsRaw = useThree((s) => s.controls) as unknown as OrbitControlsImpl | null
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const controlsRef = useRef<OrbitControlsImpl | null>(null)
  useEffect(() => {
    controlsRef.current = controlsRaw
  }, [controlsRaw])
  const raycaster = useMemo(() => new Raycaster(), [])
  const ndc = useMemo(() => new Vector2(), [])

  const dragRef = useRef<{ cam: CameraRec; offX: number; offY: number; startX: number; startY: number; last: PlanPoint; moved: boolean } | null>(null)
  const onMoveRef = useRef<(e: PointerEvent) => void>(() => undefined)
  const onUpRef = useRef<(e: PointerEvent) => void>(() => undefined)
  const [drag, setDrag] = useState<{ id: string; pos: PlanPoint } | null>(null)

  const groundFromClient = useCallback(
    (clientX: number, clientY: number): PlanPoint | null => {
      const rect = gl.domElement.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return null
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
      const ray = raycaster.ray
      if (Math.abs(ray.direction.y) < 1e-6) return null
      const t = -ray.origin.y / ray.direction.y
      if (t < 0 || !Number.isFinite(t)) return null
      const p = ray.origin.clone().addScaledVector(ray.direction, t)
      return {
        x: Math.min(Math.max(p.x, props.bounds.minX + 4), props.bounds.maxX - 4),
        y: Math.min(Math.max(-p.z, props.bounds.minY + 4), props.bounds.maxY - 4),
      }
    },
    [gl, camera, raycaster, ndc, props.bounds]
  )

  const endDrag = useCallback(
    (commit: boolean) => {
      const drag = dragRef.current
      if (!drag) return
      dragRef.current = null
      window.removeEventListener('pointermove', onMoveRef.current)
      window.removeEventListener('pointerup', onUpRef.current)
      if (controlsRef.current) controlsRef.current.enabled = true
      document.body.style.cursor = 'auto'
      setDrag(null)
      if (!commit) return
      if (drag.moved && drag.last) {
        props.onCommitMove(drag.cam.id, Math.round(drag.last.x * 10) / 10, Math.round(drag.last.y * 10) / 10)
      } else {
        props.onEditSelect(drag.cam)
      }
    },
    [props]
  )

  const beginDrag = useCallback(
    (cam: CameraRec, e: ThreeEvent<PointerEvent>) => {
      if (dragRef.current) return
      const gp = groundFromClient(e.nativeEvent.clientX, e.nativeEvent.clientY)
      if (!gp || typeof cam.mapX !== 'number' || typeof cam.mapY !== 'number') return
      dragRef.current = {
        cam,
        offX: cam.mapX - gp.x,
        offY: cam.mapY - gp.y,
        startX: cam.mapX,
        startY: cam.mapY,
        last: { x: cam.mapX, y: cam.mapY },
        moved: false,
      }
      if (controlsRef.current) controlsRef.current.enabled = false
      document.body.style.cursor = 'grabbing'
      setDrag({ id: cam.id, pos: { x: cam.mapX, y: cam.mapY } })

      onMoveRef.current = (ev: PointerEvent) => {
        const d = dragRef.current
        if (!d) return
        const p = groundFromClient(ev.clientX, ev.clientY)
        if (!p) return
        const nx = p.x + d.offX
        const ny = p.y + d.offY
        d.last = { x: nx, y: ny }
        if (!d.moved && Math.hypot(nx - d.startX, ny - d.startY) > 1.2) d.moved = true
        setDrag((prev) => (prev ? { id: prev.id, pos: { x: nx, y: ny } } : prev))
      }
      onUpRef.current = () => endDrag(true)
      window.addEventListener('pointermove', onMoveRef.current)
      window.addEventListener('pointerup', onUpRef.current)
    },
    [endDrag, groundFromClient]
  )

  const endDragLatest = useRef(endDrag)
  useEffect(() => {
    endDragLatest.current = endDrag
  }, [endDrag])
  // Safety: drop any in-flight drag when leaving the map section.
  useEffect(() => {
    return () => endDragLatest.current(false)
  }, [])

  return (
    <group>
      {cameras.map((cam) => {
        if (typeof cam.mapX !== 'number' || typeof cam.mapY !== 'number') return null
        const draggingThis = Boolean(drag && drag.id === cam.id)
        const pos: PlanPoint = draggingThis && drag ? drag.pos : { x: cam.mapX, y: cam.mapY }
        const heading = props.preview && props.preview.id === cam.id ? props.preview.heading : cam.heading ?? 0
        const fov = props.preview && props.preview.id === cam.id ? props.preview.fovDeg : cam.fovDeg ?? 90
        return (
          <CameraMarker
            key={cam.id}
            cam={cam}
            pos={pos}
            heading={heading}
            fovDeg={fov}
            selected={props.selectedCameraId === cam.id}
            editMode={editMode}
            conesOn={props.conesOn}
            dragging={draggingThis}
            onPointerDownMarker={editMode ? beginDrag : undefined}
            onClickMarker={props.onCameraClick}
          />
        )
      })}
    </group>
  )
}

interface CameraMarkerProps {
  cam: CameraRec
  pos: PlanPoint
  heading: number
  fovDeg: number
  selected: boolean
  editMode: boolean
  conesOn: boolean
  dragging: boolean
  onPointerDownMarker: ((cam: CameraRec, e: ThreeEvent<PointerEvent>) => void) | undefined
  onClickMarker: (cam: CameraRec) => void
}

function CameraMarker({ cam, pos, heading, fovDeg, selected, editMode, conesOn, dragging, onPointerDownMarker, onClickMarker }: CameraMarkerProps) {
  const [hovered, setHovered] = useState(false)
  const color = statusColor(cam.status)
  const downPos = useRef<{ x: number; y: number } | null>(null)

  // three.js circle theta is measured CCW from +x; compass heading is CW from
  // north (-z). theta_center = PI/2 - heading maps one onto the other.
  const thetaStart = Math.PI / 2 - degToRad(heading) - degToRad(fovDeg) / 2
  const thetaLength = Math.max(degToRad(fovDeg), degToRad(6))

  return (
    <group position={[pos.x, 0, -pos.y]}>
      {/* coverage cone on the ground */}
      {conesOn ? (
        <mesh position={[0, 0.07, 0]} rotation-x={-Math.PI / 2} renderOrder={2}>
          <circleGeometry args={[12, 44, thetaStart, thetaLength]} />
          <meshBasicMaterial color={color} transparent opacity={selected ? 0.32 : hovered ? 0.26 : 0.15} depthWrite={false} side={DoubleSide} />
        </mesh>
      ) : null}

      {/* selection ring */}
      {selected ? (
        <mesh position={[0, 0.09, 0]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[2.7, 3.6, 32]} />
          <meshBasicMaterial color="#1c1917" transparent opacity={0.65} depthWrite={false} />
        </mesh>
      ) : null}

      <group
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation()
          setHovered(true)
          if (!dragging) document.body.style.cursor = editMode ? 'grab' : 'pointer'
        }}
        onPointerOut={() => {
          setHovered(false)
          if (!dragging) document.body.style.cursor = 'auto'
        }}
        onPointerDown={(e: ThreeEvent<PointerEvent>) => {
          downPos.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY }
          if (editMode && onPointerDownMarker) {
            e.stopPropagation()
            onPointerDownMarker(cam, e)
          }
        }}
        onClick={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation()
          if (editMode) return // selection is decided by the drag gesture end
          const d = downPos.current
          downPos.current = null
          if (d && Math.hypot(e.nativeEvent.clientX - d.x, e.nativeEvent.clientY - d.y) > 6) return
          onClickMarker(cam)
        }}
      >
        {/* base + pole */}
        <mesh position={[0, 0.3, 0]}>
          <cylinderGeometry args={[0.8, 0.95, 0.6, 12]} />
          <meshStandardMaterial color="#78716c" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.6 + (POLE_H - 0.6) / 2, 0]}>
          <cylinderGeometry args={[0.22, 0.28, POLE_H - 0.6, 8]} />
          <meshStandardMaterial color="#57534e" roughness={0.7} metalness={0.3} />
        </mesh>
        {/* head, facing heading (modeled facing north = -z) */}
        <group position={[0, POLE_H, 0]} rotation-y={headingToRotY(heading)}>
          <mesh position={[0, 0.35, 0.35]}>
            <boxGeometry args={[1.9, 1.15, 1.5]} />
            <meshStandardMaterial color={color} roughness={0.55} metalness={0.15} />
          </mesh>
          <mesh position={[0, 0.35, -0.55]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.5, 0.42, 0.7, 12]} />
            <meshStandardMaterial color="#292524" roughness={0.3} metalness={0.4} />
          </mesh>
        </group>
        {/* generous invisible hit target for reliable picking */}
        <mesh position={[0, 4, 0]}>
          <sphereGeometry args={[2.7, 10, 8]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>

      {/* code label on hover / selection */}
      {hovered || selected ? (
        <Html center position={[0, POLE_H + 3.6, 0]} distanceFactor={260} occlude={false} zIndexRange={[12, 0]} style={{ pointerEvents: 'none' }}>
          <div className="whitespace-nowrap rounded bg-stone-900/85 px-1.5 py-0.5 text-[10px] font-medium text-stone-50">
            {cam.code}
            {cam.name ? <span className="ml-1 opacity-80">{cam.name.replace('[Sample] ', '')}</span> : null}
          </div>
        </Html>
      ) : null}
    </group>
  )
}
