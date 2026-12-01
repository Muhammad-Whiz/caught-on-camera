'use client'

// Camera navigation: smooth tweens for the 3D orbit view, the top-down 2D
// view, reset and search focus. Runs inside the Canvas; lerps the OrbitControls
// target and camera position in useFrame so movement stays subtle and smooth.

import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import type { NavRequest, PlanBounds, ViewMode } from './types'

interface TweenState {
  t0: number
  dur: number
  startPos: Vector3
  startTarget: Vector3
  endPos: Vector3
  endTarget: Vector3
}

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

// Height (m) needed for the perspective camera to frame the bounds fully
// while looking straight down, given fov and viewport aspect.
function fitTopHeight(bounds: PlanBounds, fovYDeg: number, aspect: number): number {
  const w = Math.max(bounds.maxX - bounds.minX, 40)
  const d = Math.max(bounds.maxY - bounds.minY, 40)
  const halfFovY = MathUtils.degToRad(fovYDeg) / 2
  const needH = d / 2 / Math.tan(halfFovY)
  const halfFovX = Math.atan(Math.tan(halfFovY) * aspect)
  const needW = w / 2 / Math.tan(halfFovX)
  return Math.max(needH, needW) * 1.08 + 20
}

export function Navigator({ navRequest, viewMode, bounds }: { navRequest: NavRequest; viewMode: ViewMode; bounds: PlanBounds }) {
  const controlsRaw = useThree((s) => s.controls) as unknown as OrbitControlsImpl | null
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const controlsRef = useRef<OrbitControlsImpl | null>(null)
  const tween = useRef<TweenState | null>(null)

  useEffect(() => {
    controlsRef.current = controlsRaw
  }, [controlsRaw])

  // Latest navigation context, kept in a ref so a resize or bounds refresh
  // never retriggers an in-flight or finished tween.
  const ctxRef = useRef({ bounds, viewMode, size, camera })
  useEffect(() => {
    ctxRef.current = { bounds, viewMode, size, camera }
  }, [bounds, viewMode, size, camera])

  useEffect(() => {
    const controls = controlsRef.current
    if (!controls) return
    const { bounds: b, viewMode: vm, size: sz, camera: cam } = ctxRef.current
    if (navRequest.token === 0) {
      // Initial placement: frame the whole campus immediately (no tween).
      const cx = (b.minX + b.maxX) / 2
      const cy = (b.minY + b.maxY) / 2
      const aspect = sz.width / Math.max(sz.height, 1)
      const topH = fitTopHeight(b, (cam as PerspectiveCamera).fov ?? 42, aspect)
      if (vm === 'top') {
        cam.position.set(cx, topH, -cy + 4)
      } else {
        cam.position.set(cx + topH * 0.34, topH * 0.52, -cy + topH * 0.66)
      }
      controls.target.set(cx, 0, -cy)
      controls.update()
      return
    }
    const startTarget = controls.target.clone()
    const startPos = cam.position.clone()
    const cx = navRequest.x !== undefined ? navRequest.x : (b.minX + b.maxX) / 2
    const cy = navRequest.y !== undefined ? navRequest.y : (b.minY + b.maxY) / 2
    const endTarget = new Vector3(cx, 0, -cy)
    const aspect = sz.width / Math.max(sz.height, 1)
    const topH = fitTopHeight(b, (cam as PerspectiveCamera).fov ?? 42, aspect)
    let endPos: Vector3
    let dur = 0.9
    if (navRequest.kind === 'top') {
      endPos = new Vector3(endTarget.x, topH, endTarget.z + 4)
    } else if (navRequest.kind === 'reset3d') {
      endPos = new Vector3(endTarget.x + topH * 0.34, topH * 0.52, endTarget.z + topH * 0.66)
    } else if (vm === 'top') {
      // Focus in top-down mode keeps looking straight down.
      endPos = new Vector3(endTarget.x, topH, endTarget.z + 4)
      dur = 0.75
    } else {
      // focus: keep current azimuth, settle at a readable distance
      const dist = navRequest.distance ?? 130
      const offset = startPos.clone().sub(startTarget)
      offset.y = 0
      if (offset.lengthSq() < 1) offset.set(0.35, 0, 0.9)
      offset.normalize().multiplyScalar(dist)
      endPos = new Vector3(endTarget.x + offset.x, dist * 0.62, endTarget.z + offset.z)
      dur = 0.75
    }
    tween.current = { t0: performance.now(), dur, startPos, startTarget, endPos, endTarget }
    controls.enabled = false
    return () => {
      controls.enabled = true
    }
  }, [navRequest, controlsRaw])

  useFrame(() => {
    const controls = controlsRef.current
    if (!controls) return
    const cam = ctxRef.current.camera
    const t = tween.current
    if (t) {
      const raw = Math.min((performance.now() - t.t0) / (t.dur * 1000), 1)
      const k = easeInOut(raw)
      controls.target.lerpVectors(t.startTarget, t.endTarget, k)
      cam.position.lerpVectors(t.startPos, t.endPos, k)
      controls.update()
      if (raw >= 1) {
        tween.current = null
        controls.enabled = true
      }
    } else if (controls.target.y !== 0) {
      // Map mode: the orbit target always settles back to ground level.
      controls.target.y = controls.target.y * 0.7
      controls.update()
    }
  })

  return null
}
