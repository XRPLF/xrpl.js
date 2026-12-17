import BigNumber from 'bignumber.js'
import { assert } from 'chai'

import {
  ValidationError,
  dropsToXrp,
  getBalanceChanges,
  percentToTransferRate,
  xrpToDrops,
} from '../../src'

describe('bignumber.js global configuration', function () {
  it('is not changed by loading xrpl', function () {
    assert.deepEqual(BigNumber.config().EXPONENTIAL_AT, [-7, 21])
  })

  describe('with an unusual global configuration', function () {
    let saved: BigNumber.Config

    beforeAll(function () {
      saved = BigNumber.config()
      BigNumber.config({ DECIMAL_PLACES: 2, EXPONENTIAL_AT: [-7, 21] })
    })

    afterAll(function () {
      BigNumber.config(saved)
    })

    it('converts XRP to drops', function () {
      assert.equal(xrpToDrops('1.234567'), '1234567')
      assert.throws(
        () => xrpToDrops('1.2345678'),
        ValidationError,
        "xrpToDrops: value '1.2345678' has too many decimal places.",
      )
    })

    it('converts drops to XRP', function () {
      assert.equal(dropsToXrp('1'), '0.000001')
      assert.throws(() => dropsToXrp('1.5'), ValidationError)
    })

    it('converts a percent to a transfer rate', function () {
      assert.equal(percentToTransferRate('0.5%'), 1005000000)
    })

    it('writes small balance changes without exponential notation', function () {
      const changes = getBalanceChanges({
        AffectedNodes: [
          {
            ModifiedNode: {
              FinalFields: {
                Account: 'rLDYrujdKUfVx28T9vRDAbyJ7G2WVXKo4K',
                Balance: '99999999',
                Flags: 0,
                OwnerCount: 0,
                Sequence: 2,
              },
              LedgerEntryType: 'AccountRoot',
              LedgerIndex:
                '4F7BC1BE763E253402D0CA5E58E7003D326BEA2FEB5C0FEE228660F795466F6E',
              PreviousFields: {
                Balance: '100000000',
              },
            },
          },
        ],
        TransactionIndex: 0,
        TransactionResult: 'tesSUCCESS',
      })
      assert.deepEqual(changes, [
        {
          account: 'rLDYrujdKUfVx28T9vRDAbyJ7G2WVXKo4K',
          balances: [{ currency: 'XRP', value: '-0.000001' }],
        },
      ])
    })
  })
})
