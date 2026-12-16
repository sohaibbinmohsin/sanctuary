import { X } from '@phosphor-icons/react'
import { getAllSupportedCities } from '@/features/reports/domain/pakistanLocations'

export type ServiceCitiesPickerProps = {
  selectedCities: string[]
  onChange: (cities: string[]) => void
  disabled?: boolean
}

export function ServiceCitiesPicker({
  selectedCities = [],
  onChange,
  disabled = false,
}: ServiceCitiesPickerProps) {
  const safeSelected = Array.isArray(selectedCities) ? selectedCities : []
  const allCities = getAllSupportedCities()
  const available = allCities.filter(
    (c) => !safeSelected.some((s) => s.toLowerCase() === c.toLowerCase()),
  )

  function handleAdd(city: string) {
    const clean = city.trim()
    if (!clean) return
    if (safeSelected.some((s) => s.toLowerCase() === clean.toLowerCase())) return
    onChange([...safeSelected, clean])
  }

  function handleRemove(city: string) {
    onChange(safeSelected.filter((c) => c !== city))
  }

  return (
    <div className="stack stack--tight">
      {safeSelected.length > 0 ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          {safeSelected.map((city) => (
            <span
              key={city}
              className="chip"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                paddingRight: '0.4rem',
              }}
            >
              <span>{city}</span>
              {!disabled ? (
                <button
                  type="button"
                  aria-label={`Remove ${city}`}
                  onClick={() => handleRemove(city)}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    color: 'inherit',
                  }}
                >
                  <X size={13} weight="bold" aria-hidden />
                </button>
              ) : null}
            </span>
          ))}
        </div>
      ) : (
        <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
          No service cities selected yet.
        </p>
      )}

      {!disabled && available.length > 0 ? (
        <select
          aria-label="Add service city"
          className="field__input"
          value=""
          onChange={(e) => {
            if (e.target.value) handleAdd(e.target.value)
          }}
        >
          <option value="">+ Add a city...</option>
          {available.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </select>
      ) : null}
    </div>
  )
}
