import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Camera, ImageSquare, Lock, Trash, X } from '@phosphor-icons/react'
import { compressImage, requestPublicLossUpload } from '@/shared/lib/r2/upload'
import { LossAnswerField, type LossAudioClip } from '@/features/reports/components/public/LossAnswerField'
import { LossLocationFields } from '@/features/reports/components/public/LossLocationFields'
import {
  LOSS_REPORT_QUESTIONS,
  extensionForLossFile,
  validateLossReportPayload,
  type LossQuestionId,
} from '@/features/reports/domain/lossReportPayload'
import { useLossReportSeo } from '@/features/reports/domain/reportSeo'
import { formatPhoneNumber } from '@/features/reports/domain/phone'
import { formatCnic } from '@/features/reports/domain/cnic'
import { createSubmitLock } from '@/shared/lib/submitLock'
import '@/features/reports/publicReport.css'
import '@/features/reports/lossReport.css'

type LossMediaItem = {
  id: string
  url: string
  blob: Blob
  kind: 'photo' | 'video'
}

type AnswerState = Record<LossQuestionId, { text: string; audio: LossAudioClip | null }>

const EMPTY_ANSWERS: AnswerState = {
  food: { text: '', audio: null },
  medicine: { text: '', audio: null },
  recentChange: { text: '', audio: null },
  otherAnimals: { text: '', audio: null },
}

export interface PublicLossReportScreenProps {
  minSubmissionDurationMs?: number
}

async function uploadLossBlob(draftId: string, blob: Blob, ext: string): Promise<string> {
  const fileId = crypto.randomUUID()
  const key = `public/loss/${draftId}/${fileId}.${ext}`
  const { uploadUrl } = await requestPublicLossUpload(key)
  if (uploadUrl && !uploadUrl.includes('mock=upload')) {
    const put = await fetch(uploadUrl, { method: 'PUT', body: blob })
    if (!put.ok) {
      throw new Error(`Upload failed: ${put.status}`)
    }
  }
  return key
}

export function PublicLossReportScreen({ minSubmissionDurationMs }: PublicLossReportScreenProps = {}) {
  useLossReportSeo()
  const navigate = useNavigate()
  const formMountedAtRef = useRef<number>(Date.now())
  const submitLockRef = useRef(createSubmitLock())
  const effectiveMinDuration = minSubmissionDurationMs ?? (process.env.NODE_ENV === 'test' ? 0 : 2500)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const dialogBodyRef = useRef<HTMLDivElement>(null)

  const [step, setStep] = useState(1)
  const [media, setMedia] = useState<LossMediaItem[]>([])
  const [place, setPlace] = useState('')
  const [placeAudio, setPlaceAudio] = useState<LossAudioClip | null>(null)
  const [city, setCity] = useState('Lahore')
  const [locationArea, setLocationArea] = useState('')
  const [locationLandmark, setLocationLandmark] = useState('')
  const [latitude, setLatitude] = useState<number | null>(null)
  const [longitude, setLongitude] = useState<number | null>(null)
  const [foundAt, setFoundAt] = useState('')
  const [whenAudio, setWhenAudio] = useState<LossAudioClip | null>(null)
  const [answers, setAnswers] = useState<AnswerState>(EMPTY_ANSWERS)
  const [reporterName, setReporterName] = useState('')
  const [reporterPhone, setReporterPhone] = useState('')
  const [reporterCnic, setReporterCnic] = useState('')
  const [shareAcknowledged, setShareAcknowledged] = useState(false)
  const [honeypot, setHoneypot] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleClose = useCallback(() => {
    if (window.history.length > 1) {
      navigate(-1)
    } else {
      navigate('/', { replace: true })
    }
  }, [navigate])

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') handleClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = prevOverflow
    }
  }, [handleClose])

  function handleAddMedia(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files
    if (!files) return
    const next: LossMediaItem[] = []
    for (let i = 0; i < files.length; i++) {
      const file = files[i]!
      const kind = file.type.startsWith('video') ? 'video' : 'photo'
      next.push({
        id: crypto.randomUUID(),
        url: URL.createObjectURL(file),
        blob: file,
        kind,
      })
    }
    setMedia((prev) => [...prev, ...next].slice(0, 8))
    event.target.value = ''
    setError(null)
  }

  function goNext() {
    setError(null)
    if (step === 1 && media.length === 0) {
      setError('Please add at least one photo or video.')
      return
    }
    if (step === 2) {
      const hasPlace =
        Boolean(place.trim()) ||
        Boolean(placeAudio) ||
        Boolean(locationArea.trim()) ||
        Boolean(locationLandmark.trim()) ||
        (latitude != null && longitude != null)
      if (!hasPlace) {
        setError('Please type or record where the animal was found.')
        return
      }
      if (!foundAt.trim() && !whenAudio) {
        setError('Please type or record when the animal was found.')
        return
      }
    }
    if (step === 3) {
      for (const question of LOSS_REPORT_QUESTIONS) {
        const answer = answers[question.id]
        if (!answer.text.trim() && !answer.audio) {
          setError(question.missingError)
          return
        }
      }
    }
    setStep((current) => Math.min(4, current + 1))
  }

  useEffect(() => {
    if (dialogBodyRef.current) {
      dialogBodyRef.current.scrollTop = 0
    }
  }, [step])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!submitLockRef.current.tryAcquire()) return
    if (!shareAcknowledged) {
      submitLockRef.current.release()
      setError('Please acknowledge that these details may be shared with vets and researchers.')
      return
    }
    setSubmitting(true)
    setError(null)

    const elapsedMs = Date.now() - formMountedAtRef.current
    if (honeypot.trim() !== '' || elapsedMs < effectiveMinDuration) {
      setSubmitting(false)
      submitLockRef.current.release()
      navigate('/report/loss/received/000')
      return
    }

    try {
      const draftId = crypto.randomUUID()
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
      const uploadedMedia: { key: string; kind: 'photo' | 'video' }[] = []
      let placeAudioKey: string | null = null
      let whenAudioKey: string | null = null
      const uploadedAnswers = {
        food: { text: answers.food.text, audioKey: null as string | null },
        medicine: { text: answers.medicine.text, audioKey: null as string | null },
        recentChange: { text: answers.recentChange.text, audioKey: null as string | null },
        otherAnimals: { text: answers.otherAnimals.text, audioKey: null as string | null },
      }

      if (supabaseUrl) {
        for (const item of media) {
          let blob = item.blob
          let ext = extensionForLossFile(item.blob, item.kind === 'video' ? 'mp4' : 'jpg')
          if (item.kind === 'photo') {
            try {
              blob = await compressImage(item.blob)
              ext = 'jpg'
            } catch {
              // Keep the original photo when compression is unavailable.
            }
          }
          const key = await uploadLossBlob(draftId, blob, ext)
          uploadedMedia.push({ key, kind: item.kind })
        }
        if (placeAudio) {
          placeAudioKey = await uploadLossBlob(
            draftId,
            placeAudio.blob,
            extensionForLossFile(placeAudio.blob, 'webm'),
          )
        }
        if (whenAudio) {
          whenAudioKey = await uploadLossBlob(
            draftId,
            whenAudio.blob,
            extensionForLossFile(whenAudio.blob, 'webm'),
          )
        }
        for (const question of LOSS_REPORT_QUESTIONS) {
          const clip = answers[question.id].audio
          if (clip) {
            uploadedAnswers[question.id].audioKey = await uploadLossBlob(
              draftId,
              clip.blob,
              extensionForLossFile(clip.blob, 'webm'),
            )
          }
        }
      } else {
        for (const item of media) {
          uploadedMedia.push({
            key: `public/loss/${draftId}/${item.id}.${item.kind === 'video' ? 'mp4' : 'jpg'}`,
            kind: item.kind,
          })
        }
        if (placeAudio) placeAudioKey = `public/loss/${draftId}/${crypto.randomUUID()}.webm`
        if (whenAudio) whenAudioKey = `public/loss/${draftId}/${crypto.randomUUID()}.webm`
        for (const question of LOSS_REPORT_QUESTIONS) {
          if (answers[question.id].audio) {
            uploadedAnswers[question.id].audioKey = `public/loss/${draftId}/${crypto.randomUUID()}.webm`
          }
        }
      }

      const validated = validateLossReportPayload({
        honeypot,
        city: city.trim() || null,
        locationArea: locationArea.trim() || place.trim() || null,
        locationLandmark: locationLandmark.trim() || null,
        latitude,
        longitude,
        placeText: place.trim() || null,
        foundAt: foundAt.trim() || null,
        placeAudioKey,
        whenAudioKey,
        answers: uploadedAnswers,
        reporterName,
        reporterPhone,
        reporterCnic,
        shareAcknowledged,
        media: uploadedMedia,
      })
      if (!validated.valid) {
        throw new Error(validated.error)
      }

      let reportNumber = `LOSS-R${Math.floor(100 + Math.random() * 900)}`
      if (supabaseUrl) {
        const anonKey =
          import.meta.env.VITE_SUPABASE_ANON_KEY ||
          import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
          ''
        const res = await fetch(`${supabaseUrl}/functions/v1/submit-public-loss-report`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(anonKey ? { apikey: anonKey, Authorization: `Bearer ${anonKey}` } : {}),
          },
          body: JSON.stringify({
            honeypot,
            city: validated.data.city,
            locationArea: validated.data.locationArea,
            locationLandmark: validated.data.locationLandmark,
            latitude: validated.data.latitude,
            longitude: validated.data.longitude,
            placeText: validated.data.placeText,
            foundAt: validated.data.foundAt,
            placeAudioKey: validated.data.placeAudioKey,
            whenAudioKey: validated.data.whenAudioKey,
            answers: validated.data.answers,
            reporterName: validated.data.reporterName,
            reporterPhone: validated.data.reporterPhone,
            reporterCnic: validated.data.reporterCnic,
            shareAcknowledged: validated.data.shareAcknowledged,
            media: validated.data.media,
          }),
        })
        if (!res.ok) {
          const errPayload = await res.json().catch(() => ({}))
          throw new Error(errPayload.error || `Failed to submit report (${res.status})`)
        }
        const result = (await res.json()) as { reportNumber?: string }
        if (result.reportNumber) reportNumber = result.reportNumber
      }

      try {
        localStorage.setItem(
          `sanctuary_loss_report_${reportNumber}`,
          JSON.stringify({
            report_number: reportNumber,
            city: validated.data.city,
            location_area: validated.data.locationArea,
            found_at: validated.data.foundAt,
            created_at: new Date().toISOString(),
          }),
        )
      } catch {}

      setSubmitting(false)
      navigate(`/report/loss/received/${reportNumber}`)
    } catch (err) {
      setSubmitting(false)
      submitLockRef.current.release()
      setError(err instanceof Error ? err.message : 'We could not save this just now. Please try again.')
    }
  }

  return (
    <div
      className="public-report__overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose()
      }}
      role="presentation"
    >
      <div
        className="public-report__dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="public-loss-dialog-title"
      >
        <header className="public-report__dialog-header">
          <div className="public-report__brand-group">
            <Link to="/" className="public-report__brand" aria-label="Sanctuary Home">
              <img src="/sanctuary-logo.svg" alt="" width={32} height={32} />
              <span>Sanctuary</span>
            </Link>
          </div>
          <button
            type="button"
            className="public-report__close"
            onClick={handleClose}
            aria-label="Close loss report"
          >
            <X size={20} weight="bold" />
          </button>
        </header>

        <div className="public-report__dialog-body" ref={dialogBodyRef}>
          <div className="public-report__intro">
            <h1 id="public-loss-dialog-title" className="public-report__title">
              We're sorry for your loss
            </h1>
            <p className="public-report__subtitle">
              If an animal has died, you can share what happened here.
              We will not publish your name or phone number.
              If this helps stop an outbreak, Sanctuary may share these details with vets and researchers.
            </p>
            <p className="loss-report__legal">
              <Link to="/privacy">Privacy</Link>
              {' · '}
              <Link to="/terms">Terms</Link>
            </p>
          </div>

          <div className="public-report__content">
            {step === 1 && (
              <div className="public-report__step-form">
                <p className="loss-report__lead">
                  Please add at least one photo or video of the animal.
                  You can add more than one.
                </p>
                <div className="public-report__photo-grid">
                  {media.map((item) => (
                    <div key={item.id} className="public-report__photo-thumb">
                      {item.kind === 'video' ? (
                        <video src={item.url} muted playsInline />
                      ) : (
                        <img src={item.url} alt="" />
                      )}
                      <button
                        type="button"
                        className="public-report__photo-remove"
                        onClick={() => setMedia((prev) => prev.filter((entry) => entry.id !== item.id))}
                        aria-label="Remove media"
                      >
                        <Trash size={14} weight="bold" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="public-report__photo-actions">
                  <button
                    type="button"
                    className="public-report__photo-action-btn"
                    onClick={() => cameraInputRef.current?.click()}
                  >
                    <Camera size={18} weight="bold" aria-hidden />
                    Take a photo
                  </button>
                  <button
                    type="button"
                    className="public-report__photo-action-btn"
                    onClick={() => galleryInputRef.current?.click()}
                  >
                    <ImageSquare size={18} weight="bold" aria-hidden />
                    Add photo or video
                  </button>
                </div>
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  hidden
                  onChange={handleAddMedia}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  hidden
                  onChange={handleAddMedia}
                />
                {error ? <p className="public-report__error">{error}</p> : null}
                <div className="public-report__actions">
                  <button type="button" className="public-report__btn public-report__btn--primary" onClick={goNext}>
                    Continue
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="public-report__step-form">
                <LossAnswerField
                  id="loss-place"
                  label="Where was the animal found?"
                  hint="A street, home, park, or nearby landmark is enough."
                  value={place}
                  audio={placeAudio}
                  onChange={setPlace}
                  onAudio={setPlaceAudio}
                />
                <LossLocationFields
                  value={{ city, locationArea, locationLandmark, latitude, longitude }}
                  onChange={(patch) => {
                    if (patch.city !== undefined) setCity(patch.city)
                    if (patch.locationArea !== undefined) setLocationArea(patch.locationArea)
                    if (patch.locationLandmark !== undefined) setLocationLandmark(patch.locationLandmark)
                    if (patch.latitude !== undefined) setLatitude(patch.latitude)
                    if (patch.longitude !== undefined) setLongitude(patch.longitude)
                  }}
                />
                <LossAnswerField
                  id="loss-when"
                  label="When was the animal found?"
                  hint="An approximate time is fine."
                  value={foundAt}
                  audio={whenAudio}
                  onChange={setFoundAt}
                  onAudio={setWhenAudio}
                  multiline={false}
                  inputType="datetime-local"
                />
                {error ? <p className="public-report__error">{error}</p> : null}
                <div className="public-report__actions public-report__actions--split">
                  <button type="button" className="public-report__btn public-report__btn--secondary" onClick={() => setStep(1)}>
                    Back
                  </button>
                  <button type="button" className="public-report__btn public-report__btn--primary" onClick={goNext}>
                    Continue
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="public-report__step-form">
                <p className="loss-report__lead">
                  These few questions help us understand what happened. Answer in your own words.
                </p>
                {LOSS_REPORT_QUESTIONS.map((question) => (
                  <LossAnswerField
                    key={question.id}
                    id={`loss-${question.id}`}
                    label={question.prompt}
                    value={answers[question.id].text}
                    audio={answers[question.id].audio}
                    onChange={(text) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [question.id]: { ...prev[question.id], text },
                      }))
                    }
                    onAudio={(audio) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [question.id]: { ...prev[question.id], audio },
                      }))
                    }
                  />
                ))}
                {error ? <p className="public-report__error">{error}</p> : null}
                <div className="public-report__actions public-report__actions--split">
                  <button type="button" className="public-report__btn public-report__btn--secondary" onClick={() => setStep(2)}>
                    Back
                  </button>
                  <button type="button" className="public-report__btn public-report__btn--primary" onClick={goNext}>
                    Continue
                  </button>
                </div>
              </div>
            )}

            {step === 4 && (
              <form onSubmit={handleSubmit} className="public-report__step-form">
                <input
                  type="text"
                  name="fax_number"
                  tabIndex={-1}
                  autoComplete="off"
                  style={{ display: 'none', position: 'absolute', left: '-9999px' }}
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  aria-hidden="true"
                />
                <p className="loss-report__lead">
                  If we need to follow up, how can we reach you? We will not publish your name or phone number.
                </p>
                <div className="public-report__field">
                  <label htmlFor="loss-reporter-name" className="public-report__label">
                    Your name
                  </label>
                  <input
                    id="loss-reporter-name"
                    className="public-report__input"
                    value={reporterName}
                    onChange={(e) => setReporterName(e.target.value)}
                    required
                  />
                </div>
                <div className="public-report__field">
                  <label htmlFor="loss-reporter-phone" className="public-report__label">
                    Phone
                  </label>
                  <input
                    id="loss-reporter-phone"
                    type="tel"
                    className="public-report__input public-report__input--phone"
                    value={reporterPhone}
                    onChange={(e) => setReporterPhone(formatPhoneNumber(e.target.value))}
                    required
                  />
                </div>
                <div className="public-report__field">
                  <label htmlFor="loss-reporter-cnic" className="public-report__label">
                    CNIC
                  </label>
                  <input
                    id="loss-reporter-cnic"
                    className="public-report__input public-report__input--cnic"
                    value={reporterCnic}
                    onChange={(e) => setReporterCnic(formatCnic(e.target.value))}
                    required
                  />
                </div>
                <label className="public-report__checkbox-label" htmlFor="loss-share-ack">
                  <input
                    id="loss-share-ack"
                    type="checkbox"
                    checked={shareAcknowledged}
                    onChange={(e) => setShareAcknowledged(e.target.checked)}
                  />
                  <span>
                    If this helps stop an outbreak, Sanctuary may share these details with vets and
                    researchers, and will not publish my name or phone number.
                  </span>
                </label>
                <p className="loss-report__legal">
                  <Link to="/privacy">Privacy</Link>
                  {' · '}
                  <Link to="/terms">Terms</Link>
                </p>
                {error ? <p className="public-report__error">{error}</p> : null}
                <div className="public-report__actions public-report__actions--split">
                  <button type="button" className="public-report__btn public-report__btn--secondary" onClick={() => setStep(3)}>
                    Back
                  </button>
                  <button
                    type="submit"
                    className="public-report__btn public-report__btn--primary"
                    disabled={submitting}
                  >
                    <Lock size={16} weight="bold" aria-hidden />
                    {submitting ? 'Submitting…' : 'Submit'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
