use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

static UNREADABLE_REPORTED: AtomicBool = AtomicBool::new(false);
static UNREMOVABLE_REPORTED: AtomicBool = AtomicBool::new(false);

fn report_once(reported: &AtomicBool, fingerprint: &str, message: &str, tag: &str, detail: &str) {
    if reported.swap(true, Ordering::Relaxed) {
        return;
    }
    sentry::with_scope(
        |scope| {
            scope.set_fingerprint(Some(&[fingerprint]));
            scope.set_tag(tag, detail);
        },
        || {
            sentry::capture_message(message, sentry::Level::Warning);
        },
    );
}

pub fn get(
    dir: &Path,
    key: &str,
    decrypt: impl FnOnce(&[u8]) -> Result<Vec<u8>, u32>,
) -> Result<Option<String>, String> {
    let path = dir.join(format!("{key}.dpapi"));
    let ciphertext = match std::fs::read(&path) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(format!("read {}: {e}", path.display())),
    };
    let decoded = decrypt(&ciphertext)
        .map_err(|code| ("os_error", code.to_string()))
        .and_then(|bytes| {
            String::from_utf8(bytes).map_err(|e| ("utf8_error", e.utf8_error().to_string()))
        });
    match decoded {
        Ok(value) => Ok(Some(value)),
        Err((tag, detail)) => {
            // A fully read blob that cannot decode will never recover on Retry.
            tracing::warn!("[auth] saved Windows auth entry unreadable: {tag} {detail}");
            report_once(
                &UNREADABLE_REPORTED,
                "windows_session_unreadable",
                "saved Windows auth entry could not be decoded",
                tag,
                &detail,
            );
            match std::fs::remove_file(&path) {
                Ok(()) => Ok(None),
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
                Err(e) => {
                    tracing::warn!("[auth] remove unreadable Windows auth entry failed: {e}");
                    let code = match e.raw_os_error() {
                        Some(code) => code.to_string(),
                        None => "unknown".into(),
                    };
                    report_once(
                        &UNREMOVABLE_REPORTED,
                        "windows_session_unremovable",
                        "unreadable Windows auth entry could not be removed",
                        "os_error",
                        &code,
                    );
                    Err(format!("remove unreadable Windows auth entry failed: {e}"))
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn warnings_report_once_with_stable_metadata() {
        use std::sync::{Arc, Mutex};
        struct NoUpload;
        impl sentry::Transport for NoUpload {
            fn send_envelope(&self, _: sentry::Envelope) {
                panic!("test events must be captured by before_send");
            }
        }
        let events = Arc::new(Mutex::new(Vec::new()));
        let recorded = events.clone();
        let client = sentry::Client::from_config(sentry::ClientOptions {
            dsn: Some("https://public@example.com/1".parse().unwrap()),
            transport: Some(Arc::new(Arc::new(NoUpload))),
            before_send: Some(Arc::new(move |event| {
                recorded.lock().unwrap().push(event);
                None
            })),
            ..Default::default()
        });
        let hub = Arc::new(sentry::Hub::new(
            Some(Arc::new(client)),
            Arc::new(sentry::Scope::default()),
        ));
        let reported = AtomicBool::new(false);
        sentry::Hub::run(hub, || {
            for code in [32, 5] {
                report_once(
                    &reported,
                    "windows_session_unremovable",
                    "unreadable Windows auth entry could not be removed",
                    "os_error",
                    &code.to_string(),
                );
            }
        });
        let events = events.lock().unwrap();
        assert_eq!(events.len(), 1);
        let event = &events[0];
        assert_eq!(event.level, sentry::Level::Warning);
        assert_eq!(
            event.message.as_deref(),
            Some("unreadable Windows auth entry could not be removed")
        );
        assert_eq!(event.fingerprint.as_ref(), &["windows_session_unremovable"]);
        assert_eq!(event.tags.get("os_error").map(String::as_str), Some("32"));
    }

    #[test]
    fn decrypt_failure_removes_blob() {
        let dir = std::env::temp_dir().join(format!("houston-auth-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&dir).unwrap();
        let path = dir.join("session.dpapi");
        std::fs::write(&path, b"unreadable").unwrap();
        assert_eq!(get(&dir, "session", |_| Err(13)).unwrap(), None);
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
    fn already_removed_blob_returns_none() {
        let dir = std::env::temp_dir().join(format!("houston-auth-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&dir).unwrap();
        let path = dir.join("session.dpapi");
        std::fs::write(&path, b"blob").unwrap();
        let result = get(&dir, "session", |_| {
            std::fs::remove_file(&path).unwrap();
            Err(13)
        });
        assert_eq!(result.unwrap(), None);
        std::fs::remove_dir(dir).unwrap();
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
            Err(13)
        });
        assert!(result.is_err());
        assert!(path.exists());
        std::fs::remove_dir_all(dir).unwrap();
    }
}
