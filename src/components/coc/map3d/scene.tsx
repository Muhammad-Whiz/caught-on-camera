'use client'

// The 3D scene composition: canvas, lights, soft shadows, orbit controls,
// ground, buildings and camera markers. Exported as default so the map view
// can code-split it with next/dynamic.

import { useEffect, useMemo, useRef } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Object3D, type DirectionalLight } from 'three'
import { BuildingMesh } from './buildings'
import { Ground } from './ground'
import { MarkersLayer, type ConePreview } from './markers'
import { Navigator } from './navigator'
import type { BuildingRec, CameraRec, NavRequest, PlanBounds, PlanPoint, ViewMode } from './types'

export interface CampusSceneProps {
  buildings: BuildingRec[]
  cameras: CameraRec[]
  bounds: PlanBounds
  labelsOn: boolean
  conesOn: boolean
  viewMode: ViewMode
  navRequest: NavRequest
  selectedBuildingId: string | null
  selectedCameraId: string | null
  preview: ConePreview | null
  editMode: boolean
  drawCorner: PlanPoint | null
  onSelectBuilding: (b: BuildingRec) => void
  onCameraClick: (cam: CameraRec) => void
  onEditSelect: (cam: CameraRec) => void
  onCommitMove: (id: string, x: number, y: number) => void
  onGroundClick: (p: PlanPoint) => void
  onPointerMissed: () => void
}

export default function CampusScene(props: CampusSceneProps) {
  const groundSize = useMemo(() => {
    const w = props.bounds.maxX - props.bounds.minX
    const d = props.bounds.maxY - props.bounds.minY
    const raw = Math.max(w, d) + 160
    return Math.max(480, Math.ceil(raw / 40) * 40)
  }, [props.bounds])

  const lightTarget = useMemo(() => new Object3D(), [])
  const lightRef = useRef<DirectionalLight | null>(null)

  const center = useMemo(() => {
    const cx = (props.bounds.minX + props.bounds.maxX) / 2
    const cy = (props.bounds.minY + props.bounds.maxY) / 2
    return { cx, cy }
  }, [props.bounds])

  useEffect(() => {
    const light = lightRef.current
    if (!light) return
    lightTarget.position.set(center.cx, 0, -center.cy)
    lightTarget.updateMatrixWorld()
    light.target = lightTarget
  }, [lightTarget, center])

  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ fov: 42, near: 1, far: 3000, position: [140, 320, 380] }}
      gl={{ antialias: true }}
      onPointerMissed={props.onPointerMissed}
    >
      <color attach="background" args={['#e9e6df']} />
      <fog attach="fog" args={['#e9e6df', 750, 2400]} />

      <ambientLight intensity={0.72} />
      <primitive object={lightTarget} />
      <directionalLight
        ref={lightRef}
        castShadow
        position={[center.cx + 170, 320, -center.cy + 150]}
        intensity={1.15}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-280}
        shadow-camera-right={280}
        shadow-camera-top={280}
        shadow-camera-bottom={-280}
        shadow-camera-near={40}
        shadow-camera-far={900}
        shadow-bias={-0.0005}
      />

      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={40}
        maxDistance={950}
        maxPolarAngle={Math.PI / 2 - 0.045}
        screenSpacePanning={false}
        enableRotate={props.viewMode === '3d'}
        zoomSpeed={0.9}
      />

      <Navigator navRequest={props.navRequest} viewMode={props.viewMode} bounds={props.bounds} />

      <Ground
        size={groundSize}
        bounds={props.bounds}
        editMode={props.editMode}
        drawCorner={props.drawCorner}
        onGroundClick={props.onGroundClick}
      />

      {props.buildings.map((b) => (
        <BuildingMesh
          key={b.id}
          building={b}
          selected={props.selectedBuildingId === b.id}
          labelsOn={props.labelsOn}
          suppressClick={Boolean(props.drawCorner)}
          onSelect={props.onSelectBuilding}
        />
      ))}

      <MarkersLayer
        cameras={props.cameras}
        editMode={props.editMode}
        conesOn={props.conesOn}
        selectedCameraId={props.selectedCameraId}
        preview={props.preview}
        bounds={props.bounds}
        onCameraClick={props.onCameraClick}
        onEditSelect={props.onEditSelect}
        onCommitMove={props.onCommitMove}
      />
    </Canvas>
  )
}
