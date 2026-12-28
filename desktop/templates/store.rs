use crate::schema::{Kind, TABLES};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashSet,
    fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};
#[derive(Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Row {
    pub id: u64,
    pub values: Vec<String>,
}
#[derive(Clone, Serialize, Deserialize)]
pub struct Data(pub Vec<Vec<Row>>);
impl Data {
    pub fn empty() -> Self {
        Self(vec![Vec::new(); TABLES.len()])
    }
    pub fn validate(&self) -> Result<(), String> {
        if self.0.len() != TABLES.len() {
            return Err("Table mismatch".into());
        }
        let mut prior: Vec<HashSet<String>> = vec![];
        for (i, (rows, table)) in self.0.iter().zip(TABLES).enumerate() {
            let mut ids = HashSet::new();
            let mut labels = HashSet::new();
            for row in rows {
                if row.id == 0
                    || !ids.insert(row.id.to_string())
                    || row.values.len() != table.fields.len()
                {
                    return Err("Invalid record".into());
                }
                for (j, (v, (kind, required))) in row.values.iter().zip(table.fields).enumerate() {
                    if !required && v.trim().is_empty() && *kind != Kind::Done {
                        continue;
                    }
                    let valid = match kind {
                        Kind::Text => {
                            !v.trim().is_empty()
                                && v.len() <= 2048
                                && !v.chars().any(char::is_control)
                        }
                        Kind::Count => v.parse::<u32>().is_ok(),
                        Kind::Done => matches!(v.as_str(), "true" | "false"),
                        Kind::Link(k) => *k < i && prior[*k].contains(v),
                    };
                    if let Some((lo, hi)) = crate::schema::bounds(i, j) {
                        if !crate::schema::in_range(*kind, v, lo, hi) {
                            return Err(format!(
                                "{} / {} requires {lo} to {hi} {}",
                                table.title,
                                table.labels[j],
                                if *kind == Kind::Text {
                                    "characters"
                                } else {
                                    "inclusive"
                                }
                            ));
                        }
                    }
                    if !valid {
                        return Err(format!(
                            "Check {} / {}. Linked records must exist.",
                            table.title, table.labels[j]
                        ));
                    }
                }
                if !labels.insert(row.values[0].trim().to_lowercase()) {
                    return Err(format!("{} must be unique.", table.labels[0]));
                }
            }
            if crate::schema::LOANS == Some(i) {
                crate::lending::validate(rows.iter().map(|r| r.values.as_slice()))?;
            }
            prior.push(ids)
        }
        Ok(())
    }
    pub fn edited(
        &self,
        i: usize,
        id: Option<u64>,
        values: Option<Vec<String>>,
    ) -> Result<Self, String> {
        let mut copy = self.clone();
        let rows = &mut copy.0[i];
        if let Some(id) = id {
            let pos = rows
                .iter()
                .position(|r| r.id == id)
                .ok_or("Unknown record")?;
            if let Some(values) = values {
                rows[pos].values = values
            } else {
                rows.remove(pos);
            }
        } else {
            let id = rows
                .iter()
                .map(|r| r.id)
                .max()
                .unwrap_or(0)
                .checked_add(1)
                .ok_or("ID limit")?;
            rows.push(Row {
                id,
                values: values.ok_or("Missing record")?,
            })
        }
        copy.validate()?;
        Ok(copy)
    }
    pub fn label<'a>(&'a self, kind: Kind, v: &'a str) -> &'a str {
        match kind {
            Kind::Link(i) => self.0[i]
                .iter()
                .find(|r| Some(r.id) == v.parse().ok())
                .map_or("Select…", |r| &r.values[0]),
            Kind::Done => {
                if v == "true" {
                    "Yes"
                } else {
                    "No"
                }
            }
            _ => v,
        }
    }
    fn versions(dir: &Path) -> Result<Vec<(u128, PathBuf)>, String> {
        if !crate::local_io::folders(dir, 3, false).map_err(|e| e.to_string())? {
            return Ok(vec![]);
        }
        let mut versions = vec![];
        for entry in fs::read_dir(dir).map_err(|e| e.to_string())? {
            let entry = entry.map_err(|e| e.to_string())?;
            let name = entry.file_name();
            let Some(name) = name.to_str() else { continue };
            let Some(id) = name
                .strip_prefix("records-")
                .and_then(|n| n.strip_suffix(".json"))
            else {
                continue;
            };
            if id.len() != 39 || !id.bytes().all(|b| b.is_ascii_digit()) {
                continue;
            }
            let stamp = id
                .parse::<u128>()
                .map_err(|_| "Snapshot number out of range.")?;
            versions.push((stamp, entry.path()));
        }
        versions.sort_unstable_by(|a, b| b.0.cmp(&a.0));
        Ok(versions)
    }
    fn read_snapshot(path: &Path) -> Result<Self, String> {
        let bytes = crate::protection::open(crate::local_io::read(path,crate::protection::FILE_LIMIT)?)?;
        let data: Self = serde_json::from_slice(&bytes).map_err(|_| "Unreadable snapshot.")?;
        data.validate()?;
        Ok(data)
    }
    pub fn load(dir: &Path) -> Result<Self, String> {
        match Self::versions(dir)?.first() {
            Some((_, file)) => Self::read_snapshot(file),
            None => Ok(Self::empty()),
        }
    }
    pub fn recover(dir: &Path) -> Result<Recovery, String> {
        let files = Self::versions(dir)?;
        let latest = files.first().ok_or("No snapshots available.")?.0;
        for (skipped, (stamp, file)) in files.into_iter().enumerate() {
            if let Ok(data) = Self::read_snapshot(&file) {
                if skipped == 0 {
                    return Err("The latest snapshot is readable again. Reload it first.".into());
                }
                return Ok(Recovery {
                    latest,
                    stamp,
                    skipped,
                    data,
                });
            }
        }
        Err("No readable earlier snapshot found. Files were left untouched.".into())
    }
    pub fn save(&self, dir: &Path) -> Result<PathBuf, String> {
        self.validate()?;
        let bytes = serde_json::to_vec(self).map_err(|e| e.to_string())?;
        if bytes.len() > 8_000_000 {
            return Err("Snapshot exceeds 8 MB".into());
        }
        crate::local_io::folders(dir, 3, true).map_err(|e| e.to_string())?;
        let mut stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|e| e.to_string())?
            .as_nanos();
        if let Some((last, _)) = Self::versions(dir)?.first() {
            stamp = stamp.max(last.checked_add(1).ok_or("Snapshot ID limit reached.")?);
        }
        let path = dir.join(format!("records-{stamp:039}.json"));
        let bytes=crate::protection::seal(bytes)?; crate::local_io::publish(&path, &bytes)?;
        Ok(path)
    }
}
pub struct Recovery {
    latest: u128,
    pub stamp: u128,
    pub skipped: usize,
    pub data: Data,
}
impl Recovery {
    pub fn confirm(&self, dir: &Path) -> Result<(), String> {
        let current = Data::recover(dir)?;
        if self.latest != current.latest
            || self.stamp != current.stamp
            || self.skipped != current.skipped
            || serde_json::to_vec(&self.data).map_err(|e| e.to_string())?
                != serde_json::to_vec(&current.data).map_err(|e| e.to_string())?
        {
            return Err("Snapshot history changed. Preview it again.".into());
        }
        self.data.save(dir)?;
        Ok(())
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn snapshot_recovery_keeps_originals_and_ignores_partial_writes() {
        let dir = std::env::temp_dir().join(format!("akai-recovery-{}", std::process::id()));
        fs::create_dir(&dir).unwrap();
        let good = Data::empty().save(&dir).unwrap();
        let original = fs::read(&good).unwrap();
        let later = u128::MAX - 10;
        let bad = dir.join(format!("records-{later:039}.json"));
        fs::write(bad.with_extension("part"), b"incomplete").unwrap();
        Data::load(&dir).unwrap();
        fs::write(&bad, b"bad").unwrap();
        assert!(Data::load(&dir).is_err());
        let recovery = Data::recover(&dir).unwrap();
        assert_eq!(recovery.skipped, 1);
        assert_eq!(Data::versions(&dir).unwrap().len(), 2);
        recovery.confirm(&dir).unwrap();
        Data::load(&dir).unwrap();
        assert!(recovery.confirm(&dir).is_err());
        assert_eq!(Data::versions(&dir).unwrap().len(), 3);
        assert_eq!(fs::read(&good).unwrap(), original);
        assert_eq!(fs::read(&bad).unwrap(), b"bad");
        fs::remove_dir_all(dir).unwrap();
    }
    #[test]
    fn recovery_blocks_changed_or_unreadable_history() {
        let dir =
            std::env::temp_dir().join(format!("akai-recovery-invalid-{}", std::process::id()));
        fs::create_dir(&dir).unwrap();
        let good = Data::empty().save(&dir).unwrap();
        let bad = Data::empty().save(&dir).unwrap();
        fs::write(&bad, b"{").unwrap();
        let recovery = Data::recover(&dir).unwrap();
        fs::write(&good, b"corrupt").unwrap();
        assert!(recovery.confirm(&dir).is_err());
        assert!(Data::recover(&dir).is_err());
        assert_eq!(Data::versions(&dir).unwrap().len(), 2);
        fs::remove_dir_all(dir).unwrap();
    }
    #[test]
    fn exercise_every_table() {
        let mut data = Data::empty();
        for (i, t) in TABLES.iter().enumerate() {
            let values: Vec<String> = t
                .fields
                .iter()
                .enumerate()
                .map(|(j, (k, _))| {
                    if crate::schema::LOANS == Some(i) && j == 3 {
                        return "2028-02-29".to_owned();
                    }
                    if let Some((lo, _)) = crate::schema::bounds(i, j) {
                        return if *k == Kind::Text {
                            "X".repeat(lo as usize)
                        } else {
                            lo.to_string()
                        };
                    }
                    match k {
                        Kind::Text => "Example",
                        Kind::Count => "0",
                        Kind::Done => "false",
                        Kind::Link(_) => "1",
                    }
                    .to_string()
                })
                .collect();
            data = data.edited(i, None, Some(values.clone())).unwrap();
            assert!(data.edited(i, None, Some(values.clone())).is_err());
            for (j, (k, required)) in t.fields.iter().enumerate() {
                if !required && *k != Kind::Done {
                    let mut optional = values.clone();
                    optional[j] = "  ".into();
                    data.edited(i, Some(1), Some(optional)).unwrap();
                }
                if let Some((lo, hi)) = crate::schema::bounds(i, j) {
                    for n in [lo.checked_sub(1), hi.checked_add(1)].into_iter().flatten() {
                        let mut outside = values.clone();
                        outside[j] = if *k == Kind::Text {
                            "X".repeat(n as usize)
                        } else {
                            n.to_string()
                        };
                        if !*required && outside[j].is_empty() {
                            continue;
                        }
                        assert!(data.edited(i, Some(1), Some(outside)).is_err());
                    }
                }
                let mut bad = values.clone();
                bad[j] = match k {
                    Kind::Count => "-1",
                    Kind::Done => "maybe",
                    Kind::Link(_) => "999",
                    Kind::Text if *required => "",
                    Kind::Text => "bad\ntext",
                }
                .to_string();
                assert!(data.edited(i, Some(1), Some(bad)).is_err());
                if let Kind::Link(parent) = k {
                    assert!(data.edited(*parent, Some(1), None).is_err());
                }
            }
        }
        if let Some(i) = crate::schema::LOANS {
            let mut second = data.0[i][0].values.clone();
            second[0] = "Other".into();
            assert!(data
                .edited(i, None, Some(second.clone()))
                .err()
                .unwrap()
                .contains("active loan"));
            let mut first = data.0[i][0].values.clone();
            first[4] = "true".into();
            data = data.edited(i, Some(1), Some(first)).unwrap();
            data = data.edited(i, None, Some(second)).unwrap();
        }
        let _restored = crate::transfer::round_trip(&data, Data::empty(), TABLES.len());
        let dir = std::env::temp_dir().join(format!(
            "tracker-test-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&dir).unwrap();
        let path = data.save(&dir).unwrap();
        let saved = Data::load(&dir).unwrap();
        assert_eq!(
            serde_json::to_vec(&saved).unwrap(),
            serde_json::to_vec(&data).unwrap()
        );
        fs::remove_file(path).unwrap();
        fs::remove_dir(dir).unwrap();
    }
}

impl crate::transfer::Tracker for Data {
    fn layout(&self, i: usize) -> (&str, Vec<(&str, Option<usize>)>) {
        let t = &TABLES[i];
        (
            t.title,
            t.labels
                .iter()
                .zip(t.fields)
                .map(|(name, (kind, _))| {
                    (
                        *name,
                        if let Kind::Link(k) = kind {
                            Some(*k)
                        } else {
                            None
                        },
                    )
                })
                .collect(),
        )
    }
    fn records(&self, i: usize) -> impl Iterator<Item = (u64, &[String])> {
        self.0[i].iter().map(|r| (r.id, r.values.as_slice()))
    }
    fn appended(&self, i: usize, rows: crate::transfer::Values) -> Result<Self, String> {
        let mut next = self.clone();
        let target = &mut next.0[i];
        let mut last = target.iter().map(|r| r.id).max().unwrap_or_default();
        for values in rows {
            target.push(Row {
                id: crate::transfer::next_id(&mut last)?,
                values,
            })
        }
        next.validate()?;
        if serde_json::to_vec(&next)
            .map_err(|_| "Cannot check snapshot size.")?
            .len()
            > 8_000_000
        {
            return Err("Import exceeds the 8 MB snapshot limit.".into());
        }
        Ok(next)
    }
}
