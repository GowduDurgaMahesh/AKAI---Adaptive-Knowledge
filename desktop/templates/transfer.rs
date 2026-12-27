//! Local, append-only table exchange shared by AKAI and generated trackers.
use eframe::egui::*;
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};
const BYTES: usize = 2_000_000;
const ROWS: usize = 10_000;
type Result<T> = std::result::Result<T, String>;
pub type Values = Vec<Vec<String>>;
pub trait Tracker: Sized {
    fn layout(&self, index: usize) -> (&str, Vec<(&str, Option<usize>)>);
    fn records(&self, index: usize) -> impl Iterator<Item = (u64, &[String])>;
    fn appended(&self, index: usize, rows: Values) -> Result<Self>;
}
#[derive(Serialize, Deserialize, Debug, PartialEq)]
#[serde(deny_unknown_fields)]
struct Packet {
    table: String,
    fields: Vec<String>,
    rows: Values,
}
fn key(value: &str) -> String {
    value.trim().to_lowercase()
}
pub fn next_id(last: &mut u64) -> Result<u64> {
    *last = last.checked_add(1).ok_or("Record ID limit reached.")?;
    Ok(*last)
}
fn packet(data: &impl Tracker, i: usize) -> Result<Packet> {
    let (table, fields) = data.layout(i);
    let mut maps = HashMap::new();
    for k in fields.iter().filter_map(|f| f.1) {
        maps.entry(k).or_insert_with(|| {
            data.records(k)
                .map(|(id, row)| (id, row[0].as_str()))
                .collect::<HashMap<_, _>>()
        });
    }
    let mut rows = vec![];
    let mut size = 0;
    for (_, record) in data.records(i) {
        if rows.len() >= ROWS {
            return Err("Limit 10,000 records per file.".into());
        }
        let mut row = vec![];
        for (v, (_, parent)) in record.iter().zip(&fields) {
            let text = match parent {
                Some(k) if !v.trim().is_empty() => *maps[k]
                    .get(&v.parse::<u64>().map_err(|_| "Invalid parent ID.")?)
                    .ok_or("Missing parent record.")?,
                _ => v.as_str(),
            };
            size += text.len();
            if size > BYTES {
                return Err("Transfer exceeds 2 MB.".into());
            }
            row.push(text.to_owned());
        }
        rows.push(row);
    }
    Ok(Packet {
        table: table.into(),
        fields: fields.iter().map(|f| f.0.to_string()).collect(),
        rows,
    })
}
fn prepare<T: Tracker>(data: &T, i: usize, packet: &Packet) -> Result<T> {
    let (table, fields) = data.layout(i);
    if table != packet.table
        || !fields
            .iter()
            .map(|f| f.0)
            .eq(packet.fields.iter().map(String::as_str))
    {
        return Err("Use the destination table and exact stored field names in order.".into());
    }
    if packet.rows.is_empty() || packet.rows.len() > ROWS {
        return Err("Import 1 to 10,000 records.".into());
    }
    let mut maps = HashMap::new();
    for k in fields.iter().filter_map(|f| f.1) {
        maps.entry(k).or_insert_with(|| {
            data.records(k)
                .map(|(id, row)| (key(&row[0]), id))
                .collect::<HashMap<_, _>>()
        });
    }
    let mut labels = data
        .records(i)
        .map(|(_, row)| key(&row[0]))
        .collect::<std::collections::HashSet<_>>();
    let mut rows = packet.rows.clone();
    for (n, row) in rows.iter_mut().enumerate() {
        if row.len() != fields.len() {
            return Err(format!("Record {} has the wrong field count.", n + 1));
        }
        if !labels.insert(key(&row[0])) {
            return Err(format!(
                "Duplicate label at record {}. No records added.",
                n + 1
            ));
        }
        for (v, (name, parent)) in row.iter_mut().zip(&fields) {
            if let Some(k) = parent {
                if !v.trim().is_empty() {
                    *v = maps[k]
                        .get(&key(v))
                        .ok_or_else(|| {
                            format!(
                                "Record {} • no matching parent for {name}. Import parents first.",
                                n + 1
                            )
                        })?
                        .to_string();
                }
            }
        }
    }
    data.appended(i, rows)
}
fn encode(packet: &Packet, csv: bool) -> Result<Vec<u8>> {
    let bytes = if csv {
        let mut out = String::new();
        for row in std::iter::once(&packet.fields).chain(&packet.rows) {
            for (j, v) in row.iter().enumerate() {
                if v.trim_start_matches(|c: char| c.is_whitespace() || c == '\u{feff}')
                    .starts_with(['=', '+', '-', '@', '＝', '＋', '－', '＠'])
                    || v.chars().any(char::is_control)
                {
                    return Err("Formula-like or control characters found. Export JSON to keep values unchanged.".into());
                }
                if j != 0 {
                    out.push(',')
                }
                out.push('"');
                out.push_str(&v.replace('"', "\"\""));
                out.push('"');
            }
            out.push_str("\r\n");
        }
        out.into_bytes()
    } else {
        serde_json::to_vec(packet).map_err(|_| "Cannot encode JSON.")?
    };
    if bytes.len() > BYTES {
        return Err("Encoded transfer exceeds 2 MB.".into());
    }
    Ok(bytes)
}
fn csv_rows(s: &str) -> Result<Values> {
    let mut rows = vec![];
    let mut row = vec![];
    let mut cell = String::new();
    let mut chars = s.chars().peekable();
    let (mut quoted, mut closed) = (false, false);
    while let Some(c) = chars.next() {
        if quoted {
            if c == '"' {
                if chars.peek() == Some(&'"') {
                    chars.next();
                    cell.push('"');
                } else {
                    quoted = false;
                    closed = true;
                }
            } else {
                cell.push(c)
            }
        } else if matches!(c, ',' | '\r' | '\n') {
            row.push(std::mem::take(&mut cell));
            closed = false;
            if row.len() > 16 {
                return Err("Too many CSV fields.".into());
            }
            if c != ',' {
                if c == '\r' && chars.peek() == Some(&'\n') {
                    chars.next();
                }
                rows.push(std::mem::take(&mut row));
                if rows.len() > ROWS + 1 {
                    return Err("Too many CSV records.".into());
                }
            }
        } else if closed {
            return Err("Unexpected text after CSV quote.".into());
        } else if c == '"' {
            if !cell.is_empty() {
                return Err("Unexpected CSV quote.".into());
            }
            quoted = true
        } else {
            cell.push(c)
        }
    }
    if quoted {
        return Err("Unclosed CSV quote.".into());
    }
    if !row.is_empty() || !cell.is_empty() || closed {
        row.push(cell);
        rows.push(row)
    }
    Ok(rows)
}
fn decode(bytes: &[u8], csv: bool, table: &str) -> Result<Packet> {
    if bytes.len() > BYTES {
        return Err("Transfer exceeds 2 MB.".into());
    }
    let s = std::str::from_utf8(bytes).map_err(|_| "Use UTF-8 text.")?;
    let s = s.strip_prefix('\u{feff}').unwrap_or(s);
    if !csv {
        return serde_json::from_str(s).map_err(|_| {
            "Expected AKAI table JSON with table, fields and rows of strings.".into()
        });
    }
    let mut rows = csv_rows(s)?.into_iter();
    Ok(Packet {
        table: table.into(),
        fields: rows.next().ok_or("Missing CSV header.")?,
        rows: rows.collect(),
    })
}
fn plain(meta: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if meta.file_attributes() & 0x400 != 0 {
            return false;
        }
    }
    !meta.is_symlink()
}
fn folder(root: &Path) -> Result<PathBuf> {
    let dir = root.join("Transfers");
    for path in [root, dir.as_path()] {
        if !path.exists() {
            fs::create_dir(path).map_err(|_| "Cannot create transfer folder.")?
        }
        let m = fs::symlink_metadata(path).map_err(|_| "Cannot read transfer folder.")?;
        if !plain(&m) || !m.is_dir() {
            return Err("Choose a regular local transfer folder.".into());
        }
    }
    Ok(dir)
}
fn save(dir: &Path, bytes: &[u8], csv: bool, stamp: u128) -> Result<PathBuf> {
    let ext = if csv { "csv" } else { "json" };
    let path = dir.join(format!("table-{stamp}.{ext}"));
    let mut file = fs::File::create_new(&path)
        .map_err(|_| "Cannot create a new file. Existing files were preserved.")?;
    if file.write_all(bytes).and_then(|_| file.sync_all()).is_err() {
        drop(file);
        let _ = fs::remove_file(&path);
        return Err("Write failed.".into());
    }
    Ok(path)
}
fn load(path: &Path, table: &str) -> Result<Packet> {
    let meta = fs::symlink_metadata(path).map_err(|_| "File missing. Refresh the list.")?;
    if !meta.is_file() || !plain(&meta) || meta.len() > BYTES as u64 {
        return Err("Select a regular file of at most 2 MB.".into());
    }
    let mut buf = Vec::new();
    fs::File::open(path)
        .and_then(|f| f.take(BYTES as u64 + 1).read_to_end(&mut buf))
        .map_err(|_| "Cannot read transfer file.")?;
    decode(
        &buf,
        path.extension()
            .is_some_and(|s| s.eq_ignore_ascii_case("csv")),
        table,
    )
}
#[derive(Default)]
pub struct Panel {
    files: Option<Vec<PathBuf>>,
    preview: Option<(PathBuf, Packet)>,
    pub error: String,
    message: String,
}
impl Panel {
    pub fn show<T: Tracker>(&mut self, ui: &mut Ui, root: &Path, data: &T, i: usize) -> Option<T> {
        let (table, fields) = data.layout(i);
        ui.heading(format!("Import / Export   ·   {table}"));
        let dir = match folder(root) {
            Ok(d) => d,
            Err(e) => {
                ui.label(e);
                return None;
            }
        };
        if let Some((file, packet)) = &self.preview {
            ui.label(file.file_name()?.to_string_lossy());
            ui.strong(format!(
                "Append {} records to {} existing records",
                packet.rows.len(),
                data.records(i).count()
            ));
            ui.label("First three records • existing records stay unchanged. Calculated columns update automatically.");
            ScrollArea::horizontal().show(ui, |ui| {
                Grid::new("transfer-preview").striped(true).show(ui, |ui| {
                    for h in &packet.fields {
                        ui.strong(h);
                    }
                    ui.end_row();
                    for row in packet.rows.iter().take(3) {
                        for v in row {
                            ui.add_sized([125., 22.], Label::new(v).truncate())
                                .on_hover_text(v);
                        }
                        ui.end_row();
                    }
                });
            });
            if ui.button("Confirm append").clicked() {
                match prepare(data, i, packet) {
                    Ok(next) => return Some(next),
                    Err(e) => self.error = e,
                }
            }
            if ui.button("Choose another file").clicked() {
                self.preview = None;
                self.error.clear();
            }
        } else {
            ui.label("All stored fields and rows, including filtered-out records. Links use parent labels. Plain files can contain private data.");
            ui.label(dir.display().to_string());
            ui.horizontal_wrapped(|ui| {
                for (label, csv) in [("Export CSV", true), ("Export JSON", false)] {
                    if ui.button(label).clicked() {
                        let stamp = SystemTime::now()
                            .duration_since(UNIX_EPOCH)
                            .unwrap_or_default()
                            .as_nanos();
                        self.message.clear();
                        self.error.clear();
                        match packet(data, i)
                            .and_then(|p| encode(&p, csv))
                            .and_then(|bytes| save(&dir, &bytes, csv, stamp))
                        {
                            Ok(path) => {
                                self.message = format!("Saved {}", path.display());
                                self.files = None;
                            }
                            Err(e) => self.error = e,
                        }
                    }
                }
                if ui.button("Refresh files").clicked() {
                    self.files = None;
                    self.error.clear();
                    self.message.clear();
                }
            });
            if !self.message.is_empty() {
                ui.label(&self.message);
            }
            ui.separator();
            ui.label("Choose a CSV or JSON file to validate and preview. Import parents before linked records.");
            ui.weak(format!(
                "Required headers  ·  {}",
                fields.iter().map(|f| f.0).collect::<Vec<_>>().join(", ")
            ));
            if self.files.is_none() {
                match fs::read_dir(&dir) {
                    Ok(list) => {
                        let mut files: Vec<_> = list
                            .flatten()
                            .map(|e| e.path())
                            .filter(|p| {
                                p.extension().is_some_and(|e| {
                                    e.eq_ignore_ascii_case("csv") || e.eq_ignore_ascii_case("json")
                                })
                            })
                            .collect();
                        files.sort();
                        files.reverse();
                        self.files = Some(files)
                    }
                    Err(_) => self.error = "Cannot list transfer files.".into(),
                }
            }
            if let Some(files) = &self.files {
                if files.is_empty() {
                    ui.label("No files yet. Export a table or copy a file into Transfers.");
                }
                ScrollArea::vertical()
                    .id_salt("transfer-files")
                    .max_height(125.)
                    .show(ui, |ui| {
                        for path in files {
                            if ui
                                .button(path.file_name().unwrap().to_string_lossy())
                                .clicked()
                            {
                                self.error.clear();
                                self.message.clear();
                                match load(path, table).and_then(|packet| {
                                    prepare(data, i, &packet)?;
                                    Ok(packet)
                                }) {
                                    Ok(packet) => self.preview = Some((path.clone(), packet)),
                                    Err(e) => self.error = e,
                                }
                            }
                        }
                    });
            }
        }
        if !self.error.is_empty() {
            ui.colored_label(Color32::LIGHT_RED, &self.error);
        }
        None
    }
}

#[cfg(test)]
pub use tests::round_trip;
#[cfg(test)]
mod tests {
    use super::*;
    fn example() -> Packet {
        Packet {
            table: "Books".into(),
            fields: vec!["Title".into(), "Author".into()],
            rows: vec![
                vec!["A, \"B\"".into(), "雪".into()],
                vec!["C".into(), "".into()],
            ],
        }
    }
    #[test]
    fn transfer_formats_preserve_quotes_empty_cells_and_unicode() {
        let p = example();
        for csv in [true, false] {
            let mut bytes = vec![0xef, 0xbb, 0xbf];
            bytes.extend(encode(&p, csv).unwrap());
            assert_eq!(decode(&bytes, csv, "Books").unwrap(), p);
        }
        assert_eq!(
            decode(
                "Title,Author\n\"A, \"\"B\"\"\",雪\nC,".as_bytes(),
                true,
                "Books"
            )
            .unwrap(),
            p
        );
    }
    #[test]
    fn transfer_rejects_malformed_oversized_and_ambiguous_files() {
        for s in ["A,B\n\"bad", "A,B\na\"b,c", "A,B\n\"bad\"text,c"] {
            assert!(decode(s.as_bytes(), true, "T").is_err());
        }
        assert!(decode(&[255], true, "T").is_err());
        assert!(decode(&vec![b'x'; BYTES + 1], true, "T").is_err());
        assert!(decode(
            br#"{"table":"T","fields":["A"],"rows":[["ok"]],"extra":true}"#,
            false,
            "T"
        )
        .is_err());
        let mut p = example();
        for text in ["  =1+1", "-5", "+abc", "@test", "＝1"] {
            p.rows[0][0] = text.into();
            assert!(encode(&p, true).is_err());
            assert_eq!(
                decode(&encode(&p, false).unwrap(), false, "Books").unwrap(),
                p
            );
        }
    }
    #[test]
    fn create_only_file_and_id_limits() {
        let root = std::env::temp_dir().join(format!("akai-transfer-test-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let dir = folder(&root).unwrap();
        let p = example();
        let path = save(&dir, &encode(&p, false).unwrap(), false, 1).unwrap();
        assert!(save(&dir, b"overwrite", false, 1).is_err());
        assert_eq!(load(&path, "Books").unwrap(), p);
        let mut last = u64::MAX;
        assert!(next_id(&mut last).is_err());
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn rejects_extra_header_and_missing_parent() {
        struct Fake;
        impl Tracker for Fake {
            fn layout(&self, _: usize) -> (&str, Vec<(&str, Option<usize>)>) {
                ("Books", vec![("Title", None), ("Shelf", Some(0))])
            }
            fn records(&self, _: usize) -> impl Iterator<Item = (u64, &[String])> {
                std::iter::empty()
            }
            fn appended(&self, _: usize, _: Values) -> Result<Self> {
                panic!("unexpected append")
            }
        }
        for input in [
            "Title,Shelf,Notes\na,b,c",
            "Title,Shelf\na,Unknown",
            "Shelf,Title\na,b",
            "Title,Shelf\na",
        ] {
            let packet = decode(input.as_bytes(), true, "Books").unwrap();
            assert!(prepare(&Fake, 1, &packet).is_err());
        }
    }
    pub fn round_trip<T: Tracker>(data: &T, mut dest: T, table_count: usize) -> T {
        for i in 0..table_count {
            let p = packet(data, i).unwrap();
            let bytes = encode(&p, false).unwrap();
            dest = prepare(&dest, i, &decode(&bytes, false, &p.table).unwrap()).unwrap();
            assert_eq!(packet(&dest, i).unwrap(), p);
        }
        dest
    }
}
