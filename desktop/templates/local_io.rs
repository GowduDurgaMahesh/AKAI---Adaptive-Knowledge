//! Local path checks for AKAI-owned directories and immutable files.
use std::{
    fs,
    io::{self, Read, Write},
    path::Path,
};

pub fn plain(meta: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if meta.file_attributes() & 0x400 != 0 {
            return false;
        }
    }
    !meta.is_symlink()
}
pub fn directory(path: &Path) -> io::Result<()> {
    let m = fs::symlink_metadata(path)?;
    if !m.is_dir() || !plain(&m) {
        return Err(io::Error::other("Expected a regular local directory."));
    }
    Ok(())
}
// Inspect parents first, before creating or opening a child.
pub fn folders(dir: &Path, levels: usize, create: bool) -> io::Result<bool> {
    let chain: Vec<_> = dir
        .ancestors()
        .take(levels)
        .filter(|p| !p.as_os_str().is_empty())
        .collect();
    for p in chain.iter().rev() {
        match directory(p) {
            Ok(()) => {}
            Err(e) if e.kind() == io::ErrorKind::NotFound => {
                if !create {
                    return Ok(false);
                }
                fs::create_dir(p)?;
                directory(p)?;
            }
            Err(e) => return Err(e),
        }
    }
    Ok(true)
}
pub fn read(path: &Path, limit: usize) -> Result<Vec<u8>, String> {
    let meta = fs::symlink_metadata(path).map_err(|_| "File unavailable. Refresh the list.")?;
    if !plain(&meta) || !meta.is_file() || meta.len() > limit as u64 {
        return Err(format!(
            "Expected a regular local file up to {limit} bytes."
        ));
    }
    let mut options = fs::OpenOptions::new();
    options.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        options.custom_flags(0x0020_0000); // FILE_FLAG_OPEN_REPARSE_POINT
    }
    let f = options
        .open(path)
        .map_err(|_| "Cannot open the selected file.")?;
    let opened = f.metadata().map_err(|_| "File metadata unavailable.")?;
    if !plain(&opened) || !opened.is_file() {
        return Err("Expected a regular local file.".into());
    }
    let mut bytes = Vec::new();
    f.take(limit as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "Cannot read file.")?;
    if bytes.len() > limit {
        return Err("File exceeds size limit.".into());
    }
    Ok(bytes)
}
pub fn publish(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let part = path.with_extension("part");
    let mut file =
        fs::File::create_new(&part).map_err(|_| "Cannot reserve temporary file. Try again.")?;
    let result = file.write_all(bytes).and_then(|_| file.sync_all());
    drop(file);
    let result = result.and_then(|_| match fs::symlink_metadata(path) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => fs::rename(&part, path),
        _ => Err(io::Error::other(
            "Destination unavailable or already exists.",
        )),
    });
    if let Err(e) = result {
        let _ = fs::remove_file(&part);
        return Err(e.to_string());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn interrupted_and_existing_files_are_preserved() {
        let root = std::env::temp_dir().join(format!("akai-stage-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let path = root.join("sample.json");
        let temp = path.with_extension("part");
        fs::write(&temp, b"unfinished").unwrap();
        assert!(publish(&path, b"new").is_err());
        assert_eq!(fs::read(&temp).unwrap(), b"unfinished");
        assert!(!path.exists());
        fs::remove_file(temp).unwrap();
        publish(&path, b"original").unwrap();
        assert!(publish(&path, b"replacement").is_err());
        assert_eq!(read(&path, 8).unwrap(), b"original");
        assert!(read(&path, 7).is_err());
        fs::remove_dir_all(root).unwrap();
    }
    #[cfg(unix)]
    #[test]
    fn refuse_linked_directories_and_files() {
        use std::os::unix::fs::symlink;
        let root = std::env::temp_dir().join(format!("akai-link-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let real = root.join("real");
        fs::create_dir(&real).unwrap();
        let alias = root.join("alias");
        symlink(&real, &alias).unwrap();
        assert!(folders(&alias.join("child"), 2, true).is_err());
        assert!(!real.join("child").exists());
        fs::write(real.join("x"), b"test").unwrap();
        symlink(real.join("x"), root.join("linked")).unwrap();
        assert!(read(&root.join("linked"), 8).is_err());
        fs::remove_dir_all(root).unwrap();
    }
}
