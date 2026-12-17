import BigNumber from 'bignumber.js'

import { coreTypes } from '../src/types'
import { encode, decode } from '../src'

const { Amount } = coreTypes

const issuer = 'rPEPPER7kfTD9w2To4CQk6UCfuHM9c6GDY'

describe('bignumber.js global configuration', function () {
  it('is not changed by loading ripple-binary-codec', function () {
    expect(BigNumber.config().EXPONENTIAL_AT).toEqual([-7, 21])
  })

  describe('with an unusual global configuration', function () {
    let saved: BigNumber.Config

    beforeAll(function () {
      saved = BigNumber.config()
      BigNumber.config({
        DECIMAL_PLACES: 2,
        EXPONENTIAL_AT: [-7, 21],
        ROUNDING_MODE: BigNumber.ROUND_DOWN,
      })
    })

    afterAll(function () {
      BigNumber.config(saved)
    })

    it('writes small and large IOU amounts without exponential notation', function () {
      const small = { currency: 'USD', issuer, value: '0.000000012345' }
      expect(Amount.from(small).toJSON()).toEqual(small)

      const large = {
        currency: 'USD',
        issuer,
        value: '123450000000000000000000',
      }
      expect(Amount.from(large).toJSON()).toEqual(large)
    })

    it('round-trips a transaction with a small IOU amount', function () {
      const tx = {
        TransactionType: 'Payment',
        Account: issuer,
        Destination: 'rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh',
        Amount: { currency: 'USD', issuer, value: '0.000000012345' },
        Fee: '10',
        Sequence: 1,
      }
      expect(decode(encode(tx))).toEqual(tx)
    })
  })
})
