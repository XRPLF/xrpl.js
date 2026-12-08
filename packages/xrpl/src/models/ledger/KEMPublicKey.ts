import { BaseLedgerEntry, HasPreviousTxnID } from './BaseLedgerEntry'

/**
 * The ML-KEM-1024 key an account registered with a KEMKeySet transaction.
 * An account has at most one.
 *
 * @category Ledger Entries
 */
export default interface KEMPublicKey
  extends BaseLedgerEntry, HasPreviousTxnID {
  LedgerEntryType: 'KEMPublicKey'
  /** The account that registered the key. */
  Account: string
  /** The ML-KEM-1024 encapsulation key, as hex (1,568 bytes). */
  KEMPublicKey: string
  Flags: 0
  /**
   * A hint indicating which page of the owner directory links to this entry,
   * in case the directory consists of multiple pages.
   */
  OwnerNode: string
}
