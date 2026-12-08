import kemDelta from './fixtures/rippled-kem-delta.json'
import quantumDelta from './fixtures/rippled-quantum-delta.json'
import uovDelta from './fixtures/rippled-uov-delta.json'
import definitions from '../src/enums/definitions.json'

// Each fixture holds the entries one rippled xrplf/<feature> branch adds over
// its base. A new branch adds its own rippled-<feature>-delta.json, and this
// test must import it and list it in `deltas`.
interface Delta {
  TYPES?: Record<string, number>
  TRANSACTION_TYPES?: Record<string, number>
  LEDGER_ENTRY_TYPES?: Record<string, number>
  TRANSACTION_RESULTS?: Record<string, number>
  FIELDS?: Array<[string, Record<string, unknown>]>
}

const MAPS = [
  'TYPES',
  'TRANSACTION_TYPES',
  'LEDGER_ENTRY_TYPES',
  'TRANSACTION_RESULTS',
] as const

const deltas: Array<[string, Delta]> = [
  ['rippled-quantum-delta.json', quantumDelta],
  // JSON imports type FIELDS entries as arrays, not as [name, field] pairs
  ['rippled-uov-delta.json', uovDelta as unknown as Delta],
  ['rippled-kem-delta.json', kemDelta as unknown as Delta],
]
const maps = definitions as unknown as Record<string, Record<string, number>>
const fields = new Map(
  (definitions.FIELDS as Array<[string, Record<string, unknown>]>).map(
    ([name, field]) => [name, field],
  ),
)

describe('definitions.json carries every rippled feature branch entry', function () {
  it('finds at least one delta fixture', function () {
    expect(deltas.length).toBeGreaterThan(0)
  })

  it('has every delta entry at the same value', function () {
    for (const [name, delta] of deltas) {
      for (const map of MAPS) {
        for (const [key, value] of Object.entries(delta[map] ?? {})) {
          expect([name, map, key, maps[map][key]]).toEqual([
            name,
            map,
            key,
            value,
          ])
        }
      }
      for (const [field, value] of delta.FIELDS ?? []) {
        expect([name, field, fields.get(field)]).toEqual([name, field, value])
      }
    }
  })
})
