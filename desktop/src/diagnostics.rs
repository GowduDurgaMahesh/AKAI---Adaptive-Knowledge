//! Tracker probes and an opt-in offline test of AKAI's own fixed templates.
use crate::project::{Kind, Project};
use std::{
    fs,
    io::Read,
    path::Path,
    process::{Command, Stdio},
    sync::mpsc,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

pub fn probe(p: &Project) -> Result<usize, String> {
    // Rebuild the test data from schema only. Never edit the user's rows.
    let mut sample = Project::sample(3);
    for table in &p.tables {
        sample.tables.push(crate::Table {
            name: table.name.clone(),
            fields: table.fields.clone(),
            columns: table.columns.clone(),
            rows: Vec::new(),
        });
    }
    sample.loans = p.loans;
    let mut count = 0;
    for (i, table) in p.tables.iter().enumerate() {
        let values: Vec<String> = table
            .fields
            .iter()
            .enumerate()
            .map(|(j, f)| {
                if p.loans == Some(i) && j == 3 {
                    return "2028-02-29".to_owned();
                }
                if let Some([lo, _]) = f.bounds {
                    return if f.kind == Kind::Text {
                        "X".repeat(lo as usize)
                    } else {
                        lo.to_string()
                    };
                }
                match f.kind {
                    Kind::Text => "Sample",
                    Kind::Count => "0",
                    Kind::Done => "false",
                    Kind::Link(_) => "1",
                }
                .to_owned()
            })
            .collect();
        sample.put(i, None, values.clone()).map_err(|_| {
            format!(
                "Table {} rejected a valid example. Check its field types and links.",
                i + 1
            )
        })?;
        count += 1;
        if sample.put(i, None, values.clone()).is_ok() {
            return Err(format!(
                "Table {} accepted duplicate labels. Restore the uniqueness rule.",
                i + 1
            ));
        }
        count += 1;
        for (j, f) in table.fields.iter().enumerate() {
            if !f.required && f.kind != Kind::Done {
                let mut blank = values.clone();
                blank[j] = "  ".into();
                sample.put(i, Some(1), blank).map_err(|_| {
                    format!(
                        "Table {}, field {} rejected a blank optional value.",
                        i + 1,
                        j + 1
                    )
                })?;
                sample.put(i, Some(1), values.clone())?;
                count += 1;
            }
            let mut bad = values.clone();
            bad[j] = match f.kind {
                Kind::Count => "-1",
                Kind::Done => "maybe",
                Kind::Link(_) => "999",
                Kind::Text if f.required => "",
                Kind::Text => "bad\ntext",
            }
            .into();
            if sample.put(i, Some(1), bad).is_ok() {
                return Err(format!(
                    "Table {}, field {} accepted an invalid value. Check the field validator.",
                    i + 1,
                    j + 1
                ));
            }
            count += 1;
            if let Kind::Link(parent) = f.kind {
                if sample.remove(parent, 1).is_ok() {
                    return Err("A linked parent was deleted. Restore the reference check.".into());
                }
                count += 1;
            }
        }
    }
    if let Some(i) = p.loans {
        let mut row = sample.tables[i].rows[0].values.clone();
        row[0] = "Other".into();
        if !sample
            .put(i, None, row.clone())
            .is_err_and(|e| e.contains("active loan"))
        {
            return Err("Duplicate lending check failed.".into());
        }
        let mut one = sample.tables[i].rows[0].values.clone();
        one[4] = "true".into();
        sample.put(i, Some(1), one)?;
        sample.put(i, None, row.clone())?;
        row[3] = "2027-02-29".into();
        if sample.put(i, Some(2), row).is_ok() {
            return Err("Invalid due date accepted.".into());
        }
        count += 3;
    }
    Ok(count)
}

pub type Job = mpsc::Receiver<Result<(), String>>;
pub fn launch(source: String) -> Result<Job, String> {
    let (tx, rx) = mpsc::channel();
    std::thread::Builder::new()
        .spawn(move || {
            let _ = tx.send(verify(&source));
        })
        .map_err(|_| "Cannot start test worker. Close other applications and retry.")?;
    Ok(rx)
}
fn diagnosis(log: &str) -> String {
    let text = log.to_ascii_lowercase();
    let hint = if text.contains("no matching package")
        || text.contains("failed to download")
        || text.contains("offline mode")
    {
        "Dependency cache incomplete. Prepare the locked dependencies with Cargo on a trusted connection before retrying."
    } else if text.contains("linker") || text.contains("link.exe") {
        "Linker failure. Check the platform linker and C++ build tools for your Rust target."
    } else if text.contains("no space left") || text.contains("not enough space") {
        "Insufficient temporary storage. Free disk space and retry."
    } else if text.contains("test result: failed") || text.contains("test failed") {
        "Generated tracker tests failed. Check the storage rules and interface tests before delivery."
    } else if text.contains("e0308") {
        "Rust E0308 type mismatch. Review the field types and regenerate the schema."
    } else if text.contains("e0425") || text.contains("e0432") {
        "Missing Rust symbol or import. Check generated module names and dependencies."
    } else if text.contains("error[") || text.contains("could not compile") {
        "Rust compilation failed. Check toolchain compatibility and regenerate from the approved design."
    } else {
        "Offline build failed. Verify the Rust installation, cached dependencies and temporary folder permissions."
    };
    // Keep machine paths, compiler excerpts and arbitrary log text out of reports.
    hint.into()
}
fn verify(source: &str) -> Result<(), String> {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_nanos();
    let root = std::env::temp_dir().join(format!("akai-check-{}-{stamp}", std::process::id()));
    let builder = fs::DirBuilder::new();
    #[cfg(unix)]
    let builder = {
        use std::os::unix::fs::DirBuilderExt;
        let mut private = builder;
        private.mode(0o700);
        private
    };
    builder
        .create(&root)
        .map_err(|_| "Cannot create a fresh local test folder. Check temporary storage.")?;
    let result = crate::generator::write_template(source, &root, stamp).and_then(|dir| run(&dir));
    if fs::remove_dir_all(&root).is_err() {
        return Err(format!(
            "Cleanup incomplete. Review the temporary test folder at {}",
            root.display()
        ));
    }
    result
}
fn run(dir: &Path) -> Result<(), String> {
    let log = dir.join("build.log");
    let file = fs::File::create_new(&log).map_err(|e| e.to_string())?;
    let mut cmd = Command::new("cargo");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    let mut child = cmd
        .current_dir(dir)
        .args([
            "test",
            "--locked",
            "--offline",
            "-j",
            "1",
            "--target-dir",
            "target",
        ])
        .env("CARGO_NET_OFFLINE", "true")
        .env("CARGO_PROFILE_TEST_DEBUG", "0")
        .stdin(Stdio::null())
        .stdout(file.try_clone().map_err(|e| e.to_string())?)
        .stderr(file)
        .spawn()
        .map_err(|_| "Cargo unavailable. Install stable Rust and its linker, then restart AKAI.")?;
    let start = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) => {
                let mut output = String::new();
                fs::File::open(&log)
                    .and_then(|f| f.take(2_000_000).read_to_string(&mut output))
                    .map_err(|_| "Cannot read Cargo results.")?;
                if status.success()
                    && output.contains("test result: ok.")
                    && output.contains("exercise_every_table ... ok")
                    && output.contains("render_without_display ... ok")
                {
                    return Ok(());
                }
                return Err(diagnosis(&output));
            }
            Ok(None) if start.elapsed() < Duration::from_secs(900) => {
                std::thread::sleep(Duration::from_millis(250))
            }
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("Cargo timed out or stopped. Check available memory and build tools before retrying.".into());
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn probe_does_not_change_the_tracker() {
        let mut p = Project::sample(0);
        p.tables[1].fields[2].required = false;
        let before = serde_json::to_vec(&p).unwrap();
        assert!(probe(&p).unwrap() >= 10);
        assert_eq!(before, serde_json::to_vec(&p).unwrap());
    }
    #[test]
    fn compiler_diagnostics_are_specific_and_redacted() {
        for (input, expected) in [
            ("error[E0308]", "type mismatch"),
            ("no matching package", "Dependency cache"),
            ("linker failure", "Linker"),
            ("test result: FAILED", "tracker tests"),
            ("error[E0432]", "Missing Rust symbol"),
        ] {
            let diagnosis = diagnosis(&format!("/private/path {input}"));
            assert!(diagnosis.contains(expected));
            assert!(!diagnosis.contains("private"));
        }
    }
    #[test]
    #[ignore = "Builds a fresh temporary tracker with local Cargo"]
    fn offline_job_tests_real_generated_project() {
        let mut p = Project::sample(1);
        p.enable_lending().unwrap();
        let source = crate::generator::schema(&p, &crate::workflow::rust_types(&p));
        launch(source).unwrap().recv().unwrap().unwrap();
    }

    #[test]
    fn classify_real_type_error_without_exposing_the_input() {
        let mut command = Command::new("rustc");
        let mut rustc = command
            .args([
                "--crate-type=lib",
                "--emit=metadata",
                "--error-format=short",
                "-o",
                "-",
                "-",
            ])
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .spawn()
            .unwrap();
        use std::io::Write;
        rustc
            .stdin
            .take()
            .unwrap()
            .write_all(b"const PRIVATE_VALUE: u32 = false;")
            .unwrap();
        let result = rustc.wait_with_output().unwrap();
        assert!(!result.status.success());
        let message = diagnosis(&String::from_utf8_lossy(&result.stderr));
        assert!(message.contains("E0308"));
        assert!(!message.contains("PRIVATE_VALUE"));
    }
}
