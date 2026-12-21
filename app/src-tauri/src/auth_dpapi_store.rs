use std::path::Path;

pub fn get(
    dir: &Path,
    key: &str,
    decrypt: impl FnOnce(&[u8]) -> Result<Vec<u8>, String>,
) -> Result<Option<String>, String> {
    let path = dir.join(format!("{key}.dpapi"));
    let ciphertext = match std::fs::read(&path) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(format!("read {}: {e}", path.display())),
    };
    let decoded = decrypt(&ciphertext).and_then(|bytes| {
        String::from_utf8(bytes).map_err(|e| format!("session blob not utf-8: {e}"))
    });
    match decoded {
        Ok(value) => Ok(Some(value)),
        Err(detail) => {
            // A fully read blob that cannot decode will never recover on Retry.
            tracing::warn!("[auth] saved Windows session unreadable: {detail}");
            sentry::with_scope(
                |scope| scope.set_fingerprint(Some(&["windows_session_unreadable"])),
                || {
                    sentry::capture_message(
                        &format!("saved Windows session unreadable: {detail}"),
                        sentry::Level::Warning,
                    );
                },
            );
            std::fs::remove_file(&path).map_err(|e| {
                let detail = format!("remove unreadable Windows session failed: {e}");
                tracing::warn!("[auth] {detail}");
                sentry::capture_message(&detail, sentry::Level::Warning);
                detail
            })?;
            Ok(None)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decrypt_failure_removes_blob() {
        let dir = std::env::temp_dir().join(format!("houston-auth-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&dir).unwrap();
        let path = dir.join("session.dpapi");
        std::fs::write(&path, b"unreadable").unwrap();
        assert_eq!(
            get(&dir, "session", |_| Err("last error 13".into())).unwrap(),
            None
        );
        assert!(!path.exists());
        std::fs::remove_dir(dir).unwrap();
    }

    #[test]
    fn invalid_utf8_removes_blob() {
        let dir = std::env::temp_dir().join(format!("houston-auth-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&dir).unwrap();
        let path = dir.join("session.dpapi");
        std::fs::write(&path, b"blob").unwrap();
        assert_eq!(get(&dir, "session", |_| Ok(vec![0xff])).unwrap(), None);
        assert!(!path.exists());
        std::fs::remove_dir(dir).unwrap();
    }

    #[test]
    fn io_read_error_keeps_entry() {
        let dir = std::env::temp_dir().join(format!("houston-auth-{}", uuid::Uuid::new_v4()));
        let path = dir.join("session.dpapi");
        std::fs::create_dir_all(&path).unwrap();
        assert!(get(&dir, "session", |_| panic!(
            "must not decrypt after IO error"
        ))
        .is_err());
        assert!(path.is_dir());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn missing_file_returns_none() {
        let dir = std::env::temp_dir().join(format!("houston-auth-{}", uuid::Uuid::new_v4()));
        assert_eq!(
            get(&dir, "session", |_| panic!("must not decrypt missing file")).unwrap(),
            None
        );
    }

    #[test]
    fn good_blob_round_trips() {
        let dir = std::env::temp_dir().join(format!("houston-auth-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&dir).unwrap();
        let path = dir.join("session.dpapi");
        std::fs::write(&path, b"stored blob").unwrap();
        assert_eq!(
            get(&dir, "session", |bytes| Ok(bytes.to_vec())).unwrap(),
            Some("stored blob".into())
        );
        assert_eq!(std::fs::read(path).unwrap(), b"stored blob");
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn deletion_failure_stays_an_error() {
        let dir = std::env::temp_dir().join(format!("houston-auth-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&dir).unwrap();
        let path = dir.join("session.dpapi");
        std::fs::write(&path, b"blob").unwrap();
        let result = get(&dir, "session", |_| {
            // Replacing the file with a directory makes remove_file fail on every OS.
            std::fs::remove_file(&path).unwrap();
            std::fs::create_dir(&path).unwrap();
            Err("last error 13".into())
        });
        assert!(result.is_err());
        assert!(path.exists());
        std::fs::remove_dir_all(dir).unwrap();
    }
}
