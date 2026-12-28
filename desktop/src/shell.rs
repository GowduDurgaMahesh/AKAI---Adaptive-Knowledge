use super::*;

fn secondary(ui: &Ui) -> Color32 {
    if ui.visuals().dark_mode {
        Color32::from_gray(194)
    } else {
        Color32::from_rgb(73, 79, 62)
    }
}
pub fn style(ctx: &Context, compact: bool) {
    let mut style = (*ctx.style()).clone();
    style.spacing.item_spacing = if compact {
        vec2(7., 6.)
    } else {
        vec2(10., 10.)
    };
    style.spacing.button_padding = if compact { vec2(9., 6.) } else { vec2(13., 8.) };
    style.visuals = theme::scheduled(ctx);
    for (kind, size) in [
        (TextStyle::Body, if compact { 14. } else { 16. }),
        (TextStyle::Button, if compact { 14. } else { 15. }),
        (TextStyle::Small, 12.),
        (TextStyle::Heading, if compact { 21. } else { 24. }),
    ] {
        style.text_styles.insert(kind, FontId::proportional(size));
    }
    ctx.set_style(style)
}
fn item(ui: &mut Ui, text: &str, selected: bool, current: bool, prefix: &str, h: f32) -> bool {
    let (rect, response) = ui.allocate_exact_size(vec2(ui.available_width(), h), Sense::click());
    let painter = ui.painter();
    if selected || response.hovered() || response.has_focus() {
        painter.rect_filled(
            rect,
            8,
            if selected {
                ui.visuals().text_color()
            } else {
                Color32::from_white_alpha(if ui.visuals().dark_mode { 30 } else { 132 })
            },
        );
    }
    let detail = if selected {
        if ui.visuals().dark_mode {
            Color32::BLACK
        } else {
            theme::LIME
        }
    } else {
        ui.visuals().text_color()
    };
    if current {
        painter.circle_filled(pos2(rect.right() - 10., rect.center().y), 3., detail);
    }
    let color = if selected {
        ui.visuals().window_fill
    } else if current {
        ui.visuals().hyperlink_color
    } else {
        ui.visuals().text_color()
    };
    let mut x = rect.left() + 9.;
    if prefix == "✦" {
        let origin = pos2(x + 7., rect.center().y);
        painter.rect_stroke(
            Rect::from_center_size(origin, vec2(15., 12.)),
            4,
            Stroke::new(1.4_f32, detail),
            StrokeKind::Inside,
        );
        for k in [-3., 0., 3.] {
            painter.circle_filled(origin + vec2(k, 0.), 0.9, detail);
        }
        x += 25.;
    } else if !prefix.is_empty() {
        painter.text(
            pos2(x, rect.center().y),
            Align2::LEFT_CENTER,
            prefix,
            FontId::proportional(12.),
            detail,
        );
        x += 25.;
    }
    let size = if h < 32. { 14. } else { 15. };
    let mut clip = rect.shrink2(vec2(6., 0.));
    let mut title = text;
    if prefix.is_empty() {
        if let Some((label, count)) = text.rsplit_once("    ") {
            title = label;
            painter.text(
                pos2(rect.right() - 10., rect.center().y),
                Align2::RIGHT_CENTER,
                count,
                FontId::proportional(13.),
                detail,
            );
            clip.max.x -= 36.;
        }
    }
    painter.with_clip_rect(clip).text(
        pos2(x, rect.center().y),
        Align2::LEFT_CENTER,
        title,
        FontId::proportional(size),
        color,
    );
    response
        .widget_info(|| WidgetInfo::selected(WidgetType::SelectableLabel, true, selected, text));
    response
        .on_hover_text(if current {
            format!("{text} · Current workflow step")
        } else {
            text.into()
        })
        .clicked()
}
// A menu folds into a close mark while the selected pill fills from its edge.
fn rail_button(ui: &mut Ui, label: &str, open: bool, right: bool) -> bool {
    let (rect, response) = ui.allocate_exact_size(vec2(116., 34.), Sense::click());
    response.widget_info(|| WidgetInfo::selected(WidgetType::SelectableLabel, true, open, label));
    let t = ui
        .ctx()
        .animate_bool_with_time(response.id.with("fill"), open, 0.23);
    let p = ui.painter();
    let bg = if ui.visuals().dark_mode {
        Color32::from_gray(58)
    } else {
        theme::LIME
    };
    let ink = ui.visuals().text_color();
    let r = if response.is_pointer_button_down_on() {
        rect.shrink(1.)
    } else {
        rect
    };
    p.rect_filled(r, 17, ui.visuals().faint_bg_color);
    let mut fill = r;
    if right {
        fill.min.x = r.right() - t * r.width()
    } else {
        fill.max.x = r.left() + t * r.width()
    }
    p.with_clip_rect(fill).rect_filled(r, 17, bg);
    p.rect_stroke(
        r,
        17,
        if response.hovered() || response.has_focus() {
            Stroke::new(1.5_f32, ink)
        } else {
            ui.visuals().window_stroke
        },
        StrokeKind::Inside,
    );
    let center = pos2(
        if right {
            r.right() - 19.
        } else {
            r.left() + 19.
        },
        r.center().y,
    );
    for sign in [-1., 1.] {
        let mid = center + vec2(0., sign * 4.5 * (1. - t));
        let d = Vec2::angled(sign * t * std::f32::consts::FRAC_PI_4) * 7.;
        p.line_segment([mid - d, mid + d], Stroke::new(1.7_f32, ink));
    }
    let dx = vec2(7. * (1. - t), 0.);
    p.line_segment([center - dx, center + dx], Stroke::new(1.7_f32, ink));
    p.text(
        r.center() + vec2(if right { -10. } else { 10. }, 0.),
        Align2::CENTER_CENTER,
        label,
        FontId::proportional(14.),
        ink,
    );
    response
        .on_hover_text(format!("{} {label}", if open { "Close" } else { "Open" }))
        .clicked()
}
impl Studio {
    pub(super) fn rail_open(&self, wide: bool, right: bool) -> bool {
        !self.hide_nav
            && if wide {
                if right {
                    !self.right_closed
                } else {
                    !self.left_closed
                }
            } else {
                self.projects_open != right
            }
    }
    pub(super) fn toggle_rail(&mut self, wide: bool, right: bool) {
        let open = self.rail_open(wide, right);
        if wide {
            if self.hide_nav {
                self.left_closed = true;
                self.right_closed = true;
            }
            if right {
                self.right_closed = open
            } else {
                self.left_closed = open
            }
            self.hide_nav = self.left_closed && self.right_closed;
            if self.hide_nav {
                self.left_closed = false;
                self.right_closed = false;
            }
        } else {
            self.hide_nav = open;
            self.projects_open = !right;
        }
    }

    pub fn shell(&mut self, ctx: &Context, compact: bool) {
        if self.dialog.is_none() && ctx.input_mut(|i| i.consume_key(Modifiers::CTRL, Key::B)) {
            self.hide_nav = !self.hide_nav;
        }
        let wide = ctx.screen_rect().width() >= 1060.;
        TopBottomPanel::top("project-bar")
            .frame(
                Frame::NONE
                    .fill(ctx.style().visuals.panel_fill)
                    .inner_margin(if compact { 10 } else { 16 }),
            )
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    if rail_button(ui, "Projects", self.rail_open(wide, false), false) {
                        self.toggle_rail(wide, false);
                    }
                    let mut name = self.p.name.clone();
                    let width =
                        (ui.available_width() - if compact { 390. } else { 430. }).clamp(65., 260.);
                    if ui
                        .add(
                            TextEdit::singleline(&mut name)
                                .id(Id::new("project-title"))
                                .char_limit(64)
                                .desired_width(width)
                                .hint_text("Project name"),
                        )
                        .changed()
                    {
                        self.p.name = name;
                        self.changed()
                    }
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        if rail_button(ui, "Workspace", self.rail_open(wide, true), true) {
                            self.toggle_rail(wide, true);
                        }
                        let remaining = self.saved_at.and_then(|at| {
                            std::time::Duration::from_millis(1400).checked_sub(at.elapsed())
                        });
                        let label = if let Some(delay) = remaining.filter(|_| !self.dirty) {
                            ctx.request_repaint_after(delay);
                            "✓ Saved"
                        } else {
                            "Save a copy"
                        };
                        if theme::action(ui, label, vec2(if compact { 102. } else { 120. }, 32.))
                            .on_hover_text("Save a copy")
                            .clicked()
                        {
                            if let Err(e) = self.save() {
                                self.notice = e;
                            }
                            ctx.request_repaint();
                        }
                        if ui
                            .button(if self.history.enabled {
                                "History • Auto on"
                            } else {
                                "Project history"
                            })
                            .clicked()
                        {
                            match self.history_folder().and_then(|dir| {
                                history::Browser::scan(&dir).map_err(|e| e.to_string())
                            }) {
                                Ok(browser) => self.dialog = Some(Dialog::Files(Box::new(browser))),
                                Err(e) => self.notice = e,
                            }
                        }
                    });
                });
            });
        {
            SidePanel::left("projects")
                .exact_width(202.)
                .resizable(false)
                .show_separator_line(false)
                .frame(
                    Frame::NONE
                        .fill(ctx.style().visuals.panel_fill)
                        .inner_margin(Margin {
                            right: 28,
                            ..Margin::same(12)
                        }),
                )
                .show_animated(ctx, self.rail_open(wide, false), |ui| {
                    theme::liquid(
                        ui,
                        Id::new((
                            self.show_chat,
                            self.workspace.map(|page| page.name()),
                            self.active,
                        )),
                    );
                    ui.add_space(6.);
                    ui.strong("Recent projects");
                    if self.recent.is_none() {
                        self.recent = Some(
                            match self.history_folder().and_then(|dir| {
                                history::Browser::scan(&dir).map_err(|e| e.to_string())
                            }) {
                                Ok(list) => list,
                                Err(e) => {
                                    self.notice = e;
                                    history::Browser::default()
                                }
                            },
                        );
                    }
                    let mut chosen = None;
                    if let Some(list) = &self.recent {
                        if list.groups.is_empty() {
                            ui.label("No saved projects yet.");
                        }
                        ScrollArea::vertical()
                            .id_salt("recent-projects")
                            .show(ui, |ui| {
                                for (index, group) in list.groups.iter().enumerate() {
                                    let active = group.folder.is_some()
                                        && group.folder == self.history.group;
                                    if item(ui, &group.title, active, false, "", 34.) {
                                        chosen = Some(index);
                                    }
                                }
                            });
                    }
                    if let Some(index) = chosen {
                        if let Some(mut list) = self.recent.take() {
                            match list.groups[index].load(None) {
                                Ok(preview) => {
                                    list.preview = Some(preview);
                                    self.dialog = Some(Dialog::Files(Box::new(list)));
                                }
                                Err(e) => self.notice = e,
                            }
                        }
                    }
                });
        }
        {
            SidePanel::right("nav")
                .show_separator_line(true)
                .exact_width(if compact { 205. } else { 218. })
                .resizable(false)
                .frame(
                    Frame::NONE
                        .fill(ctx.style().visuals.panel_fill)
                        .inner_margin(if compact { 12 } else { 16 }),
                )
                .show_animated(ctx, self.rail_open(wide, true), |ui| {
                    ui.visuals_mut().widgets.noninteractive.bg_stroke.color =
                        if ui.visuals().dark_mode {
                            Color32::from_white_alpha(48)
                        } else {
                            Color32::from_black_alpha(45)
                        };
                    ui.spacing_mut().item_spacing.y = if compact { 3. } else { 5. };
                    let h = if compact { 27. } else { 34. };
                    ui.horizontal(|ui| {
                        logo(ui);
                        ui.label(RichText::new("AKAI").size(24.).strong());
                        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                            ui.label(RichText::new("BETA").small().color(secondary(ui)));
                        });
                    });
                    ui.add_space(if compact { 3. } else { 10. });
                    if theme::action(ui, "+   New project", vec2(ui.available_width(), h + 4.))
                        .clicked()
                    {
                        self.dialog = Some(Dialog::Start)
                    }
                    if item(ui, "Project chat", self.show_chat, false, "✦", h) {
                        self.show_chat = true;
                        self.workspace = None;
                    }
                    ui.separator();
                    ui.label(RichText::new("WORKSPACES").small().color(secondary(ui)));
                    for (i, page) in workflow::WORKSPACES.iter().copied().enumerate() {
                        if item(
                            ui,
                            page.name(),
                            self.workspace == Some(page),
                            self.p.flow.current() == page,
                            &format!("{:02}", i + 1),
                            h,
                        ) {
                            self.show_chat = false;
                            self.workspace = Some(page);
                        }
                    }
                    ui.separator();
                    ui.label(RichText::new("TABLES").small().color(secondary(ui)));
                    if ui
                        .add_sized([ui.available_width(), h], Button::new("+   Build table"))
                        .clicked()
                    {
                        self.dialog = Some(Dialog::Build(Table::blank()))
                    }
                    ScrollArea::vertical().id_salt("nav-tables").show(ui, |ui| {
                        for (j, t) in self.p.tables.iter().enumerate() {
                            let selected =
                                !self.show_chat && self.workspace.is_none() && self.active == j;
                            if item(
                                ui,
                                &format!("{}    {}", t.name, t.rows.len()),
                                selected,
                                false,
                                "",
                                h,
                            ) {
                                self.active = j;
                                self.show_chat = false;
                                self.workspace = None;
                                self.pages.clear();
                                self.filter.clear();
                            }
                        }
                    });
                });
        }
        TopBottomPanel::bottom("status")
            .frame(
                Frame::NONE
                    .fill(ctx.style().visuals.faint_bg_color)
                    .inner_margin(8),
            )
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.label(
                        RichText::new(if self.dirty { "Unsaved" } else { "Local" })
                            .small()
                            .color(if self.dirty {
                                ui.visuals().warn_fg_color
                            } else {
                                ui.visuals().hyperlink_color
                            }),
                    );
                    if ui.small_button("Project check").clicked() {
                        self.dialog = Some(Dialog::Check(
                            self.p.save_bytes().map(|bytes| bytes.len()),
                            hardware::detect().summary(),
                        ));
                    }
                    ui.separator();
                    ui.add(
                        Label::new(RichText::new(&self.notice).small().color(secondary(ui)))
                            .truncate(),
                    )
                    .on_hover_text(&self.notice);
                });
            });
    }
}
fn logo(ui: &mut Ui) {
    let (r, _) = ui.allocate_exact_size(vec2(30., 30.), Sense::hover());
    let p = ui.painter();
    p.rect_filled(r, 9, ui.visuals().text_color());
    let c = r.center();
    for j in 0..4 {
        let a = Vec2::angled(j as f32 * std::f32::consts::FRAC_PI_2);
        let b = vec2(-a.y, a.x);
        p.add(Shape::convex_polygon(
            vec![c, c + a * 3. + b * 3., c + a * 11., c + a * 3. - b * 3.],
            ui.visuals().window_fill,
            Stroke::NONE,
        ));
    }
}
pub fn step_bar(ui: &mut Ui, step: usize, done: bool) {
    let (r, _) = ui.allocate_exact_size(vec2(ui.available_width(), 4.), Sense::hover());
    let dx = (r.width() + 5.) / 6.;
    for j in 0..6 {
        let color = if done || j + 1 < step {
            ui.visuals().text_color()
        } else if j + 1 == step {
            if ui.visuals().dark_mode {
                Color32::from_gray(166)
            } else {
                theme::LIME
            }
        } else {
            ui.visuals().window_stroke.color
        };
        ui.painter().rect_filled(
            Rect::from_min_size(r.min + vec2(j as f32 * dx, 0.), vec2(dx - 5., 4.)),
            2,
            color,
        );
    }
}
pub fn ribbon(ui: &Ui) -> f32 {
    let r = ui.available_rect_before_wrap();
    let width = (r.width() * 0.37).min(340.);
    let start = r.right() - width - 145.;
    if start < r.left() + 180. {
        return r.width() - 140.;
    }
    let center = pos2(start + width * 0.55, r.top() + 30.);
    for (offset, radius) in [(-58., 12.), (-18., 29.), (29., 17.)] {
        theme::orb(ui, center + vec2(offset, 29. - radius), radius);
    }
    start - r.left() - 12.
}
