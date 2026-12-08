//! The SHRINCS calls of ripple-keypairs, as a WebAssembly module with a C
//! interface and no imports. The caller owns every buffer: it reserves them
//! with `shrincs_alloc`, writes the inputs, calls, reads the outputs and
//! returns them with `shrincs_free`. The context is always empty and the
//! stateless path takes no `opt_rand`, so each signature is deterministic.

use shrincs::params::{PUBKEY_SIZE, SECKEY_SIZE, SEED_SIZE, SL_SIGNATURE_SIZE};
use shrincs::{keygen, sign, verify, Structure};

/// Reserves `len` bytes of module memory for the caller.
#[no_mangle]
pub extern "C" fn shrincs_alloc(len: usize) -> *mut u8 {
    let mut buf = Vec::<u8>::with_capacity(len);
    let ptr = buf.as_mut_ptr();
    core::mem::forget(buf);
    ptr
}

/// Returns `len` bytes that `shrincs_alloc(len)` reserved.
///
/// # Safety
/// `ptr` and `len` are a pair that `shrincs_alloc` returned and took, not yet freed.
#[no_mangle]
pub unsafe extern "C" fn shrincs_free(ptr: *mut u8, len: usize) {
    // SAFETY: the caller passes back a buffer of capacity `len` from shrincs_alloc.
    drop(unsafe { Vec::from_raw_parts(ptr, 0, len) });
}

/// Writes the secret key (82 bytes) and public key (48 bytes) of `seed` (48
/// bytes) under the tree `structure` (2 bytes: shape, depth). Returns 0, or 1
/// when the structure is not one SHRINCS defines or exceeds the leaf ceiling.
///
/// # Safety
/// Each pointer names a buffer of the size stated above.
#[no_mangle]
pub unsafe extern "C" fn shrincs_keygen(
    seed: *const u8,
    structure: *const u8,
    seckey_out: *mut u8,
    pubkey_out: *mut u8,
) -> u32 {
    // SAFETY: the caller passes buffers of SEED_SIZE, 2, SECKEY_SIZE and PUBKEY_SIZE bytes.
    let (seed, structure, seckey_out, pubkey_out) = unsafe {
        (
            &*seed.cast::<[u8; SEED_SIZE]>(),
            &*structure.cast::<[u8; 2]>(),
            &mut *seckey_out.cast::<[u8; SECKEY_SIZE]>(),
            &mut *pubkey_out.cast::<[u8; PUBKEY_SIZE]>(),
        )
    };
    match Structure::from_bytes(*structure).and_then(|s| keygen(seed, s)) {
        Ok((sk, pk)) => {
            *seckey_out = sk;
            *pubkey_out = pk;
            0
        }
        Err(_) => 1,
    }
}

/// Signs `message` with `seckey` (82 bytes) into `sig_out` (5,777 bytes) and
/// returns the signature's length, or 0 when the key does not sign. With
/// `stateful` set, the signature uses the leaf of `counter`, or the stateless
/// path when the key's budget has no such leaf; without it, the stateless path.
///
/// # Safety
/// `message` names `message_len` bytes; the other pointers name buffers of the size stated above.
#[no_mangle]
pub unsafe extern "C" fn shrincs_sign(
    message: *const u8,
    message_len: usize,
    seckey: *const u8,
    stateful: bool,
    counter: u32,
    sig_out: *mut u8,
) -> usize {
    // SAFETY: the caller passes buffers of message_len, SECKEY_SIZE and SL_SIGNATURE_SIZE bytes.
    let (message, seckey, sig_out) = unsafe {
        (
            core::slice::from_raw_parts(message, message_len),
            &*seckey.cast::<[u8; SECKEY_SIZE]>(),
            &mut *sig_out.cast::<[u8; SL_SIGNATURE_SIZE]>(),
        )
    };
    let state_ctr = stateful.then_some(u64::from(counter));
    match sign(message, b"", seckey, state_ctr, None) {
        Ok(sig) => {
            sig_out[..sig.len()].copy_from_slice(&sig);
            sig.len()
        }
        Err(_) => 0,
    }
}

/// Returns whether `sig` is a signature of either path over `message` by
/// `pubkey` (48 bytes).
///
/// # Safety
/// `message` and `sig` name `message_len` and `sig_len` bytes; `pubkey` names 48 bytes.
#[no_mangle]
pub unsafe extern "C" fn shrincs_verify(
    message: *const u8,
    message_len: usize,
    sig: *const u8,
    sig_len: usize,
    pubkey: *const u8,
) -> bool {
    // SAFETY: the caller passes buffers of message_len, sig_len and PUBKEY_SIZE bytes.
    let (message, sig, pubkey) = unsafe {
        (
            core::slice::from_raw_parts(message, message_len),
            core::slice::from_raw_parts(sig, sig_len),
            &*pubkey.cast::<[u8; PUBKEY_SIZE]>(),
        )
    };
    verify(message, sig, b"", pubkey)
}
