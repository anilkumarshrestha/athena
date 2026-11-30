import { useCallback, useEffect, useRef, useState } from 'react'
import { setMicOpen } from '../sound'

export type RecorderState = 'idle' | 'recording' | 'error'

// WebM/Opus where supported (Chrome, Firefox); MP4/AAC on Safari.
const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
const VOICE_RMS = 0.02 // louder than this counts as the child's voice (room noise sits below)

export function useRecorder() {
  const [state, setState] = useState<RecorderState>('idle')
  const [error, setError] = useState<string | null>(null)
  const rec = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const startedAt = useRef(0)
  // Voice activity, so the caller can stop the mic by itself when the child stops reading.
  const lastVoice = useRef(0) // performance.now() of the last loud moment; 0 = none yet
  const vad = useRef<{ ctx: AudioContext; timer: ReturnType<typeof setInterval> } | null>(null)

  const stopVad = () => {
    if (!vad.current) return
    clearInterval(vad.current.timer)
    vad.current.ctx.close().catch(() => {})
    vad.current = null
  }

  // onStream: the live microphone stream, e.g. for live follow-along (same mic, one prompt).
  const start = useCallback(async (onStream?: (stream: MediaStream) => void) => {
    setError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      onStream?.(stream)
      const mimeType = MIME_TYPES.find((t) => MediaRecorder.isTypeSupported(t))
      const r = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      chunks.current = []
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data)
      r.start()
      rec.current = r
      startedAt.current = performance.now()
      lastVoice.current = 0
      try {
        const ctx = new AudioContext()
        const an = ctx.createAnalyser()
        an.fftSize = 1024
        ctx.createMediaStreamSource(stream).connect(an)
        const buf = new Float32Array(an.fftSize)
        const timer = setInterval(() => {
          an.getFloatTimeDomainData(buf)
          let sum = 0
          for (const x of buf) sum += x * x
          if (Math.sqrt(sum / buf.length) > VOICE_RMS) lastVoice.current = performance.now()
        }, 100)
        vad.current = { ctx, timer }
      } catch {
        // no voice activity: the child stops the mic themselves
      }
      setMicOpen(true)
      setState('recording')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setState('error')
    }
  }, [])

  // Resolves with the recording; the microphone is released immediately.
  const stop = useCallback(
    () =>
      new Promise<{ blob: Blob; durationS: number }>((resolve, reject) => {
        const r = rec.current
        if (!r) return reject(new Error('not recording'))
        stopVad()
        r.onstop = () => {
          r.stream.getTracks().forEach((t) => t.stop())
          rec.current = null
          setMicOpen(false)
          setState('idle')
          resolve({
            blob: new Blob(chunks.current, { type: r.mimeType || 'audio/webm' }),
            durationS: (performance.now() - startedAt.current) / 1000,
          })
        }
        r.stop()
      }),
    [],
  )

  // Left the screen while recording (Back, a closed card): release the mic, unmute sounds.
  useEffect(
    () => () => {
      const r = rec.current
      stopVad()
      if (r) {
        r.onstop = null
        if (r.state !== 'inactive') r.stop()
        r.stream.getTracks().forEach((t) => t.stop())
        rec.current = null
        setMicOpen(false)
      }
    },
    [],
  )

  /** ms since the child last spoke, or null before they have said anything. */
  const quietMs = useCallback(() => (lastVoice.current ? performance.now() - lastVoice.current : null), [])

  return { state, error, start, stop, quietMs }
}
