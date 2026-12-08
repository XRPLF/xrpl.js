import AccountRoot from './AccountRoot'
import Amendments from './Amendments'
import AMM from './AMM'
import Bridge from './Bridge'
import Check from './Check'
import Credential from './Credential'
import Delegate from './Delegate'
import DepositPreauth from './DepositPreauth'
import DID from './DID'
import DirectoryNode from './DirectoryNode'
import Escrow from './Escrow'
import FeeSettings from './FeeSettings'
import KEMPublicKey from './KEMPublicKey'
import LedgerHashes from './LedgerHashes'
import Loan from './Loan'
import LoanBroker from './LoanBroker'
import { MPToken } from './MPToken'
import { MPTokenIssuance } from './MPTokenIssuance'
import NegativeUNL from './NegativeUNL'
import { NFTokenOffer } from './NFTokenOffer'
import { NFTokenPage } from './NFTokenPage'
import Offer from './Offer'
import Oracle from './Oracle'
import PayChannel from './PayChannel'
import PermissionedDomain from './PermissionedDomain'
import RippleState from './RippleState'
import SignerList from './SignerList'
import Sponsorship from './Sponsorship'
import Ticket from './Ticket'
import Vault from './Vault'
import XChainOwnedClaimID from './XChainOwnedClaimID'
import XChainOwnedCreateAccountClaimID from './XChainOwnedCreateAccountClaimID'

type LedgerEntry =
  | AccountRoot
  | Amendments
  | AMM
  | Bridge
  | Check
  | Credential
  | Delegate
  | DepositPreauth
  | DID
  | DirectoryNode
  | Escrow
  | FeeSettings
  | KEMPublicKey
  | LedgerHashes
  | Loan
  | LoanBroker
  | NegativeUNL
  | NFTokenOffer
  | NFTokenPage
  | Offer
  | Oracle
  | PayChannel
  | PermissionedDomain
  | RippleState
  | SignerList
  | Sponsorship
  | Ticket
  | Vault
  | XChainOwnedClaimID
  | XChainOwnedCreateAccountClaimID
  | MPToken
  | MPTokenIssuance

type LedgerEntryFilter =
  | 'account'
  | 'amendments'
  | 'amm'
  | 'bridge'
  | 'check'
  | 'credential'
  | 'delegate'
  | 'deposit_preauth'
  | 'did'
  | 'directory'
  | 'escrow'
  | 'fee'
  | 'hashes'
  | 'kem_public_key'
  | 'loan'
  | 'loan_broker'
  | 'mpt_issuance'
  | 'mptoken'
  | 'nft_offer'
  | 'nft_page'
  | 'offer'
  | 'oracle'
  | 'payment_channel'
  | 'permissioned_domain'
  | 'signer_list'
  | 'sponsorship'
  | 'state'
  | 'ticket'
  | 'vault'
  | 'xchain_owned_create_account_claim_id'
  | 'xchain_owned_claim_id'

export { LedgerEntry, LedgerEntryFilter }
