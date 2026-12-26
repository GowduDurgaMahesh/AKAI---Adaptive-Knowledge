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
