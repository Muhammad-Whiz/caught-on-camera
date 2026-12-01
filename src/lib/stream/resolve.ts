// resolveStreamSource: pure camera-fields -> StreamSource mapping. No I/O, no
// guessing beyond what the record states. This is the honesty boundary of the
// live workspace: anything this function marks 'none' must never render a feed.

import { INTEGRATION_STATUSES, STREAM_KINDS, type IntegrationStatus, type StreamKind } from '@/lib/constants'
import type { StreamCameraInput, StreamSource } from './types'

const REDACTED_IP = '10.x.x.x'

function asIntegrationStatus(v: string): IntegrationStatus | null {
  return (INTEGRATION_STATUSES as readonly string[]).includes(v) ? (v as IntegrationStatus) : null
}

function asStreamKind(v: string): StreamKind | null {
  return (STREAM_KINDS as readonly string[]).includes(v) ? (v as StreamKind) : null
}

function isRealHost(camera: StreamCameraInput): boolean {
  return Boolean(camera.ip && camera.ip !== REDACTED_IP && !camera.redacted && camera.port)
}

/**
 * Derive a browser-reachable URL from a fully configured, non-redacted record.
 * Returns undefined when the record does not actually contain a usable
 * address, so adapters never dial a fabricated endpoint.
 */
export function deriveStreamUrl(camera: StreamCameraInput): string | undefined {
  if (!isRealHost(camera)) return undefined
  const host = `${camera.ip}:${camera.port}`
  const path = camera.streamPath?.replace(/^\/+/, '')
  switch (camera.streamKind) {
    case 'hls':
      return path ? `http://${host}/${path}` : `http://${host}/index.m3u8`
    case 'webrtc':
      // WHEP convention: HTTP endpoint that accepts an SDP offer via POST.
      return path ? `http://${host}/${path}` : `http://${host}/whep`
    default:
      return undefined
  }
}

/**
 * Map a camera record onto its playback route.
 *
 * 'none' is returned when any of these hold, because no feed can exist:
 *   - the camera has not passed hardware integration (status awaiting_integration)
 *   - the connection was never configured (integrationStatus not_configured)
 *   - the transport kind is unknown
 * Everything else maps by stream kind; a real URL is attached only when the
 * record genuinely carries a non-redacted host and port.
 */
export function resolveStreamSource(camera: StreamCameraInput): StreamSource {
  const cameraId = camera.id
  const kind = asStreamKind(camera.streamKind)
  const integration = asIntegrationStatus(camera.integrationStatus)

  if (camera.status === 'awaiting_integration') return { kind: 'none', cameraId }
  if (!integration || integration === 'not_configured') return { kind: 'none', cameraId }
  if (!kind || kind === 'unknown') return { kind: 'none', cameraId }

  const url = deriveStreamUrl(camera)
  switch (kind) {
    case 'hls':
      return { kind: 'hls', url, cameraId }
    case 'webrtc':
      return { kind: 'webrtc', url, cameraId }
    case 'rtsp':
    case 'onvif':
    case 'gateway':
      // RTSP/ONVIF never reach a browser directly; both ride the future local
      // gateway, so they share the rtsp_gateway route.
      return { kind: 'rtsp_gateway', url, cameraId }
    default:
      return { kind: 'none', cameraId }
  }
}
