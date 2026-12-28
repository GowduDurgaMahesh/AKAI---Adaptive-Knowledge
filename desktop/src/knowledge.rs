//! Session-only task context. Optional reference lookup uses fixed public chapters.
use crate::project::{Kind, Table};
use eframe::egui::*;

#[derive(Default, Clone, Debug, PartialEq)]
struct Note {
    source: String,
    raw: String,
    decision: String,
    include: bool,
}
#[derive(Default, Clone, Debug, PartialEq)]
pub struct Knowledge {
    lookup: crate::research::Lookup,
    notes: Vec<Note>,
    draft: Note,
    open: bool,
    error: Option<&'static str>,
}

fn guides(brief: &str, tables: &[Table]) -> Vec<(&'static str, &'static str)> {
    let words = brief.to_lowercase();
    let mut result = vec![(
        "AKAI • Labels",
        "Use a unique first field in each table. Check for duplicates that differ only by case.",
    )];
    let fields = || tables.iter().flat_map(|t| &t.fields);
    if fields().any(|f| matches!(f.kind, Kind::Link(_)))
        || ["link", "relationship", "parent"]
            .iter()
            .any(|w| words.contains(w))
    {
        result.push(("AKAI • Linked records","Create parent records first. Test renaming a parent and deleting it while a child still links to it."));
    }
    if fields().any(|f| f.kind == Kind::Count)
        || ["stock", "quantity", "inventory"]
            .iter()
            .any(|w| words.contains(w))
    {
        result.push(("AKAI • Quantities","Whole numbers range from 0 to 4,294,967,295. Check zero and reject negatives and fractions."));
    }
    if ["phone", "email", "address", "password", "secret", "token"]
        .iter()
        .any(|w| words.contains(w) || fields().any(|f| f.name.to_lowercase().contains(w)))
    {
        result.push(("AKAI • Privacy","Minimize personal data. Transfer files are plain text. Never put credentials in a handover or source label."));
    }
    result
}
// Rank pasted lines by distinct brief terms. No embeddings or external calls.
pub(crate) fn terms(s: &str) -> std::collections::BTreeSet<String> {
    s.split(|c: char| !c.is_alphanumeric())
        .map(str::to_lowercase)
        .filter(|w| {
            w.chars().count() >= 3
                && !matches!(
                    w.as_str(),
                    "and"
                        | "the"
                        | "for"
                        | "with"
                        | "from"
                        | "this"
                        | "that"
                        | "are"
                        | "can"
                        | "our"
                )
        })
        .collect()
}
impl Knowledge {
    fn best_line(&self, brief: &str) -> Option<(&str, &str)> {
        let query = terms(brief);
        if query.is_empty() {
            return None;
        }
        let mut best = None;
        let mut max = 0;
        for note in &self.notes {
            for line in note.raw.lines() {
                let score = terms(line).intersection(&query).count();
                if score > max {
                    best = Some((note.source.as_str(), line.trim()));
                    max = score;
                }
            }
        }
        best
    }

    pub fn pending(&self) -> bool {
        self.draft != Note::default() || !self.notes.is_empty()
    }
    #[cfg(test)]
    pub fn example(&mut self) {
        self.draft = Note {
            source: "Guide A".into(),
            raw: "private example".into(),
            decision: "Use stable IDs".into(),
            include: true,
        };
        self.add().unwrap();
        self.draft = Note {
            source: "Hidden source".into(),
            raw: "Hidden detail".into(),
            decision: "Hidden decision".into(),
            include: false,
        };
        self.add().unwrap();
        self.draft.raw = "Unfinished note".into();
    }
    fn add(&mut self) -> Result<(), &'static str> {
        let n = &mut self.draft;
        if self.notes.len() >= 24 {
            return Err("Limit reached. Remove a note first.");
        }
        n.source = n.source.trim().into();
        n.raw = n.raw.trim().into();
        n.decision = n.decision.trim().into();
        if n.source.is_empty() || n.raw.is_empty() {
            return Err("Enter a source and a note.");
        }
        if n.source.chars().count() > 160
            || n.raw.chars().count() > 2000
            || n.decision.chars().count() > 320
            || n.source
                .chars()
                .chain(n.decision.chars())
                .any(char::is_control)
        {
            return Err("Use a short, single-line source and decision.");
        }
        if self
            .notes
            .iter()
            .any(|old| old.source == n.source && old.raw == n.raw)
        {
            return Err("This source and note are already listed.");
        }
        self.notes.push(std::mem::take(n));
        Ok(())
    }
    pub fn selected(&self) -> String {
        self.notes
            .iter()
            .filter(|n| n.include && !n.decision.is_empty())
            .map(|n| format!("• {}  (source: {})", n.decision, n.source))
            .collect::<Vec<_>>()
            .join("\n")
    }
    pub fn preview(&self, ui: &mut Ui) {
        let text = self.selected();
        if !text.is_empty() {
            ui.colored_label(
                ui.visuals().hyperlink_color,
                "Decisions and sources for delivery",
            );
            ui.label(text);
        }
    }
    // Only committed changes invalidate a review. Typing in the draft has no effect on delivery.
    pub fn panel(&mut self, ui: &mut Ui, brief: &str, tables: &[Table]) -> bool {
        let mut changed = false;
        ui.horizontal_wrapped(|ui| {
            if ui.selectable_label(self.open, "Task knowledge").clicked() {
                self.open = !self.open
            }
            ui.weak(format!("{} notes  •  Session only", self.notes.len()));
        });
        if !self.open {
            return false;
        }
        let editor = |ui: &mut Ui| {
            if let Some((source, line)) = self.best_line(brief) {
                ui.colored_label(
                    ui.visuals().hyperlink_color,
                    format!("Brief keyword match  •  {source}"),
                );
                ui.label(line);
            }
            ui.collapsing("Relevant passages from the bundled guide", |ui| {
                let found = crate::assistant::context(brief);
                ui.label(if found.is_empty() {
                    "No matching guide section."
                } else {
                    &found
                });
            });
            if let Some((source, raw)) = self.lookup.panel(ui, brief) {
                let previous = std::mem::replace(
                    &mut self.draft,
                    Note {
                        source,
                        raw,
                        ..Default::default()
                    },
                );
                match self.add() {
                    Ok(()) => {
                        changed = true;
                        self.error = None;
                    }
                    Err(e) => self.error = Some(e),
                }
                self.draft = previous;
            }
            ui.collapsing("Local guidance from your brief and tables", |ui| {
                for (source, tip) in guides(brief, tables) {
                    ui.strong(source);
                    ui.label(tip);
                }
            });
            ui.separator();
            ui.label("Notes are shared across these six workspaces. Saving a project skips notes. Only checked decisions and source labels enter the final document.");
            ui.label("Pasted links are labels only. Public lookup uses fixed Rust chapters.");
            ui.add(
                TextEdit::singleline(&mut self.draft.source)
                    .hint_text("Source name or reference")
                    .char_limit(160)
                    .desired_width(f32::INFINITY),
            );
            ui.add(
                TextEdit::multiline(&mut self.draft.raw)
                    .hint_text("Temporary research note")
                    .char_limit(2000)
                    .desired_rows(2)
                    .desired_width(f32::INFINITY),
            );
            ui.add(
                TextEdit::singleline(&mut self.draft.decision)
                    .hint_text("Optional decision for delivery")
                    .char_limit(320)
                    .desired_width(f32::INFINITY),
            );
            ui.horizontal_wrapped(|ui| {
                if ui.button("Add note").clicked() {
                    self.error = self.add().err();
                    changed = self.error.is_none();
                    if changed {
                        crate::clear_edit_history(ui.ctx())
                    }
                }
                if ui.button("Discard draft").clicked() {
                    self.draft = Note::default();
                    self.error = None;
                    crate::clear_edit_history(ui.ctx())
                }
            });
            if let Some(err) = self.error {
                ui.colored_label(ui.visuals().error_fg_color, err);
            }
            let mut remove = None;
            for (i, n) in self.notes.iter_mut().enumerate() {
                ui.push_id(i, |ui| {
                    ui.separator();
                    ui.strong(&n.source);
                    ui.label(&n.raw);
                    if !n.decision.is_empty() {
                        ui.label(&n.decision);
                        changed |= ui
                            .checkbox(&mut n.include, "Include decision and source in handover")
                            .changed()
                    }
                    if ui.button("Remove note").clicked() {
                        remove = Some(i)
                    }
                });
            }
            if let Some(i) = remove {
                self.notes.remove(i);
                changed = true;
                self.error = None;
            }
            ui.weak("Changes to notes or selections require a fresh design review.");
            if ui.button("Back to workspace").clicked() {
                self.open = false
            }
        };
        ui.group(editor);
        changed
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn local_guides_follow_task() {
        let tips = guides("Link inventory to email", &[]);
        assert_eq!(tips.len(), 4);
        assert_eq!(guides("Book list", &[]).len(), 1);
        assert_eq!(guides("", &crate::Project::sample(0).tables).len(), 3);
    }
    #[test]
    fn source_lines_match_distinct_terms() {
        let mut k = Knowledge::default();
        k.draft.source = "Library manual".into();
        k.draft.raw = "Books books books\nShelf labels for books".into();
        k.add().unwrap();
        assert_eq!(
            k.best_line("Books and shelf"),
            Some(("Library manual", "Shelf labels for books"))
        );
        assert!(k.best_line("Inventory quantities").is_none());
    }
    #[test]
    fn validates_and_deduplicates_notes() {
        let mut k = Knowledge::default();
        assert!(k.add().is_err());
        k.example();
        k.draft = k.notes[0].clone();
        assert!(k.add().is_err());
        k.draft.source = "Bad\nlabel".into();
        assert!(k.add().is_err());
        assert_eq!(k.notes.len(), 2);
        assert_eq!(k.selected(), "• Use stable IDs  (source: Guide A)");
    }
}
