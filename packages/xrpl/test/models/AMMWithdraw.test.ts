/* eslint-disable no-bitwise -- bitwise necessary for enabling flags */

import { AMMWithdrawFlags } from '../../src'
import { validateAMMWithdraw } from '../../src/models/transactions/AMMWithdraw'
import { assertTxIsValid, assertTxValidationError } from '../testUtils'

const assertValid = (tx: any): void => assertTxIsValid(tx, validateAMMWithdraw)
const assertInvalid = (tx: any, message: string): void =>
  assertTxValidationError(tx, validateAMMWithdraw, message)

/**
 * AMMWithdraw Transaction Verification Testing.
 *
 * Providing runtime verification testing for each specific transaction type.
 */
describe('AMMWithdraw', function () {
  it('validates flags when this validator is loaded before the package entry point', () => {
    jest.isolateModules(() => {
      const directModule = jest.requireActual<
        typeof import('../../src/models/transactions/AMMWithdraw')
      >('../../src/models/transactions/AMMWithdraw')
      const tx = {
        TransactionType: 'AMMWithdraw',
        Account: 'rWYkbWkCeg8dP6rXALnjgZSjjLyih5NXm',
        Asset: { currency: 'XRP' },
        Asset2: {
          currency: 'ETH',
          issuer: 'rP9jPyP5kyvFRb6ZiRghAGw5u8SGAmU4bd',
        },
        Amount: '1000',
      }
      for (const Flags of [
        directModule.AMMWithdrawFlags.tfSingleAsset,
        { tfSingleAsset: true },
        { tfSingleAsset: true, tfInnerBatchTxn: true },
      ]) {
        expect(() =>
          directModule.validateAMMWithdraw({ ...tx, Flags }),
        ).not.toThrow()
      }
      expect(() =>
        directModule.validateAMMWithdraw({ ...tx, Flags: { tfUnknown: true } }),
      ).toThrow('Invalid flag tfUnknown.')
    })
  })

  const LPTokenIn = {
    currency: 'B3813FCAB4EE68B3D0D735D6849465A9113EE048',
    issuer: 'rH438jEAzTs5PYtV6CHZqpDpwCKQmPW9Cg',
    value: '1000',
  }
  let withdraw: any

  beforeEach(function () {
    withdraw = {
      TransactionType: 'AMMWithdraw',
      Account: 'rWYkbWkCeg8dP6rXALnjgZSjjLyih5NXm',
      Asset: {
        currency: 'XRP',
      },
      Asset2: {
        currency: 'ETH',
        issuer: 'rP9jPyP5kyvFRb6ZiRghAGw5u8SGAmU4bd',
      },
      Sequence: 1337,
      Flags: 0,
    } as any
  })

  it(`verifies valid AMMWithdraw with LPTokenIn`, function () {
    withdraw.LPTokenIn = LPTokenIn
    withdraw.Flags |= AMMWithdrawFlags.tfLPToken
    assertValid(withdraw)
  })

  it(`verifies valid AMMWithdraw with Amount`, function () {
    withdraw.Amount = '1000'
    withdraw.Flags |= AMMWithdrawFlags.tfSingleAsset
    assertValid(withdraw)
  })

  it(`verifies valid AMMWithdraw with Amount and Amount2`, function () {
    withdraw.Amount = '1000'
    withdraw.Amount2 = {
      currency: 'ETH',
      issuer: 'rP9jPyP5kyvFRb6ZiRghAGw5u8SGAmU4bd',
      value: '2.5',
    }
    withdraw.Flags |= AMMWithdrawFlags.tfTwoAsset
    assertValid(withdraw)
  })

  it(`verifies valid AMMWithdraw with Amount and LPTokenIn`, function () {
    withdraw.Amount = '1000'
    withdraw.LPTokenIn = LPTokenIn
    withdraw.Flags |= AMMWithdrawFlags.tfOneAssetLPToken
    assertValid(withdraw)
  })

  it(`verifies valid AMMWithdraw with Amount and EPrice`, function () {
    withdraw.Amount = '1000'
    withdraw.EPrice = '25'
    withdraw.Flags |= AMMWithdrawFlags.tfLimitLPToken
    assertValid(withdraw)
  })

  it(`verifies valid AMMWithdraw one asset withdraw all`, function () {
    withdraw.Amount = '1000'
    withdraw.Flags |= AMMWithdrawFlags.tfOneAssetWithdrawAll
    assertValid(withdraw)
  })

  it(`verifies valid AMMWithdraw withdraw all`, function () {
    withdraw.Flags |= AMMWithdrawFlags.tfWithdrawAll
    assertValid(withdraw)
  })

  it(`throws w/ missing field Asset`, function () {
    delete withdraw.Asset
    const errorMessage = 'AMMWithdraw: missing field Asset'
    assertInvalid(withdraw, errorMessage)
  })

  it(`throws w/ Asset must be a Currency`, function () {
    withdraw.Asset = 1234
    const errorMessage = 'AMMWithdraw: invalid field Asset'
    assertInvalid(withdraw, errorMessage)
  })

  it(`throws w/ missing field Asset2`, function () {
    delete withdraw.Asset2
    const errorMessage = 'AMMWithdraw: missing field Asset2'
    assertInvalid(withdraw, errorMessage)
  })

  it(`throws w/ Asset2 must be a Currency`, function () {
    withdraw.Asset2 = 1234
    const errorMessage = 'AMMWithdraw: invalid field Asset2'
    assertInvalid(withdraw, errorMessage)
  })

  it(`requires Amount for tfTwoAsset`, function () {
    withdraw.Amount2 = {
      currency: 'ETH',
      issuer: 'rP9jPyP5kyvFRb6ZiRghAGw5u8SGAmU4bd',
      value: '2.5',
    }
    withdraw.Flags = AMMWithdrawFlags.tfTwoAsset
    const errorMessage = 'AMMWithdraw: tfTwoAsset requires Amount'
    assertInvalid(withdraw, errorMessage)
  })

  it(`requires Amount for tfLimitLPToken`, function () {
    withdraw.EPrice = '25'
    withdraw.Flags = AMMWithdrawFlags.tfLimitLPToken
    const errorMessage = 'AMMWithdraw: tfLimitLPToken requires Amount'
    assertInvalid(withdraw, errorMessage)
  })

  it(`throws w/ LPTokenIn must be an IssuedCurrencyAmount`, function () {
    withdraw.LPTokenIn = 1234
    const errorMessage = 'AMMWithdraw: invalid field LPTokenIn'
    assertInvalid(withdraw, errorMessage)
  })

  it(`throws w/ Amount must be an Amount`, function () {
    withdraw.Amount = 1234
    const errorMessage = 'AMMWithdraw: invalid field Amount'
    assertInvalid(withdraw, errorMessage)
  })

  it(`throws w/ Amount2 must be an Amount`, function () {
    withdraw.Amount = '1000'
    withdraw.Amount2 = 1234
    const errorMessage = 'AMMWithdraw: invalid field Amount2'
    assertInvalid(withdraw, errorMessage)
  })

  it(`throws w/ EPrice must be an Amount`, function () {
    withdraw.Amount = '1000'
    withdraw.EPrice = 1234
    const errorMessage = 'AMMWithdraw: invalid field EPrice'
    assertInvalid(withdraw, errorMessage)
  })
  describe('mode field rules', () => {
    const values: Record<string, unknown> = {
      Amount: '1000',
      Amount2: {
        currency: 'ETH',
        issuer: 'rP9jPyP5kyvFRb6ZiRghAGw5u8SGAmU4bd',
        value: '2.5',
      },
      EPrice: '25',
      LPTokenIn,
    }
    const fields = ['Amount', 'Amount2', 'EPrice', 'LPTokenIn']
    const modes: Array<
      [keyof typeof AMMWithdrawFlags, number[], string[], string[]]
    > = [
      ['tfLPToken', [8], ['LPTokenIn'], ['LPTokenIn']],
      ['tfWithdrawAll', [0], [], []],
      ['tfOneAssetWithdrawAll', [1], ['Amount'], ['Amount']],
      ['tfSingleAsset', [1], ['Amount'], ['Amount']],
      ['tfTwoAsset', [3], ['Amount', 'Amount2'], ['Amount', 'Amount2']],
      [
        'tfOneAssetLPToken',
        [9],
        ['Amount', 'LPTokenIn'],
        ['Amount', 'LPTokenIn'],
      ],
      ['tfLimitLPToken', [5], ['Amount', 'EPrice'], ['Amount', 'EPrice']],
    ]

    it.each(
      modes.map(([name, accepted, required, allowed]) => ({
        name,
        accepted,
        required,
        allowed,
      })),
    )(
      'checks every field subset for $name',
      ({ name, accepted, required, allowed }) => {
        for (let mask = 0; mask < 2 ** fields.length; mask += 1) {
          const tx = { ...withdraw, Flags: AMMWithdrawFlags[name] }
          fields.forEach((field, index) => {
            if ((mask & (1 << index)) !== 0) {
              tx[field] = values[field]
            }
          })
          if (accepted.includes(mask)) {
            assertValid(tx)
          } else {
            const missing = required.find((field) => tx[field] === undefined)
            const forbidden = fields.find(
              (field) => tx[field] !== undefined && !allowed.includes(field),
            )
            let message: string
            if (missing) {
              message = `AMMWithdraw: ${name} requires ${missing}`
            } else {
              expect(forbidden).toBeDefined()
              message = `AMMWithdraw: ${String(forbidden)} is not allowed with ${name}`
            }
            assertInvalid(tx, message)
          }
        }
      },
    )

    it.each(modes)(
      'supports object flags and the global flag with %s',
      (name, _accepted, required) => {
        const tx = {
          ...withdraw,
          Flags: { [name]: true, tfInnerBatchTxn: true },
        }
        required.forEach((field) => {
          tx[field] = values[field]
        })
        assertValid(tx)
      },
    )

    it.each([undefined, 0, {}, { tfSingleAsset: false }])(
      'rejects missing mode %j',
      (Flags) => {
        assertInvalid(
          { ...withdraw, Flags },
          'AMMWithdraw: exactly one AMM mode is required',
        )
      },
    )

    it('rejects conflicting numeric and object modes', () => {
      for (const Flags of [
        AMMWithdrawFlags.tfLPToken | AMMWithdrawFlags.tfSingleAsset,
        { tfLPToken: true, tfSingleAsset: true },
      ]) {
        assertInvalid(
          { ...withdraw, Flags },
          'AMMWithdraw: exactly one AMM mode is required',
        )
      }
    })

    it.each([
      AMMWithdrawFlags.tfSingleAsset + 0.5,
      0x100000000 + AMMWithdrawFlags.tfSingleAsset,
      -0x100000000 + AMMWithdrawFlags.tfSingleAsset,
      -1,
      0x100000000,
      NaN,
      Infinity,
      -Infinity,
    ])('rejects numeric flags outside the UInt32 range: %s', (Flags) => {
      assertInvalid(
        { ...withdraw, Flags, Amount: '1000' },
        'AMMWithdraw: Flags must be an unsigned 32-bit integer',
      )
    })

    it.each([1, 0x80000001, 0xc0000001])(
      'rejects unsupported numeric flag bits with mask %s',
      (mask) => {
        assertInvalid(
          {
            ...withdraw,
            Flags: (AMMWithdrawFlags.tfSingleAsset | mask) >>> 0,
            Amount: '1000',
          },
          'AMMWithdraw: unsupported flag bits',
        )
      },
    )

    it.each([0x80000000, 0xc0000000])(
      'accepts the legacy universal flag with mask %s',
      (mask) => {
        assertValid({
          ...withdraw,
          Flags: (AMMWithdrawFlags.tfSingleAsset | mask) >>> 0,
          Amount: '1000',
        })
      },
    )

    it('accepts a numeric mode with the supported global flag', () => {
      assertValid({
        ...withdraw,
        Flags: AMMWithdrawFlags.tfSingleAsset | 0x40000000,
        Amount: '1000',
      })
    })

    it('rejects an unknown object flag', () => {
      assertInvalid(
        { ...withdraw, Flags: { tfSingleAsset: true, tfUnknown: true } },
        'Invalid flag tfUnknown.',
      )
    })
  })
})
