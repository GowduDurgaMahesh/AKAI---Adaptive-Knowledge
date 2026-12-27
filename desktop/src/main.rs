#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]
mod chat;
mod diagnostics;
mod generator;
mod knowledge;
mod project;
mod workflow;
use eframe::egui::*;
use project::*;
use std::{
    fs,
    path::PathBuf,
    time::{SystemTime, UNIX_EPOCH},
};
use Kind::*;
const PLUM: Color32 = Color32::from_rgb(106, 45, 137);
const ACCENT: Color32 = Color32::from_rgb(219, 170, 255);
fn primary(ui: &mut Ui, s: &str) -> bool {
    ui.add(
        Button::new(RichText::new(s).color(Color32::WHITE).strong())
            .fill(PLUM)
            .min_size(vec2(110., 34.)),
    )
    .clicked()
}
// egui holds undo snapshots separately from the project and chat structs.
fn clear_edit_history(ctx: &Context) {
    ctx.data_mut(|data| data.remove_by_type::<eframe::egui::text_edit::TextEditState>());
}
fn folder() -> Result<PathBuf, String> {
    std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .map(|p| PathBuf::from(p).join("AKAI"))
        .ok_or("Home folder unavailable".into())
}
enum Dialog {
    Start,
    Files,
    Build(Table),
    Record(usize, Option<u64>, Vec<String>, bool),
    Quit,
}
struct Studio {
    job: Option<diagnostics::Job>,
    chat: chat::Chat,
    show_chat: bool,
    workspace: Option<workflow::Workspace>,
    p: Project,
    active: usize,
    filter: String,
    dirty: bool,
    dialog: Option<Dialog>,
    notice: String,
    error: String,
    exit: bool,
}
impl Default for Studio {
    fn default() -> Self {
        Self {
            job: None,
            chat: Default::default(),
            show_chat: false,
            workspace: None,
            p: Project::sample(0),
            active: 1,
            filter: String::new(),
            dirty: false,
            dialog: None,
            notice: "Sample project  /  Changes stay in memory until you save.".into(),
            error: String::new(),
            exit: false,
        }
    }
}
impl Studio {
    fn save(&mut self) -> Result<(), String> {
        let dir = folder()?;
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|e| e.to_string())?
            .as_millis();
        let name: String = self
            .p
            .name
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
            .take(32)
            .collect();
        let file = dir.join(format!("AKAI-{stamp}-{name}.json"));
        self.p.save(&file)?;
        self.dirty = false;
        self.notice = if self.p.flow.has_notes() {
            format!(
                "Saved project only. Notes remain temporary.  •  {}",
                file.display()
            )
        } else {
            format!("Saved  •  {}", file.display())
        };
        Ok(())
    }
    fn replace(&mut self, p: Project) {
        self.chat = Default::default();
        self.show_chat = false;
        self.workspace = Some(p.flow.current());
        self.active = p.tables.len().saturating_sub(1);
        self.p = p;
        self.filter.clear();
        self.dirty = false;
        self.notice = "Local project  /  Save a copy to keep your work.".into()
    }
    fn changed(&mut self) {
        self.p.flow.invalidate();
        self.mark_dirty()
    }
    fn mark_dirty(&mut self) {
        self.dirty = true;
        self.notice = if self.p.flow.has_notes() {
            "Notes stay in memory only. Save a copy keeps project changes."
        } else {
            "Unsaved changes  /  Save a copy before leaving."
        }
        .into()
    }
    fn ui(&mut self, ctx: &Context) {
        if let Some(job) = &self.job {
            ctx.request_repaint_after(std::time::Duration::from_millis(250));
            let result = match job.try_recv() {
                Ok(r) => Some(r),
                Err(std::sync::mpsc::TryRecvError::Disconnected) => Some(Err(
                    "Compiler worker stopped. Check memory and retry.".into(),
                )),
                Err(std::sync::mpsc::TryRecvError::Empty) => None,
            };
            if let Some(result) = result {
                self.job = None;
                let passed = result.is_ok();
                if self.p.flow.finish_build(result) {
                    self.notice = if passed {
                        "Build passed. Review the report in Testing."
                    } else {
                        "Build stopped. See Design for the suggested correction."
                    }
                    .into();
                    if self.workspace == Some(workflow::Workspace::Testing) {
                        self.workspace = Some(self.p.flow.current())
                    }
                }
            } else if ctx.input(|i| i.viewport().close_requested()) {
                ctx.send_viewport_cmd(ViewportCommand::CancelClose);
                self.notice = "Please wait for the offline test and cleanup before exiting.".into();
            }
        }
        if self.job.is_none()
            && ctx.input(|i| i.viewport().close_requested())
            && !self.exit
            && (self.dirty
                || self.p.flow.has_notes()
                || matches!(self.dialog, Some(Dialog::Build(_) | Dialog::Record(..))))
        {
            ctx.send_viewport_cmd(ViewportCommand::CancelClose);
            if self.dialog.is_none() {
                self.dialog = Some(Dialog::Quit)
            }
        }
        let mut style = (*ctx.style()).clone();
        style.spacing.item_spacing = vec2(10., 10.);
        style.spacing.button_padding = vec2(12., 8.);
        style.visuals = Visuals::dark();
        style.visuals.selection.bg_fill = PLUM;
        style.visuals.panel_fill = Color32::from_rgb(25, 21, 32);
        style.visuals.window_fill = Color32::from_rgb(35, 28, 44);
        style.visuals.widgets.inactive.bg_fill = Color32::from_rgb(55, 45, 66);
        style.visuals.override_text_color = Some(Color32::from_rgb(235, 230, 243));
        style
            .text_styles
            .insert(TextStyle::Body, FontId::proportional(16.));
        style
            .text_styles
            .insert(TextStyle::Button, FontId::proportional(15.));
        ctx.set_style(style);
        SidePanel::left("nav")
            .exact_width(207.)
            .resizable(false)
            .frame(
                Frame::NONE
                    .fill(Color32::from_rgb(16, 13, 22))
                    .inner_margin(18),
            )
            .show(ctx, |ui| {
                ui.label(RichText::new("✦  AKAI").size(27.).strong().color(ACCENT));
                ui.label(RichText::new("DESKTOP    /    77").small().weak());
                ui.spacing_mut().item_spacing.y = 4.;
                ui.spacing_mut().button_padding.y = 4.;
                ui.separator();
                for page in workflow::WORKSPACES {
                    let current = self.p.flow.current() == page;
                    let title = if current {
                        RichText::new(page.name()).color(ACCENT).strong()
                    } else {
                        RichText::new(page.name())
                    };
                    if ui
                        .selectable_label(self.workspace == Some(page), title)
                        .clicked()
                    {
                        self.show_chat = false;
                        self.workspace = Some(page);
                    }
                }
                ui.separator();
                if ui
                    .selectable_label(self.show_chat, "Nemotron chat")
                    .clicked()
                {
                    self.show_chat = true;
                    self.workspace = None;
                }
                if primary(ui, "+   New project") {
                    self.dialog = Some(Dialog::Start)
                }
                if ui.button("Open saved copy").clicked() {
                    self.dialog = Some(Dialog::Files)
                }
                if ui.button("Save a copy").clicked() {
                    if let Err(e) = self.save() {
                        self.notice = e
                    }
                }
                ui.separator();
                ui.label(RichText::new("TABLES").small().color(ACCENT));
                ScrollArea::vertical()
                    .max_height((ui.available_height() - 42.).max(40.))
                    .show(ui, |ui| {
                        for (j, t) in self.p.tables.iter().enumerate() {
                            if ui
                                .selectable_label(
                                    !self.show_chat && self.workspace.is_none() && self.active == j,
                                    format!("{}    {}", t.name, t.rows.len()),
                                )
                                .clicked()
                            {
                                self.show_chat = false;
                                self.workspace = None;
                                self.active = j;
                                self.filter.clear()
                            }
                        }
                    });
                if ui.button("+   Build table").clicked() {
                    self.dialog = Some(Dialog::Build(Table::blank()))
                }
            });
        TopBottomPanel::bottom("status").show(ctx, |ui| {
            ui.add_space(4.);
            ui.label(RichText::new(&self.notice).small().color(ACCENT));
            ui.add_space(4.);
        });
        CentralPanel::default()
            .frame(
                Frame::NONE
                    .fill(Color32::from_rgb(25, 21, 32))
                    .inner_margin(24),
            )
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.label(RichText::new("PROJECT").color(ACCENT).small());
                    let mut name = self.p.name.clone();
                    if ui
                        .add(
                            TextEdit::singleline(&mut name)
                                .char_limit(64)
                                .desired_width(240.),
                        )
                        .changed()
                    {
                        self.p.name = name;
                        self.changed()
                    }
                    ui.label(RichText::new("Local project").weak());
                });
                ui.add_space(10.);
                if self.show_chat {
                    if let Some(draft) = self.chat.panel(ui, self.p.flow.is_empty()) {
                        self.p.flow.import(draft);
                        self.show_chat = false;
                        self.workspace = Some(self.p.flow.current());
                        self.mark_dirty();
                    }
                    return;
                }
                if let Some(page) = self.workspace.as_mut() {
                    let completed = self.p.flow.completed();
                    match workflow::panel(ui, &mut self.p, page, &mut self.job) {
                        Ok(true) => {
                            self.mark_dirty();
                            if !completed && self.p.flow.completed() {
                                clear_edit_history(ctx);
                                self.chat = Default::default();
                                self.notice = "Handover ready. Notes, chat and key cleared. Save a copy to keep the document.".into();
                            }
                        }
                        Err(e) => self.notice = e,
                        _ => {}
                    }
                    return;
                }
                let i = self.active;
                let Some(t) = self.p.tables.get(i) else {
                    ui.heading("Build your first table");
                    ui.label(
                        "Choose fields for your records. You can link the next table to this one.",
                    );
                    if primary(ui, "Build table") {
                        self.dialog = Some(Dialog::Build(Table::blank()))
                    }
                    return;
                };
                Frame::NONE
                    .fill(Color32::from_rgb(54, 33, 69))
                    .corner_radius(14)
                    .inner_margin(19)
                    .show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.horizontal_wrapped(|ui| {
                            ui.label(RichText::new(&t.name).strong().size(28.));
                            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                                if primary(ui, "+  Add record") {
                                    self.dialog = Some(Dialog::Record(
                                        i,
                                        None,
                                        t.fields
                                            .iter()
                                            .map(|f| {
                                                if f.kind == Done {
                                                    "false".into()
                                                } else {
                                                    String::new()
                                                }
                                            })
                                            .collect(),
                                        false,
                                    ))
                                }
                            });
                        });
                        ui.label(format!(
                            "{} records     /     {} fields",
                            t.rows.len(),
                            t.fields.len()
                        ));
                    });
                ui.add_space(6.);
                ui.add(
                    TextEdit::singleline(&mut self.filter)
                        .hint_text("Search all fields…")
                        .desired_width(310.),
                );
                ui.separator();
                let query = self.filter.trim().to_lowercase();
                ScrollArea::both().show(ui, |ui| {
                    let mut shown = 0;
                    Grid::new(("data", i))
                        .striped(true)
                        .spacing([22., 12.])
                        .max_col_width(220.)
                        .show(ui, |ui| {
                            ui.label("");
                            for f in &t.fields {
                                ui.label(RichText::new(&f.name).strong().color(ACCENT));
                            }
                            ui.end_row();
                            for r in &t.rows {
                                if !r.values.iter().zip(&t.fields).any(|(v, f)| {
                                    self.p.display(f.kind, v).to_lowercase().contains(&query)
                                }) {
                                    continue;
                                }
                                shown += 1;
                                if ui.button("Edit").clicked() {
                                    self.dialog =
                                        Some(Dialog::Record(i, Some(r.id), r.values.clone(), false))
                                }
                                for (v, f) in r.values.iter().zip(&t.fields) {
                                    let s = self.p.display(f.kind, v);
                                    if v.is_empty() {
                                        ui.weak("—");
                                    } else if let Link(j) = f.kind {
                                        if ui.link(s).clicked() {
                                            self.show_chat = false;
                                            self.workspace = None;
                                            self.active = j;
                                            self.filter = s.into()
                                        }
                                    } else {
                                        ui.label(s);
                                    }
                                }
                                ui.end_row();
                            }
                        });
                    if shown == 0 {
                        ui.label(if t.rows.is_empty() {
                            "No records yet. Select Add record to begin."
                        } else {
                            "No matching records."
                        });
                    }
                });
            });
        if let Some(mut dialog) = self.dialog.take() {
            let mut close = false;
            Modal::new(Id::new("action")).show(ctx, |ui| {
                ui.set_width((ctx.screen_rect().width() - 90.).clamp(320., 590.));
                ScrollArea::vertical()
                    .max_height(ctx.screen_rect().height() - 155.)
                    .show(ui, |ui| match &mut dialog {
                        Dialog::Quit => {
                            ui.heading("Leave this session?");
                            ui.label("Unsaved changes and temporary notes will be lost.");
                            if ui.button("Discard changes and exit").clicked() {
                                self.exit = true;
                                ctx.send_viewport_cmd(ViewportCommand::Close);
                                close = true
                            }
                        }
                        Dialog::Start | Dialog::Files => {
                            if self.dirty || self.p.flow.has_notes() {
                                ui.colored_label(
                                    Color32::YELLOW,
                                    "Changing projects clears temporary notes and unsaved changes.",
                                );
                            }
                            if matches!(dialog, Dialog::Start) {
                                ui.heading("Choose a starting point");
                                for (j, s) in [
                                    "Study planner  /  Includes sample records",
                                    "BookNest  /  Shelves and books",
                                    "Stockroom  /  Categories and items",
                                    "Blank project  /  Define your own tables",
                                ]
                                .iter()
                                .enumerate()
                                {
                                    if ui.button(*s).clicked() {
                                        self.replace(Project::sample(j));
                                        clear_edit_history(ctx);
                                        close = true
                                    }
                                }
                            } else {
                                ui.heading("Saved copies");
                                match folder() {
                                    Err(e) => self.error = e,
                                    Ok(dir) => {
                                        ui.label(dir.display().to_string());
                                        let mut files = vec![];
                                        if dir.exists() {
                                            match fs::read_dir(dir) {
                                                Err(e) => self.error = e.to_string(),
                                                Ok(entries) => {
                                                    for entry in entries.flatten() {
                                                        let n = entry
                                                            .file_name()
                                                            .to_string_lossy()
                                                            .into_owned();
                                                        if n.starts_with("AKAI-")
                                                            && n.ends_with(".json")
                                                            && entry
                                                                .file_type()
                                                                .is_ok_and(|f| f.is_file())
                                                        {
                                                            files.push(entry.path())
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                        files.sort();
                                        if files.is_empty() {
                                            ui.label("No saved projects here yet.");
                                        }
                                        for path in files.iter().rev() {
                                            if ui
                                                .button(path.file_name().unwrap().to_string_lossy())
                                                .clicked()
                                            {
                                                match Project::open(path) {
                                                    Ok(p) => {
                                                        self.replace(p);
                                                        clear_edit_history(ctx);
                                                        close = true
                                                    }
                                                    Err(e) => self.error = e,
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        Dialog::Build(t) => {
                            ui.heading("Build a table");
                            ui.add(TextEdit::singleline(&mut t.name).hint_text("Table name"));
                            ui.label(
                                "The first field is a unique label. Fields are fixed once created.",
                            );
                            let mut remove = None;
                            for (j, f) in t.fields.iter_mut().enumerate() {
                                ui.horizontal_wrapped(|ui| {
                                    ui.add(
                                        TextEdit::singleline(&mut f.name)
                                            .desired_width(150.)
                                            .hint_text("Field name"),
                                    );
                                    if j == 0 {
                                        ui.label("Text   •   Required");
                                    } else {
                                        let label = match f.kind {
                                            Text => "Text",
                                            Count => "Whole number",
                                            Done => "Checkbox",
                                            Link(k) => &self.p.tables[k].name,
                                        };
                                        ComboBox::from_id_salt(j).selected_text(label).show_ui(
                                            ui,
                                            |ui| {
                                                for (k, s) in [
                                                    (Text, "Text"),
                                                    (Count, "Whole number"),
                                                    (Done, "Checkbox"),
                                                ] {
                                                    ui.selectable_value(&mut f.kind, k, s);
                                                }
                                                for (k, parent) in self.p.tables.iter().enumerate()
                                                {
                                                    ui.selectable_value(
                                                        &mut f.kind,
                                                        Link(k),
                                                        format!("Link to {}", parent.name),
                                                    );
                                                }
                                            },
                                        );
                                        if f.kind != Done {
                                            ui.checkbox(&mut f.required, "Required");
                                        }
                                        if ui.button("Remove").clicked() {
                                            remove = Some(j)
                                        }
                                    }
                                });
                            }
                            if let Some(j) = remove {
                                t.fields.remove(j);
                            }
                            if t.fields.len() < 16 && ui.button("+ Field").clicked() {
                                t.fields.push(Field::new("", Text))
                            }
                            if primary(ui, "Create table") {
                                match self.p.add(t.clone()) {
                                    Ok(()) => {
                                        self.show_chat = false;
                                        self.workspace = None;
                                        self.active = self.p.tables.len() - 1;
                                        self.filter.clear();
                                        self.changed();
                                        close = true
                                    }
                                    Err(e) => self.error = e,
                                }
                            }
                        }
                        Dialog::Record(i, id, values, deleting) => {
                            let t = &self.p.tables[*i];
                            ui.heading(format!(
                                "{}  /  {}",
                                t.name,
                                if id.is_some() {
                                    "Edit record"
                                } else {
                                    "Add record"
                                }
                            ));
                            for (j, (f, v)) in t.fields.iter().zip(values.iter_mut()).enumerate() {
                                ui.label(format!(
                                    "{}{}",
                                    f.name,
                                    if f.required && f.kind != Done {
                                        " *"
                                    } else {
                                        ""
                                    }
                                ));
                                match f.kind {
                                    Done => {
                                        let mut b = v == "true";
                                        if ui.checkbox(&mut b, "Yes").changed() {
                                            *v = b.to_string()
                                        }
                                    }
                                    Link(k) => {
                                        let parent = &self.p.tables[k];
                                        ComboBox::from_id_salt(j)
                                            .selected_text(self.p.display(f.kind, v))
                                            .show_ui(ui, |ui| {
                                                ui.selectable_value(v, String::new(), "Select…");
                                                for r in &parent.rows {
                                                    ui.selectable_value(
                                                        v,
                                                        r.id.to_string(),
                                                        &r.values[0],
                                                    );
                                                }
                                            });
                                        if parent.rows.is_empty() {
                                            ui.label(format!(
                                                "Add a record in {} first.",
                                                parent.name
                                            ));
                                        }
                                    }
                                    _ => {
                                        ui.add(
                                            TextEdit::singleline(v)
                                                .hint_text(if f.kind == Count {
                                                    "0 or higher"
                                                } else {
                                                    "Text"
                                                })
                                                .desired_width(350.),
                                        );
                                    }
                                }
                            }
                            if primary(ui, "Apply") {
                                match self.p.put(*i, *id, values.clone()) {
                                    Ok(()) => {
                                        self.filter.clear();
                                        self.changed();
                                        close = true
                                    }
                                    Err(e) => self.error = e,
                                }
                            }
                            if let Some(id) = id {
                                if *deleting {
                                    if ui.button("Confirm deletion").clicked() {
                                        match self.p.remove(*i, *id) {
                                            Ok(()) => {
                                                self.changed();
                                                close = true
                                            }
                                            Err(e) => self.error = e,
                                        }
                                    }
                                } else if ui.button("Delete…").clicked() {
                                    *deleting = true
                                }
                            }
                        }
                    });
                if !self.error.is_empty() {
                    ui.colored_label(Color32::LIGHT_RED, &self.error);
                }
                if ui.button("Cancel").clicked() {
                    close = true
                }
            });
            if close {
                self.error.clear()
            } else {
                self.dialog = Some(dialog)
            }
        }
    }
}
impl eframe::App for Studio {
    fn update(&mut self, ctx: &Context, _: &mut eframe::Frame) {
        self.ui(ctx)
    }
}
fn main() -> eframe::Result<()> {
    eframe::run_native(
        "AKAI",
        eframe::NativeOptions {
            viewport: ViewportBuilder::default()
                .with_inner_size([1100., 700.])
                .with_min_inner_size([820., 560.]),
            ..Default::default()
        },
        Box::new(|_| Ok(Box::new(Studio::default()))),
    )
}
#[cfg(test)]
mod tests;
