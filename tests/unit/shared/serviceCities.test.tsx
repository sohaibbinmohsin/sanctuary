import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import {
  parseServiceCities,
  serializeServiceCities,
} from '@/shared/domain/serviceCities'
import { ServiceCitiesPicker } from '@/features/settings/components/ServiceCitiesPicker'

describe('serviceCities domain & picker', () => {
  it('parses null, string[], JSON string, and Postgres array literals cleanly', () => {
    expect(parseServiceCities(null)).toEqual([])
    expect(parseServiceCities(undefined)).toEqual([])
    expect(parseServiceCities(['Lahore', ' Karachi ', 'Lahore'])).toEqual([
      'Lahore',
      'Karachi',
    ])
    expect(parseServiceCities('["Lahore","Islamabad"]')).toEqual([
      'Lahore',
      'Islamabad',
    ])
    expect(parseServiceCities('{Lahore,"Rawalpindi"}')).toEqual([
      'Lahore',
      'Rawalpindi',
    ])
    expect(serializeServiceCities(['Lahore', 'Lahore', 'Karachi'])).toBe(
      JSON.stringify(['Lahore', 'Karachi']),
    )
  })

  it('allows adding and removing multiple cities in ServiceCitiesPicker', () => {
    const onChange = vi.fn()
    render(
      <ServiceCitiesPicker
        selectedCities={['Lahore']}
        onChange={onChange}
      />,
    )

    expect(screen.getByText('Lahore')).toBeInTheDocument()
    const removeBtn = screen.getByRole('button', { name: 'Remove Lahore' })
    fireEvent.click(removeBtn)
    expect(onChange).toHaveBeenCalledWith([])

    const select = screen.getByRole('combobox', { name: /Add service city/i })
    fireEvent.change(select, { target: { value: 'Karachi' } })
    expect(onChange).toHaveBeenCalledWith(['Lahore', 'Karachi'])
  })
})
