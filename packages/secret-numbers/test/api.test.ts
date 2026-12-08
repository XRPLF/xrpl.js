import { hexToBytes } from '@xrplf/isomorphic/utils'
import { deriveAddress, deriveKeypair, generateSeed } from 'ripple-keypairs'

import { Account, secretToEntropy } from '../src'

describe('API: XRPL Secret Numbers', () => {
  describe('Generate new account', () => {
    const account = new Account()
    it('Output sanity checks', () => {
      expect(account.getAddress()).toMatch(/^r[a-zA-Z0-9]{19,}$/u)
      const entropy = secretToEntropy(`${account.toString()}`.split(' '))
      const familySeed = generateSeed({ entropy })
      const keypair = deriveKeypair(familySeed)
      const address = deriveAddress(keypair.publicKey)
      expect(address).toEqual(account.getAddress())
      expect(familySeed).toEqual(account.getFamilySeed())
    })
  })

  describe('Account based on entropy', () => {
    const entropy = hexToBytes('0123456789ABCDEF0123456789ABCDEF')
    const account = new Account(entropy)

    it('familySeed as expected', () => {
      expect(account.getFamilySeed()).toEqual('sEdSKUm3MuTvN745ezpSM94Xw45BsbA')
    })
    it('address as expected', () => {
      expect(account.getAddress()).toEqual('rMjDw1h3vQZUfYkQJV7PXeToajAA4JtkFJ')
    })
    it('Account object to string as expected', () => {
      const accountAsStr =
        '002913 177673 352434 527196 002910 177672 352435 527190'
      expect(`${account.toString()}`).toEqual(accountAsStr)
    })
  })

  describe('Account based on existing secret', () => {
    const secret = [
      '084677',
      '005323',
      '580272',
      '282388',
      '626800',
      '105300',
      '560913',
      '071783',
    ]

    const account = new Account(secret)

    it('familySeed as expected', () => {
      expect(account.getFamilySeed()).toEqual('sEdSmrWh6iszywyGQCgguErD9DiuBY8')
    })
    it('publicKey as expected', () => {
      const pubkey =
        'EDBB1A131EA944C5D07D1DE39CAD2E128329CD1321F2F5759D2BB3EB94D5B8AB2F'
      expect(account.getKeypair().publicKey).toEqual(pubkey)
    })
    it('privateKey as expected', () => {
      const privkey =
        'EDB55E7518A732963CD444E6D1E682DCD6AD60DD53AA5743854D4C4AB52E2D6800'
      expect(account.getKeypair().privateKey).toEqual(privkey)
    })
    it('address as expected', () => {
      expect(account.getAddress()).toEqual('rJmyR83BfJdRpJabbkBH2ES8mkR168bNVJ')
    })
    it('Account object to string as expected', () => {
      const accountAsStr =
        '084677 005323 580272 282388 626800 105300 560913 071783'
      expect(`${account.toString()}`).toEqual(accountAsStr)
    })
  })

  describe('Validate the default signing algorithm', () => {
    const secret = [
      '084677',
      '005323',
      '580272',
      '282388',
      '626800',
      '105300',
      '560913',
      '071783',
    ]

    const account1 = new Account(secret)
    const account2 = new Account(secret, 'ed25519')

    it('default signing algorithm is ed25519 in the Account class', () => {
      expect(account1).toEqual(account2)
    })
  })

  describe('Account based on existing secret, explicitly specify secp256k1 algorithm', () => {
    const secret = [
      '084677',
      '005323',
      '580272',
      '282388',
      '626800',
      '105300',
      '560913',
      '071783',
    ]

    const account = new Account(secret, 'ecdsa-secp256k1')

    it('familySeed as expected', () => {
      expect(account.getFamilySeed()).toEqual('sswpWwri7Y11dNCSmXdphgcoPZk3y')
    })
    it('publicKey as expected', () => {
      const pubkey =
        '020526A0EDC9123F7FBB7588402518B80FCD2C8D8AB4C45F5A68A2F220098EA06F'
      expect(account.getKeypair().publicKey).toEqual(pubkey)
    })
    it('privateKey as expected', () => {
      const privkey =
        '005122B2127B4635FEE7D242FA6EC9B02B611C04494D0D7D49764374D90C8BC8D3'
      expect(account.getKeypair().privateKey).toEqual(privkey)
    })
    it('address as expected', () => {
      expect(account.getAddress()).toEqual('rfqJsRLLmr7wdWnEzW1mP6AVaPSdzmso9Z')
    })
    it('Account object to string as expected', () => {
      const accountAsStr =
        '084677 005323 580272 282388 626800 105300 560913 071783'
      expect(`${account.toString()}`).toEqual(accountAsStr)
    })
  })

  describe('Account based on entropy, dilithium algorithm', () => {
    const entropy = hexToBytes('0123456789ABCDEF0123456789ABCDEF')
    const account = new Account(entropy, 'dilithium')

    it('keypair is the dilithium keypair of the family seed', () => {
      const keypair = deriveKeypair(account.getFamilySeed(), {
        algorithm: 'dilithium',
      })
      expect(account.getKeypair()).toEqual(keypair)
    })
    it('private key is a dilithium private key', () => {
      expect(account.getKeypair().privateKey.length).toBe(2560 * 2)
    })
    it('address is derived from the dilithium public key', () => {
      expect(account.getAddress()).toEqual(
        deriveAddress(account.getKeypair().publicKey),
      )
    })
  })

  describe('Account based on entropy, falcon algorithm', () => {
    // The seed, key and address of ripple-keypairs' falcon vector
    const account = new Account(
      hexToBytes('000102030405060708090A0B0C0D0E0F'),
      'falcon',
    )

    it('familySeed is a family seed', () => {
      expect(account.getFamilySeed()).toEqual('sp6JdwovBCsiwnMhXuvZGZtPUoGVj')
    })
    it('keypair is the falcon keypair', () => {
      expect(account.getKeypair().publicKey.slice(0, 10)).toEqual('09759E2569')
      expect(account.getKeypair().privateKey.length).toBe(1281 * 2)
    })
    it('address is derived from the falcon public key', () => {
      expect(account.getAddress()).toEqual('rEhdoydvjTGJ5L3UQE2vn9Du2nQDNt1gtK')
    })
  })

  describe('Account based on entropy, sphincs algorithm', () => {
    // The seed, key and address of ripple-keypairs' sphincs vector
    const account = new Account(
      hexToBytes('000102030405060708090A0B0C0D0E0F'),
      'sphincs',
    )

    it('familySeed is a family seed', () => {
      expect(account.getFamilySeed()).toEqual('sp6JdwovBCsiwnMhXuvZGZtPUoGVj')
    })
    it('keypair is the sphincs keypair', () => {
      expect(account.getKeypair().publicKey).toEqual(
        'F52E3163E853BA48FAF24874FCB9FFC10E724D2A89AD0637E16D7D191C6FA1B80C',
      )
    })
    it('address is derived from the sphincs public key', () => {
      expect(account.getAddress()).toEqual('rttzSwqc7szsNFgPoRFk1qgwMajehKCXV')
    })
  })

  describe('Checksum error', () => {
    const secret = [
      '084677',
      '005324',
      '580272',
      '626800',
      '282388',
      '105300',
      '560913',
      '071783',
    ]
    it('Should throw an Checksum Error', () => {
      expect(() => {
        // eslint-disable-next-line no-new -- Don't want unused variable
        new Account(secret)
      }).toThrow(new Error('Invalid secret part: checksum invalid'))
    })
  })
})
