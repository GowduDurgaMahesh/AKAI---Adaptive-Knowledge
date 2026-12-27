use eframe::egui::Ui;
use std::ops::Range;

const SIZE: usize = 50;

#[derive(Default)]
pub struct Pages {
    key: Option<(usize, usize, String)>,
    hits: Vec<usize>,
    first: usize,
    pub totals: Vec<(u128, usize)>,
    pub reset_scroll: bool,
}

impl Pages {
    // Clear after any data or schema change, including edits to a linked table.
    pub fn clear(&mut self) {
        *self = Self::default();
    }

    pub fn select(
        &mut self,
        table: usize,
        len: usize,
        query: &str,
        matches: impl Fn(usize) -> bool,
    ) {
        let key = (table, len, query.to_owned());
        if self.key.as_ref() == Some(&key) {
            return;
        }
        if self.key.as_ref().map(|k| (k.0, k.1)) != Some((table, len)) {
            self.totals.clear();
        }
        self.first = 0;
        self.reset_scroll = true;
        self.hits = if query.is_empty() {
            Vec::new()
        } else {
            (0..len).filter(|&n| matches(n)).collect()
        };
        self.key = Some(key);
    }

    pub fn count(&self) -> usize {
        match &self.key {
            Some((_, len, q)) if q.is_empty() => *len,
            _ => self.hits.len(),
        }
    }

    pub fn index(&self, n: usize) -> usize {
        if self.hits.is_empty() {
            n
        } else {
            self.hits[n]
        }
    }

    pub fn controls(&mut self, ui: &mut Ui) -> Range<usize> {
        let count = self.count();
        if count > SIZE {
            let last = (count - 1) / SIZE * SIZE;
            let before = self.first;
            ui.horizontal_wrapped(|ui| {
                ui.add_enabled_ui(before > 0, |ui| {
                    if ui.button("First").clicked() {
                        self.first = 0;
                    }
                    if ui.button("Previous").clicked() {
                        self.first = before.saturating_sub(SIZE);
                    }
                });
                ui.add_enabled_ui(before < last, |ui| {
                    if ui.button("Next").clicked() {
                        self.first = (before + SIZE).min(last);
                    }
                    if ui.button("Last").clicked() {
                        self.first = last;
                    }
                });
                ui.label(format!(
                    "{}–{} of {count}",
                    self.first + 1,
                    (self.first + SIZE).min(count)
                ));
            });
            self.reset_scroll |= self.first != before;
        }
        self.first..(self.first + SIZE).min(count)
    }
}
