import { useState } from 'react'
import { Check, Crosshair, NavigationArrow } from '@phosphor-icons/react'
import {
  PAKISTAN_CITIES,
  getAreasForCity,
  reverseGeocodeCoordinates,
  isCentroidCoordinates,
} from '@/features/reports/domain/pakistanLocations'
import { ReportLocationMap } from '@/features/reports/components/ReportLocationMap'
import { requestCurrentPosition } from '@/features/reports/domain/coordinates'

export type LossLocationValue = {
  city: string
  locationArea: string
  locationLandmark: string
  latitude: number | null
  longitude: number | null
}

type LossLocationFieldsProps = {
  value: LossLocationValue
  onChange: (patch: Partial<LossLocationValue>) => void
}

export function LossLocationFields({ value, onChange }: LossLocationFieldsProps) {
  const [detectingGps, setDetectingGps] = useState(false)
  const [gpsError, setGpsError] = useState<string | null>(null)
  const sortedCities = [...PAKISTAN_CITIES].sort((a, b) => a.localeCompare(b))
  const cityAreas = getAreasForCity(value.city)
  const hasCoords = value.latitude != null && value.longitude != null

  async function handleUseCurrentLocation() {
    setDetectingGps(true)
    setGpsError(null)
    try {
      const pos = await requestCurrentPosition()
      const geocoded = reverseGeocodeCoordinates({
        latitude: pos.latitude,
        longitude: pos.longitude,
      })
      onChange({
        latitude: pos.latitude,
        longitude: pos.longitude,
        city: geocoded?.cityName || value.city,
        locationArea: geocoded?.areaName || value.locationArea.trim() || 'Current location',
      })
    } catch (err) {
      setGpsError(err instanceof Error ? err.message : 'Could not detect current location.')
    } finally {
      setDetectingGps(false)
    }
  }

  function handleMapPinMove({ latitude, longitude }: { latitude: number; longitude: number }) {
    const geo = reverseGeocodeCoordinates({ latitude, longitude })
    onChange({
      latitude,
      longitude,
      ...(geo
        ? {
            city: geo.cityName,
            locationArea: geo.areaName || value.locationArea || 'Current location',
          }
        : {}),
    })
  }

  return (
    <div className="loss-report__location">
      <button
        type="button"
        className="public-report__loc-choice-btn"
        onClick={handleUseCurrentLocation}
        disabled={detectingGps}
      >
        <span className="public-report__loc-choice-title">
          <NavigationArrow size={18} weight="bold" aria-hidden />
          <span>{detectingGps ? 'Detecting location...' : 'Use current location'}</span>
        </span>
        <span className="public-report__loc-choice-sub">1-tap automatic location</span>
      </button>

      {gpsError ? <span className="public-report__error">{gpsError}</span> : null}

      {hasCoords ? (
        <div className="public-report__loc-confirmed-card">
          <div className="public-report__loc-confirmed-header">
            <span className="public-report__loc-confirmed-title">
              <Check size={16} weight="bold" aria-hidden /> Location confirmed
            </span>
          </div>
          <div className="public-report__map-wrap">
            <ReportLocationMap
              latitude={value.latitude!}
              longitude={value.longitude!}
              areaName={value.locationArea}
              landmark={value.locationLandmark}
              isCentroid={isCentroidCoordinates(
                value.latitude!,
                value.longitude!,
                value.locationArea,
                value.city,
              )}
              onLocationChange={handleMapPinMove}
            />
          </div>
          <p className="public-report__hint" style={{ margin: 0 }}>
            Move the map under the pin to adjust the exact spot.
          </p>
        </div>
      ) : null}

      <div className="public-report__field">
        <label htmlFor="loss-city" className="public-report__label">
          City
        </label>
        <select
          id="loss-city"
          className="public-report__select"
          value={value.city}
          onChange={(e) => onChange({ city: e.target.value })}
        >
          {sortedCities.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </select>
      </div>

      <div className="public-report__field">
        <label htmlFor="loss-area" className="public-report__label">
          Area or Neighborhood
        </label>
        <input
          id="loss-area"
          type="text"
          list="loss-area-suggestions"
          className="public-report__input"
          placeholder="e.g. Gulberg III, DHA Phase 5, Saddar"
          value={value.locationArea}
          onChange={(e) => onChange({ locationArea: e.target.value })}
        />
        <datalist id="loss-area-suggestions">
          {cityAreas.map((area) => (
            <option key={area} value={area} />
          ))}
        </datalist>
      </div>

      <div className="public-report__field">
        <label htmlFor="loss-landmark" className="public-report__label">
          Specific landmark or street (optional)
        </label>
        <input
          id="loss-landmark"
          type="text"
          className="public-report__input"
          placeholder="e.g. Near Kalma Chowk underpass, opposite bakery"
          value={value.locationLandmark}
          onChange={(e) => onChange({ locationLandmark: e.target.value })}
        />
      </div>

      {hasCoords ? (
        <p className="loss-report__hint">
          <Crosshair size={14} weight="bold" aria-hidden /> {value.latitude!.toFixed(5)},{' '}
          {value.longitude!.toFixed(5)}
        </p>
      ) : null}
    </div>
  )
}
