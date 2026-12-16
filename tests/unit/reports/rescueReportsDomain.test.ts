import { describe, it, expect, vi } from 'vitest'
import {
  createRescueReport,
  updateReportStage,
  completeReportWithDisposition,
  generateReportNumber,
  getRescueReports,
  getRescueReportById,
  updateReportLegalNotes,
  archiveRescueReport,
  deduplicateReportNumbers,
  createAnimalFromRescueReport,
  updateRescueReport,
  formatIntakeSourceLabel,
  recoverStaleUploadingReportPhotos,
  INTAKE_SOURCE_LABELS,
  type CreateRescueReportInput,
  type IntakeSource,
} from '@/features/reports/domain/rescueReports'

describe('rescueReports domain', () => {
  describe('generateReportNumber', () => {
    it('finds maximum existing sequence from getAll and increments', async () => {
      const mockDb = {
        getAll: async () => [
          { report_number: 'PARC-R101' },
          { report_number: 'PARC-R105' },
          { report_number: 'PARC-R103' },
        ],
      } as any
      const code = await generateReportNumber(mockDb, 'PARC')
      expect(code).toBe('PARC-R106')
    })

    it('starts at R101 when getAll returns empty list', async () => {
      const mockDb = {
        getAll: async () => [],
      } as any
      const code = await generateReportNumber(mockDb, 'PARC')
      expect(code).toBe('PARC-R101')
    })

    it('generates sequential report numbers with prefix via count fallback', async () => {
      const mockDb = {
        getOptional: async () => ({ count: 5 }),
      } as any
      const code = await generateReportNumber(mockDb, 'PARC')
      expect(code).toBe('PARC-R106')
    })

    it('starts at R101 when no existing reports count is 0', async () => {
      const mockDb = {
        getOptional: async () => ({ count: 0 }),
      } as any
      const code = await generateReportNumber(mockDb, 'TOSC')
      expect(code).toBe('TOSC-R101')
    })

    it('handles null result from count query gracefully', async () => {
      const mockDb = {
        getOptional: async () => null,
      } as any
      const code = await generateReportNumber(mockDb, 'KWS')
      expect(code).toBe('KWS-R101')
    })
  })

  describe('createRescueReport', () => {
    it('creates an emergency report with logged stage and confidential reporter', async () => {
      let executedSql = ''
      let executedParams: any[] = []
      const mockDb = {
        execute: async (sql: string, params: any[]) => {
          executedSql = sql
          executedParams = params
        },
      } as any

      const input: CreateRescueReportInput = {
        orgId: 'org-1',
        reportNumber: 'PARC-R106',
        species: 'donkey',
        chiefComplaint: 'Collapsed under cart',
        locationArea: 'Burns Road',
        locationLandmark: 'Opposite Fresco',
        reporterName: 'Usman Ali',
        reporterPhone: '0300-1234567',
      }

      const report = await createRescueReport(mockDb, input)

      expect(report.id).toBeDefined()
      expect(report.org_id).toBe('org-1')
      expect(report.report_number).toBe('PARC-R106')
      expect(report.status).toBe('logged')
      expect(report.category).toBe('emergency')
      expect(report.species).toBe('donkey')
      expect(report.chief_complaint).toBe('Collapsed under cart')
      expect(report.location_area).toBe('Burns Road')
      expect(report.location_landmark).toBe('Opposite Fresco')
      expect(report.reporter_name).toBe('Usman Ali')
      expect(report.reporter_phone).toBe('0300-1234567')
      expect(report.stage_logged_at).toBeDefined()
      expect(report.created_at).toBeDefined()
      expect(report.updated_at).toBeDefined()

      expect(executedSql).toContain('INSERT INTO rescue_reports')
      expect(executedParams).toContain('org-1')
      expect(executedParams).toContain('PARC-R106')
      expect(executedParams).toContain('emergency')
      expect(executedParams).toContain('logged')
      expect(executedParams).toContain('donkey')
    })

    it('trims inputs and handles optional landmarks and phones', async () => {
      let executedParams: any[] = []
      const mockDb = {
        execute: async (_sql: string, params: any[]) => {
          executedParams = params
        },
      } as any

      const report = await createRescueReport(mockDb, {
        orgId: 'org-1',
        reportNumber: 'PARC-R101',
        species: ' cat ',
        chiefComplaint: ' Injured paw ',
        locationArea: ' DHA Phase 5 ',
      })

      expect(report.species).toBe('cat')
      expect(report.chief_complaint).toBe('Injured paw')
      expect(report.location_area).toBe('DHA Phase 5')
      expect(report.location_landmark).toBeNull()
      expect(report.reporter_name).toBeNull()
      expect(report.reporter_phone).toBeNull()
      expect(executedParams).toContain('cat')
    })
  })

  describe('updateReportStage', () => {
    it('transitions report stage cleanly to dispatched and updates stage timestamp', async () => {
      let executedSql = ''
      let executedParams: any[] = []
      const mockDb = {
        execute: async (sql: string, params: any[]) => {
          executedSql = sql
          executedParams = params
        },
      } as any

      await updateReportStage(mockDb, 'rep-1', 'dispatched')

      expect(executedSql).toContain('UPDATE rescue_reports')
      expect(executedSql).toContain('stage_dispatched_at')
      expect(executedParams).toContain('dispatched')
      expect(executedParams).toContain('rep-1')
    })

    it('transitions report stage to accepted and updates stage_accepted_at', async () => {
      let executedSql = ''
      let executedParams: any[] = []
      const mockDb = {
        execute: async (sql: string, params: any[]) => {
          executedSql = sql
          executedParams = params
        },
      } as any

      await updateReportStage(mockDb, 'rep-1', 'accepted')

      expect(executedSql).toContain('stage_accepted_at')
      expect(executedParams).toContain('accepted')
    })

    it('transitions report stage to cancelled without breaking', async () => {
      let executedSql = ''
      let executedParams: any[] = []
      const mockDb = {
        execute: async (sql: string, params: any[]) => {
          executedSql = sql
          executedParams = params
        },
      } as any

      await updateReportStage(mockDb, 'rep-1', 'cancelled')

      expect(executedSql).toContain('UPDATE rescue_reports')
      expect(executedParams).toContain('cancelled')
    })
  })

  describe('completeReportWithDisposition', () => {
    it('sets spot_released disposition and marks status attended', async () => {
      let executedSql = ''
      let executedParams: any[] = []
      const mockDb = {
        execute: async (sql: string, params: any[]) => {
          executedSql = sql
          executedParams = params
        },
      } as any

      await completeReportWithDisposition(mockDb, 'rep-1', 'spot_released')

      expect(executedSql).toContain('UPDATE rescue_reports')
      expect(executedSql).toContain('disposition_type')
      expect(executedSql).toContain('stage_attended_at')
      expect(executedParams).toContain('attended')
      expect(executedParams).toContain('spot_released')
      expect(executedParams).toContain('rep-1')
    })

    it('sets admitted_shelter disposition with animalId link', async () => {
      let executedSql = ''
      let executedParams: any[] = []
      const mockDb = {
        execute: async (sql: string, params: any[]) => {
          executedSql = sql
          executedParams = params
        },
      } as any

      await completeReportWithDisposition(mockDb, 'rep-1', 'admitted_shelter', 'animal-99')

      expect(executedSql).toContain('animal_id')
      expect(executedParams).toContain('admitted_shelter')
      expect(executedParams).toContain('animal-99')
    })
  })

  describe('getRescueReports and getRescueReportById', () => {
    it('queries reports with filter for org', async () => {
      let executedSql = ''
      let executedParams: any[] = []
      const mockDb = {
        getAll: async (sql: string, params: any[]) => {
          executedSql = sql
          executedParams = params
          return [{ id: 'rep-1', org_id: 'org-1', report_number: 'PARC-R105' }]
        },
      } as any

      const results = await getRescueReports(mockDb, 'org-1', 'new')

      expect(results).toHaveLength(1)
      expect(executedSql).toContain('SELECT * FROM rescue_reports WHERE org_id = ?')
      expect(executedSql).toContain("status = 'logged'")
      expect(executedParams).toContain('org-1')
    })

    it('queries reports with in_progress filter', async () => {
      let executedSql = ''
      const mockDb = {
        getAll: async (sql: string) => {
          executedSql = sql
          return []
        },
      } as any

      await getRescueReports(mockDb, 'org-1', 'in_progress')
      expect(executedSql).toContain("status IN ('accepted', 'dispatched')")
    })

    it('queries reports with completed filter', async () => {
      let executedSql = ''
      const mockDb = {
        getAll: async (sql: string) => {
          executedSql = sql
          return []
        },
      } as any

      await getRescueReports(mockDb, 'org-1', 'completed')
      expect(executedSql).toContain("status IN ('attended', 'cancelled')")
    })

    it('fetches report by id with getOptional', async () => {
      let executedSql = ''
      let executedParams: any[] = []
      const mockDb = {
        getOptional: async (sql: string, params: any[]) => {
          executedSql = sql
          executedParams = params
          return { id: 'rep-1', report_number: 'PARC-R101' }
        },
      } as any

      const report = await getRescueReportById(mockDb, 'rep-1')
      expect(report).not.toBeNull()
      expect(report?.id).toBe('rep-1')
      expect(executedSql).toContain('SELECT * FROM rescue_reports WHERE id = ?')
      expect(executedParams).toContain('rep-1')
    })
  })

  describe('updateReportLegalNotes', () => {
    it('executes SQL update with trimmed legal notes and updated_at', async () => {
      let executedSql = ''
      let executedParams: any[] = []
      const mockDb = {
        execute: async (sql: string, params?: any[]) => {
          executedSql = sql
          executedParams = params || []
        },
      } as any

      await updateReportLegalNotes(mockDb, 'rep-1', '  Warning notice served to tenant  ')
      expect(executedSql).toContain('UPDATE rescue_reports SET legal_notes = ?, updated_at = ? WHERE id = ?')
      expect(executedParams[0]).toBe('Warning notice served to tenant')
      expect(executedParams[2]).toBe('rep-1')
    })
  })

  describe('deduplicateReportNumbers', () => {
    it('re-sequences duplicate legacy report numbers', async () => {
      const executeCalls: { sql: string; params?: any[] }[] = []
      const mockDb = {
        getAll: async () => [
          { id: 'r1', report_number: 'MS-R101', created_at: '2026-10-22T17:42:00Z' },
          { id: 'r2', report_number: 'MS-R101', created_at: '2026-10-22T18:25:00Z' },
          { id: 'r3', report_number: 'MS-R102', created_at: '2026-10-22T20:08:00Z' },
        ],
        execute: async (sql: string, params?: any[]) => {
          executeCalls.push({ sql, params })
        },
      } as any

      await deduplicateReportNumbers(mockDb, 'org-1')

      // The duplicate r2 should be updated to MS-R103
      expect(executeCalls).toHaveLength(1)
      expect(executeCalls[0].sql).toContain('UPDATE rescue_reports SET report_number = ? WHERE id = ?')
      expect(executeCalls[0].params).toEqual(['MS-R103', 'r2'])
    })

    it('does nothing when there are no duplicates', async () => {
      const executeCalls: any[] = []
      const mockDb = {
        getAll: async () => [
          { id: 'r1', report_number: 'MS-R101', created_at: '2026-10-22T17:42:00Z' },
          { id: 'r2', report_number: 'MS-R102', created_at: '2026-10-22T18:25:00Z' },
        ],
        execute: async (sql: string, params?: any[]) => {
          executeCalls.push({ sql, params })
        },
      } as any

      await deduplicateReportNumbers(mockDb, 'org-1')
      expect(executeCalls).toHaveLength(0)
    })
  })

  describe('archiveRescueReport and filtering', () => {
    it('sets archived = 1 and updates timestamp', async () => {
      const executeCalls: { sql: string; params?: any[] }[] = []
      const mockDb = {
        getAll: async () => [
          { name: 'life_stage' },
          { name: 'intake_source' },
          { name: 'animal_count' },
          { name: 'group_breakdown' },
          { name: 'archived' },
        ],
        execute: async (sql: string, params?: any[]) => {
          executeCalls.push({ sql, params })
        },
      } as any

      await archiveRescueReport(mockDb, 'rep-123')
      const updateCall = executeCalls.find((c) => c.sql.includes('UPDATE rescue_reports SET archived = 1'))
      expect(updateCall).toBeDefined()
      expect(updateCall?.params?.[1]).toBe('rep-123')
    })

    it('filters out archived reports in getRescueReports and getRescueReportById', async () => {
      let capturedGetAllSql = ''
      let capturedGetOptionalSql = ''
      const mockDb = {
        getAll: async (sql: string) => {
          capturedGetAllSql = sql
          return []
        },
        getOptional: async (sql: string) => {
          capturedGetOptionalSql = sql
          return null
        },
      } as any

      await getRescueReports(mockDb, 'org-1')
      expect(capturedGetAllSql).toContain('(archived IS NULL OR archived = 0)')

      await getRescueReportById(mockDb, 'rep-123')
      expect(capturedGetOptionalSql).toContain('(archived IS NULL OR archived = 0)')
    })
  })

  describe('createAnimalFromRescueReport', () => {
    it('creates primary animal and companions with correct individual species when report.species is mixed', async () => {
      const createdAnimals: any[] = []
      const linkedRelationships: any[] = []

      const mockDb = {
        getAll: async (sql: string) => {
          if (sql.includes('animal_statuses')) {
            return [{ id: 'status-intake', label: 'Intake', sort_order: 1, counts_as_in_care: 1 }]
          }
          if (sql.includes('SELECT shelter_code FROM animals')) {
            return []
          }
          if (sql.includes('SELECT name FROM pragma_table_info')) {
            return []
          }
          if (sql.includes('SELECT * FROM animal_photos')) {
            return []
          }
          return []
        },
        getOptional: async (sql: string, params?: any[]) => {
          if (sql.includes('SELECT id, prefix, name FROM orgs')) {
            return { id: 'org-1', prefix: 'PARC', name: 'Test Org' }
          }
          if (sql.includes('FROM animals') && params?.[0]) {
            const found = createdAnimals.find((a) => a.id === params[0])
            return found ? { ...found, status_label: 'Intake' } : null
          }
          return null
        },
        writeTransaction: async (cb: any) => cb(mockDb),
        execute: async (sql: string, params?: any[]) => {
          if (sql.includes('INSERT INTO animals')) {
            createdAnimals.push({
              id: params?.[0],
              org_id: params?.[1],
              shelter_code: params?.[2],
              species: params?.[4],
              life_stage: params?.[13],
            })
          }
          if (sql.includes('INSERT INTO animal_relationships')) {
            linkedRelationships.push({
              animal_id: params?.[2],
              related_animal_id: params?.[3],
              relationship_type: params?.[4],
            })
          }
        },
      } as any

      const mockReport: any = {
        id: 'rep-mixed',
        org_id: 'org-1',
        report_number: 'PARC-R101',
        species: 'mixed',
        life_stage: 'adult',
        status: 'attended',
        city: 'Lahore',
        location_area: 'Gulberg',
        location_landmark: null,
        group_breakdown: JSON.stringify([
          { count: 1, species: 'dog', lifeStage: 'adult' },
          { count: 1, species: 'cat', lifeStage: 'adult' },
        ]),
      }

      await createAnimalFromRescueReport(mockDb, mockReport)

      expect(createdAnimals).toHaveLength(2)
      // Primary animal is dog, not mixed
      expect(createdAnimals[0].species).toBe('dog')
      // Companion is cat, not mixed
      expect(createdAnimals[1].species).toBe('cat')
      // Mixed report cannot infer relationships between differing species
      expect(linkedRelationships).toHaveLength(0)
    })

    it('creates pairwise sibling relationships between all littermates in a multi-animal litter', async () => {
      const createdAnimals: any[] = []
      const linkedRelationships: any[] = []

      const mockDb = {
        getAll: async (sql: string) => {
          if (sql.includes('animal_statuses')) {
            return [{ id: 'status-intake', label: 'Intake', sort_order: 1, counts_as_in_care: 1 }]
          }
          if (sql.includes('SELECT shelter_code FROM animals')) {
            return []
          }
          if (sql.includes('SELECT name FROM pragma_table_info')) {
            return []
          }
          if (sql.includes('SELECT * FROM animal_photos')) {
            return []
          }
          return []
        },
        getOptional: async (sql: string, params?: any[]) => {
          if (sql.includes('SELECT id, prefix, name FROM orgs')) {
            return { id: 'org-1', prefix: 'PARC', name: 'Test Org' }
          }
          if (sql.includes('FROM animals') && params?.[0]) {
            const found = createdAnimals.find((a) => a.id === params[0])
            return found ? { ...found, status_label: 'Intake' } : null
          }
          return null
        },
        writeTransaction: async (cb: any) => cb(mockDb),
        execute: async (sql: string, params?: any[]) => {
          if (sql.includes('INSERT INTO animals')) {
            createdAnimals.push({
              id: params?.[0],
              org_id: params?.[1],
              shelter_code: params?.[2],
              species: params?.[4],
              life_stage: params?.[13],
            })
          }
          if (sql.includes('INSERT INTO animal_relationships')) {
            linkedRelationships.push({
              animal_id: params?.[2],
              related_animal_id: params?.[3],
              relationship_type: params?.[4],
            })
          }
        },
      } as any

      const mockReport: any = {
        id: 'rep-litter',
        org_id: 'org-1',
        report_number: 'PARC-R102',
        species: 'dog',
        life_stage: 'child',
        status: 'attended',
        city: 'Lahore',
        location_area: 'Gulberg',
        location_landmark: null,
        group_breakdown: JSON.stringify([
          { count: 3, species: 'dog', lifeStage: 'child' },
        ]),
      }

      await createAnimalFromRescueReport(mockDb, mockReport)

      // 3 puppies created
      expect(createdAnimals).toHaveLength(3)
      expect(createdAnimals.every((a) => a.species === 'dog')).toBe(true)

      // Pairwise full mesh: (0,1), (0,2), (1,2) -> 3 pairs * 2 directions = 6 relationship rows
      expect(linkedRelationships).toHaveLength(6)

      // Animal 0 is linked to Animal 1 and Animal 2
      const animal0Relations = linkedRelationships.filter((r) => r.animal_id === createdAnimals[0].id)
      expect(animal0Relations).toHaveLength(2)
      expect(animal0Relations.map((r) => r.related_animal_id)).toContain(createdAnimals[1].id)
      expect(animal0Relations.map((r) => r.related_animal_id)).toContain(createdAnimals[2].id)

      // Animal 1 is linked to Animal 0 and Animal 2
      const animal1Relations = linkedRelationships.filter((r) => r.animal_id === createdAnimals[1].id)
      expect(animal1Relations).toHaveLength(2)
      expect(animal1Relations.map((r) => r.related_animal_id)).toContain(createdAnimals[0].id)
      expect(animal1Relations.map((r) => r.related_animal_id)).toContain(createdAnimals[2].id)

      // Animal 2 is linked to Animal 0 and Animal 1
      const animal2Relations = linkedRelationships.filter((r) => r.animal_id === createdAnimals[2].id)
      expect(animal2Relations).toHaveLength(2)
      expect(animal2Relations.map((r) => r.related_animal_id)).toContain(createdAnimals[0].id)
      expect(animal2Relations.map((r) => r.related_animal_id)).toContain(createdAnimals[1].id)
    })
  })

  describe('updateRescueReport partial updates', () => {
    function mockDbForUpdate() {
      const execute = vi.fn(async (_sql: string, _params?: unknown[]) => {})
      return {
        execute,
        getAll: vi.fn(async () => [
          { name: 'life_stage' },
          { name: 'city' },
          { name: 'latitude' },
          { name: 'longitude' },
          { name: 'reporter_cnic' },
          { name: 'legal_notes' },
          { name: 'intake_source' },
          { name: 'animal_count' },
          { name: 'group_breakdown' },
          { name: 'archived' },
        ]),
        getOptional: vi.fn(async () => null),
      }
    }

    it('linking animalId alone does not null reporter or landmark fields', async () => {
      const db = mockDbForUpdate()
      await updateRescueReport(db as any, 'report-walk-in', { animalId: 'animal-1' })

      const updateCall = db.execute.mock.calls.find((c) =>
        String(c[0]).includes('UPDATE rescue_reports'),
      ) as [string, unknown[]] | undefined
      expect(updateCall).toBeDefined()
      const sql = updateCall![0]
      const params = updateCall![1]

      expect(sql).toContain('animal_id = ?')
      expect(sql).toContain('updated_at = ?')
      expect(sql).not.toContain('reporter_name')
      expect(sql).not.toContain('reporter_phone')
      expect(sql).not.toContain('reporter_cnic')
      expect(sql).not.toContain('location_landmark')
      expect(sql).not.toContain('latitude')
      expect(sql).not.toContain('longitude')
      expect(sql).not.toContain('group_breakdown')
      expect(sql).not.toContain('category')
      expect(params).toEqual([
        'animal-1',
        expect.any(String),
        'report-walk-in',
      ])
    })

    it('preserves reporter fields across walk-in create then animal-link update', async () => {
      const executeCalls: { sql: string; params?: unknown[] }[] = []
      const db = {
        execute: async (sql: string, params?: unknown[]) => {
          executeCalls.push({ sql, params })
        },
        getAll: async () => [
          { name: 'life_stage' },
          { name: 'city' },
          { name: 'latitude' },
          { name: 'longitude' },
          { name: 'reporter_cnic' },
          { name: 'legal_notes' },
          { name: 'intake_source' },
          { name: 'animal_count' },
          { name: 'group_breakdown' },
          { name: 'archived' },
        ],
        getOptional: async () => null,
      } as any

      const report = await createRescueReport(db, {
        orgId: 'org-1',
        reportNumber: 'TEST-R501',
        species: 'dog',
        chiefComplaint: 'Limping',
        locationArea: 'Test Area',
        reporterName: 'Walk-in Reporter',
        reporterPhone: '0300-0000000',
        reporterCnic: '00000-0000000-0',
        intakeSource: 'walk_in',
        status: 'attended',
        dispositionType: 'admitted_shelter',
      })

      expect(report.reporter_name).toBe('Walk-in Reporter')
      expect(report.reporter_phone).toBe('0300-0000000')
      expect(report.reporter_cnic).toBe('00000-0000000-0')

      await updateRescueReport(db, report.id, { animalId: 'animal-linked' })

      const linkUpdate = executeCalls.find(
        (c) => c.sql.includes('UPDATE rescue_reports') && c.sql.includes('animal_id = ?'),
      )
      expect(linkUpdate).toBeDefined()
      expect(linkUpdate?.sql).not.toContain('reporter_name')
      expect(linkUpdate?.sql).not.toContain('reporter_phone')
      expect(linkUpdate?.sql).not.toContain('reporter_cnic')
      expect(linkUpdate?.params?.[0]).toBe('animal-linked')
    })

    it('writes reporter fields when they are explicitly provided', async () => {
      const db = mockDbForUpdate()
      await updateRescueReport(db as any, 'report-edit', {
        reporterName: 'Edited Name',
        reporterPhone: '0311-1111111',
        reporterCnic: null,
        locationLandmark: null,
      })

      const updateCall = db.execute.mock.calls.find((c) =>
        String(c[0]).includes('UPDATE rescue_reports'),
      ) as [string, unknown[]] | undefined
      expect(updateCall).toBeDefined()
      const sql = updateCall![0]
      const params = updateCall![1]

      expect(sql).toContain('location_landmark = ?')
      expect(sql).toContain('reporter_name = ?')
      expect(sql).toContain('reporter_phone = ?')
      expect(sql).toContain('reporter_cnic = ?')
      expect(params).toEqual([
        null, // location_landmark cleared
        'Edited Name',
        '0311-1111111',
        null, // reporter_cnic cleared
        expect.any(String),
        'report-edit',
      ])
    })
  })

  describe('formatIntakeSourceLabel', () => {
    it('covers every IntakeSource including walk-in and direct_intake', () => {
      const sources: IntakeSource[] = [
        'citizen',
        'walk_in',
        'direct_intake',
        'rescue_1122',
        'field_patrol',
        'partner_transfer',
      ]
      for (const source of sources) {
        expect(INTAKE_SOURCE_LABELS[source]).toBeTruthy()
        expect(formatIntakeSourceLabel(source)).toBe(INTAKE_SOURCE_LABELS[source])
      }
      expect(formatIntakeSourceLabel('walk_in')).toBe('Walk-in / Direct')
      expect(formatIntakeSourceLabel('direct_intake')).toBe('Walk-in / Direct')
      expect(formatIntakeSourceLabel('citizen')).toBe('Citizen Call')
      expect(formatIntakeSourceLabel(null)).toBe('Citizen Call')
      expect(formatIntakeSourceLabel('unknown')).toBe('Citizen Call')
    })
  })

  describe('recoverStaleUploadingReportPhotos', () => {
    it('resets stale uploading rows without r2_key to pending and marks rows with r2_key as uploaded', async () => {
      const execute = vi.fn().mockResolvedValue({})
      const mockDb = {
        getAll: vi.fn().mockResolvedValue([
          { id: 'photo-1', r2_key: null },
          { id: 'photo-2', r2_key: 'https://cdn.example.com/org/reports/r1/photo-2.jpg' },
        ]),
        execute,
      } as any

      const count = await recoverStaleUploadingReportPhotos(mockDb)
      expect(count).toBe(2)
      expect(execute).toHaveBeenCalledWith(
        `UPDATE report_photos SET upload_state = 'pending' WHERE id = ?`,
        ['photo-1'],
      )
      expect(execute).toHaveBeenCalledWith(
        `UPDATE report_photos SET upload_state = 'uploaded', local_only = 0 WHERE id = ?`,
        ['photo-2'],
      )
    })
  })
})

