import { secp256k1 } from '@noble/curves/secp256k1.js'
import { bytesToHex, hexToBytes } from '@xrplf/isomorphic/utils'
import { decodeAccountID } from 'ripple-address-codec'

import { type Client } from '../client'
import { XrplError } from '../errors'
import { LedgerIndex } from '../models/common'
import { MPToken, MPTokenIssuance } from '../models/ledger'
import { MAX_MPT_AMOUNT } from '../models/transactions/common'

import { loadMptCrypto } from './loader'
import type { ConfidentialSpendingState } from './types'

/**
 * Guard a public MPT amount before it reaches the WASM crypto layer. The crypto
 * marshalling only rejects values that would wrap a `uint64` (> 2^64 - 1), but
 * MPT amounts are capped at 2^63 - 1 ({@link MAX_MPT_AMOUNT}); an amount between
 * those bounds would assemble a valid-looking transaction that rippled then
 * rejects with `temBAD_AMOUNT`. Fail fast here instead. Mirrors the model-level
 * `validateConfidentialMPTAmount` for the builders' `bigint` inputs.
 *
 * @param amount - The public MPT amount to validate.
 * @param allowZero - Whether zero is permitted (only ConfidentialMPTConvert and,
 *   like rippled, ConfidentialMPTSend leave the amount unconstrained at zero).
 * @throws {XrplError} If the amount is negative, above the max, or a disallowed zero.
 */
export function assertConfidentialAmount(
  amount: bigint,
  allowZero: boolean,
): void {
  if (
    amount < BigInt(0) ||
    amount > MAX_MPT_AMOUNT ||
    (!allowZero && amount === BigInt(0))
  ) {
    const low = allowZero ? '0' : '1'
    throw new XrplError(
      `Confidential MPT amount out of range [${low}, ${MAX_MPT_AMOUNT.toString()}]: ${amount.toString()}`,
    )
  }
}

/**
 * Convert a classic XRPL address to its 20-byte AccountID as uppercase hex,
 * the form the `@xrplf/mpt-crypto` context-hash functions expect.
 *
 * @param account - The classic XRPL address (`r...`).
 * @returns The 20-byte AccountID encoded as uppercase hex.
 */
export function accountIdHex(account: string): string {
  return bytesToHex(decodeAccountID(account))
}

/**
 * Fetch the next sequence number for an account from the current ledger.
 *
 * @param client - A connected Client.
 * @param account - The classic XRPL address whose sequence is requested.
 * @returns The account's current `Sequence`.
 */
export async function getAccountSequence(
  client: Client,
  account: string,
): Promise<number> {
  const response = await client.request({
    command: 'account_info',
    account,
  })
  return response.result.account_data.Sequence
}

/**
 * Resolve the sequence to bind a confidential transaction to: the caller's
 * explicit value when given, otherwise the account's current sequence. The
 * builders pin this so the proof's context hash matches the submitted tx.
 *
 * @param client - A connected Client.
 * @param account - The classic XRPL address whose sequence is used as fallback.
 * @param sequence - An explicit sequence, or `undefined` to query the ledger.
 * @returns The resolved sequence number.
 */
export async function resolveSequence(
  client: Client,
  account: string,
  sequence?: number,
): Promise<number> {
  return sequence ?? (await getAccountSequence(client, account))
}

/**
 * Resolve the ledger to read confidential state from: the caller's explicit
 * index when given, otherwise the latest validated ledger. A builder resolves
 * this once and passes it to every state read ({@link fetchMPToken} and
 * {@link fetchMPTokenIssuance}) so the balance, version, and issuer/auditor keys
 * a single proof is built from all come from one coherent ledger — rather than
 * risking a straddle if a ledger closes between otherwise-parallel reads.
 *
 * The account sequence is intentionally *not* pinned here: it must be the
 * account's next usable sequence (a `current`-ledger notion), and the proof
 * binds it to the transaction by construction (`tx.Sequence` equals the value
 * the context hash is built with), so it needs no coherence with the state
 * reads. This mirrors `autofill`, which reads state at `validated` but the
 * sequence at `current`.
 *
 * @param client - A connected Client.
 * @param ledgerIndex - An explicit ledger index, or `undefined` for the latest
 *   validated ledger.
 * @returns The resolved ledger index.
 */
export async function resolveLedgerIndex(
  client: Client,
  ledgerIndex?: LedgerIndex,
): Promise<LedgerIndex> {
  return ledgerIndex ?? (await client.getLedgerIndex())
}

/**
 * Fetch a single MPToken ledger object for a (holder, issuance) pair.
 *
 * @param client - A connected Client.
 * @param account - The classic XRPL address of the token holder.
 * @param mptIssuanceID - The 24-byte hex MPTokenIssuanceID.
 * @param ledgerIndex - Ledger to read at (see {@link resolveLedgerIndex}); the
 *   server default (current) when omitted.
 * @returns The holder's MPToken ledger entry.
 * @throws {RippledError} If the MPToken does not exist.
 */
// eslint-disable-next-line max-params -- a connected client plus the (account, issuance) lookup and its ledger
export async function fetchMPToken(
  client: Client,
  account: string,
  mptIssuanceID: string,
  ledgerIndex?: LedgerIndex,
): Promise<MPToken> {
  const response = await client.request({
    command: 'ledger_entry',
    mptoken: { mpt_issuance_id: mptIssuanceID, account },
    ledger_index: ledgerIndex,
  })
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- ledger_entry returns the requested entry type
  return response.result.node as unknown as MPToken
}

/**
 * Fetch the MPTokenIssuance ledger object, which carries the registered issuer
 * and (optional) auditor encryption keys.
 *
 * @param client - A connected Client.
 * @param mptIssuanceID - The 24-byte hex MPTokenIssuanceID.
 * @param ledgerIndex - Ledger to read at (see {@link resolveLedgerIndex}); the
 *   server default (current) when omitted.
 * @returns The MPTokenIssuance ledger entry.
 * @throws {RippledError} If the MPTokenIssuance does not exist.
 */
export async function fetchMPTokenIssuance(
  client: Client,
  mptIssuanceID: string,
  ledgerIndex?: LedgerIndex,
): Promise<MPTokenIssuance> {
  const response = await client.request({
    command: 'ledger_entry',
    mpt_issuance: mptIssuanceID,
    ledger_index: ledgerIndex,
  })
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- ledger_entry returns the requested entry type
  return response.result.node as unknown as MPTokenIssuance
}

/**
 * The tightest upper bound on a confidential balance, passed to
 * `decryptAmountBounded`: no holder can hold more than the issuance's
 * confidential outstanding amount (the sum of every confidential balance). The
 * bound picks the decrypt lookup table, and a tight one keeps a small issuance
 * on the table that builds in a fraction of a second.
 *
 * `ConfidentialOutstandingAmount` is a default-valued field: rippled omits it
 * once it reaches 0 (e.g. after the last balance is converted back or clawed
 * back). An absent value therefore means the total is 0, so every balance is 0
 * and a bound of `0n` is exactly right — the zero ciphertext still decrypts.
 *
 * `outstandingDelta` raises the bound by confidential value a caller knows will be
 * added but the ledger does not yet reflect. {@link prepareConfidentialBatch} passes
 * the sum of in-batch Convert amounts, so a Send/ConvertBack/Clawback touching a
 * balance topped up earlier in the same Batch still gets a high-enough bound —
 * the fetched outstanding is pre-batch and would otherwise be too low.
 *
 * @param issuance - The MPTokenIssuance ledger entry.
 * @param outstandingDelta - Extra headroom added to the bound (default 0).
 * @returns The decrypt upper bound.
 */
export function decryptBound(
  issuance: MPTokenIssuance,
  outstandingDelta = BigInt(0),
): bigint {
  return BigInt(issuance.ConfidentialOutstandingAmount ?? 0) + outstandingDelta
}

/**
 * Check, before decrypting, that a private key is the private half of the
 * ElGamal key registered on the ledger. The public key is derived from the
 * private key instead of trusting one supplied alongside it.
 *
 * A wrong key cannot decrypt, and the decrypt only finds that out after
 * searching its whole range, which for a large issuance can take hours. This
 * fails at once, and says why.
 *
 * @param privateKey - The 32-byte hex ElGamal private key about to decrypt.
 * @param registeredKey - The 33-byte hex key on the ledger entry. The check is
 *   skipped when the entry carries none (e.g. a key an earlier inner of the same
 *   Batch registers).
 * @param field - The ledger field `registeredKey` was read from, for the error.
 * @throws {XrplError} If the private key is invalid or does not match.
 */
export function assertRegisteredKey(
  privateKey: string,
  registeredKey: string | undefined,
  field: 'HolderEncryptionKey' | 'IssuerEncryptionKey',
): void {
  if (registeredKey == null) {
    return
  }
  let derivedKey: string
  try {
    derivedKey = bytesToHex(secp256k1.getPublicKey(hexToBytes(privateKey)))
  } catch (error) {
    throw new XrplError('Invalid confidential private key', error)
  }
  if (derivedKey !== registeredKey.toUpperCase()) {
    throw new XrplError(
      `The private key does not match the registered ${field} ${registeredKey}`,
    )
  }
}

/**
 * Decrypt a holder's spendable confidential balance from the ledger.
 *
 * The first decrypt after the crypto module loads builds a lookup table. For an
 * issuance whose `ConfidentialOutstandingAmount` is below 2^24 that takes about
 * 0.1 s; for a larger one it takes tens of seconds and blocks the calling
 * thread, so in a browser consider calling this from a Web Worker. Later
 * decrypts reuse the table. See `decryptAmountBounded` in `@xrplf/mpt-crypto`.
 *
 * @param client - A connected Client.
 * @param account - The classic XRPL address of the token holder.
 * @param mptIssuanceID - The 24-byte hex MPTokenIssuanceID.
 * @param privateKey - The holder's 32-byte hex ElGamal private key.
 * @returns The decrypted spendable balance, or `0n` if the MPToken exists but has no
 * confidential spending balance set.
 * @throws {RippledError} If the account holds no MPToken for the issuance.
 * @throws {XrplError} If `privateKey` is not the account's registered
 * `HolderEncryptionKey`.
 */
// eslint-disable-next-line max-params -- a connected client plus the (account, issuance, key) lookup tuple
export async function getConfidentialBalance(
  client: Client,
  account: string,
  mptIssuanceID: string,
  privateKey: string,
): Promise<bigint> {
  // Pin both reads to one ledger so the decrypt bound (from the issuance's
  // outstanding total) can never come from an earlier ledger than the balance
  // it must cover, which would make the bound too small and the decrypt fail.
  const ledgerIndex = await client.getLedgerIndex()
  const mptoken = await fetchMPToken(
    client,
    account,
    mptIssuanceID,
    ledgerIndex,
  )
  if (mptoken.ConfidentialBalanceSpending == null) {
    return BigInt(0)
  }
  assertRegisteredKey(
    privateKey,
    mptoken.HolderEncryptionKey,
    'HolderEncryptionKey',
  )
  const [issuance, crypto] = await Promise.all([
    fetchMPTokenIssuance(client, mptIssuanceID, ledgerIndex),
    loadMptCrypto(),
  ])
  return crypto.decryptAmountBounded(
    mptoken.ConfidentialBalanceSpending,
    privateKey,
    decryptBound(issuance),
  )
}

/**
 * Read the issuer's registered ElGamal encryption key, throwing if the issuance
 * has none (Convert/Send/ConvertBack all encrypt the amount to it).
 *
 * @param issuance - The MPTokenIssuance ledger entry.
 * @param mptIssuanceID - The issuance ID, for the error message.
 * @returns The issuer's 33-byte hex public key.
 * @throws {XrplError} If no issuer encryption key is registered.
 */
export function requireIssuerKey(
  issuance: MPTokenIssuance,
  mptIssuanceID: string,
): string {
  if (issuance.IssuerEncryptionKey == null) {
    throw new XrplError(
      `Issuance ${mptIssuanceID} has no registered IssuerEncryptionKey`,
    )
  }
  return issuance.IssuerEncryptionKey
}

/**
 * Resolve the spending balance + version a Send/ConvertBack proof binds:
 * {@link prepareConfidentialBatch}'s predicted `override` when given, else the
 * account's live on-ledger values. Inside a Batch an earlier same-`(account, token)`
 * inner leaves state the ledger does not yet reflect, so the override wins.
 *
 * @param token - The account's MPToken ledger entry.
 * @param account - The account's classic address, for the error message.
 * @param override - Predicted spending state, or `undefined` for a standalone build.
 * @returns The spending ciphertext and version to prove against.
 * @throws {XrplError} If the account has no confidential spending balance.
 */
export function resolveSpendingState(
  token: MPToken,
  account: string,
  override?: ConfidentialSpendingState,
): { spending: string; version: number } {
  const spending = override?.spending ?? token.ConfidentialBalanceSpending
  if (spending == null) {
    throw new XrplError(
      `Account ${account} has no confidential spending balance`,
    )
  }
  return {
    spending,
    version: override?.version ?? token.ConfidentialBalanceVersion ?? 0,
  }
}
