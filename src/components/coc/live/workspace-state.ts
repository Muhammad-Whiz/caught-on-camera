'use client'

// Live workspace persistence: grid layout + tile assignments survive reloads.
// The key is per user so two operators on the same browser keep their own walls.

import { GRID_LAYOUTS, type GridLayout } from '@/lib/constants'

export interface LiveWorkspaceState {
  layout: GridLayout
  /** tile index -> camera id */
  assignments: Record<number, string>
}

export const DEFAULT_WORKSPACE_STATE: LiveWorkspaceState = { layout: 4, assignments: {} }

const KEY_BASE = 'coc-live-layout'

export function storageKey(userKey: string): string {
  return `${KEY_BASE}:${userKey || 'anonymous'}`
}

function isGridLayout(v: unknown): v is GridLayout {
  return typeof v === 'number' && (GRID_LAYOUTS as readonly number[]).includes(v)
}

/** Parse and validate; anything malformed falls back to defaults, never throws. */
export function parseWorkspaceState(raw: string | null): LiveWorkspaceState {
  if (!raw) return DEFAULT_WORKSPACE_STATE
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return DEFAULT_WORKSPACE_STATE
  }
  if (!parsed || typeof parsed !== 'object') return DEFAULT_WORKSPACE_STATE
  const obj = parsed as { layout?: unknown; assignments?: unknown }
  const layout = isGridLayout(obj.layout) ? obj.layout : DEFAULT_WORKSPACE_STATE.layout
  const assignments: Record<number, string> = {}
  if (obj.assignments && typeof obj.assignments === 'object' && !Array.isArray(obj.assignments)) {
    for (const [k, v] of Object.entries(obj.assignments as Record<string, unknown>)) {
      const idx = Number(k)
      if (Number.isInteger(idx) && idx >= 0 && idx < layout && typeof v === 'string' && v) {
        assignments[idx] = v
      }
    }
  }
  return { layout, assignments }
}

export function loadWorkspaceState(userKey: string): LiveWorkspaceState {
  if (typeof window === 'undefined') return DEFAULT_WORKSPACE_STATE
  try {
    return parseWorkspaceState(window.localStorage.getItem(storageKey(userKey)))
  } catch {
    return DEFAULT_WORKSPACE_STATE
  }
}

export function saveWorkspaceState(userKey: string, state: LiveWorkspaceState): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(storageKey(userKey), JSON.stringify(state))
  } catch {
    // Private mode or storage quota: the workspace still works, it just will
    // not restore. Silently skipping is more honest than pretending to save.
  }
}
