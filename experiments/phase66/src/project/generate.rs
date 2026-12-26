use super::{pair, prompt, Plan, Result};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    process::Command,
};

const FEATURES: [&str; 7] = [
    "Add a subject => The subject appears in the revision list",
    "Mark a topic complete => The pending topic count decreases by one",
    "Reopen a topic => The topic returns to the pending list",
    "Add an item => The item starts with zero units",
    "Receive stock => The item quantity increases",
    "Issue stock => The item quantity cannot fall below zero",
    "Find items => Matching names appear in the list",
];
const COMMANDS: [&str; 7] = [
    "add NAME",
    "done ID",
    "reopen ID",
    "add NAME",
    "receive ID N",
    "issue ID N",
    "find TEXT",
];
const MANIFEST:&str="[package]\nname = \"akai-generated\"\nversion = \"0.1.0\"\nedition = \"2021\"\n\n[workspace]\n";
const TEMPLATE: &str = include_str!("template.rs");
struct Spec([bool; 7]);
enum Analysis {
    Ready(Spec),
    Missing(Vec<usize>),
    Unsupported,
}
fn analyse(plan: &Plan) -> Analysis {
    let mut flags = [false; 7];
    let mut rejected = false;
    for (i, row) in plan.items.iter().enumerate() {
        let text = format!("{} => {}", row.feature, row.test);
        if let Some(id) = FEATURES
            .iter()
            .position(|known| known.eq_ignore_ascii_case(&text))
        {
            flags[id] = true;
        } else {
            println!(
                "R{} has no matching feature and acceptance criterion.",
                i + 1
            );
            rejected = true;
        }
    }
    if rejected {
        return Analysis::Unsupported;
    }
    let tasks = flags[..3].contains(&true);
    let stock = flags[3..6].contains(&true);
    if tasks == stock {
        println!("Choose one app type. Search alone cannot identify a tracker.");
        return Analysis::Unsupported;
    }
    let mut missing = Vec::new();
    if tasks && !flags[0] {
        missing.push(0)
    }
    if flags[2] && !flags[1] {
        missing.push(1)
    }
    if stock && !flags[3] {
        missing.push(3)
    }
    if flags[5] && !flags[4] {
        missing.push(4)
    }
    if missing.is_empty() {
        Analysis::Ready(Spec(flags))
    } else {
        Analysis::Missing(missing)
    }
}
impl Spec {
    fn commands(&self) -> String {
        COMMANDS
            .iter()
            .zip(self.0)
            .filter_map(|(&cmd, on)| on.then_some(cmd))
            .chain(["list", "help", "quit"])
            .collect::<Vec<_>>()
            .join(" | ")
    }
    fn render(&self, title: &str, gui: bool) -> String {
        // Only Rust-escaped strings and fixed booleans enter the trusted template.
        let [_, done, reopen, stock, receive, issue, find] = self.0;
        let help = if gui {
            String::new()
        } else {
            format!("const HELP: &str = {:?};\n", self.commands())
        };
        format!("#![forbid(unsafe_code)]\nconst TITLE: &str = {title:?};\n{help}const STOCK: bool = {stock};\nconst DONE: bool = {done};\nconst REOPEN: bool = {reopen};\nconst RECEIVE: bool = {receive};\nconst ISSUE: bool = {issue};\nconst FIND: bool = {find};\n{TEMPLATE}")
    }
}

fn new_dir(path: &Path) -> Result<()> {
    let mut builder = fs::DirBuilder::new();
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        builder.mode(0o700);
    }
    builder
        .create(path)
        .map_err(|_| "Cannot create directory. Use a fresh name under an existing folder.")
}
fn write_new(path: &Path, body: &str) -> Result<()> {
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .map_err(|_| "File creation failed. Existing files will not be replaced.")?;
    file.write_all(body.as_bytes())
        .and_then(|_| file.sync_all())
        .map_err(|_| "Write failed. Check the output folder for incomplete files.")
}
struct Scratch(PathBuf);
impl Drop for Scratch {
    fn drop(&mut self) {
        if fs::remove_dir_all(&self.0).is_err() {
            eprintln!("Could not remove temporary test folder {:?}", self.0)
        }
    }
}
fn verify(source: &str, gui: bool) -> Result<()> {
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|_| "Clock error.")?
        .as_nanos();
    let path = std::env::temp_dir().join(format!("akai-test-{}-{stamp}", std::process::id()));
    new_dir(&path)?;
    let tmp = Scratch(path);
    write_new(&tmp.0.join("main.rs"), source)?;
    if gui {
        write_new(&tmp.0.join("ui.css"), include_str!("ui.css"))?;
    }
    for test in [false, true] {
        let name = format!(
            "{}{}",
            if test { "checks" } else { "tracker" },
            std::env::consts::EXE_SUFFIX
        );
        let mut cmd = Command::new("rustc");
        cmd.current_dir(&tmp.0)
            .args(["--edition=2021", "main.rs", "-o", &name]);
        if test {
            cmd.arg("--test");
        }
        if !cmd
            .status()
            .map_err(|_| "Rust compiler unavailable. Install Rust and retry.")?
            .success()
        {
            return Err("Compilation failed. No app exported.");
        }
        if test
            && !Command::new(tmp.0.join(name))
                .current_dir(&tmp.0)
                .status()
                .map_err(|_| "Could not run local checks.")?
                .success()
        {
            return Err("Generated tests failed. No app exported.");
        }
    }
    Ok(())
}
pub(super) enum Build {
    Revised,
    Cancelled,
    Exported,
}
pub(super) fn build(plan: &mut Plan, destination: &Path, gui: bool) -> Result<Build> {
    if destination
        .try_exists()
        .map_err(|_| "Cannot inspect the destination.")?
    {
        return Err("Destination already exists. Choose a new directory.");
    }
    let spec =
        match analyse(plan) {
            Analysis::Unsupported => return Err(
                "Generation stopped. Use the supported examples or continue with planning only.",
            ),
            Analysis::Missing(ids) => {
                println!("Missing prerequisites. Proposed additions:");
                for &i in &ids {
                    println!("  {}", FEATURES[i])
                }
                if prompt("Type repair to add these requirements and restart review")? != "repair" {
                    return Ok(Build::Cancelled);
                }
                let mut next = plan.clone();
                for id in ids {
                    next.items.push(pair(FEATURES[id])?)
                }
                next.stage = 0;
                next.revision = next
                    .revision
                    .checked_add(1)
                    .ok_or("Revision limit reached.")?;
                if !matches!(analyse(&next), Analysis::Ready(_)) {
                    return Err("Cannot repair the requirements.");
                }
                *plan = next;
                return Ok(Build::Revised);
            }
            Analysis::Ready(spec) => spec,
        };
    let commands = spec.commands();
    let mode = if gui {
        "Rust browser UI on this computer, 500 rows, optional plain-text save in the app folder."
    } else {
        "Local Rust CLI, 500 rows, records cleared on exit."
    };
    println!("Revision {} · Output {:?}\n{}\n{} Only the title and supported commands enter source. Goals, constraints and notes need manual review.",plan.revision,destination,commands,mode);
    if prompt(
        "Type generate to approve this handover, compile, run tests and create the local project",
    )? != "generate"
    {
        return Ok(Build::Cancelled);
    }
    let mut source = spec.render(&plan.fields[0], gui);
    if gui {
        let (prefix, _) = source
            .rsplit_once("\nfn main() {")
            .ok_or("Template entry point missing.")?;
        let (_, tests) = TEMPLATE
            .split_once("#[cfg(test)]")
            .ok_or("Missing tests.")?;

        let ui = include_str!("gui.rs");
        let prefix = prefix
            .lines()
            .filter(|l| !l.starts_with("// Generated offline"))
            .collect::<Vec<_>>()
            .join("\n");
        source = format!(
            "{prefix}\nconst CSS: &str = include_str!(\"ui.css\");\n{ui}\n#[cfg(test)]{tests}"
        );
    }
    verify(&source, gui)?;
    new_dir(destination)?;
    new_dir(&destination.join("src"))?;
    write_new(&destination.join("src/main.rs"), &source)?;
    if gui {
        write_new(&destination.join("src/ui.css"), include_str!("ui.css"))?;
        write_new(
            &destination.join(".gitignore"),
            "/target/\n/records.akai-data*\n",
        )?;
        write_new(&destination.join("README.md"), include_str!("gui-guide.md"))?;
    } else {
        write_new(&destination.join("README.md"),&format!("# Offline tracker\n\nRun `cargo test --offline` then `cargo run --offline` here. Edit src/main.rs to customise the app.\n\nCommands: `{commands}`\n\nIDs start at 1. Names are unique. Records are temporary and disappear on exit.\n"))?;
    }
    write_new(&destination.join("Cargo.toml"), MANIFEST)?;
    Ok(Build::Exported)
}
