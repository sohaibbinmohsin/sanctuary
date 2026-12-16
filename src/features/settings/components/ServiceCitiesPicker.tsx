import { X } from '@phosphor-icons/react'
import { getAllSupportedCities } from '@/features/reports/domain/pakistanLocations'
import { SelectField } from '@/shared/ui/SelectField'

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
        <div className="city-chips">
          {safeSelected.map((city) => (
            <span key={city} className="city-chip">
              <span>{city}</span>
              {!disabled ? (
                <button
                  type="button"
                  className="city-chip__remove"
                  aria-label={`Remove ${city}`}
                  onClick={() => handleRemove(city)}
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
        <SelectField
          label="Add service city"
          hideLabel
          value=""
          placeholder="+ Add a city…"
          options={available.map((city) => ({ value: city, label: city }))}
          onChange={(city) => {
            if (city) handleAdd(city)
          }}
        />
      ) : null}
    </div>
  )
}
