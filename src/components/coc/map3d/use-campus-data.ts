'use client'

// Data layer for the campus map: buildings + cameras from the real APIs,
// with a reload used after every placement edit.

import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api-client'
import type { BuildingRec, CameraRec } from './types'

export interface CampusData {
  buildings: BuildingRec[]
  cameras: CameraRec[]
  loading: boolean
  error: string | null
  reload: () => Promise<void>
}

export function useCampusData(): CampusData {
  const [buildings, setBuildings] = useState<BuildingRec[]>([])
  const [cameras, setCameras] = useState<CameraRec[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setError(null)
    try {
      const [bs, cs] = await Promise.all([
        api.get<BuildingRec[]>('/api/buildings'),
        api.get<CameraRec[]>('/api/cameras'),
      ])
      setBuildings(bs)
      setCameras(cs)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  return { buildings, cameras, loading, error, reload }
}
