import { hexToBytes } from '@xrplf/isomorphic/utils'
import { encryptAmount, generateBlindingFactor } from '@xrplf/mpt-crypto'
import { assert } from 'chai'
import { encodeAccountID } from 'ripple-address-codec'

import { type Client } from '../../src'
import {
  accountIdHex,
  assertRegisteredKey,
  fetchMPToken,
  fetchMPTokenIssuance,
  getAccountSequence,
  getConfidentialBalance,
  resolveLedgerIndex,
  resolveSequence,
} from '../../src/confidential/ledger'
import { XrplError } from '../../src/errors'

const ADDRESS = 'rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh'
const ISSUANCE_ID = 'AB'.repeat(24)
const PUBLIC_KEY =
  '0330E7FC9D56BB25D6893BA3F317AE5BCF33B3291BD63DB32654A313222F7FD020'
const PRIVATE_KEY =
  '1ACAAEDECE405B2A958212629E16F2EB46B153EEE94CDD350FDEFF52795525B7'
// A second keypair's public key: PRIVATE_KEY is not its private half.
const OTHER_PUBLIC_KEY =
  '038AFFACA9B0DD89ABC97E519F187AEA000054F4BDDA96B83E59B8EBAD5A8E72FD'

/**
 * A minimal Client stub that answers `request` with a canned response.
 *
 * @param respond - Produces the response object for a given request.
 * @returns A Client whose `request` delegates to `respond`.
 */
function fakeClient(
  respond: (request: { command: string } & Record<string, unknown>) => unknown,
): Client {
  return {
    request: async (request: { command: string } & Record<string, unknown>) =>
      respond(request),
    getLedgerIndex: async () => 100,
  } as unknown as Client
}

describe('confidential/ledger', function () {
  describe('accountIdHex', function () {
    it('encodes a classic address to its 20-byte AccountID hex', function () {
      const hex = accountIdHex(ADDRESS)
      assert.match(hex, /^[0-9A-F]{40}$/u)
      // round-trips back to the original address
      assert.strictEqual(encodeAccountID(hexToBytes(hex)), ADDRESS)
    })
  })

  describe('getAccountSequence / resolveSequence', function () {
    it('reads Sequence from account_info', async function () {
      const client = fakeClient((request) => {
        assert.strictEqual(request.command, 'account_info')
        return { result: { account_data: { Sequence: 42 } } }
      })
      assert.strictEqual(await getAccountSequence(client, ADDRESS), 42)
    })

    it('resolveSequence prefers an explicit value without querying', async function () {
      const client = fakeClient(() => {
        throw new Error('resolveSequence must not query when given a sequence')
      })
      assert.strictEqual(await resolveSequence(client, ADDRESS, 7), 7)
    })

    it('resolveSequence falls back to the ledger sequence', async function () {
      const client = fakeClient(() => ({
        result: { account_data: { Sequence: 9 } },
      }))
      assert.strictEqual(await resolveSequence(client, ADDRESS), 9)
    })
  })

  describe('resolveLedgerIndex', function () {
    it('prefers an explicit ledger index without querying', async function () {
      const client = fakeClient(() => {
        throw new Error('resolveLedgerIndex must not query when given an index')
      })
      assert.strictEqual(await resolveLedgerIndex(client, 123), 123)
    })

    it('falls back to the latest validated ledger index', async function () {
      // fakeClient.getLedgerIndex resolves to 100.
      const client = fakeClient(() => ({}))
      assert.strictEqual(await resolveLedgerIndex(client), 100)
    })
  })

  describe('fetchMPToken / fetchMPTokenIssuance', function () {
    it('returns the MPToken node for a (holder, issuance) pair', async function () {
      const client = fakeClient((request) => {
        assert.strictEqual(request.command, 'ledger_entry')
        return {
          result: { node: { LedgerEntryType: 'MPToken', MPTAmount: '5' } },
        }
      })
      const token = await fetchMPToken(client, ADDRESS, ISSUANCE_ID)
      assert.strictEqual(token.MPTAmount, '5')
    })

    it('returns the MPTokenIssuance node', async function () {
      const client = fakeClient((request) => {
        assert.strictEqual(request.mpt_issuance, ISSUANCE_ID)
        return {
          result: {
            node: {
              LedgerEntryType: 'MPTokenIssuance',
              IssuerEncryptionKey: PUBLIC_KEY,
            },
          },
        }
      })
      const issuance = await fetchMPTokenIssuance(client, ISSUANCE_ID)
      assert.strictEqual(issuance.IssuerEncryptionKey, PUBLIC_KEY)
    })

    it('pins both reads to an explicit ledger index when given one', async function () {
      const seen: Array<number | string | undefined> = []
      const client = fakeClient((request) => {
        seen.push(request.ledger_index as number | string | undefined)
        return { result: { node: {} } }
      })
      await fetchMPToken(client, ADDRESS, ISSUANCE_ID, 777)
      await fetchMPTokenIssuance(client, ISSUANCE_ID, 777)
      assert.deepEqual(seen, [777, 777])
    })
  })

  describe('getConfidentialBalance', function () {
    it('returns 0n when no spending balance is set', async function () {
      const client = fakeClient(() => ({ result: { node: {} } }))
      const balance = await getConfidentialBalance(
        client,
        ADDRESS,
        ISSUANCE_ID,
        PRIVATE_KEY,
      )
      assert.strictEqual(balance, BigInt(0))
    })

    it('decrypts ConfidentialBalanceSpending with the holder key', async function () {
      const blinding = await generateBlindingFactor()
      const ciphertext = await encryptAmount(250n, PUBLIC_KEY, blinding)
      const client = fakeClient(() => ({
        result: {
          node: {
            ConfidentialBalanceSpending: ciphertext,
            ConfidentialOutstandingAmount: '1000000',
          },
        },
      }))
      const balance = await getConfidentialBalance(
        client,
        ADDRESS,
        ISSUANCE_ID,
        PRIVATE_KEY,
      )
      assert.strictEqual(balance, 250n)
    })

    it('decrypts a balance above the old 1,000,000 brute-force limit', async function () {
      const blinding = await generateBlindingFactor()
      const ciphertext = await encryptAmount(5_000_000n, PUBLIC_KEY, blinding)
      const client = fakeClient(() => ({
        result: {
          node: {
            ConfidentialBalanceSpending: ciphertext,
            HolderEncryptionKey: PUBLIC_KEY,
            ConfidentialOutstandingAmount: '10000000',
          },
        },
      }))
      const balance = await getConfidentialBalance(
        client,
        ADDRESS,
        ISSUANCE_ID,
        PRIVATE_KEY,
      )
      assert.strictEqual(balance, 5_000_000n)
    })

    it('rejects a private key that is not the registered HolderEncryptionKey', async function () {
      const blinding = await generateBlindingFactor()
      const ciphertext = await encryptAmount(250n, OTHER_PUBLIC_KEY, blinding)
      const client = fakeClient(() => ({
        result: {
          node: {
            ConfidentialBalanceSpending: ciphertext,
            HolderEncryptionKey: OTHER_PUBLIC_KEY,
            ConfidentialOutstandingAmount: '1000000',
          },
        },
      }))
      let error: unknown
      try {
        await getConfidentialBalance(client, ADDRESS, ISSUANCE_ID, PRIVATE_KEY)
      } catch (err) {
        error = err
      }
      assert.instanceOf(error, XrplError)
      assert.match(error.message, /HolderEncryptionKey/u)
    })

    it('returns 0n for a zeroed balance after the issuance amount is spent down', async function () {
      // After the last balance is clawed/converted back, the issuance's
      // ConfidentialOutstandingAmount reaches 0 and rippled omits the field, yet
      // the holder MPToken still carries a spending ciphertext of 0. The bound
      // must fall back to 0 (not throw) and the zero ciphertext must decrypt.
      const blinding = await generateBlindingFactor()
      const zeroCiphertext = await encryptAmount(0n, PUBLIC_KEY, blinding)
      const client = fakeClient((request) => {
        if (request.mpt_issuance == null) {
          // MPToken lookup: a spending balance of encrypted 0.
          return {
            result: { node: { ConfidentialBalanceSpending: zeroCiphertext } },
          }
        }
        // MPTokenIssuance lookup: no ConfidentialOutstandingAmount (spent down).
        return { result: { node: { IssuerEncryptionKey: PUBLIC_KEY } } }
      })
      const balance = await getConfidentialBalance(
        client,
        ADDRESS,
        ISSUANCE_ID,
        PRIVATE_KEY,
      )
      assert.strictEqual(balance, BigInt(0))
    })
  })

  describe('assertRegisteredKey', function () {
    it('accepts the private half of the registered key', function () {
      assertRegisteredKey(PRIVATE_KEY, PUBLIC_KEY, 'HolderEncryptionKey')
      assertRegisteredKey(
        PRIVATE_KEY.toLowerCase(),
        PUBLIC_KEY.toLowerCase(),
        'HolderEncryptionKey',
      )
    })

    it('skips the check when the ledger entry carries no key', function () {
      assertRegisteredKey(PRIVATE_KEY, undefined, 'HolderEncryptionKey')
    })

    it('rejects a private key that does not match', function () {
      assert.throws(
        () =>
          assertRegisteredKey(
            PRIVATE_KEY,
            OTHER_PUBLIC_KEY,
            'IssuerEncryptionKey',
          ),
        XrplError,
        /does not match the registered IssuerEncryptionKey/u,
      )
    })

    it('rejects an invalid private key', function () {
      // Zero is not a valid secp256k1 scalar; 'AABB' is not 32 bytes.
      for (const invalid of ['00'.repeat(32), 'AABB', 'not hex']) {
        assert.throws(
          () => assertRegisteredKey(invalid, PUBLIC_KEY, 'HolderEncryptionKey'),
          XrplError,
          /Invalid confidential private key/u,
        )
      }
    })
  })
})
