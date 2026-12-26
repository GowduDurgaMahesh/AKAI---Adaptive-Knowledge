use std::io::Write;
use std::process::{Command, Stdio};
fn run(args: &[&str], input: &str, code: i32) -> String {
    let mut child = Command::new(env!("CARGO_BIN_EXE_akai-workflow"))
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    child
        .stdin
        .take()
        .unwrap()
        .write_all(input.as_bytes())
        .unwrap();
    let out = child.wait_with_output().unwrap();
    assert_eq!(out.status.code(), Some(code));
    String::from_utf8(out.stdout).unwrap()
}
#[test]
fn explicit_approval_after_pause() {
    let text = run(&["broken"], "yes\npause\n\nyes\nyes\nyes\n", 0);
    assert!(
        text.contains("Paused in memory")
            && text.contains("Ready · Revision 2")
            && text.contains("Session cleared")
    );
}
#[test]
fn invalid_input_and_eof_never_grant_consent() {
    let text = run(&[], "ok\n", 0);
    assert!(text.contains("Cancelled") && !text.contains("Design · Revision"));
    assert!(!run(&["unrecognized"], "", 2).contains("Ready"));
}
#[test]
fn demos_are_bounded() {
    for (mode, code, result) in [
        ("clean", 0, "Ready · Revision 1"),
        ("broken", 0, "Ready · Revision 2"),
        ("repeat", 1, "Blocked · Revision 2"),
        ("privacy", 1, "Privacy findings: 1"),
    ] {
        let text = run(&["--demo", mode], "", code);
        assert!(text.contains(result) && text.contains("Session cleared"));
    }
}

#[test]
fn save_and_recover_between_processes() {
    let dir = std::env::temp_dir().join(format!(
        "akai review {}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    std::fs::create_dir(&dir).unwrap();
    let path = dir.join("my plan.akai");
    let file = path.to_str().unwrap();
    let args = ["--brief", "examples/study.txt"];
    let command = format!("note 1 Check offline\nyes\nyes\nsave {file}\ncancel\n");
    let text = run(&args, &command, 0);
    assert!(text.contains("Saved locally"));
    let saved = std::fs::read_to_string(&path).unwrap();
    assert!(saved.contains("Pending: Implementation plan"));
    assert!(!saved.contains("approved"));
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        assert_eq!(
            std::fs::metadata(&path).unwrap().permissions().mode() & 0o077,
            0
        )
    }
    let text = run(&args, &format!("save {file}\ncancel\n"), 0);
    assert!(text.contains("never replaced"));
    assert_eq!(saved, std::fs::read_to_string(&path).unwrap());
    let resume = ["--resume", file];
    let text = run(&resume, "confirm\nyes\nyes\nyes\nyes\n", 0);
    assert!(text.contains("Check offline") && text.contains("Plan reviewed."));
    let text = run(&resume, "restart\nyes\nyes\nyes\nyes\n", 0);
    assert!(!text.contains("Plan reviewed."));
    let text = run(
        &resume,
        "confirm\nedit 1 New task => Visible\nyes\nyes\nyes\nyes\n",
        0,
    );
    assert!(text.contains("Revision 3 · 1/6") && !text.contains("Plan reviewed."));
    assert_eq!(saved, std::fs::read_to_string(&path).unwrap());
    std::fs::remove_file(&path).unwrap();
    std::fs::remove_dir(dir).unwrap();
}

#[test]
fn automatic_mode_cannot_process_user_data() {
    run(&["--demo", "--brief", "examples/study.txt"], "", 2);
    run(&["--resume", "examples/study.txt"], "", 2);
    let text = run(
        &["--brief", "examples/study.txt"],
        "yes\nyes\nyes\nyes\nyes\nyes\n",
        0,
    );
    assert!(
        text.contains("Plan reviewed.")
            && !text.contains("BookNest")
            && !text.contains("Saved locally")
    )
}
