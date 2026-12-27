#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]
mod schema;
mod store;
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
    search: String,
    draft: Option<Draft>,
    status: String,
    blocked: bool,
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
            search: String::new(),
            draft: None,
            status,
            blocked,
            transfer: None,
        }
    }
    fn ui(&mut self, ctx: &Context) {
        if self.draft.is_some() && ctx.input(|i| i.viewport().close_requested()) {
            ctx.send_viewport_cmd(ViewportCommand::CancelClose);
            self.status = "Apply or cancel this edit before closing.".into();
        }
        ctx.set_visuals(Visuals::dark());
        TopBottomPanel::bottom("status").show(ctx, |ui| {
            ui.label(&self.status);
            ui.weak(self.dir.display().to_string());
        });
        SidePanel::left("nav").exact_width(190.).show(ctx, |ui| {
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
            ui.heading(RichText::new(t.title).color(Color32::from_rgb(220, 170, 255)));
            if self.blocked {
                ui.label(&self.status);
                return;
            }
            ui.horizontal_wrapped(|ui| {
                ui.add(TextEdit::singleline(&mut self.search).hint_text("Search records"));
                if ui.button("Import / Export").clicked() {
                    self.transfer = Some((i, transfer::Panel::default()))
                }
                if ui.button("+ Add record").clicked() {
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
            ui.separator();
            ScrollArea::both().show(ui, |ui| {
                Grid::new(("data", i))
                    .striped(true)
                    .max_col_width(220.)
                    .show(ui, |ui| {
                        ui.label("");
                        for name in t.labels {
                            ui.strong(*name);
                        }
                        for (name, calc) in schema::CALCS[i] {
                            let (total, missing) =
                                calc.total(self.data.0[i].iter().map(|r| r.values.as_slice()));
                            ui.strong(format!("{name}\nAll rows · {total} · {missing} missing"));
                        }
                        ui.end_row();
                        for r in &self.data.0[i] {
                            let cells = r
                                .values
                                .iter()
                                .zip(t.fields)
                                .map(|(v, (k, _))| self.data.label(*k, v));
                            if !cells.clone().any(|s| s.to_lowercase().contains(&q)) {
                                continue;
                            }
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
                            ui.end_row()
                        }
                    });
                if self.data.0[i].is_empty() {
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
