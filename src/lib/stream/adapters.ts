// Adapter registry for real playback routes. Each adapter either connects to
// a genuine media source or reports exactly why it cannot. No adapter ever
// fakes video output.
//
//   hls           -> hls.js dynamic import (package not bundled in this repo)
//   webrtc        -> WHEP: POST SDP offer, set the SDP answer (real RTCPeerConnection)
//   rtsp_gateway  -> future on-prem gateway brokered by an authenticated app API

import type {
  CreatePlayerOptions,
  PlayerHandle,
  PlayerStateObserver,
  StreamAdapter,
  StreamSource,
} from './types'

/**
 * App-relative endpoint the gateway adapter will use once the service exists.
 * The route is intentionally NOT faked anywhere: until it is implemented the
 * adapter reports pending instead of issuing a doomed request.
 */
export const GATEWAY_SESSION_PATH = '/api/live/gateway/session'

interface HlsErrorDataLike {
  details?: string
  fatal?: boolean
}

interface HlsInstanceLike {
  loadSource(url: string): void
  attachMedia(video: HTMLMediaElement): void
  on(event: string, listener: (_event: string, data: HlsErrorDataLike) => void): void
  destroy(): void
}

interface HlsConstructorLike {
  new (): HlsInstanceLike
  isSupported(): boolean
  Events: { MANIFEST_PARSED: string; ERROR: string }
}

function mountVideo(mount: HTMLElement): HTMLVideoElement {
  mount.textContent = ''
  const video = document.createElement('video')
  video.autoplay = true
  video.playsInline = true
  video.muted = true
  video.controls = false
  video.className = 'h-full w-full bg-black object-contain'
  mount.appendChild(video)
  return video
}

function unmountVideo(mount: HTMLElement, video: HTMLMediaElement | null): void {
  if (video) {
    try {
      video.pause()
    } catch {
      /* element may already be detached */
    }
    video.removeAttribute('src')
    video.load()
    video.remove()
  }
  mount.textContent = ''
}

function noopHandle(kind: PlayerHandle['kind']): PlayerHandle {
  return { kind, destroy: () => {} }
}

function messageOf(err: unknown): string {
  if (err instanceof Error) return err.message
  return String(err)
}

/**
 * HLS adapter. hls.js is deliberately NOT a dependency of this portal: the
 * package belongs on the media gateway host. The import is computed so the
 * bundler does not try to resolve it at build time; at runtime the import
 * rejects, we catch it, and the tile states the truth about what is missing.
 */
const hlsAdapter: StreamAdapter = {
  kind: 'hls',
  label: 'HLS',
  async connect(source, mount, report) {
    if (!source.url) {
      report({ state: 'error', message: 'No HLS URL is set on this camera record. Configure the manifest address first.' })
      return noopHandle('hls')
    }
    const url = source.url
    const specifier = 'hls.js'
    let ctor: HlsConstructorLike
    try {
      const mod: unknown = await import(/* webpackIgnore: true */ specifier)
      const candidate = (mod as { default?: unknown }).default ?? mod
      ctor = candidate as HlsConstructorLike
      if (typeof ctor?.isSupported !== 'function') {
        report({ state: 'unsupported', message: 'HLS adapter requires the hls.js package on the gateway host' })
        return noopHandle('hls')
      }
    } catch {
      report({ state: 'unsupported', message: 'HLS adapter requires the hls.js package on the gateway host' })
      return noopHandle('hls')
    }
    if (!ctor.isSupported()) {
      report({ state: 'unsupported', message: 'This browser cannot play HLS natively and hls.js declined the source' })
      return noopHandle('hls')
    }

    const video = mountVideo(mount)
    const hls = new ctor()
    hls.loadSource(url)
    hls.attachMedia(video)
    hls.on(ctor.Events.MANIFEST_PARSED, () => {
      report({ state: 'connected', message: undefined })
      void video.play().catch((err: unknown) => report({ state: 'error', message: `Playback blocked: ${messageOf(err)}` }))
    })
    hls.on(ctor.Events.ERROR, (_event, data) => {
      if (data?.fatal) report({ state: 'error', message: `HLS error: ${data.details ?? 'unknown details'}` })
    })
    return {
      kind: 'hls',
      destroy: () => {
        hls.destroy()
        unmountVideo(mount, video)
      },
    }
  },
}

/**
 * WebRTC (WHEP) adapter: real browser WebRTC. Only activates when the camera
 * record carries a reachable WHEP endpoint URL. Offer/answer exchange follows
 * the WHEP draft: POST application/sdp, answer body is application/sdp.
 */
const webrtcAdapter: StreamAdapter = {
  kind: 'webrtc',
  label: 'WebRTC',
  async connect(source, mount, report) {
    if (!source.url) {
      report({ state: 'error', message: 'No WHEP endpoint URL is set on this camera record. WebRTC stays off until one is configured.' })
      return noopHandle('webrtc')
    }
    const url = source.url
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    })
    const video = mountVideo(mount)
    let settled = false

    pc.addTransceiver('video', { direction: 'recvonly' })
    pc.addTransceiver('audio', { direction: 'recvonly' })

    pc.ontrack = (event) => {
      const [stream] = event.streams
      if (stream) video.srcObject = stream
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected' && !settled) {
        settled = true
        report({ state: 'connected', message: undefined })
      }
      if (pc.connectionState === 'failed') {
        report({ state: 'error', message: `Peer connection failed: ${pc.connectionState}` })
      }
      if (pc.connectionState === 'closed' || pc.connectionState === 'disconnected') {
        if (settled) report({ state: 'idle', message: 'Peer connection closed' })
      }
    }

    try {
      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/sdp' },
        body: pc.localDescription?.sdp ?? '',
      })
      if (!res.ok) {
        report({ state: 'error', message: `WHEP endpoint answered HTTP ${res.status} ${res.statusText}` })
        pc.close()
        unmountVideo(mount, video)
        return noopHandle('webrtc')
      }
      const answer = await res.text()
      if (!answer.startsWith('v=')) {
        report({ state: 'error', message: 'WHEP endpoint returned a body that is not an SDP answer' })
        pc.close()
        unmountVideo(mount, video)
        return noopHandle('webrtc')
      }
      await pc.setRemoteDescription({ type: 'answer', sdp: answer })
    } catch (err) {
      report({ state: 'error', message: `WebRTC negotiation failed: ${messageOf(err)}` })
      pc.close()
      unmountVideo(mount, video)
      return noopHandle('webrtc')
    }

    return {
      kind: 'webrtc',
      destroy: () => {
        pc.close()
        unmountVideo(mount, video)
      },
    }
  },
}

/**
 * Local gateway adapter. Intended flow once the on-prem gateway exists:
 *   1. browser POSTs { cameraId } to GATEWAY_SESSION_PATH (same-origin, session auth)
 *   2. the app API unseals gateway credentials and brokers an edge session
 *   3. the response carries a short-lived WebRTC/HLS edge URL for playback
 * The gateway service does not exist yet, so the adapter reports pending and
 * never opens a socket. No placeholder traffic, no pretend session.
 */
const gatewayAdapter: StreamAdapter = {
  kind: 'rtsp_gateway',
  label: 'Gateway',
  async connect(_source, _mount, report) {
    report({
      state: 'unsupported',
      message: 'Gateway integration pending. The authenticated session endpoint ('
        + GATEWAY_SESSION_PATH
        + ') is not implemented yet, so RTSP/ONVIF sources cannot reach the browser.',
    })
    return noopHandle('rtsp_gateway')
  },
}

const ADAPTERS: Partial<Record<StreamSource['kind'], StreamAdapter>> = {
  hls: hlsAdapter,
  webrtc: webrtcAdapter,
  rtsp_gateway: gatewayAdapter,
}

export function adapterFor(kind: StreamSource['kind']): StreamAdapter | null {
  return ADAPTERS[kind] ?? null
}

/**
 * createPlayer: synchronous facade over the async adapter registry. Returns
 * { kind, destroy } immediately; progress arrives through options.onState as
 * PlayerStateUpdate values. destroy() cancels a pending connect and tears
 * down whatever the adapter already opened.
 */
export function createPlayer(source: StreamSource, mount: HTMLElement, options: CreatePlayerOptions = {}): PlayerHandle {
  const report: PlayerStateObserver = options.onState ?? (() => {})
  const adapter = ADAPTERS[source.kind]
  if (!adapter) {
    report({ state: 'unsupported', message: `No adapter is registered for stream kind "${source.kind}"` })
    return noopHandle(source.kind)
  }

  report({ state: 'connecting' })
  let handle: PlayerHandle | null = null
  let cancelled = false

  adapter
    .connect(source, mount, (update) => {
      if (!cancelled) report(update)
    })
    .then((h) => {
      if (cancelled) h.destroy()
      else handle = h
    })
    .catch((err: unknown) => {
      if (cancelled) return
      report({ state: 'error', message: `Connection failed: ${messageOf(err)}` })
    })

  return {
    kind: source.kind,
    destroy: () => {
      cancelled = true
      handle?.destroy()
      handle = null
    },
  }
}
