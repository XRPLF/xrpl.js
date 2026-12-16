import { assert } from 'chai'
import { decode, encode, XrplDefinitions } from 'ripple-binary-codec'

// Test-only: the default definitions, extended below with a custom type and field.
import baseDefinitions from '../../../ripple-binary-codec/src/enums/definitions.json'
import { Batch, multisign, Transaction, Wallet } from '../../src'
import { verifySignature } from '../../src/Wallet'
import {
  combineBatchSigners,
  signMultiBatch,
} from '../../src/Wallet/batchSigner'
import {
  combineLoanSetCounterpartySigners,
  signLoanSetByCounterparty,
} from '../../src/Wallet/counterpartySigner'
import {
  combineSponsorSigners,
  signAsSponsor,
} from '../../src/Wallet/sponsorSigner'
import rippled from '../fixtures/rippled'

const customDefinitions = new XrplDefinitions(
  rippled.definitions.customDefinition,
)

// The default definitions plus one custom transaction type (so Sponsor,
// SponsorSignature and the other built-in fields are all available).
const customTypeDefinitions = new XrplDefinitions({
  ...baseDefinitions,
  TRANSACTION_TYPES: { ...baseDefinitions.TRANSACTION_TYPES, CustomTx: 201 },
})

// The default definitions plus a field that only these definitions can encode.
const customFieldDefinitions = new XrplDefinitions({
  ...baseDefinitions,
  FIELDS: [
    ...baseDefinitions.FIELDS,
    [
      'CustomNote',
      {
        nth: 200,
        isVLEncoded: false,
        isSerialized: true,
        isSigningField: true,
        type: 'UInt32',
      },
    ],
  ],
})

const tokenSwap = (account: string): Record<string, unknown> => ({
  TransactionType: 'TokenSwapPropose',
  Account: account,
  Flags: 2147483648,
  Sequence: 33626,
  Fee: '10',
  AccountOther: 'rJyZ28c179hKg7Gwt4P2S8zgzUTmMUMmzs',
  Expiration: 773819038,
  Amount: {
    currency: 'AAA',
    issuer: 'rDCcTxoALtAryzk4TE3mxU9hpjRm5vQcxT',
    value: '1',
  },
  AmountOther: {
    currency: 'BBB',
    issuer: 'rDCcTxoALtAryzk4TE3mxU9hpjRm5vQcxT',
    value: '1',
  },
})

function asTx(tx: Record<string, unknown>): Transaction {
  return tx as unknown as Transaction
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

describe('signing helpers with custom definitions', function () {
  const walletA = Wallet.generate()
  const walletB = Wallet.generate()
  const walletC = Wallet.generate()

  it('multisign combines custom-type blobs', function () {
    const tx = asTx(tokenSwap(walletA.classicAddress))
    const blobs = [walletB, walletC].map(
      (wallet) => wallet.sign(tx, true, customDefinitions).tx_blob,
    )

    const combined = multisign(blobs, customDefinitions)

    const decoded = decode(combined, customDefinitions)
    assert.equal(decoded.TransactionType, 'TokenSwapPropose')
    assert.lengthOf(decoded.Signers as unknown[], 2)
  })

  it('verifySignature and verifyTransaction verify a custom-type blob', function () {
    const { tx_blob } = walletA.sign(
      asTx(tokenSwap(walletA.classicAddress)),
      false,
      customDefinitions,
    )

    assert.isTrue(verifySignature(tx_blob, undefined, customDefinitions))
    assert.isTrue(walletA.verifyTransaction(tx_blob, customDefinitions))
  })

  it('signMultiBatch and combineBatchSigners handle a custom inner transaction', function () {
    const inner = (account: string): Record<string, unknown> => ({
      ...tokenSwap(account),
      Flags: 0x40000000,
      Fee: '0',
      SigningPubKey: '',
    })
    const batch = {
      TransactionType: 'Batch',
      Account: walletA.classicAddress,
      Flags: 0x00010000,
      Sequence: 1,
      Fee: '10',
      RawTransactions: [
        { RawTransaction: inner(walletB.classicAddress) },
        { RawTransaction: inner(walletC.classicAddress) },
      ],
    } as unknown as Batch

    const signedByB = clone(batch)
    const signedByC = clone(batch)
    signMultiBatch(walletB, signedByB, { definitions: customDefinitions })
    signMultiBatch(walletC, signedByC, { definitions: customDefinitions })

    const combined = combineBatchSigners(
      [signedByB, signedByC],
      customDefinitions,
    )

    const decoded = decode(combined, customDefinitions)
    assert.lengthOf(decoded.BatchSigners as unknown[], 2)
  })

  it('signAsSponsor and combineSponsorSigners handle a custom-type transaction', function () {
    const sponsored = walletA.sign(
      asTx({
        TransactionType: 'CustomTx',
        Account: walletA.classicAddress,
        Sponsor: walletB.classicAddress,
        SponsorFlags: 1,
        Sequence: 1,
        Fee: '10',
      }),
      false,
      customTypeDefinitions,
    ).tx_blob

    const single = signAsSponsor(walletB, sponsored, {
      definitions: customTypeDefinitions,
    })
    assert.isDefined(single.tx.SponsorSignature)
    assert.equal(
      decode(single.tx_blob, customTypeDefinitions).TransactionType,
      'CustomTx',
    )

    const fragments = [walletB, walletC].map(
      (wallet) =>
        signAsSponsor(wallet, sponsored, {
          multisign: true,
          definitions: customTypeDefinitions,
        }).tx_blob,
    )
    const combined = combineSponsorSigners(fragments, customTypeDefinitions)
    assert.lengthOf(combined.tx.SponsorSignature?.Signers ?? [], 2)
    assert.equal(encode(combined.tx, customTypeDefinitions), combined.tx_blob)
  })

  it('signLoanSetByCounterparty and combineLoanSetCounterpartySigners encode custom fields', function () {
    const loanSet = {
      TransactionType: 'LoanSet',
      Account: walletA.classicAddress,
      Counterparty: walletB.classicAddress,
      Flags: 0,
      Sequence: 1,
      Fee: '480',
      PaymentTotal: 1,
      LoanBrokerID:
        '033D9B59DBDC4F48FB6708892E7DB0E8FBF9710C3A181B99D9FAF7B9C82EF077',
      PrincipalRequested: '5000000',
      CustomNote: 7,
    }
    const firstParty = walletA.sign(
      asTx(loanSet),
      false,
      customFieldDefinitions,
    ).tx_blob

    const single = signLoanSetByCounterparty(walletB, firstParty, {
      definitions: customFieldDefinitions,
    })
    assert.isDefined(single.tx.CounterpartySignature)
    assert.equal(decode(single.tx_blob, customFieldDefinitions).CustomNote, 7)

    const fragments = [walletB, walletC].map(
      (wallet) =>
        signLoanSetByCounterparty(wallet, firstParty, {
          multisign: true,
          definitions: customFieldDefinitions,
        }).tx_blob,
    )
    const combined = combineLoanSetCounterpartySigners(
      fragments,
      customFieldDefinitions,
    )
    assert.lengthOf(combined.tx.CounterpartySignature?.Signers ?? [], 2)
    assert.equal(decode(combined.tx_blob, customFieldDefinitions).CustomNote, 7)
  })
})
