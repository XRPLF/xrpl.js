import { assert } from 'chai'
import { XrplDefinitions, decode } from 'ripple-binary-codec'

import {
  Batch,
  BatchFlags,
  GlobalFlags,
  LoanSet,
  LoanSetFlags,
  NFTokenMint,
  Payment,
  PaymentFlags,
  Transaction,
  walletFromSecretNumbers,
} from '../../src'
import ECDSA from '../../src/ECDSA'
import { ValidationError } from '../../src/errors'
import { Wallet } from '../../src/Wallet'
import requests from '../fixtures/requests'
import responses from '../fixtures/responses'
import rippled from '../fixtures/rippled'

const { sign: REQUEST_FIXTURES } = requests
const { sign: RESPONSE_FIXTURES } = responses

/**
 * Wallet testing.
 *
 * Provides tests for Wallet class.
 */
describe('Wallet', function () {
  const knownSecret = 'sh1HiK7SwjS1VxFdXi7qeMHRedrYX'
  const publicKeySecp256k1 =
    '03BFC2F7AE242C3493187FA0B72BE97B2DF71194FB772E507FF9DEA0AD13CA1625'
  const privateKeySecp256k1 =
    '00B6FE8507D977E46E988A8A94DB3B8B35E404B60F8B11AC5213FA8B5ABC8A8D19'
  const publicKeyED25519 =
    'ED8079E575450E256C496578480020A33E19B579D58A2DB8FF13FC6B05B9229DE3'
  const privateKeyED25519 =
    'EDD2AF6288A903DED9860FC62E778600A985BDF804E40BD8266505553E3222C3DA'

  describe('constructor', function () {
    it('initializes a wallet using a Regular Key Pair', function () {
      const masterAddress = 'rUAi7pipxGpYfPNg3LtPcf2ApiS8aw9A93'
      const regularKeyPair = {
        publicKey: 'aBRNH5wUurfhZcoyR6nRwDSa95gMBkovBJ8V4cp1C1pM28H7EPL1',
        privateKey: 'sh8i92YRnEjJy3fpFkL8txQSCVo79',
      }

      const wallet = new Wallet(
        regularKeyPair.publicKey,
        regularKeyPair.privateKey,
        {
          masterAddress,
        },
      )

      assert.equal(wallet.publicKey, regularKeyPair.publicKey)
      assert.equal(wallet.privateKey, regularKeyPair.privateKey)
      assert.equal(wallet.classicAddress, masterAddress)
    })
  })

  describe('generate', function () {
    const classicAddressPrefix = 'r'
    const ed25519KeyPrefix = 'ED'
    const secp256k1PrivateKeyPrefix = '00'

    it('generates a new wallet using default algorithm', function () {
      const wallet = Wallet.generate()

      assert.isString(wallet.publicKey)
      assert.isString(wallet.privateKey)
      assert.isString(wallet.classicAddress)
      assert.isString(wallet.address)
      assert.equal(wallet.classicAddress, wallet.address)
      assert.isString(wallet.seed)
      assert.isTrue(wallet.publicKey.startsWith(ed25519KeyPrefix))
      assert.isTrue(wallet.privateKey.startsWith(ed25519KeyPrefix))
      assert.isTrue(wallet.classicAddress.startsWith(classicAddressPrefix))
    })

    it('generates a new wallet using an invalid/unknown algorithm', function () {
      const algorithm = 'test'

      assert.throws(() => {
        // @ts-expect-error -- We know it is an invalid algorithm
        Wallet.generate(algorithm)
      }, /Invalid cryptographic signing algorithm/u)
    })

    it('generates a new wallet using algorithm ecdsa-secp256k1', function () {
      const algorithm = ECDSA.secp256k1
      const wallet = Wallet.generate(algorithm)

      assert.isString(wallet.publicKey)
      assert.isString(wallet.privateKey)
      assert.isString(wallet.classicAddress)
      assert.isString(wallet.address)
      assert.equal(wallet.classicAddress, wallet.address)
      assert.isString(wallet.seed)
      assert.isTrue(wallet.privateKey.startsWith(secp256k1PrivateKeyPrefix))
      assert.isTrue(wallet.classicAddress.startsWith(classicAddressPrefix))
    })

    it('generates a new wallet using algorithm ed25519', function () {
      const algorithm = ECDSA.ed25519
      const wallet = Wallet.generate(algorithm)

      assert.isString(wallet.publicKey)
      assert.isString(wallet.privateKey)
      assert.isString(wallet.classicAddress)
      assert.isString(wallet.address)
      assert.equal(wallet.classicAddress, wallet.address)
      assert.isString(wallet.seed)
      assert.isTrue(wallet.publicKey.startsWith(ed25519KeyPrefix))
      assert.isTrue(wallet.privateKey.startsWith(ed25519KeyPrefix))
      assert.isTrue(wallet.classicAddress.startsWith(classicAddressPrefix))
    })
  })

  describe('fromSeed', function () {
    it('infers secp256k1 from a non-sEd seed prefix when algorithm is omitted', function () {
      const wallet = Wallet.fromSeed(knownSecret)

      assert.equal(wallet.publicKey, publicKeySecp256k1)
      assert.equal(wallet.privateKey, privateKeySecp256k1)
    })

    it('infers ed25519 from an sEd seed prefix when algorithm is omitted', function () {
      const edSeed = 'sEdVaw4m9W3H3ou3VnyvDwvPAP5BEz1'
      const inferred = Wallet.fromSeed(edSeed)
      const explicit = Wallet.fromSeed(edSeed, { algorithm: ECDSA.ed25519 })

      assert.equal(inferred.publicKey, explicit.publicKey)
      assert.equal(inferred.privateKey, explicit.privateKey)
      assert.isTrue(inferred.publicKey.startsWith('ED'))
    })

    it('derives a wallet using algorithm ecdsa-secp256k1', function () {
      const algorithm = ECDSA.secp256k1
      const wallet = Wallet.fromSeed(knownSecret, { algorithm })

      assert.equal(wallet.publicKey, publicKeySecp256k1)
      assert.equal(wallet.privateKey, privateKeySecp256k1)
    })

    it('derives a wallet using algorithm ed25519', function () {
      const algorithm = ECDSA.ed25519
      const wallet = Wallet.fromSeed(knownSecret, { algorithm })

      assert.equal(wallet.publicKey, publicKeyED25519)
      assert.equal(wallet.privateKey, privateKeyED25519)
    })

    it('derives a wallet using rfc1751 mnemonic with secp256k1 key', function () {
      const algorithm = ECDSA.secp256k1
      const mnemonic =
        'CAB BETH HANK BIRD MEND SIGN GILD ANY KERN HYDE CHAT STUB'
      const expectedSeed = 'snVB4iTWYqsWZaj1hkvAy1QzqNbAg'
      const wallet = Wallet.fromMnemonic(mnemonic, {
        mnemonicEncoding: 'rfc1751',
        algorithm,
      })

      assert.equal(wallet.seed, expectedSeed)
    })

    it('derives a wallet using rfc1751 mnemonic with ed25519 key', function () {
      const algorithm = ECDSA.ed25519
      const mnemonic =
        'CAB BETH HANK BIRD MEND SIGN GILD ANY KERN HYDE CHAT STUB'
      const expectedSeed = 'sEdVaw4m9W3H3ou3VnyvDwvPAP5BEz1'
      const wallet = Wallet.fromMnemonic(mnemonic, {
        mnemonicEncoding: 'rfc1751',
        algorithm,
      })

      assert.equal(wallet.seed, expectedSeed)
    })

    it('throws an error when using an RFC1751 mnemonic for bip39', function () {
      const algorithm = ECDSA.ed25519
      const mnemonic =
        'CAB BETH HANK BIRD MEND SIGN GILD ANY KERN HYDE CHAT STUB'
      assert.throws(() => {
        Wallet.fromMnemonic(mnemonic, {
          mnemonicEncoding: 'bip39',
          algorithm,
        })
      }, /^Unable to parse the given mnemonic using bip39 encoding$/u)
    })

    it('throws an error when using an bip39 mnemonic for RFC1751', function () {
      const mnemonic =
        'draw attack antique swing base employ blur above palace lucky glide clap pen use illegal'
      assert.throws(() => {
        Wallet.fromMnemonic(mnemonic, {
          mnemonicEncoding: 'rfc1751',
        })
      }, /^Expected an RFC1751 word, but received 'attack'\. For the full list of words in the RFC1751 encoding see https:\/\/datatracker\.ietf\.org\/doc\/html\/rfc1/u)
    })

    it('derives a wallet using rfc1751 mnemonic with lowercase words', function () {
      const algorithm = ECDSA.ed25519
      const mnemonic =
        'cab beth hank bird mend sign gild any kern hyde chat stub'
      const expectedSeed = 'sEdVaw4m9W3H3ou3VnyvDwvPAP5BEz1'
      const wallet = Wallet.fromMnemonic(mnemonic, {
        mnemonicEncoding: 'rfc1751',
        algorithm,
      })

      assert.equal(wallet.seed, expectedSeed)
    })

    it('derives a wallet using a Regular Key Pair', function () {
      const masterAddress = 'rUAi7pipxGpYfPNg3LtPcf2ApiS8aw9A93'
      const regularKeyPair = {
        seed: 'sh8i92YRnEjJy3fpFkL8txQSCVo79',
        publicKey:
          '03AEEFE1E8ED4BBC009DE996AC03A8C6B5713B1554794056C66E5B8D1753C7DD0E',
        privateKey:
          '004265A28F3E18340A490421D47B2EB8DBC2C0BF2C24CEFEA971B61CED2CABD233',
      }

      const wallet = Wallet.fromSeed(regularKeyPair.seed, {
        masterAddress,
        algorithm: ECDSA.secp256k1,
      })

      assert.equal(wallet.publicKey, regularKeyPair.publicKey)
      assert.equal(wallet.privateKey, regularKeyPair.privateKey)
      assert.equal(wallet.classicAddress, masterAddress)
    })
  })

  describe('fromSecret', function () {
    it('infers secp256k1 from a non-sEd seed prefix when algorithm is omitted', function () {
      const wallet = Wallet.fromSecret(knownSecret)

      assert.equal(wallet.publicKey, publicKeySecp256k1)
      assert.equal(wallet.privateKey, privateKeySecp256k1)
    })

    it('infers ed25519 from an sEd seed prefix when algorithm is omitted', function () {
      const edSeed = 'sEdVaw4m9W3H3ou3VnyvDwvPAP5BEz1'
      const inferred = Wallet.fromSecret(edSeed)
      const explicit = Wallet.fromSecret(edSeed, { algorithm: ECDSA.ed25519 })

      assert.equal(inferred.publicKey, explicit.publicKey)
      assert.equal(inferred.privateKey, explicit.privateKey)
      assert.isTrue(inferred.publicKey.startsWith('ED'))
    })

    it('derives a wallet using algorithm ecdsa-secp256k1', function () {
      const algorithm = ECDSA.secp256k1
      const wallet = Wallet.fromSecret(knownSecret, { algorithm })

      assert.equal(wallet.publicKey, publicKeySecp256k1)
      assert.equal(wallet.privateKey, privateKeySecp256k1)
    })

    it('derives a wallet using algorithm ed25519', function () {
      const algorithm = ECDSA.ed25519
      const wallet = Wallet.fromSecret(knownSecret, { algorithm })

      assert.equal(wallet.publicKey, publicKeyED25519)
      assert.equal(wallet.privateKey, privateKeyED25519)
    })

    it('derives a wallet using a Regular Key Pair', function () {
      const masterAddress = 'rUAi7pipxGpYfPNg3LtPcf2ApiS8aw9A93'
      const regularKeyPair = {
        seed: 'sh8i92YRnEjJy3fpFkL8txQSCVo79',
        publicKey:
          '03AEEFE1E8ED4BBC009DE996AC03A8C6B5713B1554794056C66E5B8D1753C7DD0E',
        privateKey:
          '004265A28F3E18340A490421D47B2EB8DBC2C0BF2C24CEFEA971B61CED2CABD233',
      }

      const wallet = Wallet.fromSecret(regularKeyPair.seed, {
        masterAddress,
        algorithm: ECDSA.secp256k1,
      })

      assert.equal(wallet.publicKey, regularKeyPair.publicKey)
      assert.equal(wallet.privateKey, regularKeyPair.privateKey)
      assert.equal(wallet.classicAddress, masterAddress)
    })
  })

  describe('fromMnemonic', function () {
    const mnemonic =
      'assault rare scout seed design extend noble drink talk control guitar quote'
    const publicKey =
      '035953FCD81D001CF634EB44A87940F3F98ADF2483D09C914BAED0539BE50F385D'
    const privateKey =
      '0013FC461CA5799F1357C8130AF703CBA7E9C28E072C6CA8F7DEF8601CDE98F394'

    it('derives a wallet using default derivation path', function () {
      const wallet = Wallet.fromMnemonic(mnemonic, {
        algorithm: ECDSA.secp256k1,
      })

      assert.equal(wallet.publicKey, publicKey)
      assert.equal(wallet.privateKey, privateKey)
    })

    it('derives a wallet using an input derivation path', function () {
      const derivationPath = "m/44'/144'/0'/0/0"
      const wallet = Wallet.fromMnemonic(mnemonic, {
        derivationPath,
        algorithm: ECDSA.secp256k1,
      })

      assert.equal(wallet.publicKey, publicKey)
      assert.equal(wallet.privateKey, privateKey)
    })

    it('derives a wallet using a Regular Key Pair', function () {
      const masterAddress = 'rUAi7pipxGpYfPNg3LtPcf2ApiS8aw9A93'
      const regularKeyPair = {
        mnemonic: 'I IRE BOND BOW TRIO LAID SEAT GOAL HEN IBIS IBIS DARE',
        publicKey:
          '0330E7FC9D56BB25D6893BA3F317AE5BCF33B3291BD63DB32654A313222F7FD020',
        privateKey:
          '001ACAAEDECE405B2A958212629E16F2EB46B153EEE94CDD350FDEFF52795525B7',
      }

      const wallet = Wallet.fromMnemonic(regularKeyPair.mnemonic, {
        masterAddress,
        mnemonicEncoding: 'rfc1751',
        algorithm: ECDSA.secp256k1,
      })

      assert.equal(wallet.publicKey, regularKeyPair.publicKey)
      assert.equal(wallet.privateKey, regularKeyPair.privateKey)
      assert.equal(wallet.classicAddress, masterAddress)
    })

    it('derive a wallet using the default signing algorithm (ed25519) with RFC1751 mnemonic', function () {
      const masterAddress = 'rUAi7pipxGpYfPNg3LtPcf2ApiS8aw9A93'
      const regularKeyPair = {
        mnemonic: 'I IRE BOND BOW TRIO LAID SEAT GOAL HEN IBIS IBIS DARE',
        publicKey:
          'EDAAC3F98BB94F451804EF5993C847DAAA4E6154F455635659D88AA5C80F156303',
        privateKey:
          'ED93D09224D09221B8845E7A9772E0D6259CD01029C557CD95978CC674E0192B25',
      }

      const wallet = Wallet.fromMnemonic(regularKeyPair.mnemonic, {
        masterAddress,
        mnemonicEncoding: 'rfc1751',
      })

      assert.equal(wallet.publicKey, regularKeyPair.publicKey)
      assert.equal(wallet.privateKey, regularKeyPair.privateKey)
      assert.equal(wallet.classicAddress, masterAddress)
    })
  })

  describe('fromSecretNumbers', function () {
    const secretNumbersString =
      '399150 474506 009147 088773 432160 282843 253738 605430'
    const secretNumbersArray = [
      '399150',
      '474506',
      '009147',
      '088773',
      '432160',
      '282843',
      '253738',
      '605430',
    ]

    const publicKey =
      '03BFC2F7AE242C3493187FA0B72BE97B2DF71194FB772E507FF9DEA0AD13CA1625'
    const privateKey =
      '00B6FE8507D977E46E988A8A94DB3B8B35E404B60F8B11AC5213FA8B5ABC8A8D19'

    it('derives a wallet using default algorithm', function () {
      const wallet = walletFromSecretNumbers(secretNumbersString)

      assert.equal(wallet.publicKey, publicKey)
      assert.equal(wallet.privateKey, privateKey)
    })

    it('derives a wallet from secret numbers as an array using default algorithm', function () {
      const wallet = walletFromSecretNumbers(secretNumbersArray)

      assert.equal(wallet.publicKey, publicKey)
      assert.equal(wallet.privateKey, privateKey)
    })

    it('derives a wallet using algorithm ecdsa-secp256k1', function () {
      const algorithm = ECDSA.secp256k1
      const wallet = walletFromSecretNumbers(secretNumbersString, {
        algorithm,
      })

      assert.equal(wallet.publicKey, publicKey)
      assert.equal(wallet.privateKey, privateKey)
    })

    it('derives a wallet using algorithm ed25519', function () {
      const algorithm = ECDSA.ed25519
      const wallet = walletFromSecretNumbers(secretNumbersString, {
        algorithm,
      })

      assert.equal(wallet.publicKey, publicKeyED25519)
      assert.equal(wallet.privateKey, privateKeyED25519)
    })

    it('derives a wallet using a Regular Key Pair', function () {
      const masterAddress = 'rUAi7pipxGpYfPNg3LtPcf2ApiS8aw9A93'
      const regularKeyPair = {
        secretNumbers:
          '399150 474506 009147 088773 432160 282843 253738 605430',
        publicKey:
          '03BFC2F7AE242C3493187FA0B72BE97B2DF71194FB772E507FF9DEA0AD13CA1625',
        privateKey:
          '00B6FE8507D977E46E988A8A94DB3B8B35E404B60F8B11AC5213FA8B5ABC8A8D19',
      }

      const wallet = walletFromSecretNumbers(regularKeyPair.secretNumbers, {
        masterAddress,
      })

      assert.equal(wallet.publicKey, regularKeyPair.publicKey)
      assert.equal(wallet.privateKey, regularKeyPair.privateKey)
      assert.equal(wallet.classicAddress, masterAddress)
    })
  })

  describe('fromEntropy', function () {
    let entropy: number[]
    const entropyPublicKeySecp256k1 =
      '0390A196799EE412284A5D80BF78C3E84CBB80E1437A0AECD9ADF94D7FEAAFA284'
    const entropyPrivateKeySecp256k1 =
      '002512BBDFDBB77510883B7DCCBEF270B86DEAC8B64AC762873D75A1BEE6298665'
    const entropyPublicKeyED25519 =
      'ED1A7C082846CFF58FF9A892BA4BA2593151CCF1DBA59F37714CC9ED39824AF85F'
    const entropyPrivateKeyED25519 =
      'ED0B6CBAC838DFE7F47EA1BD0DF00EC282FDF45510C92161072CCFB84035390C4D'

    beforeEach(function () {
      const entropySize = 16
      entropy = new Array(entropySize).fill(0)
    })

    it('derives a wallet using entropy', function () {
      const wallet = Wallet.fromEntropy(entropy)

      assert.equal(wallet.publicKey, entropyPublicKeyED25519)
      assert.equal(wallet.privateKey, entropyPrivateKeyED25519)
    })

    it('derives a wallet using algorithm ecdsa-secp256k1', function () {
      const algorithm = ECDSA.secp256k1
      const wallet = Wallet.fromEntropy(entropy, { algorithm })

      assert.equal(wallet.publicKey, entropyPublicKeySecp256k1)
      assert.equal(wallet.privateKey, entropyPrivateKeySecp256k1)
    })

    it('derives a wallet using algorithm ed25519', function () {
      const algorithm = ECDSA.ed25519
      const wallet = Wallet.fromEntropy(entropy, { algorithm })

      assert.equal(wallet.publicKey, entropyPublicKeyED25519)
      assert.equal(wallet.privateKey, entropyPrivateKeyED25519)
    })

    it('derives a wallet using a regular key pair', function () {
      const masterAddress = 'rUAi7pipxGpYfPNg3LtPcf2ApiS8aw9A93'
      const wallet = Wallet.fromEntropy(entropy, {
        masterAddress,
      })

      assert.equal(wallet.publicKey, entropyPublicKeyED25519)
      assert.equal(wallet.privateKey, entropyPrivateKeyED25519)
      assert.equal(wallet.classicAddress, masterAddress)
    })

    it('derives a wallet using a Uint8Array', function () {
      const wallet = Wallet.fromEntropy(new Uint8Array(16).fill(0))

      assert.equal(wallet.publicKey, entropyPublicKeyED25519)
      assert.equal(wallet.privateKey, entropyPrivateKeyED25519)
    })

    // A string is iterable, so Uint8Array.from() used to coerce it: every
    // letter became NaN and stored as 0, minting a spendable wallet from
    // mostly-zero entropy with no error at all.
    it('throws when entropy is a string rather than bytes', function () {
      assert.throws(
        () => Wallet.fromEntropy('abcdefghijklmnop' as unknown as Uint8Array),
        ValidationError,
      )
    })

    it('throws when entropy is a 32-character hex string', function () {
      assert.throws(
        () =>
          Wallet.fromEntropy(
            'a3f5c1d9e8b7460213fdca9876543210' as unknown as Uint8Array,
          ),
        ValidationError,
      )
    })

    it('does not derive the zero-entropy wallet from a string', function () {
      const strings = [
        'abcdefghijklmnop',
        'zyxwvutsrqponmlk',
        'pppppppppppppppp',
      ]
      for (const input of strings) {
        assert.throws(
          () => Wallet.fromEntropy(input as unknown as Uint8Array),
          ValidationError,
        )
      }
    })

    it('throws when entropy is shorter than 16 bytes', function () {
      assert.throws(
        () => Wallet.fromEntropy(new Uint8Array(15).fill(1)),
        ValidationError,
      )
    })

    it('throws when entropy is longer than 16 bytes', function () {
      assert.throws(
        () => Wallet.fromEntropy(new Uint8Array(32).fill(7)),
        ValidationError,
      )
    })

    it('throws when entropy contains non-byte values', function () {
      const outOfRange = new Array(16).fill(0)
      outOfRange[0] = 256
      assert.throws(() => Wallet.fromEntropy(outOfRange), ValidationError)

      const notAnInteger = new Array(16).fill(0)
      notAnInteger[0] = 1.5
      assert.throws(() => Wallet.fromEntropy(notAnInteger), ValidationError)

      const nan = new Array(16).fill(0)
      nan[0] = NaN
      assert.throws(() => Wallet.fromEntropy(nan), ValidationError)
    })

    // A sparse array reports a length but holds no values at its positions.
    // `Array(n).map()` produces one, since map skips holes.
    it('throws when entropy is a sparse array', function () {
      assert.throws(() => Wallet.fromEntropy(new Array(16)), ValidationError)
      assert.throws(
        () => Wallet.fromEntropy(new Array(16).map(() => 1)),
        ValidationError,
      )
    })

    it('throws when entropy is short but length-padded', function () {
      const padded = [1, 2, 3]
      padded.length = 16
      assert.throws(() => Wallet.fromEntropy(padded), ValidationError)
    })

    // Malformed input must be rejected outright. Returning any wallet at all,
    // whatever its address, is a failure.
    it('rejects every malformed input', function () {
      const malformed = [
        'abcdefghijklmnop',
        new Array(16),
        new Array(16).map(() => 1),
        [],
      ]
      malformed.forEach((input) => {
        assert.throws(
          () => Wallet.fromEntropy(input as unknown as Uint8Array),
          ValidationError,
        )
      })
    })

    // Entropy is read by index, so an @@iterator on the caller's array cannot
    // change which bytes are used, and cannot make the read unbounded.
    it('ignores a caller-supplied @@iterator', function () {
      const lying = new Array(16).fill(200)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Hostile object under test.
      ;(lying as any)[Symbol.iterator] = function* fake(): Generator<number> {
        for (let index = 0; index < 16; index++) {
          yield 0
        }
      }
      const wallet = Wallet.fromEntropy(lying)
      assert.equal(
        wallet.classicAddress,
        Wallet.fromEntropy(new Array(16).fill(200)).classicAddress,
      )
      assert.notEqual(
        wallet.classicAddress,
        Wallet.fromEntropy(new Uint8Array(16)).classicAddress,
      )
    })

    it('does not hang on a non-terminating @@iterator', function () {
      const eternal = new Array(15).fill(1)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Hostile object under test.
      ;(eternal as any)[Symbol.iterator] =
        function* forever(): Generator<number> {
          for (;;) {
            yield 1
          }
        }
      assert.throws(() => Wallet.fromEntropy(eternal), ValidationError)
    })

    it('throws when entropy is null or undefined', function () {
      assert.throws(
        () => Wallet.fromEntropy(null as unknown as Uint8Array),
        ValidationError,
      )
      assert.throws(
        () => Wallet.fromEntropy(undefined as unknown as Uint8Array),
        ValidationError,
      )
    })
  })

  // eslint-disable-next-line max-statements -- Required for test coverage.
  describe('sign', function () {
    let wallet: Wallet

    beforeEach(function () {
      wallet = Wallet.fromSeed('ss1x3KLrSvfg7irFc1D929WXZ7z9H', {
        algorithm: ECDSA.secp256k1,
      })
    })

    it('sign successfully', async function () {
      const result = wallet.sign(REQUEST_FIXTURES.normal as Transaction)
      assert.deepEqual(result, {
        tx_blob: RESPONSE_FIXTURES.normal.signedTransaction,
        hash: 'E72FB3D6E6D5BEE4ACD239E66332DFF38E5467450017210382B775DC11DDCC78',
      })
    })

    it('sign with lowercase hex data in memo (hex should be case insensitive)', async function () {
      const secret = 'shd2nxpFD6iBRKWsRss2P4tKMWyy9'
      const lowercaseMemoTx: Transaction = {
        TransactionType: 'Payment',
        Flags: 2147483648,
        Account: 'rwiZ3q3D3QuG4Ga2HyGdq3kPKJRGctVG8a',
        Amount: '10000000',
        LastLedgerSequence: 14000999,
        Destination: 'rUeEBYXHo8vF86Rqir3zWGRQ84W9efdAQd',
        Fee: '12',
        Sequence: 12,
        SourceTag: 8888,
        DestinationTag: 9999,
        Memos: [
          {
            Memo: {
              MemoType:
                '687474703a2f2f6578616d706c652e636f6d2f6d656d6f2f67656e65726963',
              MemoData: '72656e74',
            },
          },
        ],
      }

      const result = Wallet.fromSeed(secret, {
        algorithm: ECDSA.secp256k1,
      }).sign(lowercaseMemoTx)
      assert.deepEqual(result, {
        tx_blob:
          '120000228000000023000022B8240000000C2E0000270F201B00D5A36761400000000098968068400000000000000C73210305E09ED602D40AB1AF65646A4007C2DAC17CB6CDACDE301E74FB2D728EA057CF744730450221009C00E8439E017CA622A5A1EE7643E26B4DE9C808DE2ABE45D33479D49A4CEC66022062175BE8733442FA2A4D9A35F85A57D58252AE7B19A66401FE238B36FA28E5A081146C1856D0E36019EA75C56D7E8CBA6E35F9B3F71583147FB49CD110A1C46838788CD12764E3B0F837E0DDF9EA7C1F687474703A2F2F6578616D706C652E636F6D2F6D656D6F2F67656E657269637D0472656E74E1F1',
        hash: '41B9CB78D8E18A796CDD4B0BC6FB0EA19F64C4F25FDE23049197852CAB71D10D',
      })
    })

    it('sign throws when MemoType is not a hex value', async function () {
      const secret = 'shd2nxpFD6iBRKWsRss2P4tKMWyy9'
      const lowercaseMemoTx: Transaction = {
        TransactionType: 'Payment',
        Flags: 2147483648,
        Account: 'rwiZ3q3D3QuG4Ga2HyGdq3kPKJRGctVG8a',
        Amount: '10000000',
        LastLedgerSequence: 14000999,
        Destination: 'rUeEBYXHo8vF86Rqir3zWGRQ84W9efdAQd',
        Fee: '12',
        Sequence: 12,
        SourceTag: 8888,
        DestinationTag: 9999,
        Memos: [
          {
            Memo: {
              MemoType: 'not hex value',
              MemoData: '72656e74',
            },
          },
        ],
      }
      assert.throws(() => {
        Wallet.fromSeed(secret).sign(lowercaseMemoTx)
      }, /BaseTransaction: invalid Memos/u)
    })

    it('sign throws when MemoData is not a hex value', async function () {
      const secret = 'shd2nxpFD6iBRKWsRss2P4tKMWyy9'
      const lowercaseMemoTx: Transaction = {
        TransactionType: 'Payment',
        Flags: 2147483648,
        Account: 'rwiZ3q3D3QuG4Ga2HyGdq3kPKJRGctVG8a',
        Amount: '10000000',
        LastLedgerSequence: 14000999,
        Destination: 'rUeEBYXHo8vF86Rqir3zWGRQ84W9efdAQd',
        Fee: '12',
        Sequence: 12,
        SourceTag: 8888,
        DestinationTag: 9999,
        Memos: [
          {
            Memo: {
              MemoData: 'not hex value',
            },
          },
        ],
      }
      assert.throws(() => {
        Wallet.fromSeed(secret).sign(lowercaseMemoTx)
      }, /BaseTransaction: invalid Memos/u)
    })

    it('sign throws when MemoFormat is not a hex value', async function () {
      const secret = 'shd2nxpFD6iBRKWsRss2P4tKMWyy9'
      const lowercaseMemoTx: Transaction = {
        TransactionType: 'Payment',
        Flags: 2147483648,
        Account: 'rwiZ3q3D3QuG4Ga2HyGdq3kPKJRGctVG8a',
        Amount: '10000000',
        LastLedgerSequence: 14000999,
        Destination: 'rUeEBYXHo8vF86Rqir3zWGRQ84W9efdAQd',
        Fee: '12',
        Sequence: 12,
        SourceTag: 8888,
        DestinationTag: 9999,
        Memos: [
          {
            Memo: {
              MemoFormat: 'not hex value',
            },
          },
        ],
      }
      assert.throws(() => {
        Wallet.fromSeed(secret).sign(lowercaseMemoTx)
      }, /BaseTransaction: invalid Memos/u)
    })

    it('sign with EscrowFinish', async function () {
      const result = wallet.sign(REQUEST_FIXTURES.escrow as Transaction)
      assert.deepEqual(result, {
        tx_blob: RESPONSE_FIXTURES.escrow.signedTransaction,
        hash: '57403FD0788EB7CCB25A255A3B0B509ED727DB83AE7950402DBACB999A2576B3',
      })
    })

    it('sign with multisignAddress', async function () {
      const signature = wallet.sign(
        REQUEST_FIXTURES.signAs as Transaction,
        true,
      )
      assert.deepEqual(signature, {
        tx_blob: RESPONSE_FIXTURES.signAs.signedTransaction,
        hash: 'D8CF5FC93CFE5E131A34599AFB7CE186A5B8D1B9F069E35F4634AD3B27837E35',
      })
    })

    it('sign with X Address and no given tag for multisignAddress', async function () {
      const signature = wallet.sign(
        REQUEST_FIXTURES.signAs as Transaction,
        wallet.getXAddress(),
      )
      assert.deepEqual(signature, {
        tx_blob: RESPONSE_FIXTURES.signAs.signedTransaction,
        hash: 'D8CF5FC93CFE5E131A34599AFB7CE186A5B8D1B9F069E35F4634AD3B27837E35',
      })
    })

    it('sign with regular address for multisignAddress', async function () {
      const signature = wallet.sign(
        REQUEST_FIXTURES.signAs as Transaction,
        wallet.address,
      )
      assert.deepEqual(signature, {
        tx_blob: RESPONSE_FIXTURES.signAs.signedTransaction,
        hash: 'D8CF5FC93CFE5E131A34599AFB7CE186A5B8D1B9F069E35F4634AD3B27837E35',
      })
    })

    it('sign with X Address and tag for multisignAddress', async function () {
      const signature = wallet.sign(
        REQUEST_FIXTURES.signAs as Transaction,
        wallet.getXAddress(0),
      )
      // Adding a tag changes the classicAddress, which changes the signature from RESPONSE_FIXTURES.signAs
      const expectedSignature = {
        tx_blob:
          '120000240000000261400000003B9ACA00684000000000000032730081142E244E6F20104E57C0C60BD823CB312BF10928C78314B5F762798A53D543A014CAF8B297CFF8F2F937E8F3E0102300000000732102A8A44DB3D4C73EEEE11DFE54D2029103B776AA8A8D293A91D645977C9DF5F54474473045022100B3F8205578C6A68D3BBD27650F5D2E983718D502C250C5147F07B7EDD8E8583E02207B892818BD58E328C2797F15694A505937861586D527849065B582523E390B128114B3263BD0A9BF9DFDBBBBD07F536355FF477BF0E9E1F1',
        hash: 'D4E6BC7FEA5B9624A09750F8931BE269554BE8C735A83EBD012188B87D4757C8',
      }

      assert.deepEqual(signature, expectedSignature)
    })

    it('sign throws when the transaction Account does not match the wallet', async function () {
      const tx: Transaction = {
        TransactionType: 'Payment',
        Account: 'rQ3PTWGLCbPz8ZCicV5tCX3xuymojTng5r',
        Destination: wallet.address,
        Amount: '20000000',
        Sequence: 1,
        Fee: '12',
      }
      assert.throws(() => {
        wallet.sign(tx)
      }, /The wallet used to sign a transaction must match its Account \(or its Delegate, if present\)/u)
    })

    it('sign succeeds for a regular key wallet when Account is the master address', async function () {
      const masterAddress = 'rUAi7pipxGpYfPNg3LtPcf2ApiS8aw9A93'
      const regularKeyWallet = Wallet.fromSeed(
        'sh8i92YRnEjJy3fpFkL8txQSCVo79',
        {
          masterAddress,
          algorithm: ECDSA.secp256k1,
        },
      )
      const tx: Transaction = {
        TransactionType: 'Payment',
        Account: masterAddress,
        Destination: wallet.address,
        Amount: '20000000',
        Sequence: 1,
        Fee: '12',
      }
      const result = regularKeyWallet.sign(tx)
      assert.isString(result.tx_blob)
    })

    it('sign throws for a regular key wallet when Account is not the master address', async function () {
      const masterAddress = 'rUAi7pipxGpYfPNg3LtPcf2ApiS8aw9A93'
      const regularKeyWallet = Wallet.fromSeed(
        'sh8i92YRnEjJy3fpFkL8txQSCVo79',
        {
          masterAddress,
          algorithm: ECDSA.secp256k1,
        },
      )
      const tx: Transaction = {
        TransactionType: 'Payment',
        Account: wallet.address,
        Destination: wallet.address,
        Amount: '20000000',
        Sequence: 1,
        Fee: '12',
      }
      assert.throws(() => {
        regularKeyWallet.sign(tx)
      }, /The wallet used to sign a transaction must match its Account \(or its Delegate, if present\)/u)
    })

    it('sign succeeds when Delegate matches the wallet even though Account does not', async function () {
      const tx: Transaction = {
        TransactionType: 'Payment',
        Account: 'rQ3PTWGLCbPz8ZCicV5tCX3xuymojTng5r',
        Destination: wallet.address,
        Amount: '20000000',
        Sequence: 1,
        Fee: '12',
        Delegate: wallet.address,
      }
      const result = wallet.sign(tx)
      assert.isString(result.tx_blob)
    })

    it('sign throws when Delegate is present and does not match the wallet', async function () {
      const tx: Transaction = {
        TransactionType: 'Payment',
        Account: wallet.address,
        Destination: 'rQ3PTWGLCbPz8ZCicV5tCX3xuymojTng5r',
        Amount: '20000000',
        Sequence: 1,
        Fee: '12',
        Delegate: 'rQ3PTWGLCbPz8ZCicV5tCX3xuymojTng5r',
      }
      assert.throws(() => {
        wallet.sign(tx)
      }, /The wallet used to sign a transaction must match its Account \(or its Delegate, if present\)/u)
    })

    it('sign throws when given a transaction that is already signed', async function () {
      const result = wallet.sign(REQUEST_FIXTURES.normal as Transaction)
      assert.throws(() => {
        const tx = decode(result.tx_blob) as unknown as Transaction
        wallet.sign(tx)
      }, /txJSON must not contain "TxnSignature" or "Signers" properties/u)
    })

    it('sign with an EscrowExecution transaction', async function () {
      const result = wallet.sign(REQUEST_FIXTURES.escrow as Transaction)
      assert.deepEqual(result, {
        tx_blob: RESPONSE_FIXTURES.escrow.signedTransaction,
        hash: '57403FD0788EB7CCB25A255A3B0B509ED727DB83AE7950402DBACB999A2576B3',
      })
    })

    it('sign succeeds when given a transaction with no flags', async function () {
      const tx: Transaction = {
        TransactionType: 'Payment',
        Account: wallet.address,
        Destination: 'rQ3PTWGLCbPz8ZCicV5tCX3xuymojTng5r',
        Amount: '20000000',
        Sequence: 1,
        Fee: '12',
      }
      const result = wallet.sign(tx)
      const expectedResult = {
        tx_blob:
          '1200002400000001614000000001312D0068400000000000000C732102A8A44DB3D4C73EEEE11DFE54D2029103B776AA8A8D293A91D645977C9DF5F54474473045022100A5E6B947ADD757EB249F5593F976DBE6106A6EA286F9D05D5EFEDC7203639F5E02202BB36988CA9E2CCF3FA1BC165EC922B088AB38583A4604E884F9A632F93C2FFE8114B3263BD0A9BF9DFDBBBBD07F536355FF477BF0E98314FDB08D07AAA0EB711793A3027304D688E10C3648',
        hash: '6567C7D9C20349D440D810DBE5F4F59ABE2FD21CF62EF100F0B98A416B33E780',
      }

      const decoded = decode(result.tx_blob)
      assert(
        decoded.Flags == null,
        `Flags = ${JSON.stringify(decoded.Flags)}, should be undefined`,
      )
      assert.deepEqual(result, expectedResult)
    })

    it('sign succeeds when given flags as an object', async function () {
      const payment: Payment = {
        TransactionType: 'Payment',
        Account: wallet.address,
        Destination: 'rQ3PTWGLCbPz8ZCicV5tCX3xuymojTng5r',
        Amount: '20000000',
        Sequence: 1,
        Fee: '12',
        Flags: { tfPartialPayment: true },
      }
      const loanSet: LoanSet = {
        TransactionType: 'LoanSet',
        Account: wallet.address,
        LoanBrokerID:
          '033D9B59DBDC4F48FB6708892E7DB0E8FBF9710C3A181B99D9FAF7B9C82EF077',
        PrincipalRequested: '5000000',
        Sequence: 1,
        Fee: '12',
        Flags: { tfLoanOverpayment: true },
      }

      assert.strictEqual(
        decode(wallet.sign(payment).tx_blob).Flags,
        PaymentFlags.tfPartialPayment,
      )
      assert.strictEqual(
        decode(wallet.sign(loanSet).tx_blob).Flags,
        LoanSetFlags.tfLoanOverpayment,
      )
      assert.deepEqual(
        wallet.sign(payment),
        wallet.sign({ ...payment, Flags: PaymentFlags.tfPartialPayment }),
      )
    })

    it('sign succeeds when Batch inner transactions have flags as an object', async function () {
      const inner = (
        Sequence: number,
        Flags: Payment['Flags'],
      ): { RawTransaction: Payment } => ({
        RawTransaction: {
          TransactionType: 'Payment',
          Account: wallet.classicAddress,
          Destination: 'rQ3PTWGLCbPz8ZCicV5tCX3xuymojTng5r',
          Amount: '1000',
          Fee: '0',
          SigningPubKey: '',
          Sequence,
          Flags,
        },
      })
      const batch: Batch = {
        TransactionType: 'Batch',
        Account: wallet.classicAddress,
        Fee: '40',
        Sequence: 1,
        Flags: BatchFlags.tfAllOrNothing,
        RawTransactions: [
          inner(2, { tfInnerBatchTxn: true, tfPartialPayment: true }),
          inner(3, { tfInnerBatchTxn: true }),
        ],
      }
      const numericFlags = [
        // eslint-disable-next-line no-bitwise -- combine flags
        GlobalFlags.tfInnerBatchTxn | PaymentFlags.tfPartialPayment,
        GlobalFlags.tfInnerBatchTxn,
      ]

      assert.deepEqual(
        wallet.sign(batch),
        wallet.sign({
          ...batch,
          RawTransactions: [
            inner(2, numericFlags[0]),
            inner(3, numericFlags[1]),
          ],
        }),
      )
      // The caller's transaction is left as given
      assert.deepEqual(batch.RawTransactions[1].RawTransaction.Flags, {
        tfInnerBatchTxn: true,
      })
    })

    it('sign succeeds with source.amount/destination.minAmount', async function () {
      // See also: 'preparePayment with source.amount/destination.minAmount'

      const tx: Transaction = {
        TransactionType: 'Payment',
        Account: wallet.address,
        Destination: 'rEX4LtGJubaUcMWCJULcy4NVxGT9ZEMVRq',
        Amount: {
          currency: 'USD',
          issuer: 'rMaa8VLBTjwTJWA2kSme4Sqgphhr6Lr6FH',
          value:
            '999999999999999900000000000000000000000000000000000000000000000000000000000000000000000000000000',
        },
        Flags: 2147614720,
        SendMax: {
          currency: 'GBP',
          issuer: 'rpat5TmYjDsnFSStmgTumFgXCM9eqsWPro',
          value: '0.1',
        },
        DeliverMin: {
          currency: 'USD',
          issuer: 'rMaa8VLBTjwTJWA2kSme4Sqgphhr6Lr6FH',
          value: '0.1248548562296331',
        },
        Sequence: 23,
        LastLedgerSequence: 8820051,
        Fee: '12',
      }

      const result = wallet.sign(tx)
      const expectedResult = {
        tx_blob:
          '12000022800200002400000017201B0086955361EC6386F26FC0FFFF0000000000000000000000005553440000000000DC596C88BCDE4E818D416FCDEEBF2C8656BADC9A68400000000000000C69D4438D7EA4C6800000000000000000000000000047425000000000000C155FFE99C8C91F67083CEFFDB69EBFE76348CA6AD4446F8C5D8A5E0B0000000000000000000000005553440000000000DC596C88BCDE4E818D416FCDEEBF2C8656BADC9A732102A8A44DB3D4C73EEEE11DFE54D2029103B776AA8A8D293A91D645977C9DF5F54474463044022001BF2689117A6ECBD6287B2595E8DEB7D054367B94B2C83009E40A14256DA580022022356301697D7AFC983A54AC78C641CB06149E5D2F462CAEB5A015AC919E6EA78114B3263BD0A9BF9DFDBBBBD07F536355FF477BF0E983149F500E50C2F016CA01945E5A1E5846B61EF2D376',
        hash: '87BF180D425B6C0F3566A067675EE3B4BFC5164BC9FF165DA190B1CCC5F6DF4B',
      }
      const decoded = decode(result.tx_blob)
      assert(
        decoded.Flags === 2147614720,
        `Flags = ${JSON.stringify(decoded.Flags)}, should be 2147614720`,
      )
      assert.deepEqual(result, expectedResult)
    })

    it('sign throws when encoded tx does not match decoded tx because of illegal small fee', async function () {
      const tx: Transaction = {
        Flags: 2147483648,
        TransactionType: 'AccountSet',
        Account: wallet.address,
        Domain: '6578616D706C652E636F6D',
        LastLedgerSequence: 8820051,
        Fee: '1.2',
        Sequence: 23,
        SigningPubKey:
          '02F89EAEC7667B30F33D0687BBA86C3FE2A08CCA40A9186C5BDE2DAA6FA97A37D8',
      }

      assert.throws(() => {
        wallet.sign(tx)
      }, /1\.2 is an illegal amount/u)
    })

    it('sign throws when encoded tx does not match decoded tx because of illegal higher fee', async function () {
      const tx: Transaction = {
        Flags: 2147483648,
        TransactionType: 'AccountSet',
        Account: wallet.address,
        Domain: '6578616D706C652E636F6D',
        LastLedgerSequence: 8820051,
        Fee: '1123456.7',
        Sequence: 23,
        SigningPubKey:
          '02F89EAEC7667B30F33D0687BBA86C3FE2A08CCA40A9186C5BDE2DAA6FA97A37D8',
      }

      assert.throws(() => {
        wallet.sign(tx)
      }, /1123456\.7 is an illegal amount/u)
    })

    it('sign with a ticket transaction', async function () {
      const result = wallet.sign(REQUEST_FIXTURES.ticket as Transaction)
      assert.deepEqual(result, {
        tx_blob: RESPONSE_FIXTURES.ticket.signedTransaction,
        hash: '37E8AABC85B8754CBCBD911A58DE3C781C162ADC5B0F724922DB8BBAF4984C10',
      })
    })

    it('sign with a Payment transaction with paths', async function () {
      const payment: Transaction = {
        TransactionType: 'Payment',
        Account: wallet.address,
        Destination: 'rKT4JX4cCof6LcDYRz8o3rGRu7qxzZ2Zwj',
        Amount: {
          currency: 'USD',
          issuer: 'rVnYNK9yuxBz4uP8zC8LEFokM2nqH3poc',
          value:
            '999999999999999900000000000000000000000000000000000000000000000000000000000000000000000000000000',
        },
        Flags: 2147614720,
        SendMax: '100',
        DeliverMin: {
          currency: 'USD',
          issuer: 'rVnYNK9yuxBz4uP8zC8LEFokM2nqH3poc',
          value: '0.00004579644712312366',
        },
        Paths: [
          [{ currency: 'USD', issuer: 'rVnYNK9yuxBz4uP8zC8LEFokM2nqH3poc' }],
        ],
        LastLedgerSequence: 15696358,
        Sequence: 1,
        Fee: '12',
      }
      const result = wallet.sign(payment)
      assert.deepEqual(result, {
        tx_blob:
          '12000022800200002400000001201B00EF81E661EC6386F26FC0FFFF0000000000000000000000005553440000000000054F6F784A58F9EFB0A9EB90B83464F9D166461968400000000000000C6940000000000000646AD3504529A0465E2E0000000000000000000000005553440000000000054F6F784A58F9EFB0A9EB90B83464F9D1664619732102A8A44DB3D4C73EEEE11DFE54D2029103B776AA8A8D293A91D645977C9DF5F54474473045022100F949FBAC6CC4E360A378255E607119B0278311473978E60F1E23D0EEFD69695D02204DA7C5489A1D714139BF5D740D6075F28BA269E1241280DE70701FD77193D2AF8114B3263BD0A9BF9DFDBBBBD07F536355FF477BF0E98314CA6EDC7A28252DAEA6F2045B24F4D7C333E146170112300000000000000000000000005553440000000000054F6F784A58F9EFB0A9EB90B83464F9D166461900',
        hash: '6E2429738C4153DCEA098974E59D7CE84283CB72C7BD6C2852896EB98E076555',
      })
    })

    it('sign with a prepared payment', async function () {
      const payment: Transaction = {
        TransactionType: 'Payment',
        Account: wallet.address,
        Destination: 'rQ3PTWGLCbPz8ZCicV5tCX3xuymojTng5r',
        Amount: '1',
        Flags: 2147483648,
        Sequence: 23,
        LastLedgerSequence: 8819954,
        Fee: '12',
      }
      const result = wallet.sign(payment)
      const expectedResult = {
        tx_blob:
          '12000022800000002400000017201B008694F261400000000000000168400000000000000C732102A8A44DB3D4C73EEEE11DFE54D2029103B776AA8A8D293A91D645977C9DF5F544744730450221009C73343FAAA0FA0D348F31A7D5C7531D1BC5E5652214AA2055227EBA502CEBF102205CBC13B3C4A03D28CDC8121C5CDBF28DB0D67408AD27A61AB25CA0F27141D3D68114B3263BD0A9BF9DFDBBBBD07F536355FF477BF0E98314FDB08D07AAA0EB711793A3027304D688E10C3648',
        hash: '8D33361F9D5A45E2D73DD1A35728F3BC4F0C33CED4559495F38EA818CD10B457',
      }

      assert.deepEqual(result, expectedResult)
    })

    it('sign throws when an illegal amount is provided', async function () {
      const payment: Transaction = {
        TransactionType: 'Payment',
        Account: wallet.address,
        Destination: 'rQ3PTWGLCbPz8ZCicV5tCX3xuymojTng5r',
        Amount: '1.1234567',
        Flags: 2147483648,
        Sequence: 23,
        LastLedgerSequence: 8819954,
        Fee: '12',
      }
      assert.throws(() => {
        wallet.sign(payment)
      }, /^1.1234567 is an illegal amount/u)
    })

    it('sign throws when an oversized MPT amount is provided', function () {
      const mptIssuanceId = '00002403C84A0A28E0190E208E982C352BBD5006600555CF'
      // 9223372036854775807 is 2^63 - 1, the largest valid MPT amount.
      // Keep the amount in an untyped literal: a `Transaction`'s `Amount` union
      // is not assignable to the codec's JSON return type, so comparing against
      // `base.Amount` fails to type-check under ts-jest (TS2345).
      const maxAmount = {
        mpt_issuance_id: mptIssuanceId,
        value: '9223372036854775807',
      }
      const base: Transaction = {
        TransactionType: 'Payment',
        Account: wallet.classicAddress,
        Destination: 'rQ3PTWGLCbPz8ZCicV5tCX3xuymojTng5r',
        Amount: maxAmount,
        Fee: '10',
        Sequence: 1,
      }
      // The valid maximum signs and round-trips unchanged on the public path.
      assert.deepEqual(decode(wallet.sign(base).tx_blob).Amount, maxAmount)

      // 18446744073709551621 is 2^64 + 5; without the range check it is
      // truncated to 5 and signed. It must throw instead.
      const oversized: Transaction = {
        ...base,
        Amount: {
          mpt_issuance_id: mptIssuanceId,
          value: '18446744073709551621',
        },
      }
      assert.throws(
        () => wallet.sign(oversized),
        /^18446744073709551621 is an illegal amount/u,
      )
    })

    const issuedCurrencyPayment: Transaction = {
      TransactionType: 'Payment',
      Account: 'rHLEki8gPUMnF72JnuALvnAMRhRemzhRke',
      Destination: 'rQ3PTWGLCbPz8ZCicV5tCX3xuymojTng5r',
      Amount: {
        currency: 'foo',
        issuer: 'rnURbz5HLbvqEq69b1B4TX6cUTNMmcrBqi',
        value: '123.40',
      },
      Flags: 2147483648,
      Sequence: 23,
      LastLedgerSequence: 8819954,
      Fee: '12',
    }

    it('lowercase standard currency code signs successfully', async function () {
      const payment: Payment = { ...issuedCurrencyPayment }
      payment.Amount = {
        currency: 'foo',
        issuer: 'rnURbz5HLbvqEq69b1B4TX6cUTNMmcrBqi',
        value: '123.40',
      }

      assert.deepEqual(wallet.sign(payment), {
        tx_blob:
          '12000022800000002400000017201B008694F261D504625103A72000000000000000000000000000666F6F00000000002E099DD75FDD96EB4A603037844F964832FED86B68400000000000000C732102A8A44DB3D4C73EEEE11DFE54D2029103B776AA8A8D293A91D645977C9DF5F54474473045022100A5DD3155108ACE0423FCC0D54AFA6B94B3184E4B1582F16616991BBC4FF8BE140220543EEBE9D78DEABAF9B5478D3712E954DB8975F1EA6B29E0E8903F6E39672D048114B3263BD0A9BF9DFDBBBBD07F536355FF477BF0E98314FDB08D07AAA0EB711793A3027304D688E10C3648',
        hash: 'B2279700D8DE156745C64D6F9EC41C677FA612C11DA11A977EC26FFDB60AA049',
      })
    })

    it('issued currency in standard or hex format signs to the same transaction', async function () {
      const payment: Payment = { ...issuedCurrencyPayment }
      payment.Amount = {
        currency: '***',
        issuer: 'rnURbz5HLbvqEq69b1B4TX6cUTNMmcrBqi',
        value: '123.40',
      }

      const payment2: Payment = { ...issuedCurrencyPayment }
      payment2.Amount = {
        currency: '0000000000000000000000002A2A2A0000000000',
        issuer: 'rnURbz5HLbvqEq69b1B4TX6cUTNMmcrBqi',
        value: '123.40',
      }

      assert.deepEqual(wallet.sign(payment), wallet.sign(payment2))
    })

    it('sign throws when a payment contains an issued currency like XRP', async function () {
      const payment: Payment = { ...issuedCurrencyPayment }
      payment.Amount = {
        currency: 'xrp',
        issuer: 'rnURbz5HLbvqEq69b1B4TX6cUTNMmcrBqi',
        value: '123.40',
      }
      assert.throws(() => {
        wallet.sign(payment)
      }, /^Cannot have an issued currency with a similar standard code to XRP \(received 'xrp'\)\. XRP is not an issued currency\./u)
    })

    it('sign does NOT throw when a payment contains an issued currency like xrp in hex string format', async function () {
      const payment: Payment = { ...issuedCurrencyPayment }
      payment.Amount = {
        currency: '0000000000000000000000007872700000000000',
        issuer: 'rnURbz5HLbvqEq69b1B4TX6cUTNMmcrBqi',
        value: '123.40',
      }
      assert.deepEqual(wallet.sign(payment), {
        tx_blob:
          '12000022800000002400000017201B008694F261D504625103A7200000000000000000000000000078727000000000002E099DD75FDD96EB4A603037844F964832FED86B68400000000000000C732102A8A44DB3D4C73EEEE11DFE54D2029103B776AA8A8D293A91D645977C9DF5F54474463044022046F62E92E2B95424C777CF4A64AA468514ED844D1C38BE3E7CA075A82A4FF1C60220340716ED7D384B4CE46F1D37A7ABC9D3A566FFEC807949C06394052631CE7BEA8114B3263BD0A9BF9DFDBBBBD07F536355FF477BF0E98314FDB08D07AAA0EB711793A3027304D688E10C3648',
        hash: '710BDB71255342FAD4025EFF21316007CF26A912532C7B585628AA54CDA7421C',
      })
    })

    it('sign succeeds with standard currency code with symbols', async function () {
      const payment: Payment = { ...issuedCurrencyPayment }
      payment.Amount = {
        currency: '***',
        issuer: 'rnURbz5HLbvqEq69b1B4TX6cUTNMmcrBqi',
        value: '123.40',
      }
      const result = wallet.sign(payment)
      const expectedResult = {
        tx_blob:
          '12000022800000002400000017201B008694F261D504625103A720000000000000000000000000002A2A2A00000000002E099DD75FDD96EB4A603037844F964832FED86B68400000000000000C732102A8A44DB3D4C73EEEE11DFE54D2029103B776AA8A8D293A91D645977C9DF5F54474473045022100B92349FA8D540607B3BE6D87F07C69725401052807F342AA942AB30B73565FCB022029DA3939E5D17B983D5C94A4DAD37359E3C58E4B1B59F96E59086E009D3E51D28114B3263BD0A9BF9DFDBBBBD07F536355FF477BF0E98314FDB08D07AAA0EB711793A3027304D688E10C3648',
        hash: '5E0AE6E6CF66C7EC1C2686B9E04A06F859A2FA86FEF5E5E52C03FF10B2AF982B',
      }

      assert.deepEqual(result, expectedResult)
    })

    it('sign succeeds with non-standard 3 digit currency code', async function () {
      const payment: Payment = { ...issuedCurrencyPayment }
      payment.Amount = {
        currency: ':::',
        issuer: 'rnURbz5HLbvqEq69b1B4TX6cUTNMmcrBqi',
        value: '123.40',
      }
      const result = wallet.sign(payment)
      const expectedResult = {
        tx_blob:
          '12000022800000002400000017201B008694F261D504625103A720000000000000000000000000003A3A3A00000000002E099DD75FDD96EB4A603037844F964832FED86B68400000000000000C732102A8A44DB3D4C73EEEE11DFE54D2029103B776AA8A8D293A91D645977C9DF5F5447446304402207F5A36CA2CD104177912F5581D7E2D0A5BDA0E912E0E98B23A82537A7BA7205002200C906299E2A98C4C37E1489D4E23802EEFE83882E9017B4592F54A63BC08F95D8114B3263BD0A9BF9DFDBBBBD07F536355FF477BF0E98314FDB08D07AAA0EB711793A3027304D688E10C3648',
        hash: '0BFC47A8D3AF955290D845C3D5F5773DC45866705D8C6FDB13332DBC3D299FF7',
      }

      assert.deepEqual(result, expectedResult)
    })

    it('sign handles non-XRP amount with a trailing zero', async function () {
      const payment: Transaction = {
        TransactionType: 'Payment',
        Account: wallet.address,
        Destination: 'rQ3PTWGLCbPz8ZCicV5tCX3xuymojTng5r',
        Amount: {
          currency: 'FOO',
          issuer: 'rnURbz5HLbvqEq69b1B4TX6cUTNMmcrBqi',
          value: '123.40',
        },
        Flags: 2147483648,
        Sequence: 23,
        LastLedgerSequence: 8819954,
        Fee: '12',
      }
      const result = wallet.sign(payment)
      const expectedResult = {
        tx_blob:
          '12000022800000002400000017201B008694F261D504625103A72000000000000000000000000000464F4F00000000002E099DD75FDD96EB4A603037844F964832FED86B68400000000000000C732102A8A44DB3D4C73EEEE11DFE54D2029103B776AA8A8D293A91D645977C9DF5F54474463044022016F264804A2DAC1761F75E1287F2F6DFA17155CC5889B74B13A8B1D8214FD766022001D4578B502614D9C35DE07059FCE81E333E834340B7941C6B6FEF9FDA961E998114B3263BD0A9BF9DFDBBBBD07F536355FF477BF0E98314FDB08D07AAA0EB711793A3027304D688E10C3648',
        hash: 'B9AF9DD67C8D9A02F76D9060F7D988154D3C432B0A3DF9BDDADD374BF3DCDA91',
      }

      assert.deepEqual(result, expectedResult)
    })

    it('sign handles non-XRP amount with trailing zeros', async function () {
      const payment: Transaction = {
        TransactionType: 'Payment',
        Account: wallet.address,
        Destination: 'rQ3PTWGLCbPz8ZCicV5tCX3xuymojTng5r',
        Amount: {
          currency: 'FOO',
          issuer: 'rnURbz5HLbvqEq69b1B4TX6cUTNMmcrBqi',
          value: '123.000',
        },
        Flags: 2147483648,
        Sequence: 23,
        LastLedgerSequence: 8819954,
        Fee: '12',
      }
      const result = wallet.sign(payment)
      const expectedResult = {
        tx_blob:
          '12000022800000002400000017201B008694F261D5045EADB112E000000000000000000000000000464F4F00000000002E099DD75FDD96EB4A603037844F964832FED86B68400000000000000C732102A8A44DB3D4C73EEEE11DFE54D2029103B776AA8A8D293A91D645977C9DF5F5447446304402203E5686B9678D208F21E3DC53A1B2A2C97FBF0B2A93163A598817CF5C431413E902206D330C68BBE3642FE5DE9337F63B82D6869A15BF8C7141F2B2737CF88D8AEFAF8114B3263BD0A9BF9DFDBBBBD07F536355FF477BF0E98314FDB08D07AAA0EB711793A3027304D688E10C3648',
        hash: '9E1B400E70D6FE8905E3B3B86D5DF4620AA066DA914345D0EA5C31CA3C7C04C2',
      }

      assert.deepEqual(result, expectedResult)
    })

    it('sign throws when NFTokenMint.URI is empty string', async function () {
      const tx: NFTokenMint = {
        TransactionType: 'NFTokenMint',
        Account: wallet.address,
        TransferFee: 314,
        NFTokenTaxon: 0,
        Flags: 8,
        Fee: '10',
        URI: '',
        Memos: [
          {
            Memo: {
              MemoType:
                '687474703a2f2f6578616d706c652e636f6d2f6d656d6f2f67656e65726963',
              MemoData: '72656e74',
            },
          },
        ],
      }

      assert.throws(() => {
        wallet.sign(tx)
      }, /URI must not be empty string/u)
    })

    it('sign removes undefined NFTokenMint.URI property from transaction blob', async function () {
      const tx: NFTokenMint = {
        TransactionType: 'NFTokenMint',
        Account: wallet.address,
        TransferFee: 314,
        NFTokenTaxon: 0,
        Flags: 8,
        Fee: '10',
        URI: undefined,
        Memos: [
          {
            Memo: {
              MemoType:
                '687474703a2f2f6578616d706c652e636f6d2f6d656d6f2f67656e65726963',
              MemoData: '72656e74',
            },
          },
        ],
      }
      const result = wallet.sign(tx)
      const decodedTx = decode(result.tx_blob) as unknown as NFTokenMint

      assert.notExists(decodedTx.URI)
    })

    it('sign removes nulled NFTokenMint.URI property from transaction blob', async function () {
      const tx: NFTokenMint = {
        TransactionType: 'NFTokenMint',
        Account: wallet.address,
        TransferFee: 314,
        NFTokenTaxon: 0,
        Flags: 8,
        Fee: '10',
        URI: null,
        Memos: [
          {
            Memo: {
              MemoType:
                '687474703a2f2f6578616d706c652e636f6d2f6d656d6f2f67656e65726963',
              MemoData: '72656e74',
            },
          },
        ],
      }
      const result = wallet.sign(tx)
      const decodedTx = decode(result.tx_blob) as unknown as NFTokenMint

      assert.notExists(decodedTx.URI)
    })

    it('sign allows undefined value for NFTokenMint.URI', async function () {
      // transaction with explicit URI: undefined
      const tx_1: NFTokenMint = {
        TransactionType: 'NFTokenMint',
        Account: wallet.address,
        TransferFee: 314,
        NFTokenTaxon: 0,
        Flags: 8,
        Fee: '10',
        URI: undefined,
        Memos: [
          {
            Memo: {
              MemoType:
                '687474703a2f2f6578616d706c652e636f6d2f6d656d6f2f67656e65726963',
              MemoData: '72656e74',
            },
          },
        ],
      }
      const result_1 = wallet.sign(tx_1)

      // transaction with no URI
      const tx_2: NFTokenMint = {
        TransactionType: 'NFTokenMint',
        Account: wallet.address,
        TransferFee: 314,
        NFTokenTaxon: 0,
        Flags: 8,
        Fee: '10',
        Memos: [
          {
            Memo: {
              MemoType:
                '687474703a2f2f6578616d706c652e636f6d2f6d656d6f2f67656e65726963',
              MemoData: '72656e74',
            },
          },
        ],
      }
      const result_2 = wallet.sign(tx_2)

      assert.deepEqual(result_1, result_2)
    })

    it('sign allows nulled value for NFTokenMint.URI', async function () {
      // transaction with explicit URI: null
      const tx_1: NFTokenMint = {
        TransactionType: 'NFTokenMint',
        Account: wallet.address,
        TransferFee: 314,
        NFTokenTaxon: 0,
        Flags: 8,
        Fee: '10',
        URI: null,
        Memos: [
          {
            Memo: {
              MemoType:
                '687474703a2f2f6578616d706c652e636f6d2f6d656d6f2f67656e65726963',
              MemoData: '72656e74',
            },
          },
        ],
      }
      const result_1 = wallet.sign(tx_1)

      // transaction with no URI
      const tx_2: NFTokenMint = {
        TransactionType: 'NFTokenMint',
        Account: wallet.address,
        TransferFee: 314,
        NFTokenTaxon: 0,
        Flags: 8,
        Fee: '10',
        Memos: [
          {
            Memo: {
              MemoType:
                '687474703a2f2f6578616d706c652e636f6d2f6d656d6f2f67656e65726963',
              MemoData: '72656e74',
            },
          },
        ],
      }
      const result_2 = wallet.sign(tx_2)

      assert.deepEqual(result_1, result_2)
    })

    it('sign allows lowercase hex value for NFTokenMint.URI', async function () {
      const tx: NFTokenMint = {
        TransactionType: 'NFTokenMint',
        Account: wallet.address,
        TransferFee: 314,
        NFTokenTaxon: 0,
        Flags: 8,
        Fee: '10',
        URI: '697066733a2f2f62616679626569676479727a74357366703775646d37687537367568377932366e6634646675796c71616266336f636c67747179353566627a6469',
        Memos: [
          {
            Memo: {
              MemoType:
                '687474703a2f2f6578616d706c652e636f6d2f6d656d6f2f67656e65726963',
              MemoData: '72656e74',
            },
          },
        ],
      }
      const result = wallet.sign(tx)
      const expectedResult = {
        tx_blob:
          '12001914013A2200000008202A0000000068400000000000000A732102A8A44DB3D4C73EEEE11DFE54D2029103B776AA8A8D293A91D645977C9DF5F5447446304402203795B6E9D6D0086FB26E2C6B7A8C02D50B8560D45C9D5C80DF271D3349515E5302203B0898A7D8C06243D7C2116D2011ACB68DF3123BB7336D6C27269FD388C12CC07542697066733A2F2F62616679626569676479727A74357366703775646D37687537367568377932366E6634646675796C71616266336F636C67747179353566627A64698114B3263BD0A9BF9DFDBBBBD07F536355FF477BF0E9F9EA7C1F687474703A2F2F6578616D706C652E636F6D2F6D656D6F2F67656E657269637D0472656E74E1F1',
        hash: '2F359B3CFD1CE6D7BFB672F8ADCE98FE964B1FD04CFC337177FB3D8FBE889788',
      }

      assert.deepEqual(result, expectedResult)
    })

    it('sign throws when NFTokenMint.URI is not a hex value', async function () {
      const tx: NFTokenMint = {
        TransactionType: 'NFTokenMint',
        Account: wallet.address,
        TransferFee: 314,
        NFTokenTaxon: 0,
        Flags: 8,
        Fee: '10',
        URI: 'ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf4dfuylqabf3oclgtqy55fbzdi',
        Memos: [
          {
            Memo: {
              MemoType:
                '687474703a2f2f6578616d706c652e636f6d2f6d656d6f2f67656e65726963',
              MemoData: '72656e74',
            },
          },
        ],
      }

      assert.throws(() => {
        wallet.sign(tx)
      }, /URI must be in hex format/u)
    })

    it('sign non-batch tx succeeds when a custom definition is passed', async function () {
      const customDefinition = new XrplDefinitions(
        rippled.definitions.customDefinition,
      )
      const tx = {
        Account: wallet.address,
        TransactionType: 'TokenSwapPropose',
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
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- for unknown transaction
      const result = wallet.sign(tx as any, false, customDefinition)
      assert.deepEqual(result, {
        tx_blob: RESPONSE_FIXTURES.signCustomDefinition.signedTransaction,
        hash: RESPONSE_FIXTURES.signCustomDefinition.id,
      })
    })

    it('sign batch tx succeeds when a custom definition is passed', async function () {
      const customDefinition = new XrplDefinitions(
        rippled.definitions.customDefinition,
      )
      const tx = {
        Account: wallet.address,
        TransactionType: 'Batch',
        Flags: 0,
        Sequence: 33626,
        Fee: '10',
        RawTransactions: [
          {
            RawTransaction: {
              TransactionType: 'TokenSwapPropose',
              Account: wallet.address,
              Flags: 0x40000000,
              Sequence: 33627,
              Fee: '0',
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
            },
          },
        ],
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- for unknown transaction
      const result = wallet.sign(tx as any, false, customDefinition)
      assert.isDefined(result.hash)
      assert.isDefined(result.tx_blob)
    })

    it('sign fails when a custom definition is passed and the transaction type is not included in it', async function () {
      const customDefinition = new XrplDefinitions(
        rippled.definitions.customDefinition,
      )
      const tx = {
        Account: wallet.address,
        TransactionType: 'SomeUnknown',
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
      }
      assert.throws(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- for unknown transaction
        wallet.sign(tx as any, false, customDefinition)
      }, /^BaseTransaction: Unknown TransactionType SomeUnknown$/u)
    })

    it('multisign succeeds when a custom definition is passed', async function () {
      const customDefinition = new XrplDefinitions(
        rippled.definitions.customDefinition,
      )
      const result = wallet.sign(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- for unknown transaction
        REQUEST_FIXTURES.signAsCustomDefinition as any,
        true,
        customDefinition,
      )
      assert.deepEqual(result, {
        tx_blob: RESPONSE_FIXTURES.signAsCustomDefinition.signedTransaction,
        hash: RESPONSE_FIXTURES.signAsCustomDefinition.id,
      })
    })
  })

  describe('verifyTransaction', function () {
    const publicKey =
      '030E58CDD076E798C84755590AAF6237CA8FAE821070A59F648B517A30DC6F589D'
    const privateKey =
      '00141BA006D3363D2FB2785E8DF4E44D3A49908780CB4FB51F6D217C08C021429F'
    const prepared = {
      signedTransaction:
        '1200002400000001614000000001312D0068400000000000000C7321030E58CDD076E798C84755590AAF6237CA8FAE821070A59F648B517A30DC6F589D74473045022100CAF99A63B241F5F62B456C68A593D2835397101533BB5D0C4DC17362AC22046F022016A2CA2CF56E777B10E43B56541A4C2FB553E7E298CDD39F7A8A844DA491E51D81142AF1861DEC1316AEEC995C94FF9E2165B1B784608314FDB08D07AAA0EB711793A3027304D688E10C3648',
      id: '30D9ECA2A7FB568C5A8607E5850D9567572A9E7C6094C26BEFD4DC4C2CF2657A',
    }

    it('returns true when verifying a transaction signed by the same wallet', function () {
      const wallet = new Wallet(publicKey, privateKey)
      const isVerified: boolean = wallet.verifyTransaction(
        prepared.signedTransaction,
      )

      assert.equal(isVerified, true)
    })

    it('returns false when verifying a transaction signed by a different wallet', function () {
      const diffPublicKey =
        '02F89EAEC7667B30F33D0687BBA86C3FE2A08CCA40A9186C5BDE2DAA6FA97A37D8'
      const diffPrivateKey =
        '00ACCD3309DB14D1A4FC9B1DAE608031F4408C85C73EE05E035B7DC8B25840107A'
      const wallet = new Wallet(diffPublicKey, diffPrivateKey)
      const isVerified: boolean = wallet.verifyTransaction(
        prepared.signedTransaction,
      )

      assert.equal(isVerified, false)
    })

    it('returns true when verifying a deserialized Transaction object', function () {
      const wallet = new Wallet(publicKey, privateKey)
      const decodedTransaction = decode(
        prepared.signedTransaction,
      ) as unknown as Transaction
      const isVerified: boolean = wallet.verifyTransaction(decodedTransaction)

      assert.equal(isVerified, true)
    })

    it('should throw an error when not signed', () => {
      const wallet = new Wallet(publicKey, privateKey)
      const decodedTransaction = decode(
        prepared.signedTransaction,
      ) as unknown as Transaction
      delete decodedTransaction.TxnSignature

      assert.throws(() => {
        wallet.verifyTransaction(decodedTransaction)
      }, `Transaction is missing a signature, TxnSignature`)
    })
  })

  describe('getXAddress', function () {
    const publicKey =
      '030E58CDD076E798C84755590AAF6237CA8FAE821070A59F648B517A30DC6F589D'
    const privateKey =
      '00141BA006D3363D2FB2785E8DF4E44D3A49908780CB4FB51F6D217C08C021429F'
    const wallet = new Wallet(publicKey, privateKey)
    const tag = 1337
    const mainnetXAddress = 'X7gJ5YK8abHf2eTPWPFHAAot8Knck11QGqmQ7a6a3Z8PJvk'
    const testnetXAddress = 'T7bq3e7kxYq9pwDz8UZhqAZoEkcRGTXSNr5immvcj3DYRaV'

    it('returns a Testnet X-address when test is true', function () {
      const result = wallet.getXAddress(tag, true)
      assert.equal(result, testnetXAddress)
    })

    it('returns a Mainnet X-address when test is false', function () {
      const result = wallet.getXAddress(tag, false)
      assert.equal(result, mainnetXAddress)
    })

    it("returns a Mainnet X-address when test isn't provided", function () {
      const result = wallet.getXAddress(tag)
      assert.equal(result, mainnetXAddress)
    })
  })
})
