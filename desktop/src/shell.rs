use super::*;
pub const CANVAS: Color32 = Color32::from_rgb(24, 19, 31);
const RAIL: Color32 = Color32::from_rgb(16, 13, 22);
const SUB: Color32 = Color32::from_rgb(183, 168, 198);
const LINE: Color32 = Color32::from_rgb(65, 52, 78);
pub fn style(ctx: &Context, compact: bool) {
    let mut style = (*ctx.style()).clone();
    style.spacing.item_spacing = if compact {
        vec2(7., 6.)
    } else {
        vec2(10., 10.)
    };
    style.spacing.button_padding = if compact { vec2(9., 6.) } else { vec2(13., 8.) };
    let mut v = Visuals::dark();
    v.panel_fill = CANVAS;
    v.window_fill = Color32::from_rgb(36, 28, 46);
    v.extreme_bg_color = RAIL;
    v.hyperlink_color = Color32::from_rgb(205, 171, 255);
    v.selection.bg_fill = PLUM;
    v.selection.stroke = Stroke::new(1_f32, ACCENT);
    v.window_corner_radius = 14.into();
    v.widgets.noninteractive.bg_stroke = Stroke::new(1_f32, LINE);
    for (w, bg) in [
        (&mut v.widgets.inactive, [53, 42, 66]),
        (&mut v.widgets.hovered, [80, 55, 100]),
        (&mut v.widgets.active, [98, 63, 124]),
    ] {
        w.bg_fill = Color32::from_rgb(bg[0], bg[1], bg[2]);
        w.weak_bg_fill = w.bg_fill;
        w.corner_radius = 8.into();
        w.fg_stroke.color = Color32::from_rgb(248, 242, 255);
    }
    v.widgets.noninteractive.fg_stroke.color = Color32::from_rgb(236, 228, 245);
    style.visuals = v;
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
                Color32::from_rgb(66, 41, 86)
            } else {
                Color32::from_rgb(42, 33, 54)
            },
        );
    }
    if current {
        painter.circle_filled(pos2(rect.right() - 10., rect.center().y), 3., ACCENT);
    }
    let color = if selected {
        Color32::WHITE
    } else if current {
        ACCENT
    } else {
        Color32::from_rgb(222, 212, 231)
    };
    let mut x = rect.left() + 9.;
    if prefix == "✦" {
        let origin = pos2(x + 7., rect.center().y);
        painter.rect_stroke(
            Rect::from_center_size(origin, vec2(15., 12.)),
            4,
            Stroke::new(1.4_f32, ACCENT),
            StrokeKind::Inside,
        );
        for k in [-3., 0., 3.] {
            painter.circle_filled(origin + vec2(k, 0.), 0.9, ACCENT);
        }
        x += 25.;
    } else if !prefix.is_empty() {
        painter.text(
            pos2(x, rect.center().y),
            Align2::LEFT_CENTER,
            prefix,
            FontId::proportional(12.),
            if current { ACCENT } else { SUB },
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
                SUB,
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
impl Studio {
    pub fn shell(&mut self, ctx: &Context, compact: bool) {
        if self.dialog.is_none() && ctx.input_mut(|i| i.consume_key(Modifiers::CTRL, Key::B)) {
            self.hide_nav = !self.hide_nav;
        }
        if !self.hide_nav {
            SidePanel::left("nav")
                .exact_width(if compact { 205. } else { 242. })
                .resizable(false)
                .frame(
                    Frame::NONE
                        .fill(RAIL)
                        .inner_margin(if compact { 12 } else { 16 }),
                )
                .show(ctx, |ui| {
                    ui.spacing_mut().item_spacing.y = if compact { 3. } else { 5. };
                    let h = if compact { 27. } else { 34. };
                    ui.horizontal(|ui| {
                        logo(ui);
                        ui.label(RichText::new("AKAI").size(24.).strong());
                        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                            ui.label(RichText::new("BETA 90").small().color(SUB));
                        });
                    });
                    ui.add_space(if compact { 3. } else { 10. });
                    if ui
                        .add_sized(
                            [ui.available_width(), h + 4.],
                            Button::new(RichText::new("+   New project").color(Color32::WHITE))
                                .fill(PLUM),
                        )
                        .clicked()
                    {
                        self.dialog = Some(Dialog::Start)
                    }
                    if item(ui, "Project chat", self.show_chat, false, "✦", h) {
                        self.show_chat = true;
                        self.workspace = None;
                    }
                    ui.separator();
                    ui.label(RichText::new("WORKSPACES").small().color(SUB));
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
                    ui.label(RichText::new("TABLES").small().color(SUB));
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
        TopBottomPanel::top("project-bar")
            .frame(
                Frame::NONE
                    .fill(CANVAS)
                    .inner_margin(if compact { 10 } else { 16 }),
            )
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    if ui
                        .button(if self.hide_nav {
                            "Show sidebar"
                        } else {
                            "Hide sidebar"
                        })
                        .on_hover_text("Ctrl+B")
                        .clicked()
                    {
                        self.hide_nav = !self.hide_nav;
                    }
                    if !compact {
                        ui.label(RichText::new("PROJECT").small().color(SUB));
                    }
                    let mut name = self.p.name.clone();
                    let width = (ui.available_width() - 260.).clamp(108., 320.);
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
                        if ui.button("Save a copy").clicked() {
                            if let Err(e) = self.save() {
                                self.notice = e
                            }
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
        TopBottomPanel::bottom("status")
            .frame(Frame::NONE.fill(RAIL).inner_margin(8))
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.label(
                        RichText::new(if self.dirty { "Unsaved" } else { "Local" })
                            .small()
                            .color(if self.dirty {
                                Color32::from_rgb(255, 195, 116)
                            } else {
                                Color32::from_rgb(134, 221, 191)
                            }),
                    );
                    if ui.small_button("Project check").clicked() {
                        self.dialog = Some(Dialog::Check(
                            self.p.save_bytes().map(|bytes| bytes.len()),
                            hardware::detect().summary(),
                        ));
                    }
                    ui.separator();
                    ui.add(Label::new(RichText::new(&self.notice).small().color(SUB)).truncate())
                        .on_hover_text(&self.notice);
                });
            });
    }
}
fn logo(ui: &mut Ui) {
    let (r, _) = ui.allocate_exact_size(vec2(30., 30.), Sense::hover());
    let p = ui.painter();
    p.rect_filled(r, 9, PLUM);
    let c = r.center();
    for j in 0..4 {
        let a = Vec2::angled(j as f32 * std::f32::consts::FRAC_PI_2);
        let b = vec2(-a.y, a.x);
        p.add(Shape::convex_polygon(
            vec![c, c + a * 3. + b * 3., c + a * 11., c + a * 3. - b * 3.],
            Color32::WHITE,
            Stroke::NONE,
        ));
    }
}
pub fn step_bar(ui: &mut Ui, step: usize, done: bool) {
    let (r, _) = ui.allocate_exact_size(vec2(ui.available_width(), 4.), Sense::hover());
    let dx = (r.width() + 5.) / 6.;
    for j in 0..6 {
        let color = if done || j + 1 < step {
            Color32::from_rgb(156, 89, 198)
        } else if j + 1 == step {
            ACCENT
        } else {
            LINE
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
    for j in 0..13 {
        let points = (0..=64)
            .map(|i| {
                let t = i as f32 / 64.;
                pos2(
                    start + t * width,
                    r.top()
                        + 28.
                        + (t * 6.5 + j as f32 * 0.14).sin() * 16.
                        + (j as f32 - 6.) * 1.65,
                )
            })
            .collect();
        ui.painter().add(Shape::line(
            points,
            Stroke::new(1_f32, Color32::from_rgba_unmultiplied(204, 134, 255, 38)),
        ));
    }
    start - r.left() - 12.
}
