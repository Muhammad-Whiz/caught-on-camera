'use client'

// Ground plane, meter grid, north marker and the two-click building draw
// preview. Also the raycast surface for placement interactions.

import { useRef, useState } from 'react'
import { Edges, Html } from '@react-three/drei'
import { Vector3 } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { clampToGround, type PlanBounds, type PlanPoint } from './types'

interface GroundProps {
  size: number
  bounds: PlanBounds
  editMode: boolean
  drawCorner: PlanPoint | null
  onGroundClick: (p: PlanPoint) => void
}

// Intersect a pointer event ray with the y=0 ground plane and return plan meters.
// ThreeEvent<MouseEvent> works here: click and pointermove events both carry a ray.
export function eventToPlan(e: ThreeEvent<MouseEvent>, bounds: PlanBounds): PlanPoint | null {
  const ray = e.ray
  if (Math.abs(ray.direction.y) < 1e-6) return null
  const t = -ray.origin.y / ray.direction.y
  if (t < 0 || !Number.isFinite(t)) return null
  const hit = new Vector3().copy(ray.origin).addScaledVector(ray.direction, t)
  return clampToGround({ x: hit.x, y: -hit.z }, bounds)
}

export function Ground({ size, bounds, editMode, drawCorner, onGroundClick }: GroundProps) {
  const downPos = useRef<{ x: number; y: number } | null>(null)
  const [hover, setHover] = useState<PlanPoint | null>(null)
  const half = size / 2

  const rect = drawCorner && hover ? rectFromCorners(drawCorner, hover) : null

  return (
    <group>
      <mesh
        rotation-x={-Math.PI / 2}
        receiveShadow
        onPointerDown={(e) => {
          downPos.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY }
        }}
        onPointerMove={(e) => {
          if (!editMode) return
          const p = eventToPlan(e, bounds)
          setHover((prev) => (p && (!prev || prev.x !== p.x || prev.y !== p.y) ? p : prev))
        }}
        onPointerOut={() => setHover(null)}
        onClick={(e) => {
          const d = downPos.current
          downPos.current = null
          if (!d) return
          // Ignore clicks that were actually orbit drags.
          if (Math.hypot(e.nativeEvent.clientX - d.x, e.nativeEvent.clientY - d.y) > 6) return
          const p = eventToPlan(e, bounds)
          if (p) onGroundClick(p)
        }}
      >
        <planeGeometry args={[size, size]} />
        <meshStandardMaterial color="#d8d3c8" roughness={1} metalness={0} />
      </mesh>

      <gridHelper args={[size, size / 10, '#a99f8c', '#c8c2b4']} position={[0, 0.02, 0]} />

      {/* North indicator on the north edge */}
      <group position={[0, 0, -(bounds.maxY + 24)]}>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.15, 3]}>
          <coneGeometry args={[2.6, 7, 4]} />
          <meshStandardMaterial color="#8a8175" roughness={0.9} />
        </mesh>
        <Html center position={[0, 2, -6]} distanceFactor={220} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className="rounded bg-stone-800/85 px-1.5 py-0.5 text-[10px] font-semibold text-stone-50">N</div>
        </Html>
      </group>

      {/* Edit mode hover cursor */}
      {editMode && hover && !rect ? (
        <mesh position={[hover.x, 0.05, -hover.y]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[1.6, 2.4, 24]} />
          <meshBasicMaterial color="#b45309" transparent opacity={0.7} depthWrite={false} />
        </mesh>
      ) : null}

      {/* Two-click building draw preview */}
      {drawCorner ? (
        <mesh position={[drawCorner.x, 0.06, -drawCorner.y]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[1.8, 20]} />
          <meshBasicMaterial color="#b45309" transparent opacity={0.85} depthWrite={false} />
        </mesh>
      ) : null}
      {rect ? (
        <group position={[rect.cx, 0, -rect.cy]}>
          <mesh position={[0, 0.06, 0]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[rect.w, rect.d]} />
            <meshBasicMaterial color="#d97706" transparent opacity={0.18} depthWrite={false} />
            <Edges color="#b45309" />
          </mesh>
          <Html center position={[0, 1.5, 0]} distanceFactor={220} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
            <div className="whitespace-nowrap rounded bg-stone-900/85 px-1.5 py-0.5 text-[10px] font-medium text-amber-50">
              {Math.round(rect.w)} x {Math.round(rect.d)} m, click to finish
            </div>
          </Html>
        </group>
      ) : null}

      {/* subtle border frame so the plan reads as a finite survey area */}
      <mesh position={[0, 0.03, -half - 1.2]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[size, 2.2]} />
        <meshBasicMaterial color="#b6aea0" depthWrite={false} />
      </mesh>
    </group>
  )
}

function rectFromCorners(a: PlanPoint, b: PlanPoint): { cx: number; cy: number; w: number; d: number } {
  return {
    cx: (a.x + b.x) / 2,
    cy: (a.y + b.y) / 2,
    w: Math.max(Math.abs(a.x - b.x), 0.1),
    d: Math.max(Math.abs(a.y - b.y), 0.1),
  }
}
