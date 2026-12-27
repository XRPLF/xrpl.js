export enum ECDSA {
  ed25519 = 'ed25519',
  secp256k1 = 'ecdsa-secp256k1',
}

// Removing this breaks apps that do `import ECDSA from 'xrpl/dist/npm/ECDSA'`.
export default ECDSA
