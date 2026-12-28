use serde::{Deserialize, Serialize};
use std::{collections::HashSet, fs, io::Write, path::Path};

#[derive(Clone, Copy, Serialize, Deserialize, PartialEq, Debug)]
pub enum Kind {
    Text,
    Count,
    Done,
    Link(usize),
}
use Kind::*;

#[derive(Clone, Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Field {
    pub name: String,
    pub kind: Kind,
    pub required: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bounds: Option<[u32; 2]>,
}
impl Field {
    pub fn new(name: &str, kind: Kind) -> Self {
        Self {
            name: name.into(),
            kind,
            required: true,
            bounds: None,
        }
    }
}
#[derive(Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Row {
    pub id: u64,
    pub values: Vec<String>,
}
#[derive(Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Table {
    pub name: String,
    pub fields: Vec<Field>,
    pub rows: Vec<Row>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub columns: Vec<crate::calc::Column>,
}
impl Table {
    pub fn blank() -> Self {
        Self {
            name: String::new(),
            fields: vec![Field::new("Name", Text)],
            columns: vec![],
            rows: vec![],
        }
    }
}
#[derive(Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Project {
    #[serde(default)]
    pub flow: crate::workflow::Flow,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub loans: Option<usize>,
    version: u8,
    pub name: String,
    pub tables: Vec<Table>,
}
type Check = Result<(), String>;
fn unique(set: &mut HashSet<String>, s: &str) -> Check {
    if s.trim().is_empty()
        || s.len() > 96
        || s.chars().any(char::is_control)
        || !set.insert(s.trim().to_lowercase())
    {
        return Err("Use distinct, nonempty names up to 96 bytes.".into());
    }
    Ok(())
}
impl Project {
    pub fn sample(index: usize) -> Self {
        let (name, a, b, key, number) = match index {
            0 => (
                "Study planner",
                "Subjects",
                "Assignments",
                "Subject",
                "Minutes",
            ),
            1 => ("BookNest", "Shelves", "Books", "Shelf", "Pages"),
            2 => ("Stockroom", "Categories", "Items", "Category", "Quantity"),
            _ => {
                return Self {
                    loans: None,
                    version: 1,
                    flow: Default::default(),
                    name: "My project".into(),
                    tables: vec![],
                }
            }
        };
        let mut first = Table::blank();
        first.name = a.into();
        let mut second = Table::blank();
        second.name = b.into();
        second.fields.extend([
            Field::new(key, Link(0)),
            Field::new(number, Count),
            Field::new(["Submitted", "Read", "Checked"][index], Done),
        ]);
        let mut p = Self {
            loans: None,
            version: 1,
            flow: Default::default(),
            name: name.into(),
            tables: vec![first, second],
        };
        if index == 0 {
            for s in ["Machine learning", "Computer networks"] {
                p.put(0, None, vec![s.into()]).unwrap()
            }
            for r in [
                ["Train a classifier", "1", "45", "false"],
                ["Compare routing protocols", "2", "30", "true"],
                ["Review loss functions", "1", "20", "false"],
            ] {
                p.put(1, None, r.map(String::from).to_vec()).unwrap()
            }
        }
        p
    }
    pub fn enable_lending(&mut self) -> Check {
        if self.loans.is_some() {
            return Err("Lending is already enabled.".into());
        }
        let start = self.tables.len();
        let extra = if self.tables.is_empty() {
            "Shelves | Name:text\nBooks | Name:text | Shelf:link(Shelves)\n"
        } else {
            ""
        };
        let schema=format!("{extra}Students | Student ID:text | Name:text\nLoans | Loan ID:text | Book:link(Books) | Student:link(Students) | Due YYYY-MM-DD:text | Returned:done");
        let mut candidate = self.clone();
        crate::schema::apply(&mut candidate, &schema)?;
        candidate.loans = Some(candidate.tables.len() - 1);
        candidate.save_bytes()?;
        self.tables.extend(candidate.tables.drain(start..));
        self.loans = candidate.loans;
        self.flow.invalidate();
        Ok(())
    }
    pub fn validate(&self) -> Check {
        self.flow.validate()?;
        if self.version != 1 || self.tables.len() > 32 {
            return Err("Expected an AKAI tracker with up to 32 tables.".into());
        }
        unique(&mut HashSet::new(), &self.name)?;
        if let Some(i) = self.loans {
            let t = self.tables.get(i).ok_or("Missing lending table.")?;
            let invalid = "Keep the lending fields, links and required date format intact.";
            let [id, book, student, due, returned] = t.fields.as_slice() else {
                return Err(invalid.into());
            };
            let (Link(b), Link(s)) = (book.kind, student.kind) else {
                return Err(invalid.into());
            };
            if b >= i
                || s >= i
                || b == s
                || self.tables[b].name != "Books"
                || self.tables[s].name != "Students"
                || t.name != "Loans"
                || id.kind != Text
                || due.kind != Text
                || returned.kind != Done
                || t.fields.iter().any(|f| !f.required || f.bounds.is_some())
                || t.fields.iter().map(|f| f.name.as_str()).ne([
                    "Loan ID",
                    "Book",
                    "Student",
                    "Due YYYY-MM-DD",
                    "Returned",
                ])
            {
                return Err(invalid.into());
            }
            crate::lending::validate(t.rows.iter().map(|r| r.values.as_slice()))?;
        }
        let mut names = HashSet::new();
        let mut keys: Vec<HashSet<String>> = vec![];
        for (i, t) in self.tables.iter().enumerate() {
            unique(&mut names, &t.name)?;
            if t.fields.is_empty()
                || t.fields.len() > 16
                || t.fields[0].kind != Text
                || !t.fields[0].required
            {
                return Err("Start with a required text label. Limit 16 fields.".into());
            }
            let mut labels = HashSet::new();
            for f in &t.fields {
                unique(&mut labels, &f.name)?;
                if f.bounds.is_some_and(|b| !crate::rules::valid(f.kind, b)) {
                    return Err("Invalid field limits.".into());
                }
                if matches!(f.kind,Link(j) if j>=i) {
                    return Err("Links must point to an earlier table.".into());
                }
            }
            if t.columns.len() > 8 {
                return Err("Limit eight calculated columns per table.".into());
            }
            for col in &t.columns {
                unique(&mut labels, &col.name)?;
                col.validate(t)?;
            }
            let mut ids = HashSet::new();
            let mut titles = HashSet::new();
            for r in &t.rows {
                if r.id == 0 || !ids.insert(r.id.to_string()) || r.values.len() != t.fields.len() {
                    return Err("Invalid record structure.".into());
                }
                for (f, v) in t.fields.iter().zip(&r.values) {
                    if v.trim().is_empty() && !f.required && f.kind != Done {
                        continue;
                    }
                    let ok = match f.kind {
                        Text => {
                            !v.trim().is_empty()
                                && v.len() <= 2048
                                && !v.chars().any(char::is_control)
                        }
                        Count => v.parse::<u32>().is_ok(),
                        Done => matches!(v.as_str(), "true" | "false"),
                        Link(j) => keys[j].contains(v),
                    };
                    if !crate::rules::accepts(f, v) {
                        return Err(format!(
                            "{} / {} needs {}",
                            t.name,
                            f.name,
                            crate::rules::describe(f)
                        ));
                    }
                    if !ok {
                        return Err(format!(
                            "Check {} in {}. Enter a valid value.",
                            f.name, t.name
                        ));
                    }
                }
                if !titles.insert(r.values[0].trim().to_lowercase()) {
                    return Err(format!("{} must be unique.", t.fields[0].name));
                }
            }
            keys.push(ids)
        }
        Ok(())
    }
    pub fn add(&mut self, t: Table) -> Check {
        self.tables.push(t);
        let result = self.validate();
        if result.is_err() {
            self.tables.pop();
        } else {
            self.flow.invalidate()
        }
        result
    }
    pub fn put(&mut self, i: usize, id: Option<u64>, values: Vec<String>) -> Check {
        let rows = &mut self.tables[i].rows;
        let old = if let Some(id) = id {
            let pos = rows.iter().position(|r| r.id == id).ok_or("Missing row")?;
            Some((pos, std::mem::replace(&mut rows[pos].values, values)))
        } else {
            let id = rows
                .iter()
                .map(|r| r.id)
                .max()
                .unwrap_or(0)
                .checked_add(1)
                .ok_or("ID limit reached")?;
            rows.push(Row { id, values });
            None
        };
        let result = self.validate();
        if result.is_err() {
            let rows = &mut self.tables[i].rows;
            if let Some((pos, values)) = old {
                rows[pos].values = values;
            } else {
                rows.pop();
            }
        } else {
            self.flow.invalidate()
        }
        result
    }
    pub fn remove(&mut self, i: usize, id: u64) -> Check {
        let rows = &mut self.tables[i].rows;
        let pos = rows
            .iter()
            .position(|r| r.id == id)
            .ok_or("Missing record")?;
        let row = rows.remove(pos);
        if self.validate().is_err() {
            self.tables[i].rows.insert(pos, row);
            return Err("Another record links here. Change that link first.".into());
        }
        self.flow.invalidate();
        Ok(())
    }
    pub fn display<'a>(&'a self, k: Kind, v: &'a str) -> &'a str {
        match k {
            Link(i) => self.tables[i]
                .rows
                .iter()
                .find(|r| Some(r.id) == v.parse().ok())
                .map_or("Select…", |r| &r.values[0]),
            Done => {
                if v == "true" {
                    "Yes"
                } else {
                    "No"
                }
            }
            _ => v,
        }
    }
    pub fn save_bytes(&self) -> Result<Vec<u8>, String> {
        self.validate()?;
        let bytes = serde_json::to_vec_pretty(self).map_err(|e| e.to_string())?;
        if bytes.len() > 8_000_000 {
            return Err("Project exceeds the 8 MB file limit.".into());
        }
        Ok(bytes)
    }
    pub fn save(&self, path: &Path) -> Check {
        let bytes = crate::protection::seal(self.save_bytes()?)?;
        let mut f = fs::File::create_new(path).map_err(|e| e.to_string())?;
        f.write_all(&bytes)
            .and_then(|_| f.sync_all())
            .map_err(|e| e.to_string())?;
        drop(f);
        Self::verify_write(path, &bytes)
    }
    fn verify_write(path: &Path, expected: &[u8]) -> Check {
        let actual = crate::local_io::read(path, expected.len())
            .map_err(|_| "Could not verify the project file. Check storage and retry.")?;
        if actual != expected {
            return Err("Saved bytes changed. Check storage and retry.".into());
        }
        Ok(())
    }
    pub fn open(path: &Path) -> Result<Self, String> {
        let bytes =
            crate::protection::open(crate::local_io::read(path, crate::protection::FILE_LIMIT)?)?;
        let p: Self = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
        p.validate()?;
        Ok(p)
    }
}

impl crate::transfer::Tracker for Project {
    fn layout(&self, i: usize) -> (&str, Vec<(&str, Option<usize>)>) {
        let t = &self.tables[i];
        (
            &t.name,
            t.fields
                .iter()
                .map(|f| {
                    (
                        f.name.as_str(),
                        if let Link(k) = f.kind { Some(k) } else { None },
                    )
                })
                .collect(),
        )
    }
    fn records(&self, i: usize) -> impl Iterator<Item = (u64, &[String])> {
        self.tables[i]
            .rows
            .iter()
            .map(|r| (r.id, r.values.as_slice()))
    }
    fn appended(&self, i: usize, rows: crate::transfer::Values) -> Result<Self, String> {
        if self.flow.completed() {
            return Err("Start a new review before importing into a completed handover.".into());
        }
        let mut next = self.clone();
        let target = &mut next.tables[i].rows;
        let mut last = target.iter().map(|r| r.id).max().unwrap_or_default();
        for values in rows {
            target.push(Row {
                id: crate::transfer::next_id(&mut last)?,
                values,
            })
        }
        next.flow.invalidate();
        next.validate()?;
        if serde_json::to_vec_pretty(&next)
            .map_err(|_| "Cannot check project size.")?
            .len()
            > 8_000_000
        {
            return Err("Import exceeds the 8 MB project limit.".into());
        }
        Ok(next)
    }
}

#[cfg(test)]
#[test]
fn staged_copy_rejects_changed_truncated_or_missing_bytes() {
    let dir = std::env::temp_dir().join(format!("akai-verify-{}", std::process::id()));
    fs::create_dir(&dir).unwrap();
    let file = dir.join("writing.part");
    let expected = b"sample";
    assert!(Project::verify_write(&file, expected).is_err());
    for altered in ["Sample", "sam", "samples"] {
        fs::write(&file, altered).unwrap();
        assert!(Project::verify_write(&file, expected).is_err());
    }
    fs::write(&file, expected).unwrap();
    Project::verify_write(&file, expected).unwrap();
    fs::remove_dir_all(dir).unwrap();
}
