import { encode, decode } from '../src'
import { BinaryParser } from '../src/serdes/binary-parser'
import { coreTypes } from '../src/types'

const { PathSet } = coreTypes

describe('PathSet / Hop', () => {
  const ACCOUNT = 'rsjFqp7jgizfFrfJRmAr7TQXY8E78TFFxr'
  const HOP_ISSUER = 'rPT1Sjq2YGrBMTttX4GZHjKu9dyfzbpAYe'
  // A 4-byte sequence followed by the 20-byte AccountID of ACCOUNT.
  const MPT_ID = '00000001' + 'AA'.repeat(20)

  function baseTx(
    overrides: Record<string, unknown> = {},
  ): Record<string, unknown> {
    return {
      TransactionType: 'Payment',
      Account: ACCOUNT,
      Destination: HOP_ISSUER,
      Amount: { currency: 'USD', issuer: HOP_ISSUER, value: '1' },
      Sequence: 1,
      Fee: '12',
      SigningPubKey: '',
      Flags: 0,
      Paths: [[{ account: HOP_ISSUER }]],
      ...overrides,
    }
  }

  function accountHex(classicAddress: string): string {
    // The Account field is header 8114 followed by the 20-byte AccountID.
    const encoded = encode({ ...baseTx(), Account: classicAddress })
    const idx = encoded.indexOf('8114')
    return encoded.slice(idx + 4, idx + 4 + 40)
  }

  it('round-trips an MPT path hop', () => {
    const tx = baseTx({ Paths: [[{ mpt_issuance_id: MPT_ID }]] })
    const decoded = decode(encode(tx)) as Record<string, unknown>

    expect(decoded.Account).toBe(ACCOUNT)
    expect(decoded.Paths).toEqual([[{ mpt_issuance_id: MPT_ID }]])
  })

  it('round-trips an MPT path hop with its issuer', () => {
    const mptId = '00000001' + accountHex(HOP_ISSUER)
    const tx = baseTx({
      Paths: [[{ mpt_issuance_id: mptId, issuer: HOP_ISSUER }]],
    })
    const decoded = decode(encode(tx)) as Record<string, unknown>

    expect(decoded.Paths).toEqual([
      [{ mpt_issuance_id: mptId, issuer: HOP_ISSUER }],
    ])
  })

  it('rejects an MPT path hop whose issuer differs from the MPT issuer', () => {
    expect(() =>
      encode(
        baseTx({ Paths: [[{ mpt_issuance_id: MPT_ID, issuer: HOP_ISSUER }]] }),
      ),
    ).toThrow(
      new Error(
        'A path hop issuer must match the issuer in its mpt_issuance_id',
      ),
    )
  })

  it('rejects a path hop type byte with an unrecognized bit set', () => {
    const blob = encode(baseTx())
    // Replace the whole account hop (type byte 01 and its AccountID).
    const hop = '01' + accountHex(HOP_ISSUER)
    const idx = blob.indexOf(hop)
    expect(idx).toBeGreaterThan(0)
    const invalid = blob.slice(0, idx) + '80' + blob.slice(idx + hop.length)

    expect(() => decode(invalid)).toThrow(
      new Error('Invalid path hop type byte: 0x80'),
    )
  })

  it('rejects an empty path hop type byte when decoding', () => {
    const hop = '01' + accountHex(HOP_ISSUER)
    const parser = new BinaryParser(hop + 'FF00' + hop + '00')

    expect(() => PathSet.fromParser(parser)).toThrow(
      new Error('Invalid path hop type byte: 0x0'),
    )
  })

  it('rejects a hop with both currency and mpt_issuance_id when encoding', () => {
    expect(() =>
      encode(
        baseTx({
          Paths: [[{ currency: 'USD', mpt_issuance_id: MPT_ID }]],
        }),
      ),
    ).toThrow(
      new Error(
        'Currency and mpt_issuance_id are mutually exclusive in a path hop',
      ),
    )
  })

  it('rejects a hop with both currency and mpt_issuance_id when decoding', () => {
    // 0x50 sets both the currency and MPT bits.
    const parser = new BinaryParser('50' + '00'.repeat(44))

    expect(() => PathSet.fromParser(parser)).toThrow(
      new Error(
        'Currency and mpt_issuance_id are mutually exclusive in a path hop',
      ),
    )
  })

  it('rejects an empty path hop', () => {
    expect(() =>
      encode(baseTx({ Paths: [[{ account: HOP_ISSUER }, {}]] })),
    ).toThrow(
      new Error(
        'A path hop must contain at least one of account, currency, mpt_issuance_id, or issuer',
      ),
    )
  })

  it('rejects an empty PathSet', () => {
    expect(() => encode(baseTx({ Paths: [] }))).toThrow(
      new Error('A PathSet must contain at least one path'),
    )
  })

  // The browser tests run in Jasmine, which has no `it.each`.
  Object.entries({
    only: [[]],
    first: [[], [{ account: HOP_ISSUER }]],
    last: [[{ account: HOP_ISSUER }], []],
  }).forEach(([position, paths]) => {
    it(`rejects a PathSet whose ${position} path is empty`, () => {
      expect(() => encode(baseTx({ Paths: paths }))).toThrow(
        new Error('A path must contain at least one hop'),
      )
    })
  })

  it('round-trips a PathSet with several paths', () => {
    const paths = [
      [{ account: HOP_ISSUER }, { account: ACCOUNT }],
      [{ currency: 'USD', issuer: HOP_ISSUER }],
    ]
    const decoded = decode(encode(baseTx({ Paths: paths })))

    expect(decoded.Paths).toEqual(paths)
  })
})
