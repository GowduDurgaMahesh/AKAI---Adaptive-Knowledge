#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]
mod lending;
mod local_io;
mod paging;
mod protection;
mod schema;
mod store;
mod theme;
mod transfer;
use eframe::egui::*;
use schema::{Kind, TABLES};
use std::path::PathBuf;
use store::Data;

struct Draft {
    id: Option<u64>,
    values: Vec<String>,
    deleting: bool,
}
struct App {
    data: Data,
    dir: PathBuf,
    active: usize,
    pages: paging::Pages,
    search: String,
    draft: Option<Draft>,
    status: String,
    blocked: bool,
    recovery: Option<store::Recovery>,
    transfer: Option<(usize, transfer::Panel)>,
}
impl App {
    fn new(dir: PathBuf) -> Self {
        let (data, status, blocked) = match Data::load(&dir) {
            Ok(data) => (
                data,
                "Local only  /  Apply saves a new snapshot".into(),
                false,
            ),
            Err(e) => (
                Data::empty(),
                format!("Cannot open latest snapshot. Editing disabled. {e}"),
                true,
            ),
        };
        Self {
            data,
            dir,
            active: 0,
            pages: Default::default(),
            search: String::new(),
            draft: None,
            status,
            blocked,
            recovery: None,
            transfer: None,
        }
    }
    fn ui(&mut self, ctx: &Context) {
        if self.draft.is_some() && ctx.input(|i| i.viewport().close_requested()) {
            ctx.send_viewport_cmd(ViewportCommand::CancelClose);
            self.status = "Apply or cancel this edit before closing.".into();
        }
        ctx.set_visuals(theme::scheduled(ctx));
        TopBottomPanel::bottom("status").show(ctx, |ui| {
            ui.label(&self.status);
            ui.weak(self.dir.display().to_string());
        });
        SidePanel::left("nav")
            .show_separator_line(false)
            .exact_width(190.)
            .frame(
                Frame::NONE
                    .fill(ctx.style().visuals.panel_fill)
                    .inner_margin(Margin {
                        right: 32,
                        ..Margin::same(10)
                    }),
            )
            .show(ctx, |ui| {
                theme::liquid(ui, Id::new(self.active));
                if !ui.visuals().dark_mode {
                    ui.visuals_mut().selection.bg_fill = Color32::WHITE;
                }
                ui.add_space(14.);
                ui.heading(schema::TITLE);
                ui.separator();
                ScrollArea::vertical().show(ui, |ui| {
                    for (i, t) in TABLES.iter().enumerate() {
                        if ui
                            .selectable_label(
                                i == self.active,
                                format!("{}    {}", t.title, self.data.0[i].len()),
                            )
                            .clicked()
                        {
                            self.active = i;
                            self.search.clear()
                        }
                    }
                });
            });
        let i = self.active;
        let t = &TABLES[i];
        CentralPanel::default().show(ctx, |ui| {
            ui.add_space(12.);
            ui.heading(RichText::new(t.title).color(ui.visuals().text_color()));
            if self.blocked {
                ui.heading("Recovery");
                ui.label("Editing is paused. Earlier snapshots stay on this computer.");
                if ui.button("Reload latest").clicked() {
                    self.recovery = None;
                    match Data::load(&self.dir) {
                        Ok(data) => {
                            self.pages.clear();
                            self.data = data;
                            self.blocked = false;
                            self.status = "Reloaded local records.".into();
                        }
                        Err(e) => self.status = e,
                    }
                    return;
                }
                if ui.button("Preview earlier snapshot").clicked() {
                    self.recovery = None;
                    match Data::recover(&self.dir) {
                        Ok(preview) => {
                            self.recovery = Some(preview);
                            self.status = "Review this copy before restoring.".into();
                        }
                        Err(e) => self.status = e,
                    }
                }
                if let Some(copy) = &self.recovery {
                    ui.label(format!(
                        "Skipped {} unreadable snapshots. Source records-{:039}.json",
                        copy.skipped, copy.stamp
                    ));
                    ui.label("Confirmation saves a new copy. Original files remain unchanged.");
                    ui.horizontal_wrapped(|ui| {
                        if ui.button("Restore as new snapshot").clicked() {
                            let selected = self.recovery.take().unwrap();
                            match selected.confirm(&self.dir) {
                                Ok(()) => {
                                    self.pages.clear();
                                    self.data = selected.data;
                                    self.blocked = false;
                                    self.status = "New recovery snapshot saved.".into();
                                }
                                Err(e) => self.status = e,
                            }
                        }
                        if ui.button("Cancel preview").clicked() {
                            self.recovery = None;
                            self.status = "Editing paused.".into();
                        }
                    });
                    if let Some(preview) = &self.recovery {
                        ScrollArea::vertical().show(ui, |ui| {
                            for (table, rows) in TABLES.iter().zip(&preview.data.0) {
                                ui.strong(format!("{} · {} records", table.title, rows.len()));
                                for r in rows.iter().take(3) {
                                    ui.add(Label::new(&r.values[0]).truncate());
                                }
                            }
                        });
                    }
                }
                return;
            }
            ui.horizontal_wrapped(|ui| {
                ui.add(TextEdit::singleline(&mut self.search).hint_text("Search records"));
                if ui.button("Import / Export").clicked() {
                    self.transfer = Some((i, transfer::Panel::default()))
                }
                if theme::action(ui, "+ Add record", vec2(110., 34.)).clicked() {
                    self.draft = Some(Draft {
                        id: None,
                        values: t
                            .fields
                            .iter()
                            .map(|(k, _)| {
                                if *k == Kind::Done {
                                    "false".into()
                                } else {
                                    String::new()
                                }
                            })
                            .collect(),
                        deleting: false,
                    });
                }
            });
            let q = self.search.trim().to_lowercase();
            let rows = &self.data.0[i];
            self.pages.select(i, rows.len(), &q, |n| {
                let r = &rows[n];
                schema::CALCS[i].iter().any(|(_, calc)| {
                    calc.value(&r.values)
                        .is_some_and(|n| n.to_string().contains(&q))
                }) || r
                    .values
                    .iter()
                    .zip(t.fields)
                    .any(|(v, (k, _))| self.data.label(*k, v).to_lowercase().contains(&q))
            });
            if self.pages.totals.len() != schema::CALCS[i].len() {
                self.pages.totals = schema::CALCS[i]
                    .iter()
                    .map(|(_, calc)| calc.total(rows.iter().map(|r| r.values.as_slice())))
                    .collect();
            }
            let page = self.pages.controls(ui);
            ui.separator();
            let mut scroll = ScrollArea::both().id_salt(("table", i));
            if std::mem::take(&mut self.pages.reset_scroll) {
                scroll = scroll.vertical_scroll_offset(0.);
            }
            scroll.show(ui, |ui| {
                Grid::new(("data", i))
                    .striped(true)
                    .max_col_width(220.)
                    .show(ui, |ui| {
                        ui.label("");
                        for name in t.labels {
                            ui.strong(*name);
                        }
                        for ((name, _), (total, missing)) in
                            schema::CALCS[i].iter().zip(&self.pages.totals)
                        {
                            ui.strong(format!("{name}\nAll rows · {total} · {missing} missing"));
                        }
                        if schema::LOANS == Some(i) {
                            ui.strong("Loan status (UTC)");
                        }
                        ui.end_row();
                        for n in page {
                            let r = &rows[self.pages.index(n)];
                            let cells = r
                                .values
                                .iter()
                                .zip(t.fields)
                                .map(|(v, (k, _))| self.data.label(*k, v));
                            if ui.button("Edit").clicked() {
                                self.draft = Some(Draft {
                                    id: Some(r.id),
                                    values: r.values.clone(),
                                    deleting: false,
                                })
                            }
                            for s in cells {
                                ui.label(s);
                            }
                            for (_, calc) in schema::CALCS[i] {
                                ui.label(
                                    calc.value(&r.values).map_or("—".into(), |n| n.to_string()),
                                );
                            }
                            if schema::LOANS == Some(i) {
                                ui.label(lending::status(&r.values));
                            }
                            ui.end_row()
                        }
                    });
                if self.pages.count() == 0 && !rows.is_empty() {
                    ui.label("No matching records.");
                } else if rows.is_empty() {
                    ui.label("No records yet. Add a record to begin.");
                }
            });
        });
        if let Some((index, mut panel)) = self.transfer.take() {
            let mut close = false;
            Modal::new(Id::new("transfer")).show(ctx, |ui| {
                ui.set_width(550.);
                ScrollArea::vertical()
                    .max_height(ctx.screen_rect().height() - 110.)
                    .show(ui, |ui| {
                        ui.weak("Confirming an import saves a new local snapshot.");
                        if let Some(root) = self.dir.parent().and_then(|d| d.parent()) {
                            if let Some(next) = panel.show(ui, root, &self.data, index) {
                                match next.save(&self.dir) {
                                    Ok(_) => {
                                        self.pages.clear();
                                        self.data = next;
                                        self.search.clear();
                                        self.status = "Imported records and saved snapshot.".into();
                                        close = true;
                                    }
                                    Err(e) => panel.error = e,
                                }
                            }
                        }
                    });
                if ui.button("Cancel").clicked() {
                    close = true
                }
            });
            if !close {
                self.transfer = Some((index, panel))
            }
        }
        if let Some(mut d) = self.draft.take() {
            let mut close = false;
            Modal::new(Id::new("editor")).show(ctx, |ui| {
                ui.set_width(420.);
                ui.heading(t.title);
                ScrollArea::vertical()
                    .max_height(ctx.screen_rect().height() - 240.)
                    .show(ui, |ui| {
                        for (j, (v, (kind, required))) in
                            d.values.iter_mut().zip(t.fields).enumerate()
                        {
                            ui.label(format!(
                                "{}{}",
                                t.labels[j],
                                if *required { " *" } else { "" }
                            ));
                            if let Some((lo, hi)) = crate::schema::bounds(i, j) {
                                ui.weak(format!(
                                    "{lo}–{hi} {}",
                                    if *kind == Kind::Text {
                                        "characters"
                                    } else {
                                        "inclusive"
                                    }
                                ));
                            }
                            match kind {
                                Kind::Done => {
                                    let mut b = v == "true";
                                    if ui.checkbox(&mut b, "Yes").changed() {
                                        *v = b.to_string()
                                    }
                                }
                                Kind::Link(k) => {
                                    ComboBox::from_id_salt(j)
                                        .selected_text(self.data.label(*kind, v))
                                        .show_ui(ui, |ui| {
                                            ui.selectable_value(v, String::new(), "Select…");
                                            for parent in &self.data.0[*k] {
                                                ui.selectable_value(
                                                    v,
                                                    parent.id.to_string(),
                                                    &parent.values[0],
                                                );
                                            }
                                        });
                                    if self.data.0[*k].is_empty() {
                                        ui.label(format!(
                                            "Add a record in {} first.",
                                            TABLES[*k].title
                                        ));
                                    }
                                }
                                _ => {
                                    ui.add(TextEdit::singleline(v).hint_text(
                                        if *kind == Kind::Count {
                                            "Whole number"
                                        } else {
                                            "Text"
                                        },
                                    ));
                                }
                            }
                        }
                    });
                ui.label(&self.status);
                ui.horizontal(|ui| {
                    if ui
                        .button(if d.deleting {
                            "Confirm deletion"
                        } else {
                            "Apply"
                        })
                        .clicked()
                    {
                        let values = (!d.deleting).then(|| d.values.clone());
                        match self
                            .data
                            .edited(i, d.id, values)
                            .and_then(|next| next.save(&self.dir).map(|_| next))
                        {
                            Ok(next) => {
                                self.pages.clear();
                                self.data = next;
                                self.search.clear();
                                self.status = "Snapshot saved.".into();
                                close = true
                            }
                            Err(e) => self.status = e,
                        }
                    }
                    if d.id.is_some() && !d.deleting && ui.button("Delete…").clicked() {
                        d.deleting = true
                    }
                    if ui.button("Cancel").clicked() {
                        close = true
                    }
                });
            });
            if !close {
                self.draft = Some(d)
            }
        }
    }
}
impl eframe::App for App {
    fn update(&mut self, ctx: &Context, _: &mut eframe::Frame) {
        self.ui(ctx)
    }
}
fn main() -> eframe::Result<()> {
    let Some(home) = std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME")) else {
        return Err(eframe::Error::AppCreation("Missing home folder".into()));
    };
    let dir = PathBuf::from(home)
        .join("AKAI")
        .join("Records")
        .join(schema::STORE);
    let options = eframe::NativeOptions {
        viewport: ViewportBuilder::default()
            .with_inner_size([1000., 680.])
            .with_min_inner_size([760., 520.]),
        ..Default::default()
    };
    eframe::run_native(
        schema::TITLE,
        options,
        Box::new(move |_| Ok(Box::new(App::new(dir)))),
    )
}
#[cfg(test)]
#[test]
fn render_without_display() {
    let ctx = Context::default();
    let mut app = App::new(std::env::temp_dir().join(format!("tracker-ui-{}", std::process::id())));
    let out = ctx.run(RawInput::default(), |ctx| app.ui(ctx));
    assert!(!out.shapes.is_empty());
}

#[cfg(test)]
#[test]
fn calculated_dependencies_match_generated_schema() {
    assert_eq!(schema::CALCS.len(), TABLES.len());
    for (i, columns) in schema::CALCS.iter().enumerate() {
        for (_, c) in *columns {
            let mut row = vec!["2".to_owned(); TABLES[i].fields.len()];
            assert!(TABLES[i].fields[c.left].0 == Kind::Count);
            if let Some(j) = c.right {
                assert!(TABLES[i].fields[j].0 == Kind::Count)
            }
            if let Some((j, flag)) = c.when {
                assert!(TABLES[i].fields[j].0 == Kind::Done);
                row[j] = (!flag).to_string();
                assert_eq!(c.value(&row), Some(0));
                row[j] = flag.to_string();
            }
            assert_eq!(c.value(&row), Some(if c.right.is_some() { 4 } else { 2 }));
        }
    }
}

#[cfg(test)]
#[test]
fn recovery_ui_requires_explicit_confirmation() {
    fn frame(app: &mut App, ctx: &Context, events: Vec<Event>) -> Vec<(String, Pos2)> {
        let out = ctx.run(
            RawInput {
                screen_rect: Some(Rect::from_min_size(Pos2::ZERO, vec2(760., 520.))),
                events,
                ..Default::default()
            },
            |ctx| app.ui(ctx),
        );
        out.shapes
            .into_iter()
            .filter_map(|s| match s.shape {
                epaint::Shape::Text(t) => Some((
                    t.galley.text().to_string(),
                    t.visual_bounding_rect().center(),
                )),
                _ => None,
            })
            .collect()
    }
    fn click(app: &mut App, ctx: &Context, label: &str) {
        for _ in 0..3 {
            frame(app, ctx, vec![]);
        }
        let pos = frame(app, ctx, vec![])
            .into_iter()
            .find(|(s, _)| s == label)
            .unwrap()
            .1;
        for pressed in [true, false] {
            frame(
                app,
                ctx,
                vec![
                    Event::PointerMoved(pos),
                    Event::PointerButton {
                        pos,
                        button: PointerButton::Primary,
                        pressed,
                        modifiers: Modifiers::NONE,
                    },
                ],
            );
        }
    }
    let dir = std::env::temp_dir().join(format!("tracker-recovery-view-{}", std::process::id()));
    std::fs::create_dir(&dir).unwrap();
    Data::empty().save(&dir).unwrap();
    let bad = Data::empty().save(&dir).unwrap();
    std::fs::write(&bad, b"broken").unwrap();
    let mut app = App::new(dir.clone());
    let ctx = Context::default();
    assert!(app.blocked);
    click(&mut app, &ctx, "Preview earlier snapshot");
    assert!(app.recovery.is_some());
    click(&mut app, &ctx, "Cancel preview");
    assert!(app.blocked && app.recovery.is_none());
    assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 2);
    click(&mut app, &ctx, "Preview earlier snapshot");
    click(&mut app, &ctx, "Restore as new snapshot");
    assert!(!app.blocked);
    assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 3);
    assert_eq!(std::fs::read(bad).unwrap(), b"broken");
    std::fs::remove_dir_all(dir).unwrap();
}
