#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]
mod assistant;
mod calc;
mod chat;
mod diagnostics;
mod generator;
mod hardware;
mod history;
mod knowledge;
#[path = "../templates/lending.rs"]
mod lending;
#[path = "../templates/local_io.rs"]
mod local_io;
mod migration;
mod ollama;
#[path = "../templates/paging.rs"]
mod paging;
mod plan;
mod project;
#[path = "../templates/protection.rs"]
mod protection;
mod research;
mod review;
mod rules;
mod schema;
mod shell;
#[path = "../templates/transfer.rs"]
mod transfer;
mod workflow;
use eframe::egui::*;
use project::*;
use std::{path::PathBuf, time::Instant};
use Kind::*;
#[path = "../templates/theme.rs"]
mod theme;

fn primary(ui: &mut Ui, s: &str) -> bool {
    theme::action(ui, s, vec2(110., 34.)).clicked()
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
    Check(Result<usize, String>, String),
    Start,
    Files(Box<history::Browser>),
    Build(Table),
    Migrate(Box<migration::Editor>),
    Undo,
    Transfer(usize, Box<transfer::Panel>),
    Schema(schema::Editor),
    Rule(rules::Editor),
    Calc(calc::Editor),
    Record(usize, Option<u64>, Vec<String>, bool),
    Quit,
}
struct Studio {
    history: history::Session,
    #[cfg(test)]
    test_folder: Option<PathBuf>,
    job: Option<diagnostics::Job>,
    chat: chat::Chat,
    undo: Option<migration::Change>,
    show_chat: bool,
    hide_nav: bool,
    recent: Option<history::Browser>,
    projects_open: bool,
    left_closed: bool,
    right_closed: bool,
    workspace: Option<workflow::Workspace>,
    p: Project,
    active: usize,
    pages: paging::Pages,
    filter: String,
    saved_at: Option<Instant>,
    dirty: bool,
    dialog: Option<Dialog>,
    notice: String,
    error: String,
    exit: bool,
}
impl Default for Studio {
    fn default() -> Self {
        Self {
            history: Default::default(),
            #[cfg(test)]
            test_folder: None,
            job: None,
            chat: Default::default(),
            undo: None,
            show_chat: false,
            hide_nav: false,
            recent: None,
            projects_open: false,
            left_closed: false,
            right_closed: false,
            workspace: None,
            p: Project::sample(0),
            active: 1,
            pages: Default::default(),
            filter: String::new(),
            saved_at: None,
            dirty: false,
            dialog: None,
            notice: "Sample project  /  Changes stay in memory until you save.".into(),
            error: String::new(),
            exit: false,
        }
    }
}
impl Studio {
    fn chat_home() -> Self {
        Self {
            p: Project::sample(3),
            active: 0,
            show_chat: true,
            notice: "Chat is temporary. Save a copy to keep project work.".into(),
            ..Self::default()
        }
    }
    fn history_folder(&self) -> Result<PathBuf, String> {
        #[cfg(test)]
        if let Some(root) = &self.test_folder {
            return Ok(root.clone());
        }
        folder()
    }
    fn save(&mut self) -> Result<(), String> {
        self.saved_at = None;
        let file = self
            .history
            .write(&self.history_folder()?, &self.p, false)?;
        self.recent = None;
        self.dirty = false;
        self.saved_at = Some(Instant::now());
        self.notice = if self.p.flow.has_notes() {
            format!(
                "Saved project only. Notes remain temporary.  •  {}",
                file.display()
            )
        } else {
            format!("Verified copy saved  •  {}", file.display())
        };
        Ok(())
    }
    fn replace(&mut self, p: Project) {
        self.saved_at = None;
        self.undo = None;
        self.history = Default::default();
        self.chat = Default::default();
        self.show_chat = true;
        self.workspace = None;
        self.projects_open = false;
        self.active = p.tables.len().saturating_sub(1);
        self.pages.clear();
        self.p = p;
        self.filter.clear();
        self.dirty = false;
        self.notice = "Local project  /  Save a copy to keep your work.".into()
    }
    fn checkpoint(&mut self) -> Result<(), String> {
        self.history.write(&self.history_folder()?, &self.p, true)?;
        self.recent = None;
        self.dirty = false;
        self.notice = "Recovery point ready. Notes and chat are temporary.".into();
        Ok(())
    }
    fn restore(&mut self, preview: history::Preview) {
        let session = history::Session::restored(&preview);
        self.replace(preview.project);
        self.history = session;
        self.notice = "Version restored. Earlier copies are unchanged. Recovery is off.".into();
    }
    fn changed(&mut self) {
        self.saved_at = None;
        self.p.flow.invalidate();
        self.mark_dirty()
    }
    fn mark_dirty(&mut self) {
        self.pages.clear();
        self.history.changed(Instant::now());
        self.dirty = true;
        self.notice = if self.p.flow.has_notes() {
            "Notes stay in memory only. Save a copy keeps project changes."
        } else {
            "Unsaved changes  /  Save a copy before leaving."
        }
        .into()
    }
    fn history_panel(
        &mut self,
        ui: &mut Ui,
        ctx: &Context,
        browser: &mut history::Browser,
    ) -> bool {
        let mut close = false;

        ui.heading("Project history");
        if let Some(preview) = &browser.preview {
            ui.strong(&preview.project.name);
            ui.label(format!(
                "{}  •  {} tables  •  {} records",
                preview.version.description(),
                preview.project.tables.len(),
                preview
                    .project
                    .tables
                    .iter()
                    .map(|t| t.rows.len())
                    .sum::<usize>()
            ));
            ui.label(format!(
                "Resume in chat. Current step is {}. Saved approvals and running jobs are never restored.",
                preview.project.flow.current().name()
            ));
            ui.weak(preview.version.file.display().to_string());
            if preview.skipped > 0 {
                ui.colored_label(
                    ui.visuals().warn_fg_color,
                    format!(
                        "Skipped {} unreadable newer versions. Review this older copy.",
                        preview.skipped
                    ),
                );
            }
            ui.label("This replaces the open session and clears chat, key and temporary notes. All versions stay on disk.");
            let mut open = false;
            if self.dirty {
                if primary(ui, "Save current and restore") {
                    match self.save() {
                        Ok(()) => open = true,
                        Err(e) => self.error = e,
                    }
                }
                if ui.button("Discard unsaved changes and restore").clicked() {
                    open = true
                }
            } else if primary(ui, "Restore this version") {
                open = true
            }
            if open {
                if let Err(e) = preview.verify() {
                    browser.preview = None;
                    self.error = e;
                    return false;
                }
                self.restore(browser.preview.take().unwrap());
                clear_edit_history(ctx);
                close = true
            } else if ui.button("Back to history").clicked() {
                browser.preview = None;
                self.error.clear()
            }
        } else {
            ui.label("Recovery is optional for this open project. Enabling it saves now and after 5 seconds without changes. New Windows versions require your Windows account and device. Older files remain unchanged. Notes and chat stay out.");
            if self.history.enabled {
                if ui.button("Turn off recovery").clicked() {
                    self.history.disable();
                    self.notice = "Recovery off. Existing versions retained.".into();
                    close = true;
                }
            } else if ui.button("Enable recovery for this session").clicked() {
                match self.checkpoint() {
                    Ok(()) => {
                        self.history.enabled = true;
                        close = true
                    }
                    Err(e) => self.error = e,
                }
            }
            ui.separator();
            ui.add(
                TextEdit::singleline(&mut browser.query).hint_text("Find project by initial name"),
            );
            if browser.groups.is_empty() {
                ui.label("No local versions yet. Choose Save a copy to create one.");
            }
            let query = browser.query.trim().to_lowercase();
            for (i, group) in browser.groups.iter().enumerate() {
                if !group.title.to_lowercase().contains(&query) {
                    continue;
                }
                ui.push_id(i, |ui| {
                    ui.separator();
                    ui.strong(&group.title);
                    ui.weak(format!(
                        "{} versions  •  {}",
                        group.versions.len(),
                        group.versions[0].description()
                    ));
                    let mut request = None;
                    if ui.button("Preview latest valid").clicked() {
                        request = Some(None)
                    }
                    ui.collapsing("All versions", |ui| {
                        for (j, v) in group.versions.iter().enumerate() {
                            if ui
                                .button(format!(
                                    "Version {}  /  {}",
                                    group.versions.len() - j,
                                    v.description()
                                ))
                                .clicked()
                            {
                                request = Some(Some(j))
                            }
                        }
                    });
                    if let Some(index) = request {
                        match group.load(index) {
                            Ok(preview) => {
                                browser.preview = Some(preview);
                                self.error.clear()
                            }
                            Err(e) => self.error = e,
                        }
                    }
                });
            }
        }

        close
    }
    fn ui(&mut self, ctx: &Context) {
        if let Some(delay) = self.history.remaining(Instant::now()) {
            if delay.is_zero() {
                if let Err(e) = self.checkpoint() {
                    self.history.disable();
                    self.notice = format!("Recovery stopped. Changes are unsaved. {e}");
                }
            } else {
                ctx.request_repaint_after(delay)
            }
        }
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
                || matches!(
                    self.dialog,
                    Some(
                        Dialog::Build(_)
                            | Dialog::Record(..)
                            | Dialog::Schema(_)
                            | Dialog::Rule(_)
                            | Dialog::Calc(_)
                            | Dialog::Migrate(_)
                    )
                ))
        {
            ctx.send_viewport_cmd(ViewportCommand::CancelClose);
            if self.dialog.is_none() {
                self.dialog = Some(Dialog::Quit)
            }
        }
        let compact = ctx.screen_rect().width() < 1020. || ctx.screen_rect().height() < 680.;
        shell::style(ctx, compact);
        self.shell(ctx, compact);
        CentralPanel::default()
            .frame(Frame::NONE.fill(ctx.style().visuals.panel_fill).inner_margin(if compact{12}else{22}))
            .show(ctx, |ui| {
                if self.show_chat {
                    if let Some(draft) = self.chat.panel(ui, self.p.flow.is_empty(),self.p.tables.is_empty() && !self.p.flow.has_notes()) {
                        let draft=match draft{
                            chat::Draft::Workflow(candidate)=>{
                                if self.p.tables.is_empty() && self.p.flow.is_empty() && !self.p.flow.has_notes(){
                                    self.p.tables=candidate.tables;
                                    self.p.loans=candidate.loans;
                                    self.p.flow=candidate.flow;
                                    self.active=self.p.tables.len().saturating_sub(1);
                                    self.show_chat=false;
                                    self.workspace=Some(workflow::Workspace::Coordinator);
                                    self.mark_dirty();
                                    self.notice="Proposal applied. Review the original goal and prepare the plan.".into();
                                }
                                return;
                            }
                            chat::Draft::Calc(text)=>{
                                self.dialog=Some(Dialog::Calc(calc::Editor::new(text)));
                                return;
                            }
                            chat::Draft::Rule(text)=>{
                                self.dialog=Some(Dialog::Rule(rules::Editor::new(text)));
                                return;
                            }
                            chat::Draft::Schema(text)=>{
                                self.dialog=Some(Dialog::Schema(schema::Editor::new(text)));
                                return;
                            }
                            chat::Draft::Brief(text)=>text,
                        };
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
                                self.undo=None;
                                self.notice = "Handover ready. Notes, chat and key cleared. Save a copy to keep the document.".into();
                                if self.history.enabled {
                                    if let Err(e) = self.checkpoint() {
                                        self.history.disable();
                                        self.notice = format!("Handover unsaved. {e}");
                                    }
                                }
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
                    .fill(ui.visuals().faint_bg_color)
                    .corner_radius(14)
                    .inner_margin(19)
                    .show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        let title_width=shell::ribbon(ui);
                        ui.horizontal(|ui| {
                            ui.allocate_ui_with_layout(vec2(title_width,34.),Layout::left_to_right(Align::Center),|ui|{
                                ui.add(Label::new(RichText::new(&t.name).strong().size(if compact{24.}else{28.})).truncate()).on_hover_text(&t.name);
                            });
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
                ui.horizontal_wrapped(|ui|{
                    if ui.add_enabled(!self.p.flow.completed(),Button::new("Edit table")).on_disabled_hover_text("Start a new review before changing a completed project.").clicked(){
                        self.dialog=Some(Dialog::Migrate(Box::new(migration::Editor::open(i,t))));
                    }
                    if self.undo.as_ref().is_some_and(|c|c.index==i) && ui.button("Undo table change").clicked(){
                        self.dialog=Some(Dialog::Undo);
                    }
                    if ui.button("Import / Export").clicked(){self.dialog=Some(Dialog::Transfer(i,Box::default()))}
                    let search=ui.add(TextEdit::singleline(&mut self.filter).id(Id::new(("table-search",i))).hint_text("Search records    Ctrl+F").desired_width(if compact{170.}else{255.}));
                    if self.dialog.is_none() && ctx.input_mut(|input|input.consume_key(Modifiers::CTRL,Key::F)){search.request_focus();}
                    if !self.filter.is_empty() && (ui.button("Clear").clicked() || (search.lost_focus() && ctx.input(|input|input.key_pressed(Key::Escape)))){self.filter.clear();search.request_focus();}
                });
                ui.separator();
                let query = self.filter.trim().to_lowercase();
                let width=if compact{82.}else{((ui.available_width()-100.)/(t.fields.len()+t.columns.len()) as f32-26.).clamp(96.,206.)};
                self.pages.select(i,t.rows.len(),&query,|n|{
                    let r=&t.rows[n];
                    t.columns.iter().any(|c|c.calc.value(&r.values).is_some_and(|n|n.to_string().contains(&query))) ||
                    r.values.iter().zip(&t.fields).any(|(v,f)|self.p.display(f.kind,v).to_lowercase().contains(&query))
                });
                if self.pages.totals.len()!=t.columns.len(){
                    self.pages.totals=t.columns.iter().map(|c|c.calc.total(t.rows.iter().map(|r|r.values.as_slice()))).collect();
                }
                let shown=self.pages.count();
                let page=self.pages.controls(ui);
                let mut scroll=ScrollArea::both().id_salt(("table",i));
                if std::mem::take(&mut self.pages.reset_scroll){scroll=scroll.vertical_scroll_offset(0.);}
                scroll.show(ui, |ui| {
                    Grid::new(("data", i))
                        .striped(true)
                        .spacing(if compact{[14.,9.]}else{[24.,14.]})
                        .max_col_width(220.)
                        .show(ui, |ui| {
                            ui.label("");

                            for f in &t.fields {
                                ui.allocate_ui_with_layout(vec2(width,24.),Layout::left_to_right(Align::Center),|ui|{
                                    ui.set_min_width(width);
                                    ui.add(Label::new(RichText::new(&f.name).strong().color(ui.visuals().hyperlink_color)).truncate()).on_hover_text(&f.name);
                                });
                            }
                            for (col,(total,missing)) in t.columns.iter().zip(&self.pages.totals){
                                ui.strong(format!("{}\nAll rows · {total} · {missing} missing",col.name)).on_hover_text(col.describe(t));
                            }
                            if self.p.loans==Some(i){ui.strong("Loan status (UTC)");}
                            ui.end_row();
                            for n in page {
                                let r=&t.rows[self.pages.index(n)];
                                if ui.button("Edit").clicked() {
                                    self.dialog =
                                        Some(Dialog::Record(i, Some(r.id), r.values.clone(), false))
                                }
                                for (v, f) in r.values.iter().zip(&t.fields) {
                                    let s = self.p.display(f.kind, v);
                                    if v.is_empty() {
                                        ui.weak("—");
                                    } else if f.kind==Done{
                                        let yes=v=="true";
                                        Frame::NONE.fill(if yes{if ui.visuals().dark_mode{Color32::from_gray(230)}else{theme::LIME}}else{ui.visuals().faint_bg_color}).corner_radius(12).inner_margin(Margin::symmetric(10,3)).show(ui,|ui|{
                                            ui.label(RichText::new(s).size(14.).color(if yes{Color32::BLACK}else{ui.visuals().hyperlink_color}));
                                        });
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
                                for col in &t.columns{ui.label(col.calc.value(&r.values).map_or("—".into(),|v|v.to_string()));}
                                if self.p.loans==Some(i){ui.label(lending::status(&r.values));}
                                ui.end_row();
                            }
                        });
                    if !query.is_empty(){ui.weak(format!("{shown} of {} records",t.rows.len()));}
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
                        Dialog::Check(result,hardware)=>{
                            ui.heading("AKAI Desktop · Beta");
                            ui.weak(hardware.as_str());
                            ui.separator();
                            ui.strong(format!("{} tables · {} records", self.p.tables.len(),self.p.tables.iter().map(|t|t.rows.len()).sum::<usize>()));
                            ui.label(format!("Workflow stage · {}",self.p.flow.current().name()));
                            match result {
                                Ok(len)=>{ui.label(format!("Project data valid · {len} of 8,000,000 bytes"));},
                                Err(reason)=>{ui.colored_label(ui.visuals().error_fg_color,reason.as_str());}
                            }
                            ui.label(if self.dirty {"Unsaved changes"} else if self.history.group.is_some() {"Local version in history"} else {"In memory only"});
                            ui.label(if self.history.enabled {"Automatic recovery on"}else{"Automatic recovery off"});
                            ui.separator();
                            ui.label("New Windows saves are tied to this Windows account and device. Transfers are plain text. Chat, keys and temporary notes stay out of project files.");
                            ui.label("Use Project history to preview a version before restoring it.");
                            if result.is_ok() && primary(ui,"Save verified copy"){
                                match self.save(){
                                    Ok(())=>close=true,
                                    Err(e)=>self.error=e,
                                }
                            }
                        }
                        Dialog::Quit => {
                            ui.heading("Leave this session?");
                            ui.label("Unsaved changes and temporary notes will be lost.");
                            if self.dirty && ui.button("Save project and exit").clicked() {
                                match self.save() {
                                    Ok(()) => {
                                        self.exit = true;
                                        ctx.send_viewport_cmd(ViewportCommand::Close);
                                        close = true;
                                    }
                                    Err(e) => self.error = e,
                                }
                            }
                            if ui.button("Discard changes and exit").clicked() {
                                self.exit = true;
                                ctx.send_viewport_cmd(ViewportCommand::Close);
                                close = true
                            }
                        }
                        Dialog::Start=>{
                            if self.dirty || self.p.flow.has_notes(){
                                ui.colored_label(ui.visuals().warn_fg_color,"Choosing a new project clears temporary notes and unsaved changes.");
                                if self.dirty && ui.button("Save current project first").clicked(){
                                    if let Err(e)=self.save(){self.error=e}
                                }
                            }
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

                        }
                        Dialog::Files(browser)=>{close=self.history_panel(ui,ctx,browser);}
                        Dialog::Transfer(index,panel)=>{
                            ui.weak("Import resets approvals and table undo. Save a copy to keep new records.");
                            match self.history_folder(){
                                Ok(root)=>if let Some(next)=panel.show(ui,&root,&self.p,*index){
                                    let count=next.tables[*index].rows.len()-self.p.tables[*index].rows.len();
                                    self.p=next;
                                    self.filter.clear();
                                    self.undo=None;
                                    self.mark_dirty();
                                    self.notice=format!("Imported {count} records. Review the updated table.");
                                    close=true;
                                }
                                Err(e)=>self.error=e,
                            }
                        }
                        Dialog::Calc(editor)=>{
                            if editor.panel(ui,&mut self.p){
                                self.undo=None;
                                self.mark_dirty();
                                self.notice="Calculation updated. Select the table to view live totals.".into();
                                close=true;
                            }
                        }
                        Dialog::Rule(editor)=>{
                            if editor.panel(ui,&mut self.p){
                                self.undo=None;
                                self.mark_dirty();
                                self.notice="Validation rule updated. Review the design before export.".into();
                                close=true;
                            }
                        }
                        Dialog::Schema(editor)=>{
                            let first=self.p.tables.len();
                            if editor.panel(ui,&mut self.p){
                                self.active=first;
                                self.filter.clear();
                                self.show_chat=false;
                                self.workspace=None;
                                self.mark_dirty();
                                self.notice=format!("Added {} empty tables. Review the design before generating Rust.",self.p.tables.len()-first);
                                close=true;
                            }
                        }
                        Dialog::Migrate(editor)=>{
                            if editor.panel(ui,&mut self.p,&mut self.undo){
                                self.mark_dirty();
                                self.filter.clear();
                                self.notice="Table updated. Undo is available on this table for this session.".into();
                                close=true;
                            }
                        }
                        Dialog::Undo=>{
                            if let Some(change)=&self.undo{
                                match migration::undo_panel(ui,&mut self.p,change){
                                    Ok(true)=>{self.undo=None;self.filter.clear();self.mark_dirty();self.notice="Table change reversed. Review the design again.".into();close=true;}
                                    Ok(false)=>{}
                                    Err(e)=>self.error=e,
                                }
                            }else{close=true;}
                        }
                        Dialog::Build(t) => {
                            ui.heading("Build a table");
                            ui.add(TextEdit::singleline(&mut t.name).hint_text("Table name"));
                            ui.label(
                                "The first field is a unique label. Use Edit table later to rename fields or add a field.",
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
                                if f.bounds.is_some(){ui.weak(rules::describe(f));}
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
                    ui.colored_label(ui.visuals().error_fg_color, &self.error);
                }
                if ui.button(if matches!(dialog,Dialog::Check(..)) {"Close"} else {"Cancel"}).clicked() {
                    close = true
                }
            });
            if close {
                if matches!(dialog, Dialog::Migrate(_)) {
                    migration::Editor::clear_inputs(ctx);
                }
                if matches!(dialog, Dialog::Calc(_)) {
                    ctx.data_mut(|d| {
                        d.remove::<eframe::egui::text_edit::TextEditState>(Id::new("calc-source"))
                    });
                }
                if matches!(dialog, Dialog::Rule(_)) {
                    ctx.data_mut(|d| {
                        d.remove::<eframe::egui::text_edit::TextEditState>(Id::new("rule-source"))
                    });
                }
                if matches!(dialog, Dialog::Schema(_)) {
                    ctx.data_mut(|d| {
                        d.remove::<eframe::egui::text_edit::TextEditState>(Id::new("schema-source"))
                    });
                }
                self.error.clear()
            } else {
                self.dialog = Some(dialog)
            }
        }
        if let Some(delay) = self.history.remaining(Instant::now()) {
            ctx.request_repaint_after(delay)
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
        "AKAI Desktop · Beta",
        eframe::NativeOptions {
            viewport: ViewportBuilder::default()
                .with_inner_size([1100., 700.])
                .with_min_inner_size([820., 560.]),
            ..Default::default()
        },
        Box::new(|_| Ok(Box::new(Studio::chat_home()))),
    )
}
#[cfg(test)]
mod tests;
