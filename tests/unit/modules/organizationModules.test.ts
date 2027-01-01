import { describe, it, expect } from 'vitest'
import {
  parseEnabledModules,
  formatEnabledModules,
  MODULE_PRESETS,
  ALL_MODULE_IDS,
  DEFAULT_MODULE_IDS,
} from '@/shared/domain/modules'

describe('organizationModules', () => {
  it('defaults to sanctuary modules (reports disabled) when raw is null, undefined, or empty', () => {
    const modules = parseEnabledModules(null)
    expect(modules.has('reports')).toBe(false)
    expect(modules.has('animals')).toBe(true)
    expect(modules.has('checklist')).toBe(true)
    expect(modules.has('ledger')).toBe(true)
    expect(modules.has('donors')).toBe(false)
  })

  it('treats donors as a valid module id', () => {
    const modules = parseEnabledModules(JSON.stringify(['animals', 'donors']))
    expect(modules.has('donors')).toBe(true)
    expect(modules.has('animals')).toBe(true)
    expect(modules.has('ledger')).toBe(false)
  })

  it('leaves Donors off when an existing org saved list omits it', () => {
    const modules = parseEnabledModules(
      JSON.stringify(['reports', 'animals', 'checklist', 'ledger']),
    )
    expect(modules.has('ledger')).toBe(true)
    expect(modules.has('donors')).toBe(false)
  })

  it('correctly parses JSON array of modules', () => {
    const modules = parseEnabledModules(JSON.stringify(['animals', 'checklist']))
    expect(modules.has('animals')).toBe(true)
    expect(modules.has('checklist')).toBe(true)
    expect(modules.has('reports')).toBe(false)
    expect(modules.has('ledger')).toBe(false)
  })

  it('formats modules into clean JSON string', () => {
    const json = formatEnabledModules(['animals', 'reports'])
    const parsed = JSON.parse(json)
    expect(parsed).toEqual(['animals', 'reports'])
  })

  it('provides standard presets matching requirements', () => {
    expect(ALL_MODULE_IDS).toEqual([
      'reports',
      'animals',
      'checklist',
      'ledger',
      'donors',
    ])
    expect(DEFAULT_MODULE_IDS).toEqual(['animals', 'checklist', 'ledger'])
    expect(MODULE_PRESETS.full).toEqual([
      'reports',
      'animals',
      'checklist',
      'ledger',
      'donors',
    ])
    expect(MODULE_PRESETS.sanctuary_only).toEqual([
      'animals',
      'checklist',
      'ledger',
      'donors',
    ])
    expect(MODULE_PRESETS.hotline).toEqual(['reports', 'animals'])
    expect(MODULE_PRESETS.clinic).toEqual(['animals', 'checklist'])
  })
})
