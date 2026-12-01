'use client'

// Extruded building meshes built from the real footprint polygons, with
// selection outline, darker selected tint and optional Html name labels.

import { useMemo, useRef, useState } from 'react'
import { Html, Outlines } from '@react-three/drei'
import { Color, Shape } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { footprintCentroid, parseFootprint, type BuildingRec } from './types'

interface BuildingMeshProps {
  building: BuildingRec
  selected: boolean
  labelsOn: boolean
  suppressClick: boolean
  onSelect: (b: BuildingRec) => void
}

export function BuildingMesh({ building, selected, labelsOn, suppressClick, onSelect }: BuildingMeshProps) {
  const pts = useMemo(() => parseFootprint(building.footprint), [building.footprint])
  const centroid = useMemo(() => footprintCentroid(pts), [pts])
  const shape = useMemo(() => {
    if (pts.length < 3) return null
    const s = new Shape()
    s.moveTo(pts[0][0], pts[0][1])
    for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1])
    s.closePath()
    return s
  }, [pts])

  const height = Math.max(building.heightM, 0.2)
  const baseColor = useMemo(() => {
    const c = new Color(building.color)
    if (!Number.isFinite(c.r)) c.set('#94a3b8')
    return c
  }, [building.color])
  const faceColor = useMemo(() => (selected ? baseColor.clone().multiplyScalar(0.82) : baseColor), [baseColor, selected])

  const downPos = useRef<{ x: number; y: number } | null>(null)
  const [hovered, setHovered] = useState(false)
  const showLabel = (labelsOn || hovered) && pts.length >= 3

  if (!shape) return null

  return (
    <group>
      <mesh
        key={building.id}
        rotation-x={-Math.PI / 2}
        castShadow
        receiveShadow
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation()
          setHovered(true)
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          setHovered(false)
          document.body.style.cursor = 'auto'
        }}
        onPointerDown={(e: ThreeEvent<PointerEvent>) => {
          downPos.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY }
        }}
        onClick={(e: ThreeEvent<PointerEvent>) => {
          if (suppressClick) return // drawing a footprint: let the click reach the ground
          const d = downPos.current
          downPos.current = null
          if (d && Math.hypot(e.nativeEvent.clientX - d.x, e.nativeEvent.clientY - d.y) > 6) return
          e.stopPropagation()
          onSelect(building)
        }}
      >
        <extrudeGeometry args={[shape, { depth: height, bevelEnabled: false, curveSegments: 1 }]} />
        <meshStandardMaterial
          color={faceColor}
          roughness={0.85}
          metalness={0.05}
          emissive={selected ? '#b45309' : hovered ? '#78716c' : '#000000'}
          emissiveIntensity={selected ? 0.22 : hovered ? 0.08 : 0}
        />
        {selected ? <Outlines thickness={1.4} color="#44403c" screenspace={false} opacity={1} transparent={false} angle={0} /> : null}
      </mesh>

      {showLabel ? (
        <Html
          center
          position={[centroid.x, height + 5, -centroid.y]}
          distanceFactor={300}
          occlude={false}
          zIndexRange={[12, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div className="whitespace-nowrap rounded border border-stone-300/80 bg-white/90 px-1.5 py-0.5 text-center shadow-sm backdrop-blur-sm">
            <span className="font-semibold text-stone-800">{building.code}</span>
            <span className="ml-1 text-stone-500">{building.name}</span>
          </div>
        </Html>
      ) : null}
    </group>
  )
}
