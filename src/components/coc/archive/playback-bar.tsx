'use client'

// Playback control bar with a REAL internal state machine (idle | playing |
// paused | stopped) driving a virtual playhead via requestAnimationFrame at
// the selected speed. The controls genuinely work against that virtual
// playhead; there is no decoded video yet, and the bar says so.

import { useCallback, useEffect, useMemo, useReducer } from 'react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { PLAYBACK_SPEEDS } from '@/lib/constants'
import {
  ChevronsLeft,
  ChevronsRight,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
} from 'lucide-react'
import { fmtHMS, type PlaybackPhase } from './types'

const FULL_DAY = 24 * 3600
const clampDay = (t: number) => Math.min(FULL_DAY, Math.max(0, t))

interface MachineState {
  phase: PlaybackPhase
  time: number
  speed: number
  everPlayed: boolean
}

type MachineAction =
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'stop' }
  | { type: 'speed'; speed: number }
  | { type: 'seek'; time: number }
  | { type: 'tick'; dt: number }

const INITIAL: MachineState = { phase: 'idle', time: 0, speed: 1, everPlayed: false }

function machineReducer(state: MachineState, action: MachineAction): MachineState {
  switch (action.type) {
    case 'play': {
      if (state.phase === 'playing') return state
      // Starting at the end of the virtual media restarts from midnight.
      const time = state.time >= FULL_DAY ? 0 : state.time
      return { ...state, phase: 'playing', time, everPlayed: true }
    }
    case 'pause': {
      if (state.phase !== 'playing') return state
      return { ...state, phase: 'paused' }
    }
    case 'stop':
      return { ...state, phase: 'stopped', time: 0 }
    case 'speed':
      return { ...state, speed: action.speed }
    case 'seek':
      // A seek before the first play only positions the playhead; the
      // machine honestly stays idle instead of pretending media is loaded.
      return {
        ...state,
        time: clampDay(action.time),
        phase: state.phase === 'playing' ? 'playing' : state.everPlayed ? 'paused' : 'idle',
      }
    case 'tick': {
      if (state.phase !== 'playing') return state
      const next = state.time + action.dt * state.speed
      if (next >= FULL_DAY) return { ...state, time: FULL_DAY, phase: 'stopped' }
      return { ...state, time: next }
    }
    default:
      return state
  }
}

interface PlaybackBarProps {
  // External seek request from the timeline: parent bumps nonce to apply.
  seek: { sec: number; nonce: number }
  onPlayhead: (sec: number) => void
}

export function PlaybackBar({ seek, onPlayhead }: PlaybackBarProps) {
  const [state, dispatch] = useReducer(machineReducer, INITIAL)

  // requestAnimationFrame loop advances the virtual playhead while playing.
  useEffect(() => {
    if (state.phase !== 'playing') return
    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      dispatch({ type: 'tick', dt })
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [state.phase])

  // Report the playhead upward (timeline marker + displays stay in sync).
  useEffect(() => {
    onPlayhead(state.time)
  }, [state.time, onPlayhead])

  // Apply external seeks (timeline clicks) by nonce.
  useEffect(() => {
    dispatch({ type: 'seek', time: clampDay(seek.sec) })
  }, [seek.nonce, seek.sec])

  const seekTo = useCallback((t: number) => dispatch({ type: 'seek', time: clampDay(t) }), [])
  const speedLabel = useMemo(() => `${state.speed}x`, [state.speed])

  const btn = (
    label: string,
    hint: string,
    disabled: boolean,
    onClick: () => void,
    icon: React.ReactNode,
    key: string
  ) => (
    <Tooltip key={key}>
      <TooltipTrigger asChild>
        <span className="inline-flex">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
          >
            {icon}
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  )

  return (
    <div className="space-y-2">
      <p className="text-[11px] text-muted-foreground" data-testid="playback-honesty">
        virtual playhead: no decoded video
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {/* transport */}
        {btn('Step back 1s', 'Step back 1 second', false, () => seekTo(state.time - 1), <SkipBack className="h-4 w-4" />, 'step-back')}
        {btn('Jump back 10s', 'Jump back 10 seconds', false, () => seekTo(state.time - 10), <ChevronsLeft className="h-4 w-4" />, 'jump-back')}
        {btn(
          state.phase === 'playing' ? 'Pause' : 'Play',
          state.phase === 'playing' ? 'Pause the virtual playhead' : state.phase === 'paused' ? 'Resume the virtual playhead' : 'Start the virtual playhead from the current position',
          state.phase === 'playing',
          () => dispatch({ type: state.phase === 'playing' ? 'pause' : 'play' }),
          state.phase === 'playing' ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />,
          'play-pause'
        )}
        {btn('Stop', state.phase === 'idle' ? 'Nothing to stop' : 'Stop and reset the playhead to 00:00:00', state.phase === 'idle', () => dispatch({ type: 'stop' }), <Square className="h-4 w-4" />, 'stop')}
        {btn('Jump forward 10s', 'Jump forward 10 seconds', false, () => seekTo(state.time + 10), <ChevronsRight className="h-4 w-4" />, 'jump-fwd')}
        {btn('Step forward 1s', 'Step forward 1 second', false, () => seekTo(state.time + 1), <SkipForward className="h-4 w-4" />, 'step-fwd')}

        {/* speed */}
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex">
              <Select value={String(state.speed)} onValueChange={(v) => dispatch({ type: 'speed', speed: Number(v) })}>
                <SelectTrigger className="h-8 w-[86px] text-xs" aria-label="Playback speed">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PLAYBACK_SPEEDS.map((s) => (
                    <SelectItem key={s} value={String(s)}>{s}x</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </span>
          </TooltipTrigger>
          <TooltipContent>actual speeds depend on the recording source</TooltipContent>
        </Tooltip>

        <span className="ml-auto font-mono text-xs tabular-nums text-foreground/90" data-testid="playhead-display">
          {fmtHMS(state.time)}
          <span className="ml-2 text-[10px] text-muted-foreground">
            {state.phase} · {speedLabel}
          </span>
        </span>
      </div>

      {/* slim seek bar synced to the timeline playhead */}
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="block">
            <Slider
              value={[clampDay(state.time)]}
              min={0}
              max={FULL_DAY}
              step={1}
              aria-label="Virtual playhead seek"
              onValueChange={(v) => seekTo(v[0] ?? 0)}
              className="cursor-pointer"
            />
          </span>
        </TooltipTrigger>
        <TooltipContent>virtual playhead seek - no decoded video</TooltipContent>
      </Tooltip>
    </div>
  )
}
