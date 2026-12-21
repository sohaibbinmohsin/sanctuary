import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { PageHeader } from '@/shared/ui/PageHeader'
import { getLossReport, type LossReport } from '@/features/reports/domain/lossReports'
import { publicPhotoUrl } from '@/shared/lib/r2/upload'
import { LOSS_REPORT_QUESTIONS } from '@/features/reports/domain/lossReportPayload'
import '@/features/reports/reports.css'

function mediaUrl(key: string): string {
  return publicPhotoUrl(key) || key
}

function AnswerBlock({
  label,
  text,
  audioKey,
}: {
  label: string
  text: string | null
  audioKey: string | null
}) {
  return (
    <section className="loss-staff-detail__block">
      <h2>{label}</h2>
      {text ? <p>{text}</p> : <p>No typed answer.</p>}
      {audioKey ? <audio controls src={mediaUrl(audioKey)} /> : null}
    </section>
  )
}

export function LossReportDetailScreen() {
  const { id } = useParams<{ id: string }>()
  const [report, setReport] = useState<LossReport | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    let mounted = true
    void getLossReport(id)
      .then((row) => {
        if (mounted) setReport(row)
      })
      .catch((err) => {
        if (mounted) setError(err instanceof Error ? err.message : 'Could not load this loss report.')
      })
    return () => {
      mounted = false
    }
  }, [id])

  if (error) {
    return (
      <section className="screen">
        <PageHeader title="Loss report" backTo="/reports/loss" backLabel="Loss reports" />
        <p>{error}</p>
      </section>
    )
  }

  if (!report) {
    return (
      <section className="screen">
        <PageHeader title="Loss report" backTo="/reports/loss" backLabel="Loss reports" />
        <p>Loading…</p>
      </section>
    )
  }

  return (
    <section className="screen">
      <PageHeader
        title={report.report_number}
        subtitle="Private loss report"
        backTo="/reports/loss"
        backLabel="Loss reports"
      />
      <div className="loss-staff-detail">
        <section className="loss-staff-detail__block">
          <h2>Place and time</h2>
          <p>{report.location_area || 'Place shared by voice'}</p>
          <p>{report.found_at ? new Date(report.found_at).toLocaleString() : 'Time shared by voice'}</p>
          {report.place_audio_key ? <audio controls src={mediaUrl(report.place_audio_key)} /> : null}
          {report.when_audio_key ? <audio controls src={mediaUrl(report.when_audio_key)} /> : null}
        </section>

        {LOSS_REPORT_QUESTIONS.map((question) => {
          const textKey = {
            food: report.food_text,
            medicine: report.medicine_text,
            recentChange: report.recent_change_text,
            otherAnimals: report.other_animals_text,
          }[question.id]
          const audioKey = {
            food: report.food_audio_key,
            medicine: report.medicine_audio_key,
            recentChange: report.recent_change_audio_key,
            otherAnimals: report.other_animals_audio_key,
          }[question.id]
          return (
            <AnswerBlock
              key={question.id}
              label={question.prompt}
              text={textKey}
              audioKey={audioKey}
            />
          )
        })}

        <section className="loss-staff-detail__block">
          <h2>Photos and videos</h2>
          <div className="loss-staff-detail__media">
            {report.media.map((item) =>
              item.kind === 'video' ? (
                <video key={item.id} src={mediaUrl(item.r2_key)} controls playsInline />
              ) : (
                <img key={item.id} src={mediaUrl(item.r2_key)} alt="" />
              ),
            )}
          </div>
        </section>

        <section className="loss-staff-detail__block">
          <h2>Reporter contact</h2>
          <p>{report.reporter_name}</p>
          <p>{report.reporter_phone}</p>
          <p>{report.reporter_cnic}</p>
        </section>
      </div>
    </section>
  )
}
