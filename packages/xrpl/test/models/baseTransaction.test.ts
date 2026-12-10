import { assert } from 'chai'

import { ValidationError } from '../../src'
import {
  isAccount,
  validateBaseTransaction,
} from '../../src/models/transactions/common'

const assertValid = (tx: any): void =>
  assert.doesNotThrow(() => validateBaseTransaction(tx))
const assertInvalid = (tx: any, message: string): void => {
  assert.throws(
    () => validateBaseTransaction(tx),
    ValidationError,
    // eslint-disable-next-line require-unicode-regexp -- TS complains if it's included
    new RegExp(`^${message.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'u'),
  )
}

/**
 * Transaction Verification Testing.
 *
 * Providing runtime verification testing for each specific transaction type.
 */
// eslint-disable-next-line max-statements -- many validation cases
describe('BaseTransaction', function () {
  it(`Verifies all optional BaseTransaction`, function () {
    const txJson: any = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      Fee: '12',
      Sequence: 100,
      AccountTxnID: 'DEADBEEF',
      Flags: 15,
      LastLedgerSequence: 1383,
      Memos: [
        {
          Memo: {
            MemoType:
              '687474703a2f2f6578616d706c652e636f6d2f6d656d6f2f67656e65726963',
            MemoData: '72656e74',
          },
        },
        {
          Memo: {
            MemoFormat:
              '687474703a2f2f6578616d706c652e636f6d2f6d656d6f2f67656e65726963',
            MemoData: '72656e74',
          },
        },
        {
          Memo: {
            MemoType: '72656e74',
          },
        },
      ],
      Signers: [
        {
          Signer: {
            Account: 'r....',
            TxnSignature: 'DEADBEEF',
            SigningPubKey: 'hex-string',
          },
        },
      ],
      SourceTag: 31,
      SigningPublicKey:
        '03680DD274EE55594F7244F489CD38CF3A5A1A4657122FB8143E185B2BA043DF36',
      TicketSequence: 10,
      TxnSignature:
        '3045022100C6708538AE5A697895937C758E99A595B57A16393F370F11B8D4C032E80B532002207776A8E85BB9FAF460A92113B9C60F170CD964196B1F084E0DAB65BAEC368B66',
    }
    assertValid(txJson)
  })

  it('Verifies flag map', function () {
    const txJson = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      Flags: { tfNoRippleDirect: true },
    }
    assertValid(txJson)
  })

  it(`Verifies only required BaseTransaction`, function () {
    const txJson = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
    }

    assertValid(txJson)
  })

  it(`Handles invalid Fee`, function () {
    const invalidFee = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      Fee: 1000,
    } as any

    assertInvalid(
      invalidFee,
      'Payment: invalid field Fee, expected a valid XRP Amount',
    )
  })

  it(`Handles invalid Sequence`, function () {
    const invalidSeq = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      Sequence: 'abcd',
    } as any

    assertInvalid(
      invalidSeq,
      'Payment: invalid field Sequence, expected a valid number',
    )
  })

  it(`Handles invalid AccountTxnID`, function () {
    const invalidID = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      AccountTxnID: ['WRONG'],
    } as any

    assertInvalid(
      invalidID,
      'Payment: invalid field AccountTxnID, expected a valid hex string',
    )
  })

  it(`Handles invalid LastLedgerSequence`, function () {
    const invalidLastLedgerSequence = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      LastLedgerSequence: 'abcd',
    } as any

    assertInvalid(
      invalidLastLedgerSequence,
      'Payment: invalid field LastLedgerSequence, expected a valid number',
    )
  })

  it(`Handles invalid SourceTag`, function () {
    const invalidSourceTag = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      SourceTag: ['ARRAY'],
    } as any

    assertInvalid(
      invalidSourceTag,
      'Payment: invalid field SourceTag, expected a valid number',
    )
  })

  it(`Handles invalid Flags`, function () {
    const invalidFlags = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      Flags: 'abcd',
    } as any

    assertInvalid(
      invalidFlags,
      'Payment: invalid field Flags, expected a valid number or Flags object',
    )
  })

  it(`Handles invalid SigningPubKey`, function () {
    const invalidSigningPubKey = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      SigningPubKey: 1000,
    } as any

    assertInvalid(
      invalidSigningPubKey,
      'Payment: invalid field SigningPubKey, expected a valid hex string',
    )
  })

  it(`Handles invalid TicketSequence`, function () {
    const invalidTicketSequence = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      TicketSequence: 'abcd',
    } as any

    assertInvalid(
      invalidTicketSequence,
      'Payment: invalid field TicketSequence, expected a valid number',
    )
  })

  it(`Handles invalid TxnSignature`, function () {
    const invalidTxnSignature = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      TxnSignature: 1000,
    } as any

    assertInvalid(
      invalidTxnSignature,
      'Payment: invalid field TxnSignature, expected a valid hex string',
    )
  })

  it(`Handles invalid Signers`, function () {
    const invalidSigners = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      Signers: [],
    } as any

    assertInvalid(invalidSigners, 'BaseTransaction: invalid field Signers')

    const invalidSigners2 = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      Signers: [
        {
          Signer: {
            Account: 'r....',
          },
        },
      ],
    } as any

    assertInvalid(invalidSigners2, 'BaseTransaction: invalid field Signers')
  })

  it(`Verifies Memo with empty fields`, function () {
    assertValid({
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      Memos: [{ Memo: { MemoData: '', MemoType: '', MemoFormat: '' } }],
    })
  })

  it(`Handles invalid Memo`, function () {
    const invalidMemo = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      Memos: [
        {
          Memo: {
            MemoData: 'HI',
            Address: 'WRONG',
          },
        },
      ],
    } as any

    assertInvalid(invalidMemo, 'BaseTransaction: invalid field Memos')
  })

  it(`Handles invalid NetworkID`, function () {
    const invalidNetworkID = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      NetworkID: 'abcd',
    }
    assertInvalid(
      invalidNetworkID,
      'Payment: invalid field NetworkID, expected a valid number',
    )
  })

  it(`Handles invalid Delegate`, function () {
    const invalidDelegate = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      Delegate: 1234,
    }
    assertInvalid(
      invalidDelegate,
      'Payment: invalid field Delegate, expected a valid account address',
    )
  })

  it(`Handles Account and Delegate being the same error`, function () {
    const account = 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe'
    const invalidDelegate = {
      Account: account,
      TransactionType: 'Payment',
      Delegate: account,
    }
    assertInvalid(
      invalidDelegate,
      'BaseTransaction: Account and Delegate addresses cannot be the same',
    )
  })

  it(`Allows spfSponsorReserve on a rippled-allow-listed transaction type`, function () {
    const validReserveSponsorship = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      Sponsor: 'rfkE1aSy9G8Upk4JssnwBxhEv5p4mn2KTy',
      // spfSponsorReserve
      SponsorFlags: 0x00000002,
    }
    assertValid(validReserveSponsorship)
  })

  it(`Rejects spfSponsorReserve on a transaction type not on rippled's allow-list`, function () {
    const invalidReserveSponsorship = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'OfferCreate',
      Sponsor: 'rfkE1aSy9G8Upk4JssnwBxhEv5p4mn2KTy',
      // spfSponsorReserve
      SponsorFlags: 0x00000002,
    }
    assertInvalid(
      invalidReserveSponsorship,
      'Transaction: OfferCreate cannot use spfSponsorReserve flag (does not create ledger objects)',
    )
  })

  it(`Rejects spfSponsorReserve combined with Delegate`, function () {
    const invalidReserveSponsorshipWithDelegate = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      Delegate: 'rfkE1aSy9G8Upk4JssnwBxhEv5p4mn2KTy',
      Sponsor: 'rU6K7V3Po4snVhBBaU29sesqs2qTQJWDw1',
      // spfSponsorReserve
      SponsorFlags: 0x00000002,
    }
    assertInvalid(
      invalidReserveSponsorshipWithDelegate,
      'Transaction: SponsorFlags.spfSponsorReserve cannot be combined with Delegate (reserve sponsorship under permissioned delegation is disallowed)',
    )
  })

  it(`Allows spfSponsorFee combined with Delegate`, function () {
    const validFeeSponsorshipWithDelegate = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      Delegate: 'rfkE1aSy9G8Upk4JssnwBxhEv5p4mn2KTy',
      Sponsor: 'rU6K7V3Po4snVhBBaU29sesqs2qTQJWDw1',
      // spfSponsorFee
      SponsorFlags: 0x00000001,
    }
    assertValid(validFeeSponsorshipWithDelegate)
  })

  it(`Rejects spfSponsorFee on an inner Batch transaction`, function () {
    const invalidFeeSponsorshipOnInnerBatchTxn = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      Sponsor: 'rU6K7V3Po4snVhBBaU29sesqs2qTQJWDw1',
      // spfSponsorFee
      SponsorFlags: 0x00000001,
      // tfInnerBatchTxn
      Flags: 0x40000000,
    }
    assertInvalid(
      invalidFeeSponsorshipOnInnerBatchTxn,
      'Transaction: SponsorFlags.spfSponsorFee is not allowed on inner Batch transactions',
    )
  })

  it(`Rejects spfSponsorFee on an inner Batch transaction (Flags as object)`, function () {
    const invalidFeeSponsorshipOnInnerBatchTxn = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      Sponsor: 'rU6K7V3Po4snVhBBaU29sesqs2qTQJWDw1',
      // spfSponsorFee
      SponsorFlags: 0x00000001,
      Flags: { tfInnerBatchTxn: true },
    }
    assertInvalid(
      invalidFeeSponsorshipOnInnerBatchTxn,
      'Transaction: SponsorFlags.spfSponsorFee is not allowed on inner Batch transactions',
    )
  })

  it(`Allows spfSponsorReserve on an inner Batch transaction`, function () {
    const validReserveSponsorshipOnInnerBatchTxn = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      Sponsor: 'rU6K7V3Po4snVhBBaU29sesqs2qTQJWDw1',
      // spfSponsorReserve
      SponsorFlags: 0x00000002,
      // tfInnerBatchTxn
      Flags: 0x40000000,
    }
    assertValid(validReserveSponsorshipOnInnerBatchTxn)
  })

  it(`Allows the empty placeholder SponsorSignature on an inner Batch transaction`, function () {
    const validSponsorSignatureOnInnerBatchTxn = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      Sponsor: 'rU6K7V3Po4snVhBBaU29sesqs2qTQJWDw1',
      // spfSponsorReserve
      SponsorFlags: 0x00000002,
      // tfInnerBatchTxn
      Flags: 0x40000000,
      SponsorSignature: {
        SigningPubKey: '',
      },
    }
    assertValid(validSponsorSignatureOnInnerBatchTxn)
  })

  it(`Rejects a fully-signed SponsorSignature on an inner Batch transaction`, function () {
    const invalidSponsorSignatureOnInnerBatchTxn = {
      Account: 'r97KeayHuEsDwyU1yPBVtMLLoQr79QcRFe',
      TransactionType: 'Payment',
      Sponsor: 'rU6K7V3Po4snVhBBaU29sesqs2qTQJWDw1',
      // spfSponsorReserve
      SponsorFlags: 0x00000002,
      // tfInnerBatchTxn
      Flags: 0x40000000,
      SponsorSignature: {
        SigningPubKey: 'hex-string',
        TxnSignature: 'DEADBEEF',
      },
    }
    assertInvalid(
      invalidSponsorSignatureOnInnerBatchTxn,
      'Transaction: invalid SponsorSignature',
    )
  })

  it(`keeps the expected type in the error when validators are renamed`, function () {
    // A minifier renames functions, so `isAccount.name` can be anything.
    const original = Object.getOwnPropertyDescriptor(isAccount, 'name')
    Object.defineProperty(isAccount, 'name', { value: 'e' })
    try {
      assertInvalid(
        { TransactionType: 'Payment', Account: 'not_an_address' },
        'Payment: invalid field Account, expected a valid account address',
      )
    } finally {
      if (original) {
        Object.defineProperty(isAccount, 'name', original)
      }
    }
  })
})
