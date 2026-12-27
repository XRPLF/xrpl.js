/* eslint-disable no-bitwise -- bitwise necessary for enabling flags */

import { AMMDepositFlags } from '../../src'
import { validateAMMDeposit } from '../../src/models/transactions/AMMDeposit'
import { assertTxIsValid, assertTxValidationError } from '../testUtils'

const assertValid = (tx: any): void => assertTxIsValid(tx, validateAMMDeposit)
const assertInvalid = (tx: any, message: string): void =>
  assertTxValidationError(tx, validateAMMDeposit, message)

/**
 * AMMDeposit Transaction Verification Testing.
 *
 * Providing runtime verification testing for each specific transaction type.
 */
describe('AMMDeposit', function () {
  it('validates flags when this validator is loaded before the package entry point', () => {
    jest.isolateModules(() => {
      const directModule = jest.requireActual<
        typeof import('../../src/models/transactions/AMMDeposit')
      >('../../src/models/transactions/AMMDeposit')
      const tx = {
        TransactionType: 'AMMDeposit',
        Account: 'rWYkbWkCeg8dP6rXALnjgZSjjLyih5NXm',
        Asset: { currency: 'XRP' },
        Asset2: {
          currency: 'ETH',
          issuer: 'rP9jPyP5kyvFRb6ZiRghAGw5u8SGAmU4bd',
        },
        Amount: '1000',
      }
      for (const Flags of [
        directModule.AMMDepositFlags.tfSingleAsset,
        { tfSingleAsset: true },
        { tfSingleAsset: true, tfInnerBatchTxn: true },
      ]) {
        expect(() =>
          directModule.validateAMMDeposit({ ...tx, Flags }),
        ).not.toThrow()
      }
      expect(() =>
        directModule.validateAMMDeposit({ ...tx, Flags: { tfUnknown: true } }),
      ).toThrow('Invalid flag tfUnknown.')
    })
  })

  const LPTokenOut = {
    currency: 'B3813FCAB4EE68B3D0D735D6849465A9113EE048',
    issuer: 'rH438jEAzTs5PYtV6CHZqpDpwCKQmPW9Cg',
    value: '1000',
  }
  let deposit: any

  beforeEach(function () {
    deposit = {
      TransactionType: 'AMMDeposit',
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

  it(`verifies valid AMMDeposit with LPTokenOut`, function () {
    deposit.LPTokenOut = LPTokenOut
    deposit.Flags |= AMMDepositFlags.tfLPToken
    assertValid(deposit)
  })

  it(`verifies valid AMMDeposit with Amount`, function () {
    deposit.Amount = '1000'
    deposit.Flags |= AMMDepositFlags.tfSingleAsset
    assertValid(deposit)
  })

  it(`verifies valid AMMDeposit with Amount and Amount2`, function () {
    deposit.Amount = '1000'
    deposit.Amount2 = {
      currency: 'ETH',
      issuer: 'rP9jPyP5kyvFRb6ZiRghAGw5u8SGAmU4bd',
      value: '2.5',
    }
    deposit.Flags |= AMMDepositFlags.tfTwoAsset
    assertValid(deposit)
  })

  it(`verifies valid AMMDeposit with Amount and LPTokenOut`, function () {
    deposit.Amount = '1000'
    deposit.LPTokenOut = LPTokenOut
    deposit.Flags |= AMMDepositFlags.tfOneAssetLPToken
    assertValid(deposit)
  })

  it(`verifies valid AMMDeposit with Amount and EPrice`, function () {
    deposit.Amount = '1000'
    deposit.EPrice = '25'
    deposit.Flags |= AMMDepositFlags.tfLimitLPToken
    assertValid(deposit)
  })

  it(`throws w/ missing field Asset`, function () {
    delete deposit.Asset
    const errorMessage = 'AMMDeposit: missing field Asset'
    assertInvalid(deposit, errorMessage)
  })

  it(`throws w/ Asset must be a Currency`, function () {
    deposit.Asset = 1234
    const errorMessage = 'AMMDeposit: invalid field Asset'
    assertInvalid(deposit, errorMessage)
  })

  it(`throws w/ missing field Asset2`, function () {
    delete deposit.Asset2
    const errorMessage = 'AMMDeposit: missing field Asset2'
    assertInvalid(deposit, errorMessage)
  })

  it(`throws w/ Asset2 must be a Currency`, function () {
    deposit.Asset2 = 1234
    const errorMessage = 'AMMDeposit: invalid field Asset2'
    assertInvalid(deposit, errorMessage)
  })

  it(`requires LPTokenOut for tfLPToken`, function () {
    deposit.Flags = AMMDepositFlags.tfLPToken
    const errorMessage = 'AMMDeposit: tfLPToken requires LPTokenOut'
    assertInvalid(deposit, errorMessage)
  })

  it(`requires Amount for tfTwoAsset`, function () {
    deposit.Amount2 = {
      currency: 'ETH',
      issuer: 'rP9jPyP5kyvFRb6ZiRghAGw5u8SGAmU4bd',
      value: '2.5',
    }
    deposit.Flags = AMMDepositFlags.tfTwoAsset
    const errorMessage = 'AMMDeposit: tfTwoAsset requires Amount'
    assertInvalid(deposit, errorMessage)
  })

  it(`requires Amount for tfLimitLPToken`, function () {
    deposit.EPrice = '25'
    deposit.Flags = AMMDepositFlags.tfLimitLPToken
    const errorMessage = 'AMMDeposit: tfLimitLPToken requires Amount'
    assertInvalid(deposit, errorMessage)
  })

  it(`throws w/ LPTokenOut must be an IssuedCurrencyAmount`, function () {
    deposit.LPTokenOut = 1234
    const errorMessage = 'AMMDeposit: invalid field LPTokenOut'
    assertInvalid(deposit, errorMessage)
  })

  it(`throws w/ Amount must be an Amount`, function () {
    deposit.Amount = 1234
    const errorMessage = 'AMMDeposit: invalid field Amount'
    assertInvalid(deposit, errorMessage)
  })

  it(`throws w/ Amount2 must be an Amount`, function () {
    deposit.Amount = '1000'
    deposit.Amount2 = 1234
    const errorMessage = 'AMMDeposit: invalid field Amount2'
    assertInvalid(deposit, errorMessage)
  })

  it(`throws w/ EPrice must be an Amount`, function () {
    deposit.Amount = '1000'
    deposit.EPrice = 1234
    const errorMessage = 'AMMDeposit: invalid field EPrice'
    assertInvalid(deposit, errorMessage)
  })
  it('reports the required LP token before an incomplete amount pair', () => {
    deposit.Flags = AMMDepositFlags.tfLPToken
    deposit.Amount = '1000'
    assertInvalid(deposit, 'AMMDeposit: tfLPToken requires LPTokenOut')
  })

  it('names the mode when its required amount is missing', () => {
    deposit.Flags = AMMDepositFlags.tfSingleAsset
    assertInvalid(deposit, 'AMMDeposit: tfSingleAsset requires Amount')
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
      LPTokenOut,
      TradingFee: 500,
    }
    const fields = ['Amount', 'Amount2', 'EPrice', 'LPTokenOut', 'TradingFee']
    const modes: Array<
      [keyof typeof AMMDepositFlags, number[], string[], string[]]
    > = [
      [
        'tfLPToken',
        [8, 11],
        ['LPTokenOut'],
        ['LPTokenOut', 'Amount', 'Amount2'],
      ],
      ['tfSingleAsset', [1, 9], ['Amount'], ['Amount', 'LPTokenOut']],
      [
        'tfTwoAsset',
        [3, 11],
        ['Amount', 'Amount2'],
        ['Amount', 'Amount2', 'LPTokenOut'],
      ],
      [
        'tfOneAssetLPToken',
        [9],
        ['Amount', 'LPTokenOut'],
        ['Amount', 'LPTokenOut'],
      ],
      ['tfLimitLPToken', [5], ['Amount', 'EPrice'], ['Amount', 'EPrice']],
      [
        'tfTwoAssetIfEmpty',
        [3, 19],
        ['Amount', 'Amount2'],
        ['Amount', 'Amount2', 'TradingFee'],
      ],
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
          const tx = { ...deposit, Flags: AMMDepositFlags[name] }
          fields.forEach((field, index) => {
            if ((mask & (1 << index)) !== 0) {
              tx[field] = values[field]
            }
          })
          if (accepted.includes(mask)) {
            assertValid(tx)
          } else {
            const missing = required.find((field) => tx[field] === undefined)
            const unpaired =
              name === 'tfLPToken' &&
              (tx.Amount === undefined) !== (tx.Amount2 === undefined)
            const forbidden = fields.find(
              (field) => tx[field] !== undefined && !allowed.includes(field),
            )
            let message: string
            if (missing) {
              message = `AMMDeposit: ${name} requires ${missing}`
            } else if (unpaired) {
              message =
                'AMMDeposit: Amount and Amount2 must be supplied together with tfLPToken'
            } else {
              expect(forbidden).toBeDefined()
              message = `AMMDeposit: ${String(forbidden)} is not allowed with ${name}`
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
          ...deposit,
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
          { ...deposit, Flags },
          'AMMDeposit: exactly one AMM mode is required',
        )
      },
    )

    it('rejects conflicting numeric and object modes', () => {
      for (const Flags of [
        AMMDepositFlags.tfLPToken | AMMDepositFlags.tfSingleAsset,
        { tfLPToken: true, tfSingleAsset: true },
      ]) {
        assertInvalid(
          { ...deposit, Flags },
          'AMMDeposit: exactly one AMM mode is required',
        )
      }
    })

    it.each([
      AMMDepositFlags.tfSingleAsset + 0.5,
      0x100000000 + AMMDepositFlags.tfSingleAsset,
      -0x100000000 + AMMDepositFlags.tfSingleAsset,
      -1,
      0x100000000,
      NaN,
      Infinity,
      -Infinity,
    ])('rejects numeric flags outside the UInt32 range: %s', (Flags) => {
      assertInvalid(
        { ...deposit, Flags, Amount: '1000' },
        'AMMDeposit: Flags must be an unsigned 32-bit integer',
      )
    })

    it.each([1, 0x80000001, 0xc0000001])(
      'rejects unsupported numeric flag bits with mask %s',
      (mask) => {
        assertInvalid(
          {
            ...deposit,
            Flags: (AMMDepositFlags.tfSingleAsset | mask) >>> 0,
            Amount: '1000',
          },
          'AMMDeposit: unsupported flag bits',
        )
      },
    )

    it.each([0x80000000, 0xc0000000])(
      'accepts the legacy universal flag with mask %s',
      (mask) => {
        assertValid({
          ...deposit,
          Flags: (AMMDepositFlags.tfSingleAsset | mask) >>> 0,
          Amount: '1000',
        })
      },
    )

    it('accepts a numeric mode with the supported global flag', () => {
      assertValid({
        ...deposit,
        Flags: AMMDepositFlags.tfSingleAsset | 0x40000000,
        Amount: '1000',
      })
    })

    it('rejects an unknown object flag', () => {
      assertInvalid(
        { ...deposit, Flags: { tfSingleAsset: true, tfUnknown: true } },
        'Invalid flag tfUnknown.',
      )
    })
  })

  it.each([0, 1000])('accepts TradingFee boundary %s', (TradingFee) => {
    assertValid({
      ...deposit,
      Flags: AMMDepositFlags.tfTwoAssetIfEmpty,
      Amount: '1000',
      Amount2: { ...deposit.Asset2, value: '2.5' },
      TradingFee,
    })
  })
  it.each([-1, 1001, 1.5, NaN, Infinity, '500', null])(
    'rejects invalid TradingFee %s',
    (TradingFee) => {
      assertInvalid(
        {
          ...deposit,
          Flags: AMMDepositFlags.tfTwoAssetIfEmpty,
          Amount: '1000',
          Amount2: { ...deposit.Asset2, value: '2.5' },
          TradingFee,
        },
        'AMMDeposit: TradingFee must be an integer between 0 and 1000',
      )
    },
  )
})
