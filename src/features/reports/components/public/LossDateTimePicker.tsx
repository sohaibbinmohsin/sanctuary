import { useEffect, useMemo, useState } from 'react'
import { CalendarBlank, CaretLeft, CaretRight } from '@phosphor-icons/react'

type LossDateTimePickerProps = {
  id: string
  value: string
  onChange: (value: string) => void
}

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

function pad(value: number) {
  return String(value).padStart(2, '0')
}

function parseLocalValue(value: string): Date {
  if (value) {
    const parsed = new Date(value)
    if (!Number.isNaN(parsed.getTime())) return parsed
  }
  return new Date()
}

function toLocalValue(year: number, month: number, day: number, hours: number, minutes: number) {
  return `${year}-${pad(month + 1)}-${pad(day)}T${pad(hours)}:${pad(minutes)}`
}

function formatDisplay(value: string) {
  if (!value) return 'Choose date and time'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return 'Choose date and time'
  return parsed.toLocaleString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
}

function hour12(hours: number) {
  const hour = hours % 12
  return hour === 0 ? 12 : hour
}

export function LossDateTimePicker({ id, value, onChange }: LossDateTimePickerProps) {
  const [open, setOpen] = useState(false)
  const initial = parseLocalValue(value)
  const [viewYear, setViewYear] = useState(initial.getFullYear())
  const [viewMonth, setViewMonth] = useState(initial.getMonth())
  const [day, setDay] = useState(initial.getDate())
  const [hours, setHours] = useState(initial.getHours())
  const [minutes, setMinutes] = useState(initial.getMinutes())

  useEffect(() => {
    if (!open) return
    const next = parseLocalValue(value)
    setViewYear(next.getFullYear())
    setViewMonth(next.getMonth())
    setDay(next.getDate())
    setHours(next.getHours())
    setMinutes(next.getMinutes())
  }, [open, value])

  const days = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay()
    const count = new Date(viewYear, viewMonth + 1, 0).getDate()
    return { firstWeekday, count }
  }, [viewYear, viewMonth])

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleString('en-GB', {
    month: 'long',
    year: 'numeric',
  })

  function openPicker() {
    setOpen(true)
  }

  function closePicker() {
    setOpen(false)
  }

  function shiftMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(next.getFullYear())
    setViewMonth(next.getMonth())
    const maxDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()
    setDay((current) => Math.min(current, maxDay))
  }

  function chooseToday() {
    const now = new Date()
    setViewYear(now.getFullYear())
    setViewMonth(now.getMonth())
    setDay(now.getDate())
    setHours(now.getHours())
    setMinutes(now.getMinutes())
  }

  function confirm() {
    onChange(toLocalValue(viewYear, viewMonth, day, hours, minutes))
    closePicker()
  }

  const selectedHour12 = hour12(hours)
  const isPm = hours >= 12

  function setHour12(nextHour: number) {
    const normalized = ((nextHour - 1 + 12) % 12) + 1
    setHours(isPm ? (normalized % 12) + 12 : normalized % 12)
  }

  function setMinuteValue(nextMinute: number) {
    setMinutes((nextMinute + 60) % 60)
  }

  return (
    <div className="loss-datetime-field">
      <button
        type="button"
        id={id}
        className="public-report__input loss-datetime-field__button"
        onClick={openPicker}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <span className={value ? undefined : 'loss-datetime-field__placeholder'}>{formatDisplay(value)}</span>
        <CalendarBlank size={18} weight="bold" aria-hidden />
      </button>

      {open ? (
        <div
          className="loss-datetime"
          role="dialog"
          aria-label="Choose date and time"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation()
              closePicker()
            }
          }}
        >
          <div className="loss-datetime__month">
            <button type="button" className="loss-datetime__nav" onClick={() => shiftMonth(-1)} aria-label="Previous month">
              <CaretLeft size={16} weight="bold" aria-hidden />
            </button>
            <p className="loss-datetime__month-label">{monthLabel}</p>
            <button type="button" className="loss-datetime__nav" onClick={() => shiftMonth(1)} aria-label="Next month">
              <CaretRight size={16} weight="bold" aria-hidden />
            </button>
          </div>

          <div className="loss-datetime__weekdays" aria-hidden>
            {WEEKDAYS.map((weekday, index) => (
              <span key={`${weekday}-${index}`}>{weekday}</span>
            ))}
          </div>

          <div className="loss-datetime__grid">
            {Array.from({ length: days.firstWeekday }, (_, index) => (
              <span key={`empty-${index}`} />
            ))}
            {Array.from({ length: days.count }, (_, index) => {
              const date = index + 1
              const selected = date === day
              const label = new Date(viewYear, viewMonth, date).toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })
              return (
                <button
                  key={date}
                  type="button"
                  className={`loss-datetime__day${selected ? ' loss-datetime__day--selected' : ''}`}
                  aria-label={label}
                  aria-pressed={selected}
                  onClick={() => setDay(date)}
                >
                  {date}
                </button>
              )
            })}
          </div>

          <div className="loss-datetime__time">
            <div className="loss-datetime__time-field">
              <span id={`${id}-hour-label`}>Hour</span>
              <div className="loss-datetime__stepper">
                <button type="button" className="loss-datetime__step" aria-label="Previous hour" onClick={() => setHour12(selectedHour12 - 1)}>
                  <CaretLeft size={14} weight="bold" aria-hidden />
                </button>
                <span className="loss-datetime__step-value" aria-labelledby={`${id}-hour-label`}>
                  {pad(selectedHour12)}
                </span>
                <button type="button" className="loss-datetime__step" aria-label="Next hour" onClick={() => setHour12(selectedHour12 + 1)}>
                  <CaretRight size={14} weight="bold" aria-hidden />
                </button>
              </div>
            </div>
            <div className="loss-datetime__time-field">
              <span id={`${id}-minute-label`}>Minute</span>
              <div className="loss-datetime__stepper">
                <button type="button" className="loss-datetime__step" aria-label="Previous minute" onClick={() => setMinuteValue(minutes - 1)}>
                  <CaretLeft size={14} weight="bold" aria-hidden />
                </button>
                <span className="loss-datetime__step-value" aria-labelledby={`${id}-minute-label`}>
                  {pad(minutes)}
                </span>
                <button type="button" className="loss-datetime__step" aria-label="Next minute" onClick={() => setMinuteValue(minutes + 1)}>
                  <CaretRight size={14} weight="bold" aria-hidden />
                </button>
              </div>
            </div>
            <div className="loss-datetime__ampm" role="group" aria-label="AM or PM">
              <button
                type="button"
                className={`loss-datetime__ampm-btn${!isPm ? ' loss-datetime__ampm-btn--active' : ''}`}
                onClick={() => setHours((current) => current % 12)}
              >
                AM
              </button>
              <button
                type="button"
                className={`loss-datetime__ampm-btn${isPm ? ' loss-datetime__ampm-btn--active' : ''}`}
                onClick={() => setHours((current) => (current % 12) + 12)}
              >
                PM
              </button>
            </div>
          </div>

          <div className="loss-datetime__actions">
            <button type="button" className="loss-datetime__text-btn" onClick={chooseToday}>
              Today
            </button>
            <button type="button" className="loss-datetime__text-btn" onClick={closePicker}>
              Cancel
            </button>
            <button type="button" className="public-report__btn public-report__btn--primary loss-datetime__set" onClick={confirm}>
              Set date and time
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
