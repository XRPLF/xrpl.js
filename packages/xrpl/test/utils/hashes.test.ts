import fs from 'fs'
import path from 'path'

import { assert } from 'chai'
import { decode, encode } from 'ripple-binary-codec'

import {
  EnableAmendment,
  OfferCreate,
  Payment,
  Transaction,
  ValidationError,
} from '../../src'
import {
  hashStateTree,
  hashTxTree,
  hashTrustline,
  hashEscrow,
  hashPaymentChannel,
  hashSignedTx,
  hashAccountRoot,
  hashOfferId,
  hashSignerListId,
  hashVault,
  hashLoanBroker,
  hashLoan,
} from '../../src/utils/hashes'
import fixtures from '../fixtures/rippled'
import { assertResultMatch } from '../testUtils'

/**
 * Expects a corresponding ledger dump in $repo/test/fixtures/rippled folder.
 *
 * @param ledgerIndex - The ledger index of the desired dump.
 */
function createLedgerTest(ledgerIndex: number): void {
  const ledgerIndexString = String(ledgerIndex)
  const fileLocation = path.join(
    __dirname,
    '..',
    `fixtures/rippled/ledgerFull${ledgerIndex}.json`,
  )

  // eslint-disable-next-line n/no-sync -- must be sync version when not in async method
  const ledgerRaw = fs.readFileSync(fileLocation, { encoding: 'utf8' })
  const ledgerJSON = JSON.parse(ledgerRaw)

  const hasAccounts =
    Array.isArray(ledgerJSON.accountState) && ledgerJSON.accountState.length > 0

  describe(`ledger hashes ${ledgerIndexString}`, function () {
    if (hasAccounts) {
      // eslint-disable-next-line @typescript-eslint/restrict-template-expressions -- known to be a string
      it(`has account_hash of ${ledgerJSON.account_hash}`, function () {
        assert.equal(
          ledgerJSON.account_hash,
          hashStateTree(ledgerJSON.accountState),
        )
      })
    }
    // eslint-disable-next-line @typescript-eslint/restrict-template-expressions -- known to be a string
    it(`has transaction_hash of ${ledgerJSON.transaction_hash}`, function () {
      assert.equal(
        ledgerJSON.transaction_hash,
        hashTxTree(ledgerJSON.transactions),
      )
    })
  })
}

describe('Hashes', function () {
  // This is the first recorded ledger with a non empty transaction set
  createLedgerTest(38129)
  // Because, why not.
  createLedgerTest(40000)
  // 1311 AffectedNodes, no accounts
  createLedgerTest(7501326)

  it('calcAccountRootEntryHash', function () {
    const account = 'rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh'
    const expectedEntryHash =
      '2B6AC232AA4C4BE41BF49D2459FA4A0347E1B543A4C92FCEE0821C0201E2E9A8'
    const actualEntryHash = hashAccountRoot(account)

    assert.equal(actualEntryHash, expectedEntryHash)
  })

  it('calcRippleStateEntryHash', function () {
    const account1 = 'rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh'
    const account2 = 'rB5TihdPbKgMrkFqrqUC3yLdE8hhv4BdeY'
    const currency = 'USD'

    const expectedEntryHash =
      'C683B5BB928F025F1E860D9D69D6C554C2202DE0D45877ADB3077DA4CB9E125C'
    const actualEntryHash1 = hashTrustline(account1, account2, currency)
    const actualEntryHash2 = hashTrustline(account2, account1, currency)

    assert.equal(actualEntryHash1, expectedEntryHash)
    assert.equal(actualEntryHash2, expectedEntryHash)
  })

  it('will calculate the RippleState entry hash for r3kmLJN5D28dHuH8vZNUZpMC43pEHpaocV and rUAMuQTfVhbfqUDuro7zzy4jj4Wq57MPTj in UAM', function () {
    const account1 = 'r3kmLJN5D28dHuH8vZNUZpMC43pEHpaocV'
    const account2 = 'rUAMuQTfVhbfqUDuro7zzy4jj4Wq57MPTj'
    const currency = 'UAM'

    const expectedEntryHash =
      'AE9ADDC584358E5847ADFC971834E471436FC3E9DE6EA1773DF49F419DC0F65E'
    const actualEntryHash1 = hashTrustline(account1, account2, currency)
    const actualEntryHash2 = hashTrustline(account2, account1, currency)

    assert.equal(actualEntryHash1, expectedEntryHash)
    assert.equal(actualEntryHash2, expectedEntryHash)
  })

  it('calcOfferEntryHash', function () {
    const account = 'r32UufnaCGL82HubijgJGDmdE5hac7ZvLw'
    const sequence = 137
    const expectedEntryHash =
      '03F0AED09DEEE74CEF85CD57A0429D6113507CF759C597BABB4ADB752F734CE3'
    const actualEntryHash = hashOfferId(account, sequence)

    assert.equal(actualEntryHash, expectedEntryHash)
  })

  it('hashSignerListId', function () {
    const account = 'rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh'
    const expectedEntryHash =
      '778365D5180F5DF3016817D1F318527AD7410D83F8636CF48C43E8AF72AB49BF'
    const actualEntryHash = hashSignerListId(account)
    assert.equal(actualEntryHash, expectedEntryHash)
  })

  it('calcEscrowEntryHash', function () {
    const account = 'rDx69ebzbowuqztksVDmZXjizTd12BVr4x'
    const sequence = 84
    const expectedEntryHash =
      '61E8E8ED53FA2CEBE192B23897071E9A75217BF5A410E9CB5B45AAB7AECA567A'
    const actualEntryHash = hashEscrow(account, sequence)

    assert.equal(actualEntryHash, expectedEntryHash)
  })

  it('calcPaymentChannelEntryHash', function () {
    const account = 'rDx69ebzbowuqztksVDmZXjizTd12BVr4x'
    const dstAccount = 'rLFtVprxUEfsH54eCWKsZrEQzMDsx1wqso'
    const sequence = 82
    const expectedEntryHash =
      'E35708503B3C3143FB522D749AAFCC296E8060F0FB371A9A56FAE0B1ED127366'
    const actualEntryHash = hashPaymentChannel(account, dstAccount, sequence)

    assert.equal(actualEntryHash, expectedEntryHash)
  })

  it('calcVaultEntryHash', function () {
    const account = 'rDcMtA1XpH5DGwiaqFif2cYCvgk5vxHraS'
    const sequence = 18
    const expectedEntryHash =
      '9C3208D7F99E5644643542518859401A96C93D80CC5F757AF0DF1781046C0A6A'
    const actualEntryHash = hashVault(account, sequence)

    assert.equal(actualEntryHash, expectedEntryHash)
  })

  it('calcLoanBrokerHash', function () {
    const account = 'rNTrjogemt4dZD13PaqphezBWSmiApNH4K'
    const sequence = 84
    const expectedEntryHash =
      'E799B84AC949CE2D8F27435C784F15C72E6A23ACA6841BA6D2F37A1E5DA4110F'
    const actualEntryHash = hashLoanBroker(account, sequence)

    assert.equal(actualEntryHash, expectedEntryHash)
  })

  it('calcLoanHash', function () {
    const loanBrokerId =
      'AEB642A65066A6E6F03D312713475D958E0B320B74AD1A76B5B2EABB752E52AA'
    const loanSequence = 1
    const expectedEntryHash =
      'E93874AB62125DF2E86FB6C724B261F8E654E0334715C4D7160C0F148CDC9B47'
    const actualEntryHash = hashLoan(loanBrokerId, loanSequence)

    assert.equal(actualEntryHash, expectedEntryHash)
  })

  it('Hash a signed transaction correctly', function () {
    const expected_hash =
      '458101D51051230B1D56E9ACAFAA34451BF65FA000F95DF6F0FF5B3A62D83FC2'

    assertResultMatch(
      hashSignedTx(fixtures.tx.OfferCreateSell.result as Transaction),
      expected_hash,
    )
  })

  it('Hash a signed transaction blob correctly', function () {
    const expected_hash =
      '458101D51051230B1D56E9ACAFAA34451BF65FA000F95DF6F0FF5B3A62D83FC2'

    assertResultMatch(
      hashSignedTx(encode(fixtures.tx.OfferCreateSell.result)),
      expected_hash,
    )
  })

  it('Hash a signed transaction blob independent of field order', function () {
    // https://livenet.xrpl.org/transactions/0DA1520891862ACB451388F782C7DA1DE2CA68B731C4B1760CD164A0EF3C757E
    const canonicalBlob =
      '120000220000000024067115F42E20E92CD6201B06821C4E6140000000073CEC' +
      '17684000000000000BB87321024144E4CA41CF16F8D15ACF9259257CD85E8C68' +
      'CE5023D8546BAB434E29066ACE74473045022100AD248EC340A5AD08780505A1' +
      '8611E851ECBC9293573712205871FE7A1883A8CA02205E58F462F795B1C28E7E' +
      '2CC36D0124D80224D6B3644F0E530E855E71D431B72B81145AAF2E9A25545966' +
      '4C12DCFEFA96F5C62B5EEBC083146394F318A3BD906A79C796C4C0DFCBF51386' +
      '251A'
    const reorderedBlob =
      '83146394F318A3BD906A79C796C4C0DFCBF51386251A81145AAF2E9A25545966' +
      '4C12DCFEFA96F5C62B5EEBC074473045022100AD248EC340A5AD08780505A186' +
      '11E851ECBC9293573712205871FE7A1883A8CA02205E58F462F795B1C28E7E2C' +
      'C36D0124D80224D6B3644F0E530E855E71D431B72B7321024144E4CA41CF16F8' +
      'D15ACF9259257CD85E8C68CE5023D8546BAB434E29066ACE684000000000000B' +
      'B86140000000073CEC17201B06821C4E2E20E92CD624067115F4220000000012' +
      '0000'
    const expected_hash =
      '0DA1520891862ACB451388F782C7DA1DE2CA68B731C4B1760CD164A0EF3C757E'

    assertResultMatch(hashSignedTx(canonicalBlob), expected_hash)
    assertResultMatch(hashSignedTx(reorderedBlob), expected_hash)
    assertResultMatch(
      hashSignedTx(decode(reorderedBlob) as unknown as Transaction),
      expected_hash,
    )
  })

  it('Throw an error when hashing an unsigned transaction', function () {
    const offerCreateWithNoSignature: OfferCreate = {
      ...(fixtures.tx.OfferCreateSell.result as OfferCreate),
      SigningPubKey: undefined,
      TxnSignature: undefined,
    }

    assert.throws(
      () => hashSignedTx(offerCreateWithNoSignature),
      ValidationError,
    )
  })

  it('Throw when hashing an unsigned transaction blob', function () {
    const encodedOfferCreateWithNoSignature: string = encode({
      ...fixtures.tx.OfferCreateSell.result,
      SigningPubKey: undefined,
      TxnSignature: undefined,
    })

    assert.throws(
      () => hashSignedTx(encodedOfferCreateWithNoSignature),
      ValidationError,
    )
  })

  it('hashSignedTx - pseudo-transaction', function () {
    const transaction: EnableAmendment = {
      Account: 'rrrrrrrrrrrrrrrrrrrrrhoLvTp',
      Amendment:
        'AE35ABDEFBDE520372B31C957020B34A7A4A9DC3115A69803A44016477C84D6E',
      Fee: '0',
      LedgerSequence: 84206081,
      Sequence: 0,
      SigningPubKey: '',
      TransactionType: 'EnableAmendment',
    }

    assert.equal(
      hashSignedTx(transaction),
      'CA4562711E4679FE9317DD767871E90A404C7A8B84FAFD35EC2CF0231F1F6DAF',
    )
  })

  it('hashSignedTx - batch transaction', function () {
    const transaction: Payment = {
      Account: 'rPMh7Pi9ct699iZUTWaytJUoHcJ7cgyziK',
      Amount: '1000000',
      Destination: 'rJCxK2hX9tDMzbnn3cg1GU2g19Kfmhzxkp',
      Fee: '0',
      Flags: 0x40000000,
      Sequence: 470,
      SigningPubKey: '',
      TransactionType: 'Payment',
    }

    assert.equal(
      hashSignedTx(transaction),
      '9EDF5DB29F536DD3919037F1E8A72B040D075571A10C9000294C57B5ECEEA791',
    )
  })
})
