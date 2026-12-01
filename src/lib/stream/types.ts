// Stream player architecture: shared contracts for every adapter.
//
// The portal runs in the browser and has no media gateway yet. These types
// define the seam where real video sources will plug in later. Every adapter
// must be honest: report exactly what happened, never fabricate a feed.

import type { CameraRecord } from '@/components/coc/camera-form'

/** How this camera's video would technically reach a browser. */
export type StreamSourceKind = 'hls' | 'webrtc' | 'rtsp_gateway' | 'none'

/**
 * The resolved playback route for one camera. Produced purely from camera
 * fields, no I/O. kind 'none' means: there is no feed available and none may
 * be simulated; the UI must render the registration placeholder instead.
 */
export interface StreamSource {
  kind: StreamSourceKind
  /** Reachable URL for the protocol, when one can be derived from the record. */
  url?: string
  cameraId: string
}

/** Minimal camera fields the resolver needs (structural subset of CameraRecord). */
export type StreamCameraInput = Pick<
  CameraRecord,
  'id' | 'streamKind' | 'integrationStatus' | 'integrationError' | 'ip' | 'port' | 'protocol' | 'streamPath' | 'status'
> & { redacted?: boolean }

/** Live connection state of a player instance. */
export type ConnectionState = 'idle' | 'connecting' | 'connected' | 'error' | 'unsupported'

/** 'unsupported' means the environment cannot play this protocol at all. */
export interface PlayerStateUpdate {
  state: ConnectionState
  /** Exact technical message, surfaced verbatim in the tile. */
  message?: string
}

/** Optional observer passed to createPlayer. */
export type PlayerStateObserver = (update: PlayerStateUpdate) => void

/**
 * A live player bound to a DOM element. destroy() must tear down every
 * network connection, peer connection and media element it created.
 */
export interface PlayerHandle {
  kind: StreamSourceKind
  destroy: () => void
}

/** Options for createPlayer; observer is optional so callers can stay reactive. */
export interface CreatePlayerOptions {
  onState?: PlayerStateObserver
}

/**
 * Adapter registry entry. Each adapter owns one StreamSourceKind and knows
 * how to attach real playback (or report the honest reason it cannot) into
 * the given mount element.
 */
export interface StreamAdapter {
  kind: StreamSourceKind
  label: string
  connect(source: StreamSource, mount: HTMLElement, report: PlayerStateObserver): Promise<PlayerHandle>
}
