//! Immutable versions. Only validated project JSON crosses the session boundary.
use crate::Project;
use std::{
    fs, io,
    path::{Path, PathBuf},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
pub const DELAY: Duration = Duration::from_secs(5);
#[derive(Default)]
pub struct Session {
    pub enabled: bool,
    pub group: Option<PathBuf>,
    due: Option<Instant>,
    last: Option<PathBuf>,
}
#[derive(Clone)]
pub struct Version {
    pub file: PathBuf,
    pub checkpoint: bool,
    modified: SystemTime,
}
pub struct Group {
    pub folder: Option<PathBuf>,
    pub title: String,
    pub versions: Vec<Version>,
}
pub struct Preview {
    pub project: Project,
    pub version: Version,
    pub group: Option<PathBuf>,
    pub skipped: usize,
}
#[derive(Default)]
pub struct Browser {
    pub groups: Vec<Group>,
    pub preview: Option<Preview>,
    pub query: String,
}
fn tick() -> Result<u128, String> {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|s| s.as_nanos())
        .map_err(|e| e.to_string())
}
use crate::local_io::{directory as plain_dir, folders, plain};
fn load_version(path: &Path) -> Result<Project, String> {
    let dir = path.parent().ok_or("Missing version directory.")?;
    let levels = if path.file_name().is_some_and(|n| n == "project.json") {
        4
    } else {
        1
    };
    if !folders(dir, levels, false).map_err(|e| e.to_string())? {
        return Err("Version directory is missing.".into());
    }
    Project::open(path)
}
impl Preview {
    pub fn verify(&self) -> Result<(), String> {
        let message = "Version changed or disappeared. Preview the file again before restoring.";
        let current = load_version(&self.version.file).map_err(|_| message)?;
        if serde_json::to_vec(&current).map_err(|_| message)?
            != serde_json::to_vec(&self.project).map_err(|_| message)?
        {
            return Err(message.into());
        }
        Ok(())
    }
}
fn create_group(root: &Path, p: &Project) -> Result<PathBuf, String> {
    let base = root.join("History");
    folders(&base, 2, true).map_err(|e| e.to_string())?;
    let label: String = p
        .name
        .chars()
        .take(32)
        .map(|c| {
            if c.is_alphanumeric() || c == ' ' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let path = base.join(format!("P-{}-{}", tick()?, label.trim()));
    fs::create_dir(&path).map_err(|e| e.to_string())?;
    Ok(path)
}
impl Session {
    pub fn changed(&mut self, now: Instant) {
        if self.enabled {
            self.due = Some(now + DELAY)
        }
    }
    pub fn remaining(&self, now: Instant) -> Option<Duration> {
        self.due.map(|t| t.saturating_duration_since(now))
    }
    pub fn disable(&mut self) {
        self.enabled = false;
        self.due = None;
    }
    pub fn restored(preview: &Preview) -> Self {
        Self {
            group: preview.group.clone(),
            last: Some(preview.version.file.clone()),
            ..Default::default()
        }
    }
    pub fn write(&mut self, root: &Path, p: &Project, checkpoint: bool) -> Result<PathBuf, String> {
        p.validate()?;
        if checkpoint {
            if let Some(last) = &self.last {
                // Compare serialized state, never raw notes, approvals or chat.
                if let Ok(prev) = load_version(last) {
                    if serde_json::to_vec(&prev).map_err(|e| e.to_string())?
                        == serde_json::to_vec(p).map_err(|e| e.to_string())?
                    {
                        self.due = None;
                        return Ok(last.clone());
                    }
                }
            }
        }
        let dir = match &self.group {
            Some(dir) => {
                if dir.parent() != Some(root.join("History").as_path()) {
                    return Err("History location changed.".into());
                }
                plain_dir(root)
                    .and_then(|_| plain_dir(&root.join("History")))
                    .and_then(|_| plain_dir(dir))
                    .map_err(|e| e.to_string())?;
                dir.clone()
            }
            None => create_group(root, p)?,
        };
        let kind = if checkpoint { "Auto" } else { "Saved" };
        let version = dir.join(format!("{}-{kind}", tick()?));
        fs::create_dir(&version).map_err(|e| e.to_string())?;
        let temp = version.join("writing.part");
        let path = version.join("project.json");
        // The version directory was reserved exclusively. Partial writes never enter the browser.
        let result = p
            .save(&temp)
            .and_then(|_| fs::rename(&temp, &path).map_err(|e| e.to_string()));
        if let Err(e) = result {
            let _ = fs::remove_file(&temp);
            let _ = fs::remove_dir(&version);
            return Err(e);
        }
        self.group = Some(dir);
        self.last = Some(path.clone());
        self.due = None;
        Ok(path)
    }
}
impl Version {
    fn inspect(file: PathBuf, checkpoint: bool) -> Option<Self> {
        let m = fs::symlink_metadata(&file).ok()?;
        if !m.is_file() || !plain(&m) {
            return None;
        }
        Some(Self {
            file,
            checkpoint,
            modified: m.modified().unwrap_or(UNIX_EPOCH),
        })
    }
    pub fn description(&self) -> String {
        let seconds = self.modified.elapsed().unwrap_or_default().as_secs();
        let age = match seconds {
            0..60 => "just now".into(),
            60..3600 => format!("{} min ago", seconds / 60),
            3600..86400 => format!("{} h ago", seconds / 3600),
            _ => format!("{} days ago", seconds / 86400),
        };
        format!(
            "{}  ·  {age}",
            if self.checkpoint { "Recovery" } else { "Saved" }
        )
    }
}
impl Group {
    pub fn load(&self, index: Option<usize>) -> Result<Preview, String> {
        let mut skipped = 0;
        let mut last = "No readable versions.".to_owned();
        for (i, version) in self.versions.iter().enumerate() {
            if index.is_some_and(|selected| selected != i) {
                continue;
            }
            match load_version(&version.file) {
                Ok(project) => {
                    return Ok(Preview {
                        project,
                        version: version.clone(),
                        group: self.folder.clone(),
                        skipped,
                    })
                }
                Err(e) => {
                    last = e;
                    skipped += 1;
                }
            }
        }
        Err(format!("Cannot restore this selection. {last}"))
    }
}
impl Browser {
    pub fn scan(root: &Path) -> io::Result<Self> {
        let mut groups = Vec::new();
        if !folders(root, 1, false)? {
            return Ok(Self::default());
        }
        for item in fs::read_dir(root)? {
            let item = item?;
            let name = item.file_name().to_string_lossy().into_owned();
            if name.starts_with("AKAI-") && name.ends_with(".json") {
                if let Some(version) = Version::inspect(item.path(), false) {
                    groups.push(Group {
                        folder: None,
                        title: name,
                        versions: vec![version],
                    });
                }
            }
        }
        let base = root.join("History");
        if folders(&base, 1, false)? {
            plain_dir(&base)?;
            for item in fs::read_dir(base)? {
                let item = item?;
                let dir = item.path();
                let name = item.file_name().to_string_lossy().into_owned();
                if !name.starts_with("P-") || plain_dir(&dir).is_err() {
                    continue;
                }
                let mut versions = Vec::new();
                for entry in fs::read_dir(&dir)? {
                    let entry = entry?;
                    let label = entry.file_name().to_string_lossy().into_owned();
                    if plain_dir(&entry.path()).is_err()
                        || !(label.ends_with("-Saved") || label.ends_with("-Auto"))
                    {
                        continue;
                    }
                    if let Some(v) = Version::inspect(
                        entry.path().join("project.json"),
                        label.ends_with("-Auto"),
                    ) {
                        versions.push(v)
                    }
                }
                if versions.is_empty() {
                    continue;
                }
                versions.sort_by(|a, b| {
                    b.modified
                        .cmp(&a.modified)
                        .then_with(|| b.file.cmp(&a.file))
                });
                let title = name.splitn(3, '-').nth(2).unwrap_or(&name).to_string();
                groups.push(Group {
                    folder: Some(dir),
                    title,
                    versions,
                });
            }
        }
        groups.sort_by_key(|g| std::cmp::Reverse(g.versions[0].modified));
        Ok(Self {
            groups,
            ..Default::default()
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Studio;
    fn fixture(name: &str) -> PathBuf {
        let root = std::env::temp_dir().join(format!(
            "akai-test-{name}-{}-{}",
            std::process::id(),
            tick().unwrap()
        ));
        fs::create_dir(&root).unwrap();
        root
    }
    #[test]
    fn auto_is_opt_in_debounced_and_cancellable() {
        let mut session = Session::default();
        let now = Instant::now();
        session.changed(now);
        assert!(session.remaining(now).is_none());
        session.enabled = true;
        session.changed(now);
        session.changed(now + Duration::from_secs(4));
        assert_eq!(session.remaining(now + DELAY), Some(Duration::from_secs(4)));
        assert_eq!(
            session.remaining(now + Duration::from_secs(9)),
            Some(Duration::ZERO)
        );
        session.disable();
        assert!(session.remaining(now).is_none());
    }
    #[test]
    fn newer_work_survives_restoring_and_editing_an_older_version() {
        let root = fixture("versions");
        let mut s = Session::default();
        let mut p = Project::sample(0);
        let first = s.write(&root, &p, false).unwrap();
        p.name = "New title".into();
        let second = s.write(&root, &p, true).unwrap();
        assert_eq!(s.write(&root, &p, true).unwrap(), second);
        let b = Browser::scan(&root).unwrap();
        assert_eq!(b.groups.len(), 1);
        let g = &b.groups[0];
        assert_eq!(g.versions.len(), 2);
        let mut app = Studio::default();
        app.restore(g.load(Some(1)).unwrap());
        assert_eq!(app.p.name, "Study planner");
        assert!(!app.history.enabled);
        app.p.name = "Recovered work".into();
        let third = app.history.write(&root, &app.p, false).unwrap();
        assert_eq!(Project::open(&first).unwrap().name, "Study planner");
        assert_eq!(Project::open(&second).unwrap().name, "New title");
        assert_eq!(Project::open(&third).unwrap().name, "Recovered work");
        assert_eq!(Browser::scan(&root).unwrap().groups[0].versions.len(), 3);
        fs::remove_dir_all(root).unwrap()
    }
    #[test]
    fn incomplete_and_corrupt_checkpoints_cannot_replace_the_last_good_copy() {
        let root = fixture("fallback");
        let mut s = Session::default();
        let mut p = Project::sample(1);
        let good = s.write(&root, &p, true).unwrap();
        p.name = "Later".into();
        let broken = s.write(&root, &p, true).unwrap();
        fs::write(&broken, b"{").unwrap();
        let partial = s.group.as_ref().unwrap().join("999-Auto");
        fs::create_dir(&partial).unwrap();
        fs::write(partial.join("writing.part"), b"{}").unwrap();
        let b = Browser::scan(&root).unwrap();
        let g = &b.groups[0];
        assert_eq!(g.versions.len(), 2);
        assert!(g.load(Some(0)).is_err());
        let preview = g.load(None).unwrap();
        assert_eq!(preview.skipped, 1);
        assert_eq!(preview.version.file, good);
        p.name.clear();
        assert!(s.write(&root, &p, true).is_err());
        assert_eq!(Project::open(&good).unwrap().name, "BookNest");
        fs::remove_dir_all(root).unwrap()
    }
    #[test]
    fn legacy_and_same_name_projects_stay_separate() {
        let root = fixture("legacy");
        let p = Project::sample(2);
        p.save(&root.join("AKAI-123-Stockroom.json")).unwrap();
        Session::default().write(&root, &p, true).unwrap();
        Session::default().write(&root, &p, true).unwrap();
        let b = Browser::scan(&root).unwrap();
        assert_eq!(b.groups.len(), 3);
        for g in b.groups {
            assert_eq!(g.load(None).unwrap().project.name, p.name)
        }
        fs::remove_dir_all(root).unwrap()
    }
    #[test]
    fn preview_rechecks_contents_before_restoring() {
        let root = fixture("verify");
        let file = Session::default()
            .write(&root, &Project::sample(0), false)
            .unwrap();
        let b = Browser::scan(&root).unwrap();
        let preview = b.groups[0].load(None).unwrap();
        preview.verify().unwrap();
        fs::write(&file, serde_json::to_vec(&Project::sample(1)).unwrap()).unwrap();
        assert!(preview.verify().is_err());
        assert_eq!(b.groups[0].load(None).unwrap().project.name, "BookNest");
        fs::remove_dir_all(root).unwrap();
    }
    #[cfg(unix)]
    #[test]
    fn replaced_history_parent_is_rejected_after_scan() {
        let root = fixture("swap");
        let mut session = Session::default();
        let p = Project::sample(0);
        session.write(&root, &p, false).unwrap();
        let b = Browser::scan(&root).unwrap();
        let history = root.join("History");
        let moved = root.join("old");
        fs::rename(&history, &moved).unwrap();
        std::os::unix::fs::symlink(&moved, &history).unwrap();
        assert!(b.groups[0].load(None).is_err());
        assert!(session.write(&root, &p, true).is_err());
        assert!(Browser::scan(&root).is_err());
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn history_preview_is_non_destructive() {
        let root = fixture("preview");
        let mut app = Studio::default();
        Session::default()
            .write(&root, &Project::sample(1), false)
            .unwrap();
        app.dialog = Some(crate::Dialog::Files(Box::new(
            Browser::scan(&root).unwrap(),
        )));
        let ctx = eframe::egui::Context::default();
        crate::tests::click(&ctx, &mut app, "Preview latest valid");
        assert_eq!(app.p.name, "Study planner");
        crate::tests::click(&ctx, &mut app, "Restore this version");
        assert_eq!(app.p.name, "BookNest");
        fs::remove_dir_all(root).unwrap()
    }

    #[test]
    fn changed_preview_keeps_the_open_session() {
        let root = fixture("changed-preview");
        let mut app = Studio::default();
        let file = Session::default()
            .write(&root, &Project::sample(1), false)
            .unwrap();
        app.dialog = Some(crate::Dialog::Files(Box::new(
            Browser::scan(&root).unwrap(),
        )));
        let ctx = eframe::egui::Context::default();
        crate::tests::click(&ctx, &mut app, "Preview latest valid");
        fs::write(file, b"broken").unwrap();
        crate::tests::click(&ctx, &mut app, "Restore this version");
        assert_eq!(app.p.name, "Study planner");
        assert!(app.error.contains("Preview the file again"));
        assert!(app.dialog.is_some());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn session_timer_writes_only_after_consent() {
        let root = fixture("timer");
        let mut app = Studio {
            test_folder: Some(root.clone()),
            ..Default::default()
        };
        let ctx = eframe::egui::Context::default();
        app.changed();
        crate::tests::frame(&ctx, &mut app, vec![]);
        assert!(!root.join("History").exists());
        crate::tests::click(&ctx, &mut app, "Project history");
        crate::tests::click(&ctx, &mut app, "Enable recovery for this session");
        assert!(app.history.enabled);
        app.p.name = "Recovered title".into();
        app.changed();
        app.history.changed(Instant::now() - DELAY);
        crate::tests::frame(&ctx, &mut app, vec![]);
        let b = Browser::scan(&root).unwrap();
        assert_eq!(b.groups[0].versions.len(), 2);
        assert_eq!(
            b.groups[0].load(None).unwrap().project.name,
            "Recovered title"
        );
        assert!(!app.dirty);
        app.replace(Project::sample(2));
        assert!(!app.history.enabled);
        fs::remove_dir_all(root).unwrap();
    }
}
