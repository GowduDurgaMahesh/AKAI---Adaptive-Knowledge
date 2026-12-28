//! New Windows saves use current-user DPAPI. Read old JSON without rewriting it.
const HEADER: &[u8] = b"AKAI-DPAPI-1\0";
const MAX: usize = 8_000_000;
pub const FILE_LIMIT: usize = MAX + 65536;

#[cfg(windows)]
mod account {
    use std::{ffi::c_void, ptr, slice};
    #[repr(C)]
    struct Blob {
        len: u32,
        data: *mut u8,
    }
    #[link(name = "crypt32")]
    extern "system" {
        fn CryptProtectData(
            input: *mut Blob,
            description: *const u16,
            entropy: *mut Blob,
            reserved: *mut c_void,
            prompt: *mut c_void,
            flags: u32,
            out: *mut Blob,
        ) -> i32;
        fn CryptUnprotectData(
            input: *mut Blob,
            description: *mut *mut u16,
            entropy: *mut Blob,
            reserved: *mut c_void,
            prompt: *mut c_void,
            flags: u32,
            out: *mut Blob,
        ) -> i32;
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn LocalFree(memory: *mut c_void) -> *mut c_void;
    }
    pub fn transform(data: &mut [u8], protect: bool) -> Result<Vec<u8>, String> {
        let null = ptr::null_mut;
        let mut input = Blob {
            len: data.len().try_into().map_err(|_| "File too large.")?,
            data: data.as_mut_ptr(),
        };
        let mut out = Blob {
            len: 0,
            data: ptr::null_mut(),
        };
        // Both calls are synchronous. Only UI_FORBIDDEN is set, never LOCAL_MACHINE.
        // The OS allocates the output buffer and requires LocalFree after copying.
        unsafe {
            let ok = if protect {
                CryptProtectData(
                    &mut input,
                    ptr::null(),
                    ptr::null_mut(),
                    null(),
                    null(),
                    1,
                    &mut out,
                )
            } else {
                CryptUnprotectData(
                    &mut input,
                    ptr::null_mut(),
                    ptr::null_mut(),
                    null(),
                    null(),
                    1,
                    &mut out,
                )
            };
            if ok == 0 || out.data.is_null() {
                return Err(
                    "Windows protection failed. Check the original Windows account and device."
                        .into(),
                );
            }
            let result = if out.len as usize > super::FILE_LIMIT {
                Err("Protected file too large.".into())
            } else {
                Ok(slice::from_raw_parts(out.data, out.len as usize).to_vec())
            };
            LocalFree(out.data.cast());
            result
        }
    }
}
pub fn seal(bytes: Vec<u8>) -> Result<Vec<u8>, String> {
    if bytes.len() > MAX {
        return Err("Project exceeds 8 MB.".into());
    }
    #[cfg(windows)]
    {
        let mut plain = bytes;
        let mut saved = HEADER.to_vec();
        saved.extend(account::transform(&mut plain, true)?);
        if saved.len() > FILE_LIMIT
            || account::transform(&mut saved[HEADER.len()..], false)? != plain
        {
            return Err("Windows protection verification failed.".into());
        }
        Ok(saved)
    }
    #[cfg(not(windows))]
    {
        Ok(bytes)
    }
}
pub fn open(bytes: Vec<u8>) -> Result<Vec<u8>, String> {
    if bytes.len() > FILE_LIMIT {
        return Err("File too large.".into());
    }
    let plain = if bytes.starts_with(HEADER) {
        if bytes.len() == HEADER.len() {
            return Err("Missing protected data.".into());
        }
        #[cfg(windows)]
        {
            let mut saved = bytes;
            account::transform(&mut saved[HEADER.len()..], false)?
        }
        #[cfg(not(windows))]
        {
            return Err("Use the original Windows account and device to open this file.".into());
        }
    } else {
        bytes
    };
    if plain.len() > MAX {
        return Err("Project exceeds 8 MB.".into());
    }
    Ok(plain)
}
#[test]
fn protected_and_legacy_roundtrip() {
    let plain = br#"{"name":"Fictional tracker"}"#.to_vec();
    assert_eq!(open(plain.clone()).unwrap(), plain);
    let saved = seal(plain.clone()).unwrap();
    #[cfg(windows)]
    {
        assert!(saved.starts_with(HEADER));
        assert!(!saved.windows(plain.len()).any(|part| part == plain));
        let mut truncated = saved.clone();
        truncated.truncate(HEADER.len() + 1);
        assert!(open(truncated).is_err());
    }
    assert_eq!(open(saved).unwrap(), plain);
    assert!(open(HEADER.to_vec()).is_err());
    assert!(seal(vec![0; MAX + 1]).is_err());
}
