import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CaretDown } from '@phosphor-icons/react'
import { useIsMobile } from '@/shared/hooks/useIsMobile'
import { ResponsiveSheetModal } from '@/shared/ui/ResponsiveSheetModal'

export const IN_PROGRESS_STAGES = [
  { key: 'accepted', label: 'Accepted' },
  { key: 'dispatched', label: 'Dispatched' },
  { key: 'attended', label: 'Attended' },
] as const

export type InProgressStage = (typeof IN_PROGRESS_STAGES)[number]['key']

export function formatInProgressFilterLabel(selected: InProgressStage[]): string {
  if (selected.length === 0) return 'In progress'
  const labels = IN_PROGRESS_STAGES.filter((stage) => selected.includes(stage.key)).map(
    (stage) => stage.label,
  )
  return `In progress (${labels.join(', ')})`
}

type InProgressStageFilterProps = {
  selected: boolean
  count: number
  selectedStages: InProgressStage[]
  onSelect: () => void
  onChangeStages: (stages: InProgressStage[]) => void
}

export function InProgressStageFilter({
  selected,
  count,
  selectedStages,
  onSelect,
  onChangeStages,
}: InProgressStageFilterProps) {
  const isMobile = useIsMobile()
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const [cardPos, setCardPos] = useState({ top: 0, left: 0 })
  const label = formatInProgressFilterLabel(selectedStages)

  useEffect(() => {
    if (!selected) setOpen(false)
  }, [selected])

  useLayoutEffect(() => {
    if (!selected) return
    const trigger = triggerRef.current
    if (typeof trigger?.scrollIntoView === 'function') {
      trigger.scrollIntoView({ inline: 'nearest', block: 'nearest' })
    }
  }, [selected, selectedStages])

  useLayoutEffect(() => {
    if (!open || isMobile || !triggerRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    setCardPos({ top: rect.bottom + 8, left: rect.left })
  }, [open, isMobile, selectedStages])

  useEffect(() => {
    if (!open || isMobile) return
    function handlePointer(event: MouseEvent | TouchEvent) {
      const target = event.target as Node
      if (triggerRef.current?.contains(target) || cardRef.current?.contains(target)) return
      setOpen(false)
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointer)
    document.addEventListener('touchstart', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handlePointer)
      document.removeEventListener('touchstart', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open, isMobile])

  function toggleStage(stage: InProgressStage) {
    if (selectedStages.includes(stage)) {
      onChangeStages(selectedStages.filter((value) => value !== stage))
      return
    }
    onChangeStages([...selectedStages, stage])
  }

  function clearFilters() {
    onChangeStages([])
    setOpen(false)
  }

  const options = (
    <div className="reports-stage-filter__options">
      {IN_PROGRESS_STAGES.map(({ key, label: stageLabel }) => (
        <label key={key} className="reports-stage-filter__option">
          <input
            type="checkbox"
            checked={selectedStages.includes(key)}
            onChange={() => toggleStage(key)}
          />
          <span>{stageLabel}</span>
        </label>
      ))}
      {selectedStages.length > 0 ? (
        <button type="button" className="reports-stage-filter__clear" onClick={clearFilters}>
          Clear filters
        </button>
      ) : null}
    </div>
  )

  return (
    <div className="reports-stage-filter" ref={triggerRef}>
      <div
        className={`chip chip--menu reports-stage-filter__control${selected ? ' chip--active reports-stage-filter__control--active' : ''}`}
      >
        <button
          type="button"
          className="reports-stage-filter__label"
          aria-pressed={selected}
          onClick={() => {
            if (!selected) onSelect()
            setOpen(false)
          }}
        >
          <span>{label}</span>
          {count > 0 && <span className="chip-counter">{count}</span>}
        </button>
        <button
          type="button"
          className="reports-stage-filter__toggle"
          aria-label="Open stage filter"
          aria-expanded={open}
          aria-haspopup={isMobile ? 'dialog' : 'true'}
          onClick={() => {
            if (!selected) onSelect()
            setOpen((current) => (selected ? !current : true))
          }}
        >
          <CaretDown
            size={14}
            weight="bold"
            aria-hidden
            className={open ? 'filter-menu__caret filter-menu__caret--open' : 'filter-menu__caret'}
          />
        </button>
      </div>

      {selected && open && !isMobile
        ? createPortal(
            <div
              ref={cardRef}
              className="reports-stage-filter__card"
              role="group"
              aria-label="In progress stages"
              style={{ top: cardPos.top, left: cardPos.left }}
            >
              {options}
            </div>,
            document.body,
          )
        : null}

      {selected && isMobile ? (
        <ResponsiveSheetModal isOpen={open} onClose={() => setOpen(false)} title="In progress">
          {options}
        </ResponsiveSheetModal>
      ) : null}
    </div>
  )
}
