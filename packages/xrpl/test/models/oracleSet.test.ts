import { stringToHex } from '@xrplf/isomorphic/utils'

import { validateOracleSet } from '../../src/models/transactions/oracleSet'
import { assertTxIsValid, assertTxValidationError } from '../testUtils'

const assertValid = (tx: any): void => assertTxIsValid(tx, validateOracleSet)
const assertInvalid = (tx: any, message: string): void =>
  assertTxValidationError(tx, validateOracleSet, message)

/**
 * OracleSet Transaction Verification Testing.
 *
 * Providing runtime verification testing for each specific transaction type.
 */
// eslint-disable-next-line max-statements -- many validation cases
describe('OracleSet', function () {
  let tx: any

  beforeEach(function () {
    tx = {
      TransactionType: 'OracleSet',
      Account: 'rfmDuhDyLGgx94qiwf3YF8BUV5j6KSvE8',
      OracleDocumentID: 1234,
      LastUpdateTime: 768062172,
      PriceDataSeries: [
        {
          PriceData: {
            BaseAsset: 'XRP',
            QuoteAsset: 'USD',
            AssetPrice: 740,
            Scale: 3,
          },
        },
      ],
      Provider: stringToHex('chainlink'),
      URI: '6469645F6578616D706C65',
      AssetClass: stringToHex('currency'),
    } as any
  })

  it('verifies valid OracleSet', function () {
    assertValid(tx)
  })

  it(`throws w/ missing field OracleDocumentID`, function () {
    delete tx.OracleDocumentID
    const errorMessage = 'OracleSet: missing field OracleDocumentID'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ invalid OracleDocumentID`, function () {
    tx.OracleDocumentID = 'abcd'
    const errorMessage =
      'OracleSet: invalid field OracleDocumentID, expected a valid number'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ missing field LastUpdateTime`, function () {
    delete tx.LastUpdateTime
    const errorMessage = 'OracleSet: missing field LastUpdateTime'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ invalid LastUpdateTime`, function () {
    tx.LastUpdateTime = 'abcd'
    const errorMessage =
      'OracleSet: invalid field LastUpdateTime, expected a valid number'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ missing invalid Provider`, function () {
    tx.Provider = 1234
    const errorMessage =
      'OracleSet: invalid field Provider, expected a valid hex string'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ missing invalid URI`, function () {
    tx.URI = 1234
    const errorMessage =
      'OracleSet: invalid field URI, expected a valid hex string'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ missing invalid AssetClass`, function () {
    tx.AssetClass = 1234
    const errorMessage =
      'OracleSet: invalid field AssetClass, expected a valid hex string'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ invalid PriceDataSeries must be an array`, function () {
    tx.PriceDataSeries = 1234
    const errorMessage = 'OracleSet: PriceDataSeries must be an array'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ invalid PriceDataSeries must be an array of objects`, function () {
    tx.PriceDataSeries = [1234]
    const errorMessage =
      'OracleSet: PriceDataSeries must be an array of objects'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ PriceDataSeries must have at most 10 PriceData objects`, function () {
    tx.PriceDataSeries = new Array(11).fill({
      PriceData: {
        BaseAsset: 'XRP',
        QuoteAsset: 'USD',
        AssetPrice: 740,
        Scale: 3,
      },
    })
    const errorMessage =
      'OracleSet: PriceDataSeries must have at most 10 PriceData objects'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ PriceDataSeries must have a PriceData object`, function () {
    delete tx.PriceDataSeries[0].PriceData
    const errorMessage =
      'OracleSet: PriceDataSeries must have a `PriceData` object'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ PriceDataSeries must only have a single PriceData object`, function () {
    tx.PriceDataSeries[0].ExtraProp = 'extraprop'
    const errorMessage =
      'OracleSet: PriceDataSeries must only have a single PriceData object'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ missing BaseAsset of PriceDataSeries`, function () {
    delete tx.PriceDataSeries[0].PriceData.BaseAsset
    const errorMessage = 'OracleSet: missing field PriceDataSeries[0].BaseAsset'
    assertInvalid(tx, errorMessage)
  })

  it(`verifies valid BaseAsset and QuoteAsset formats`, function () {
    for (const code of [
      'usd',
      'BT1',
      '0158415500000000C1F76FF6ECB0BAC600000000',
    ]) {
      tx.PriceDataSeries[0].PriceData.BaseAsset = code
      tx.PriceDataSeries[0].PriceData.QuoteAsset = code
      assertValid(tx)
    }
  })

  it(`throws w/ invalid BaseAsset of PriceDataSeries`, function () {
    for (const code of ['US', '0158415500000000c1f76ff6ecb0bac600000000']) {
      tx.PriceDataSeries[0].PriceData.BaseAsset = code
      assertInvalid(
        tx,
        'OracleSet: invalid field PriceDataSeries[0].BaseAsset, expected a valid currency string',
      )
    }
  })

  it(`throws w/ missing QuoteAsset of PriceDataSeries`, function () {
    delete tx.PriceDataSeries[0].PriceData.QuoteAsset
    const errorMessage =
      'OracleSet: missing field PriceDataSeries[0].QuoteAsset'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ missing AssetPrice with Scale present of PriceDataSeries`, function () {
    delete tx.PriceDataSeries[0].PriceData.AssetPrice
    const errorMessage =
      'OracleSet: PriceDataSeries must have both `AssetPrice` and `Scale` if any are present'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ missing Scale with AssetPrice present of PriceDataSeries`, function () {
    delete tx.PriceDataSeries[0].PriceData.Scale
    const errorMessage =
      'OracleSet: PriceDataSeries must have both `AssetPrice` and `Scale` if any are present'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ invalid AssetPrice of PriceDataSeries`, function () {
    // value cannot be parsed as hexadecimal number
    tx.PriceDataSeries[0].PriceData.AssetPrice = 'ghij'
    const errorMessage =
      'OracleSet: invalid field PriceDataSeries[0].AssetPrice'
    assertInvalid(tx, errorMessage)
  })

  it(`verifies valid AssetPrice of PriceDataSeries`, function () {
    // valid string which can be parsed as hexadecimal number
    tx.PriceDataSeries[0].PriceData.AssetPrice = 'ab15'
    assertValid(tx)
  })

  it(`throws w/ invalid AssetPrice type in PriceDataSeries`, function () {
    tx.PriceDataSeries[0].PriceData.AssetPrice = ['sample', 'invalid', 'type']
    const errorMessage =
      'OracleSet: invalid field PriceDataSeries[0].AssetPrice'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ invalid Scale of PriceDataSeries`, function () {
    tx.PriceDataSeries[0].PriceData.Scale = 'abcd'
    const errorMessage =
      'OracleSet: invalid field PriceDataSeries[0].Scale, expected a valid number'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ Scale must be in range 0-10 when above max`, function () {
    tx.PriceDataSeries[0].PriceData.Scale = 11
    const errorMessage =
      'OracleSet: invalid field PriceDataSeries[0].Scale, expected a valid number'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ Scale must be in range 0-10 when below min`, function () {
    tx.PriceDataSeries[0].PriceData.Scale = -1
    const errorMessage =
      'OracleSet: invalid field PriceDataSeries[0].Scale, expected a valid number'
    assertInvalid(tx, errorMessage)
  })

  it(`throws w/ non-hex Provider`, function () {
    tx.Provider = 'not hex'
    assertInvalid(
      tx,
      'OracleSet: invalid field Provider, expected a valid hex string',
    )
  })

  it(`throws w/ non-hex URI`, function () {
    tx.URI = 'not hex'
    assertInvalid(
      tx,
      'OracleSet: invalid field URI, expected a valid hex string',
    )
  })

  it(`throws w/ non-hex AssetClass`, function () {
    tx.AssetClass = 'not hex'
    assertInvalid(
      tx,
      'OracleSet: invalid field AssetClass, expected a valid hex string',
    )
  })
})
