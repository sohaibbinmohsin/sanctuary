import { useEffect, useRef, useState } from 'react'
import { Microphone, Stop } from '@phosphor-icons/react'

export type LossAudioClip = {
  blob: Blob
  url: string
}

type LossAnswerFieldProps = {
  id: string
  label: string
  hint?: string
  value: string
  audio: LossAudioClip | null
  onChange: (value: string) => void
  onAudio: (clip: LossAudioClip | null) => void
  multiline?: boolean
  inputType?: 'text' | 'datetime-local'
}

export function LossAnswerField({
  id,
  label,
  hint,
  value,
  audio,
  onChange,
  onAudio,
  multiline = true,
  inputType = 'text',
}: LossAnswerFieldProps) {
  const [recording, setRecording] = useState(false)
  const [recordError, setRecordError] = useState<string | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const streamRef = useRef<MediaStream | null>(null)

  useEffect(() => {
    return () => {
      recorderRef.current?.stop()
      streamRef.current?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  async function startRecording() {
    setRecordError(null)
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setRecordError('Voice recording is not available in this browser. You can type instead.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : ''
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      chunksRef.current = []
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data)
      }
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        stream.getTracks().forEach((track) => track.stop())
        streamRef.current = null
        if (blob.size > 0) {
          if (audio?.url) URL.revokeObjectURL(audio.url)
          onAudio({ blob, url: URL.createObjectURL(blob) })
        }
        setRecording(false)
      }
      recorderRef.current = recorder
      recorder.start()
      setRecording(true)
    } catch {
      setRecordError('We could not use the microphone. You can type your answer instead.')
    }
  }

  function stopRecording() {
    recorderRef.current?.stop()
  }

  function clearAudio() {
    if (audio?.url) URL.revokeObjectURL(audio.url)
    onAudio(null)
  }

  function openDateTimePicker(event: { currentTarget: HTMLInputElement }) {
    if (inputType !== 'datetime-local') return
    const input = event.currentTarget
    if (typeof input.showPicker !== 'function') return
    try {
      input.showPicker()
    } catch {
      // Some browsers throw if the picker is already open.
    }
  }

  return (
    <div className="public-report__field loss-report__answer">
      <label htmlFor={id} className="public-report__label">
        {label}
      </label>
      {hint ? <p className="loss-report__hint">{hint}</p> : null}
      {multiline && inputType === 'text' ? (
        <textarea
          id={id}
          className="public-report__textarea"
          rows={3}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          id={id}
          type={inputType}
          className="public-report__input"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onClick={openDateTimePicker}
        />
      )}
      <div className="loss-report__audio-row">
        {recording ? (
          <button
            type="button"
            className="public-report__btn public-report__btn--secondary"
            onClick={stopRecording}
          >
            <Stop size={16} weight="fill" aria-hidden />
            Stop recording
          </button>
        ) : (
          <button
            type="button"
            className="public-report__btn public-report__btn--secondary"
            onClick={() => void startRecording()}
          >
            <Microphone size={16} weight="bold" aria-hidden />
            Record a voice note
          </button>
        )}
        {audio ? (
          <>
            <audio controls src={audio.url} className="loss-report__audio-player" />
            <button type="button" className="loss-report__audio-clear" onClick={clearAudio}>
              Remove voice note
            </button>
          </>
        ) : (
          <span className="loss-report__audio-help">You can type, or record a voice note.</span>
        )}
      </div>
      {recordError ? <p className="public-report__error">{recordError}</p> : null}
    </div>
  )
}
