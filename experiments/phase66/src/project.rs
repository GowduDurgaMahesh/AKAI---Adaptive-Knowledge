//! Local project planning. A recovery document contains data, never permission.
mod generate;
use akai_core::review_blocked;
use std::{
    fs::{File, OpenOptions},
    io::{self, Read, Write},
    path::Path,
};

const MAX: u64 = 64 * 1024;
const HEADER: &str = "AKAI project v1";
const FIELDS: [&str; 4] = ["Project", "Users", "Goal", "Constraint"];
const STAGES: [&str; 6] = [
    "Requirements",
    "Design",
    "Implementation plan",
    "Acceptance tests",
    "Privacy review",
    "Handover",
];
type Result<T> = std::result::Result<T, &'static str>;

#[derive(Clone, Debug, PartialEq, Eq)]
struct Item {
    feature: String,
    test: String,
    note: String,
}
#[derive(Clone, Debug, PartialEq, Eq)]
struct Plan {
    fields: [String; 4],
    items: Vec<Item>,
    revision: u32,
    stage: usize,
}
fn value(s: &str) -> Result<String> {
    let s = s.trim();
    if s.is_empty()
        || s.len() > 512
        || s.chars()
            .any(|c| c.is_control() || matches!(c,'\u{202a}'..='\u{202e}'|'\u{2066}'..='\u{2069}'))
    {
        return Err("Use 1–512 UTF-8 bytes of plain text per value.");
    }
    Ok(s.into())
}
fn pair(s: &str) -> Result<Item> {
    let (feature, test) = s
        .split_once(" => ")
        .ok_or("Use Must: feature => observable result")?;
    if test.contains(" => ") {
        return Err("Use one arrow per requirement.");
    }
    Ok(Item {
        feature: value(feature)?,
        test: value(test)?,
        note: String::new(),
    })
}
fn field<'a>(line: &'a str, name: &str) -> Result<&'a str> {
    line.strip_prefix(name)
        .and_then(|s| s.strip_prefix(": "))
        .ok_or("Missing or misordered field. Check the example brief.")
}
impl Plan {
    fn parse(text: &str, saved: bool) -> Result<Self> {
        if text.len() > MAX as usize || text.contains('\0') {
            return Err("Invalid or oversized input.");
        }
        let mut lines = text.trim_start_matches('\u{feff}').lines();
        let mut revision = 1;
        let mut stage = 0;
        if saved {
            if lines.next() != Some(HEADER) {
                return Err("Unknown recovery format.");
            }
            revision = field(lines.next().unwrap_or(""), "Revision")?
                .parse()
                .ok()
                .filter(|&v| v > 0)
                .ok_or("Invalid revision.")?;
            let hint = field(lines.next().unwrap_or(""), "Pending")?;
            stage = STAGES
                .iter()
                .position(|&s| s == hint)
                .ok_or("Unknown review stage.")?;
        }
        let mut fields: [String; 4] = Default::default();
        for (i, key) in FIELDS.iter().enumerate() {
            fields[i] = value(field(lines.next().unwrap_or(""), key)?)?;
        }
        let mut items = Vec::<Item>::new();
        let mut end = false;
        while let Some(line) = lines.next() {
            if saved && line == "End of project" {
                if lines.next().is_some() {
                    return Err("Unexpected data after project.");
                }
                end = true;
                break;
            }
            if items.len() >= 24 {
                return Err("Maximum 24 requirements.");
            }
            let mut item = pair(field(line, "Must")?)?;
            if items
                .iter()
                .any(|r| r.feature.to_lowercase() == item.feature.to_lowercase())
            {
                return Err("Duplicate requirement.");
            }
            if saved {
                let note = match lines.next() {
                    Some("Note:") => "",
                    Some(line) => field(line, "Note")?,
                    None => return Err("Missing note field."),
                };
                if !note.is_empty() {
                    item.note = value(note)?
                }
            }
            items.push(item)
        }
        if saved && !end {
            return Err("Incomplete recovery document.");
        }
        if items.is_empty() {
            return Err("Add at least one testable requirement.");
        }
        Ok(Self {
            fields,
            items,
            revision,
            stage,
        })
    }
    fn document(&self) -> String {
        let mut s = format!(
            "{HEADER}\nRevision: {}\nPending: {}\n",
            self.revision, STAGES[self.stage]
        );
        for (key, val) in FIELDS.iter().zip(&self.fields) {
            s.push_str(&format!("{key}: {val}\n"))
        }
        for row in &self.items {
            s.push_str(&format!(
                "Must: {} => {}\nNote: {}\n",
                row.feature, row.test, row.note
            ))
        }
        s = s.replace("\nNote: \n", "\nNote:\n");
        s.push_str("End of project\n");
        s
    }
    fn edit(&mut self, index: usize, raw: &str, note: bool) -> Result<()> {
        if !(1..=self.items.len()).contains(&index) {
            return Err("Unknown requirement number.");
        }
        let rev = self
            .revision
            .checked_add(1)
            .ok_or("Revision limit reached.")?;
        if note {
            self.items[index - 1].note = value(raw)?
        } else {
            let row = pair(raw)?;
            if self.items.iter().enumerate().any(|(i, r)| {
                i != index - 1 && r.feature.to_lowercase() == row.feature.to_lowercase()
            }) {
                return Err("Duplicate requirement.");
            }
            self.items[index - 1] = row;
        }
        self.stage = 0;
        self.revision = rev;
        Ok(())
    }
    fn display(&self) {
        let [title, users, goal, constraint] = &self.fields;
        println!(
            "\n{title} · Revision {} · {}/6 · {}",
            self.revision,
            self.stage + 1,
            STAGES[self.stage]
        );
        match self.stage{
            0=>println!("For {users}\nGoal · {goal}\nConstraint · {constraint}"),
            1=>println!("Proposed journey for {users} · Choose an action, complete it and verify the result."),
            2=>println!("Build in brief order. Apply this constraint to each task · {constraint}"),
            3=>println!("Manual acceptance criteria. No application tests have run."),
            4=>println!("Check who can access each feature, what it stores and what to delete.\nConstraint · {constraint}"),
            _=>println!("Review the handover below. It records the plan and notes only.\n{}",self.document())
        }
        if self.stage == 5 {
            return;
        }
        for (i, row) in self.items.iter().enumerate() {
            let Item {
                feature,
                test,
                note,
            } = row;
            let n = i + 1;
            match self.stage {
                0 => println!("R{n} · {feature}"),
                1 => println!("R{n} · {feature} → {test}"),
                2 => println!("Task {n} · {feature}\n  Done when · {test}"),
                3 => println!("Test {n} · Given {users}, when {feature}, expect {test}"),
                _ => println!("R{n} · {feature}"),
            }
            if !note.is_empty() {
                println!("  Note · {note}")
            }
        }
        if self.stage == 4 && self.document().contains('@') {
            println!("Possible contact data. Review it before sharing any copy.")
        }
    }
}

fn load(path: &Path, saved: bool) -> Result<Plan> {
    if !path.is_file() {
        return Err("Choose a regular local file.");
    }
    let mut text = String::new();
    File::open(path)
        .map_err(|_| "Cannot open file.")?
        .take(MAX + 1)
        .read_to_string(&mut text)
        .map_err(|_| "Cannot read UTF-8 file.")?;
    Plan::parse(&text, saved)
}
fn save(plan: &Plan, path: &Path) -> Result<()> {
    if path.extension().and_then(|v| v.to_str()) != Some("akai") {
        return Err("Choose a new filename ending in .akai.");
    }
    let mut options = OpenOptions::new();
    options.create_new(true).write(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut file = options
        .open(path)
        .map_err(|_| "Cannot create file. Use a new path. Existing files are never replaced.")?;
    file.write_all(plan.document().as_bytes())
        .and_then(|_| file.sync_all())
        .map_err(|_| "Write failed. Discard any incomplete file and save to a new path.")
}
fn prompt(label: &str) -> Result<String> {
    print!("{label} > ");
    io::stdout().flush().map_err(|_| "Output error.")?;
    use std::io::BufRead;
    let mut line = String::new();
    if io::stdin()
        .lock()
        .take(4097)
        .read_line(&mut line)
        .map_err(|_| "Input error.")?
        == 0
    {
        return Ok("cancel".into());
    }
    if line.len() > 4096 {
        return Err("Command too long.");
    }
    Ok(line.trim().to_string())
}

pub fn run(path: &str, saved: bool) -> Result<()> {
    let mut plan = load(Path::new(path), saved)?;
    println!(
        "Offline planning · No AI, automatic writes or deployment. Saved files are plain text."
    );
    let mut reviewed = [false; 6];
    if saved {
        println!(
            "Recovered revision {}. Previous position · {}. Approvals are never restored.\n{}",
            plan.revision,
            STAGES[plan.stage],
            plan.document()
        );
        let pending = plan.stage;
        plan.stage = 0;
        if pending > 0 {
            for i in 0..pending {
                plan.stage = i;
                plan.display();
            }
            match prompt("Type confirm to review and accept the sections above, restart for a fresh review, or cancel")?.as_str(){
                "confirm"=>{ reviewed[..pending].fill(true); plan.stage=pending; },
                "restart"=>plan.stage=0,
                _=>return Ok(())
            }
        }
    }
    loop {
        plan.display();
        if plan.stage == 5 {
            println!("Optional · gui NEW_DIRECTORY for a graphical app or build NEW_DIRECTORY for a terminal app.");
        }
        let input =
            prompt("yes / edit N feature => result / note N text / save FILE.akai / cancel")?;
        match input.as_str() {
            _ if input.starts_with("build ") || input.starts_with("gui ") => {
                if plan.stage != 5 || !reviewed[..5].iter().all(|&v| v) {
                    println!("Complete the first five reviews before generation.");
                    continue;
                }
                let (mode, folder) = input.split_once(' ').unwrap();
                match generate::build(&mut plan, Path::new(folder.trim()), mode == "gui") {
                    Ok(generate::Build::Exported) => {
                        println!("App tested and exported locally. Session cleared.");
                        return Ok(());
                    }
                    Ok(generate::Build::Revised) => {
                        reviewed.fill(false);
                        println!(
                            "Prerequisites checked. Review the revised plan from the beginning."
                        );
                    }
                    Ok(generate::Build::Cancelled) => println!("Generation cancelled."),
                    Err(msg) => println!("{msg}"),
                }
            }
            "yes" if plan.stage < 5 => {
                reviewed[plan.stage] = true;
                plan.stage += 1;
            }
            "yes" => {
                reviewed[plan.stage] = true;
                if review_blocked(6, reviewed.iter().filter(|&&yes| yes).count() as u32, false) {
                    return Err("Review incomplete.");
                }
                println!("Plan reviewed. No new file written on completion. Session cleared.");
                return Ok(());
            }
            "no" | "cancel" => {
                println!("Session cleared. Existing local saves remain.");
                return Ok(());
            }
            _ if input.starts_with("save ") => match save(&plan, Path::new(input[5..].trim())) {
                Ok(()) => println!("Saved locally. Use --resume with this file to reopen."),
                Err(e) => println!("{e}"),
            },
            _ if input.starts_with("edit ") || input.starts_with("note ") => {
                let Some((n, raw)) = input[5..].split_once(' ') else {
                    println!("Include the row number and text.");
                    continue;
                };
                match plan.edit(n.parse().unwrap_or(0), raw, input.starts_with("note ")) {
                    Ok(()) => {
                        reviewed.fill(false);
                        println!("Revision changed. Review restarts at Requirements.")
                    }
                    Err(e) => println!("{e}"),
                }
            }
            _ => println!("Unknown command. Nothing changed."),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    const SAMPLE: &str = include_str!("../examples/study.txt");
    #[test]
    fn roundtrip() {
        let mut p = Plan::parse(
            &SAMPLE.replace("\n", "\r\n").replace("Study Planner", "విద్య"),
            false,
        )
        .unwrap();
        p.edit(1, "Confirm offline operation", true).unwrap();
        for stage in 0..6 {
            p.stage = stage;
            assert_eq!(Plan::parse(&p.document(), true).unwrap(), p)
        }
    }
    #[test]
    fn malformed_briefs() {
        for invalid in [
            SAMPLE.replace(" => ", " "),
            SAMPLE.replace("Project: ", "Unknown: "),
            SAMPLE.replace("Study Planner", "\x1b[2J"),
            SAMPLE.replace("Goal: Organise revision before an exam", "Goal: "),
            SAMPLE.to_string() + "Must: ADD A SUBJECT => Duplicate\n",
            "x".repeat(65537),
        ] {
            assert!(Plan::parse(&invalid, false).is_err())
        }
    }
    #[test]
    fn bounds() {
        let mut text = SAMPLE.to_owned();
        for i in 4..=24 {
            text.push_str(&format!("Must: Step {i} => ok\n"))
        }
        assert_eq!(Plan::parse(&text, false).unwrap().items.len(), 24);
        assert!(Plan::parse(&(text + "Must: Overflow => invalid"), false).is_err());
    }
    #[test]
    fn incomplete_or_modified_format() {
        let doc = Plan::parse(SAMPLE, false).unwrap().document();
        for invalid in [
            doc.replace("v1", "v2"),
            doc.replace("End of project", ""),
            doc.clone() + "approved",
            doc.replace("Revision: 1", "Revision: 0"),
            doc.replace("Pending: Requirements", "Pending: Approved"),
        ] {
            assert!(Plan::parse(&invalid, true).is_err())
        }
    }
    #[test]
    fn edit_invalidates_prior_review() {
        let mut p = Plan::parse(SAMPLE, false).unwrap();
        p.edit(1, "Previous evidence", true).unwrap();
        p.stage = 5;
        let old = p.clone();
        for (n, v) in [
            (0, "x => y"),
            (4, "x => y"),
            (1, "invalid"),
            (1, "Reopen a topic => result"),
        ] {
            assert!(p.edit(n, v, false).is_err());
            assert_eq!(p, old)
        }
        p.edit(1, "Create a subject => Name is visible", false)
            .unwrap();
        assert_eq!((p.revision, p.stage), (3, 0));
        assert!(p.items[0].note.is_empty())
    }
}
