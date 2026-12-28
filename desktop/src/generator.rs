//! Export a new Cargo directory. No commands run in the desktop application.
use crate::project::{Kind, Project};
use std::{
    fmt::Write as _,
    fs,
    io::Write as _,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

const APP: &str = include_str!("../templates/app.rs");
const STORE: &str = include_str!("../templates/store.rs");
const MANIFEST: &str = include_str!("../templates/tracker.toml");
const LOCK: &str = include_str!("../templates/tracker.lock");
const GUIDE: &str = r#"# Local tracker

This standalone Rust desktop application starts with empty tables. Run these commands from this directory with a stable Rust toolchain and its platform linker.

    cargo test --locked
    cargo run --release --locked

The first build may need internet access to download dependencies. Copy the release executable from target/release to run without Cargo. The app runs offline.

Create parent records before linked records. The first field must be unique. Apply and Confirm deletion save new snapshots (Windows uses account-bound encryption, other builds use plain JSON) in the user home folder under AKAI/Records, in the folder shown in the window. The latest timestamped snapshot loads at startup. Older copies remain on disk even after a record is deleted. Keep snapshots private and manage old copies manually. Use one running instance per tracker and a stable system clock. Each snapshot is limited to 8 MB.

If the newest snapshot is unreadable, editing pauses. Choose Preview earlier snapshot to check the previous readable copy. Restore as new snapshot creates a new file while preserving the originals. If no readable snapshot exists, use a separate backup. Files ending in .part are incomplete writes and are ignored.

For lending trackers, create one book per physical copy and register students by unique ID. Each loan has a unique ID and a due date in YYYY-MM-DD format. Mark Returned before lending that copy again. Status counts outstanding overdue days in UTC.

Tables show up to 50 records per page. Search includes linked labels and calculated values across pages. Totals and exports cover all records.

Import / Export exchanges CSV and AKAI table JSON in AKAI/Transfers. Files contain all stored records in the selected table. Import parents first. Confirming an import appends rows and saves a new snapshot.

src/schema.rs contains the generated labels, types and field rules. Table and field order determines storage. Changing those definitions requires a data migration.
"#;
pub fn schema(p: &Project, types: &str) -> String {
    let mut s = String::from("#![allow(dead_code)]\n");
    s.push_str(types);
    writeln!(s, "pub const TITLE: &str = {:?};", p.name).unwrap();
    s.push_str(
        r#"
#[derive(Clone,Copy,PartialEq)]
pub enum Kind {Text,Count,Done,Link(usize)}
pub struct Table{
    pub title:&'static str,
    pub labels:&'static [&'static str],
    pub fields:&'static [(Kind,bool)],
}
pub const TABLES:&[Table]=&[
"#,
    );
    for (i, t) in p.tables.iter().enumerate() {
        writeln!(
            s,
            "    Table {{ title: TABLE_{i}, labels: FIELDS_{i}, fields: &["
        )
        .unwrap();
        for f in &t.fields {
            let k = match f.kind {
                Kind::Text => "Text".to_owned(),
                Kind::Count => "Count".into(),
                Kind::Done => "Done".into(),
                Kind::Link(j) => format!("Link({j})"),
            };
            writeln!(s, "        (Kind::{k}, {}),", f.required).unwrap();
        }
        s.push_str("    ] },\n");
    }
    s.push_str("];\n");
    writeln!(s, "pub const LOANS: Option<usize> = {:?};", p.loans).unwrap();
    s.push_str(&crate::rules::source(p));
    s.push_str(&crate::calc::source(p));
    s
}
pub fn export(p: &Project) -> Result<PathBuf, String> {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_nanos();
    write_new(p, &crate::folder()?.join("Exports"), stamp)
}
pub(crate) fn write_new(p: &Project, root: &Path, stamp: u128) -> Result<PathBuf, String> {
    p.validate()?;
    let approved = p
        .flow
        .approved_source()
        .ok_or("Complete a fresh handover before exporting.")?;
    if p.tables.is_empty() || schema(p, &crate::workflow::rust_types(p)) != approved {
        return Err("The schema changed. Review again.".into());
    }
    write_template(approved, root, stamp)
}
pub(crate) fn write_template(approved: &str, root: &Path, stamp: u128) -> Result<PathBuf, String> {
    let name = format!("tracker-{stamp}");
    let dest = root.join(&name);
    let source = format!("{approved}pub const STORE: &str = \"{name}\";\n");
    crate::local_io::folders(root, 2, true).map_err(|e| e.to_string())?;
    fs::create_dir(&dest).map_err(|e| format!("Cannot create new project folder: {e}"))?;
    let write = || -> std::io::Result<()> {
        fs::create_dir(dest.join("src"))?;
        for (path, text) in [
            ("src/schema.rs", source.as_str()),
            ("src/main.rs", APP),
            ("src/store.rs", STORE),
            ("src/theme.rs", include_str!("../templates/theme.rs")),
            ("src/paging.rs", include_str!("../templates/paging.rs")),
            (
                "src/protection.rs",
                include_str!("../templates/protection.rs"),
            ),
            ("src/lending.rs", include_str!("../templates/lending.rs")),
            ("src/local_io.rs", include_str!("../templates/local_io.rs")),
            ("src/transfer.rs", include_str!("../templates/transfer.rs")),
            ("README.md", GUIDE),
            ("Cargo.lock", LOCK),
            (".gitignore", "/target/\n"),
            ("Cargo.toml", MANIFEST),
        ] {
            let mut file = fs::File::create_new(dest.join(path))?;
            file.write_all(text.as_bytes())?;
            file.sync_all()?;
        }
        Ok(())
    };
    write().map_err(|e| {
        format!(
            "Incomplete export at {}. Existing files were left alone. {e}",
            dest.display()
        )
    })?;
    Ok(dest)
}
