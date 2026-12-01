'use client'

// SPA section routing for the single-route app. The whole portal lives at /
// (sandbox preview + deployment constraint); sections are lazily mounted views.

import { create } from 'zustand'

export type SectionId =
  | 'dashboard'
  | 'map'
  | 'cameras'
  | 'live'
  | 'archive'
  | 'incidents'
  | 'requests'
  | 'maintenance'
  | 'infrastructure'
  | 'people'
  | 'audit'
  | 'reports'
  | 'settings'

export interface SectionDef {
  id: SectionId
  label: string
  icon: string
  group: 'operations' | 'security' | 'administration'
  hint: string
}

export const SECTIONS: SectionDef[] = [
  { id: 'dashboard', label: 'Command Center', icon: 'LayoutDashboard', group: 'operations', hint: 'Infrastructure overview' },
  { id: 'map', label: 'Campus Map', icon: 'Map', group: 'operations', hint: '3D campus and camera positions' },
  { id: 'live', label: 'Live View', icon: 'MonitorPlay', group: 'operations', hint: 'Multi-camera monitoring' },
  { id: 'archive', label: 'Archive', icon: 'Archive', group: 'operations', hint: 'Recordings and playback' },
  { id: 'cameras', label: 'Cameras', icon: 'Camera', group: 'operations', hint: 'Camera inventory' },
  { id: 'incidents', label: 'Incidents', icon: 'ShieldAlert', group: 'security', hint: 'Security incident management' },
  { id: 'requests', label: 'Access Requests', icon: 'KeyRound', group: 'security', hint: 'Footage access workflow' },
  { id: 'maintenance', label: 'Maintenance', icon: 'Wrench', group: 'security', hint: 'Health and repair records' },
  { id: 'infrastructure', label: 'Infrastructure', icon: 'Server', group: 'administration', hint: 'NVR, DVR and gateways' },
  { id: 'people', label: 'People', icon: 'Users', group: 'administration', hint: 'Users, roles and permissions' },
  { id: 'audit', label: 'Audit Logs', icon: 'ScrollText', group: 'administration', hint: 'Security-sensitive action trail' },
  { id: 'reports', label: 'Reports', icon: 'FileBarChart', group: 'administration', hint: 'Inventory and activity reports' },
  { id: 'settings', label: 'Settings', icon: 'Settings', group: 'administration', hint: 'Institution and system configuration' },
]

interface UIState {
  section: SectionId
  setSection: (s: SectionId) => void
  sidebarOpen: boolean
  setSidebarOpen: (v: boolean) => void
  cameraDetailId: string | null
  openCameraDetail: (id: string | null) => void
}

export const useUI = create<UIState>((set) => ({
  section: 'dashboard',
  setSection: (s) => set({ section: s, sidebarOpen: false }),
  sidebarOpen: false,
  setSidebarOpen: (v) => set({ sidebarOpen: v }),
  cameraDetailId: null,
  openCameraDetail: (id) => set({ cameraDetailId: id }),
}))
