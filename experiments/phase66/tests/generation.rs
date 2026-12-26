use std::{
    fs,
    io::Write,
    path::PathBuf,
    process::{Command, Stdio},
    sync::atomic::{AtomicUsize, Ordering},
};
const REVIEW: &str = "yes\nyes\nyes\nyes\nyes\n";
const STUDY: &str = include_str!("../examples/study.txt");
const STOCK: &str = include_str!("../examples/inventory.txt");
struct Lab(PathBuf);
impl Lab {
    fn new() -> Self {
        static N: AtomicUsize = AtomicUsize::new(0);
        let path = std::env::temp_dir().join(format!(
            "akai-69-{}-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos(),
            N.fetch_add(1, Ordering::Relaxed)
        ));
        fs::create_dir(&path).unwrap();
        Self(path)
    }
    fn run(&self, brief: &str, input: &str) -> String {
        fs::write(self.0.join("project.brief"), brief).unwrap();
        let mut c = Command::new(env!("CARGO_BIN_EXE_akai-workflow"));
        c.current_dir(&self.0).args(["--brief", "project.brief"]);
        execute(c, input)
    }
    fn generate(&self, brief: &str) {
        let text = self.run(brief, &format!("{REVIEW}build new app\ngenerate\n"));
        assert!(text.contains("App tested and exported"), "{text}");
    }
    fn app(&self, input: &str) -> String {
        for op in ["test", "run"] {
            let mut c = Command::new(env!("CARGO"));
            c.current_dir(self.0.join("new app"))
                .args([op, "--offline", "--quiet"]);
            if op == "run" {
                return execute(c, input);
            }
            assert!(execute(c, "").contains("3 passed"));
        }
        unreachable!()
    }
}
fn execute(mut c: Command, input: &str) -> String {
    let mut child = c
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
    assert!(
        out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stderr)
    );
    String::from_utf8(out.stdout).unwrap()
}
impl Drop for Lab {
    fn drop(&mut self) {
        fs::remove_dir_all(&self.0).unwrap()
    }
}
#[test]
fn study_cli_and_literal_title() {
    let lab = Lab::new();
    let title = r#"Math "A" {1} \ రేపు"#;
    lab.generate(&STUDY.replace("Study Planner", title));
    let out = lab.app("add Graphs\ndone 1\nreopen 1\nquit\n");
    assert!(
        out.contains(title)
            && out.contains("Graphs · done")
            && out.matches("Graphs · pending").count() == 2
    );
    let src = fs::read_to_string(lab.0.join("new app/src/main.rs")).unwrap();
    assert!(!src.contains("Engineering students") && !src.contains("Keep study records"));
}
#[test]
fn stock_cli_and_bounds() {
    let lab = Lab::new();
    lab.generate(STOCK);
    let out = lab.app(
        "add Bolts\nreceive 1 5\nissue 1 7\nissue 1 2\nreceive 1 4294967295\nfind bol\nquit\n",
    );
    assert!(
        out.contains("Insufficient stock")
            && out.contains("Quantity too large")
            && out.contains("Bolts · 3 units")
    );
}
#[test]
fn gates_and_overwrite_protection() {
    let lab = Lab::new();
    let out = lab.run(
        STUDY,
        &format!("build target\n{REVIEW}build target\nno\ncancel\n"),
    );
    assert!(out.contains("first five") && out.contains("Generation cancelled"));
    assert!(!lab.0.join("target").exists());
    let out = lab.run(STUDY, &format!("{REVIEW}build project.brief\ncancel\n"));
    assert!(out.contains("already exists"));
    assert_eq!(
        fs::read_to_string(lab.0.join("project.brief")).unwrap(),
        STUDY
    )
}
#[test]
fn unknown_mixed_and_unmatched_expectations() {
    let lab = Lab::new();
    for brief in [
        STUDY.replace("Add a subject", "Send a notification"),
        STUDY.replace("The subject appears in the revision list", "Send an email"),
        format!("{STUDY}Must: Add an item => The item starts with zero units\n"),
    ] {
        let out = lab.run(
            &brief,
            &format!("{REVIEW}build rejected\ngenerate\ncancel\n"),
        );
        assert!(out.contains("Generation stopped") && !lab.0.join("rejected").exists());
    }
}
#[test]
fn prerequisite_repair_needs_review() {
    let lab = Lab::new();
    let partial = STOCK
        .lines()
        .filter(|s| !s.starts_with("Must: Receive"))
        .collect::<Vec<_>>()
        .join("\n");
    let out = lab.run(
        &partial,
        &format!("{REVIEW}build fixed\nrepair\nbuild forbidden\n{REVIEW}build fixed\ngenerate\n"),
    );
    assert!(
        out.contains("Revision 2")
            && out.contains("first five")
            && out.contains("App tested and exported"),
        "{out}"
    );
    assert!(!lab.0.join("forbidden").exists());
    assert!(lab.0.join("fixed/src/main.rs").exists());
}
#[test]
fn missing_commands_are_optional() {
    let lab = Lab::new();
    let partial = STUDY.lines().take(5).collect::<Vec<_>>().join("\n");
    lab.generate(&partial);
    let out = lab.app("add Chemistry\ndone 1\nquit\n");
    assert!(out.contains("Unknown command") && !out.contains("done ID"));
}

#[test]
fn graphical_projects_compile_and_test_offline() {
    for brief in [STUDY, STOCK] {
        let lab = Lab::new();
        let out = lab.run(brief, &format!("{REVIEW}gui new app\ngenerate\n"));
        assert!(out.contains("App tested and exported"), "{out}");
        let dir = lab.0.join("new app");
        assert!(dir.join("src/ui.css").is_file());
        assert!(!dir.join("records.akai-data").exists());
        let mut c = Command::new(env!("CARGO"));
        c.current_dir(&dir).args(["test", "--offline", "--quiet"]);
        assert!(execute(c, "").contains("6 passed"));
    }
}
#[test]
fn graphical_exports_require_fresh_approval() {
    let lab = Lab::new();
    let out=lab.run(STUDY,&format!("gui rejected\n{REVIEW}gui rejected\ncancel\nedit 1 Add a subject => The subject appears in the revision list\ngui rejected\ncancel\n"));
    assert_eq!(out.matches("first five").count(), 2);
    assert!(out.contains("Generation cancelled"));
    assert!(!lab.0.join("rejected").exists())
}
