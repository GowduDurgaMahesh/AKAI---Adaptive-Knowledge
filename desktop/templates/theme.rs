//! Shared studio and exported tracker surfaces. Motion uses elapsed time, never a frame counter.
use eframe::egui::*;
pub const INK: Color32 = Color32::from_rgb(16, 20, 17);
pub const LIME: Color32 = Color32::from_rgb(207, 237, 0);
pub const PAPER: Color32 = Color32::from_rgb(252, 252, 251);
pub const MIST: Color32 = Color32::from_rgb(241, 243, 239);
pub const EDGE: Color32 = Color32::from_rgb(210, 214, 204);
pub const GREEN: Color32 = Color32::from_rgb(61, 82, 4);
pub const ERROR: Color32 = Color32::from_rgb(161, 36, 25);
pub const WARN: Color32 = Color32::from_rgb(127, 71, 0);

// The Windows desktop follows the system's local civil time, including time-zone changes.
#[cfg(windows)]
fn clock() -> (u32, u32) {
    #[link(name = "kernel32")]
    extern "system" {
        fn GetLocalTime(time: *mut [u16; 8]);
    }
    let mut time = [0u16; 8];
    // SAFETY: SYSTEMTIME is eight consecutive WORDs, written synchronously.
    unsafe { GetLocalTime(&mut time) };
    (time[4].into(), time[6].into())
}
#[cfg(unix)]
fn clock() -> (u32, u32) {
    let mut tm = std::mem::MaybeUninit::<libc::tm>::uninit();
    // SAFETY: localtime_r writes to our private buffer. Only read it on success.
    unsafe {
        let now = libc::time(std::ptr::null_mut());
        if libc::localtime_r(&now, tm.as_mut_ptr()).is_null() {
            return (12, 0);
        }
        let t = tm.assume_init();
        (t.tm_hour as u32, t.tm_sec as u32)
    }
}
pub fn scheduled(ctx: &Context) -> Visuals {
    let (hour, second) = clock();
    #[cfg(test)]
    let hour = ctx
        .data(|data| data.get_temp::<u32>(Id::new("test-local-hour")))
        .unwrap_or(hour);
    // Idle windows also pick up clock changes, without a continuous animation loop.
    ctx.request_repaint_after(std::time::Duration::from_secs((60 - second.min(59)).into()));
    visuals(hour)
}
pub fn visuals(hour: u32) -> Visuals {
    let mut v = Visuals::light();
    if !(6..18).contains(&hour) {
        let gray = Color32::from_gray;
        v = Visuals::dark();
        v.panel_fill = gray(19);
        v.window_fill = gray(29);
        v.extreme_bg_color = gray(11);
        v.faint_bg_color = gray(34);
        v.code_bg_color = gray(39);
        v.hyperlink_color = gray(221);
        v.warn_fg_color = gray(234);
        v.error_fg_color = Color32::WHITE;
        v.selection.bg_fill = gray(82);
        v.selection.stroke = Stroke::new(1_f32, gray(248));
        v.window_corner_radius = 14.into();
        v.window_stroke = Stroke::new(1_f32, gray(86));
        for (w, bg, line) in [
            (&mut v.widgets.noninteractive, 19, 66),
            (&mut v.widgets.inactive, 44, 78),
            (&mut v.widgets.hovered, 63, 174),
            (&mut v.widgets.active, 78, 243),
            (&mut v.widgets.open, 64, 181),
        ] {
            w.bg_fill = gray(bg);
            w.weak_bg_fill = gray(bg);
            w.corner_radius = 8.into();
            w.bg_stroke = Stroke::new(1_f32, gray(line));
            w.fg_stroke.color = gray(243);
        }
        v.text_cursor.stroke.color = gray(245);
        return v;
    }
    v.text_cursor.stroke.color = INK;
    v.panel_fill = PAPER;
    v.window_fill = Color32::WHITE;
    v.extreme_bg_color = MIST;
    v.faint_bg_color = MIST;
    v.code_bg_color = MIST;
    v.hyperlink_color = GREEN;
    v.warn_fg_color = WARN;
    v.error_fg_color = ERROR;
    v.selection.bg_fill = LIME;
    v.selection.stroke = Stroke::new(1_f32, INK);
    v.window_corner_radius = 14.into();
    v.window_stroke = Stroke::new(1_f32, EDGE);
    for (w, bg, outline) in [
        (&mut v.widgets.noninteractive, PAPER, EDGE),
        (&mut v.widgets.inactive, MIST, EDGE),
        (
            &mut v.widgets.hovered,
            Color32::from_rgb(238, 248, 174),
            GREEN,
        ),
        (&mut v.widgets.active, LIME, INK),
        (&mut v.widgets.open, LIME, GREEN),
    ] {
        w.bg_fill = bg;
        w.weak_bg_fill = bg;
        w.corner_radius = 8.into();
        w.bg_stroke = Stroke::new(1_f32, outline);
        w.fg_stroke.color = INK;
    }
    v
}
pub fn orb(ui: &Ui, c: Pos2, r: f32) {
    paint_orb(ui.painter(), ui.visuals().dark_mode, c, r);
}
fn paint_orb(p: &Painter, night: bool, c: Pos2, r: f32) {
    // Offset the highlight towards the upper right. Each ring shares its vertices.
    let mut m = Mesh::default();
    const N: u32 = 32;
    for (i, (scale, color)) in [
        (0., [244, 255, 153]),
        (0.26, [222, 247, 42]),
        (0.69, [202, 230, 0]),
        (0.94, [183, 207, 0]),
        (1., [175, 198, 0]),
    ]
    .into_iter()
    .enumerate()
    {
        let center = c + vec2(0.27, -0.35) * r * (1. - scale);
        for j in 0..N {
            m.colored_vertex(
                center + Vec2::angled(std::f32::consts::TAU * j as f32 / N as f32) * r * scale,
                if night {
                    Color32::from_gray([255, 207, 123, 74, 87][i])
                } else {
                    Color32::from_rgb(color[0], color[1], color[2])
                },
            );
            if i > 0 {
                let a = (i as u32 - 1) * N + j;
                let b = (i as u32 - 1) * N + (j + 1) % N;
                m.add_triangle(a, b, a + N);
                m.add_triangle(b, b + N, a + N);
            }
        }
    }
    p.add(m);
}
const DURATION: f64 = 0.62;
fn edge(t: f32, age: f64) -> f32 {
    let phase = (age / DURATION).clamp(0., 1.) as f32;
    let wave = (phase * std::f32::consts::PI).sin() * (1. - phase);
    // Pull the middle of the panel inward, then let the crest travel down.
    let pull = 78. * wave * (1. - ((t - 0.5) * 2.5).powi(2)).max(0.).powi(2);
    9. * (t * 7. - 0.8).sin() + 11. * wave * (t * 10. - phase * 9.).sin() - pull
}
fn front(y: f32, t: f32, leading: bool) -> f32 {
    let offset = if leading { 0. } else { 0.34 };
    let u = ((t - offset) / 0.56).clamp(0., 1.);
    let travel = u * u * (3. - 2. * u);
    let wave =
        (y * 10. - 11. * t + if leading { 3. } else { 0. }).sin() + 0.45 * (y * 17. + 7. * t).sin();
    1.24 * travel + 0.1 * wave * (std::f32::consts::PI * t).sin().powi(2)
}
fn sweep(ctx: &Context, r: Rect, t: f32, night: bool) {
    if !r.is_positive() {
        return;
    }
    let p = ctx
        .layer_painter(LayerId::new(Order::Foreground, Id::new("liquid-sweep")))
        .with_clip_rect(r);
    let mut mesh = Mesh::default();
    let x = |v: f32| r.left() + v * r.width();
    for j in 0..=80 {
        let y = j as f32 / 80.;
        let color = if night {
            Color32::from_gray(232 - (80. * y) as u8)
        } else {
            Color32::from_rgb(
                222 - (40. * y) as u8,
                245 - (39. * y) as u8,
                (53. * (1. - y).powi(3)) as u8,
            )
        };
        for side in [false, true] {
            mesh.colored_vertex(pos2(x(front(y, t, side)), r.top() + y * r.height()), color);
        }
        let a = j * 2;
        if j > 0 {
            mesh.add_triangle(a - 2, a - 1, a);
            mesh.add_triangle(a - 1, a + 1, a);
        }
    }
    p.add(mesh);
    let size = (std::f32::consts::PI * t).sin().powi(2) * r.width().min(r.height());
    for i in 0..16 {
        let leading = i % 2 == 0;
        let y = 0.06 + (i as f32 * 0.357) % 0.86;
        let dx = size * (0.05 + 0.04 * (i % 3) as f32) * if leading { 1. } else { -1. };
        let point = pos2(x(front(y, t, leading)) + dx, r.top() + y * r.height());
        p.circle_filled(
            point,
            size * (0.005 + 0.003 * (i % 4) as f32),
            if night { Color32::LIGHT_GRAY } else { LIME },
        );
    }
    let cx = x((front(0.88, t, true) + front(0.88, t, false)) * 0.5);
    let radius = size * 0.16;
    for (dx, dy, k) in [(-1.21, 0.1, 0.5), (1.21, 0.1, 0.5), (0., 0.88, 1.)] {
        paint_orb(
            &p,
            night,
            pos2(cx + dx * radius, r.bottom() - dy * radius),
            k * radius,
        );
    }
}
pub fn liquid(ui: &Ui, view: Id) {
    let ctx = ui.ctx();
    let now = ctx.input(|i| i.time);
    let age = ctx.data_mut(|data| {
        let state = data.get_temp_mut_or_insert_with(Id::new("liquid-view"), || (view, now - 1.));
        if state.0 != view {
            *state = (view, now);
        }
        now - state.1
    });
    if age < DURATION {
        let mut area = ctx.screen_rect();
        area.min.x = ui.max_rect().right();
        sweep(ctx, area, (age / DURATION) as f32, ui.visuals().dark_mode);
        ctx.request_repaint();
    }
    let r = ui.max_rect().expand2(vec2(40., 40.));
    let right = ui.max_rect().right() + 15.;
    let p = ui.painter();
    let mut m = Mesh::default();
    for j in 0..=56 {
        let t = j as f32 / 56.;
        let y = r.top() + t * r.height();
        let color = if ui.visuals().dark_mode {
            Color32::from_gray(48 - (20. * t) as u8)
        } else {
            Color32::from_rgb(
                222 - (24. * t) as u8,
                244 - (18. * t) as u8,
                (57. * (1. - t).powi(5)) as u8,
            )
        };
        m.colored_vertex(pos2(r.left(), y), color);
        m.colored_vertex(pos2(right + edge(t, age), y), color);
        let a = j * 2;
        if j > 0 {
            m.add_triangle(a - 2, a - 1, a);
            m.add_triangle(a - 1, a + 1, a);
        }
    }
    p.add(m);
    let w = ui.max_rect().width();
    let x = ui.max_rect().left();
    let y = ui.max_rect().bottom() + 9.;
    for (dx, dy, radius) in [
        (0.49, 0.126, 0.251),
        (0.17, 0.013, 0.113),
        (0.83, 0.01, 0.127),
    ] {
        orb(ui, pos2(x + w * dx, y - w * dy), w * radius);
    }
}
/// Paint behind the ordinary button so keyboard focus, labels and hit areas stay native.
pub fn action(ui: &mut Ui, label: &str, minimum: Vec2) -> Response {
    let layer = ui.painter().add(Shape::Noop);
    let response = ui.add(
        Button::new(
            RichText::new(label)
                .strong()
                .color(ui.visuals().window_fill),
        )
        .min_size(minimum)
        .fill(Color32::TRANSPARENT)
        .stroke(Stroke::NONE),
    );
    let engaged = response.enabled() && (response.hovered() || response.has_focus());
    let amount = ui
        .ctx()
        .animate_bool_with_time(response.id.with(("wave", label)), engaged, 0.23);
    let down = response.is_pointer_button_down_on() && response.enabled();
    let rect = response.rect.shrink(if down { 1.5 } else { 0. });
    let mut shapes = vec![Shape::rect_filled(rect, 8, ui.visuals().text_color())];
    if amount > 0. {
        let fill = if ui.visuals().dark_mode {
            Color32::from_gray(201)
        } else {
            GREEN
        };
        let mut wave = rect;
        wave.min.y = rect.bottom() - rect.height() * amount;
        shapes.push(Shape::rect_filled(wave, 8, fill));
    }
    if response.has_focus() {
        shapes.push(Shape::rect_stroke(
            rect.expand(2.),
            10,
            Stroke::new(1.5_f32, ui.visuals().text_color()),
            StrokeKind::Outside,
        ));
    }
    ui.painter().set(layer, Shape::Vec(shapes));
    response
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn automatic_local_schedule() {
        for hour in 0..24 {
            let v = visuals(hour);
            assert_eq!(v.dark_mode, hour <= 5 || hour >= 18);
            if v.dark_mode {
                for c in [
                    v.panel_fill,
                    v.window_fill,
                    v.selection.bg_fill,
                    v.warn_fg_color,
                    v.error_fg_color,
                    v.hyperlink_color,
                    v.text_color(),
                    v.text_cursor.stroke.color,
                ] {
                    assert_eq!(c.r(), c.g());
                    assert_eq!(c.r(), c.b());
                }
            } else {
                assert_eq!(v.selection.bg_fill, LIME);
            }
        }
    }
    #[test]
    fn flood_travels_across_workspace_and_clears_it() {
        for j in 0..=80 {
            let y = j as f32 / 80.;
            assert_eq!(front(y, 0., true), 0.);
            assert!(front(y, 0.49, true) > 1.);
            assert!(front(y, 0.49, false) < 0.4);
            assert!(front(y, 1., false) > 1.);
        }
        assert!((front(0.1, 0.34, true) - front(0.45, 0.34, true)).abs() > 0.05);
    }
    #[test]
    fn wave_pulls_inward_and_settles_inside_panel() {
        assert!(edge(0.5, 0.22) < -30.);
        for j in 0..=56 {
            let t = j as f32 / 56.;
            assert_eq!(edge(t, DURATION), edge(t, 50.));
            for k in 0..=100 {
                assert!((-64.0..16.).contains(&edge(t, k as f64 / 100.)));
            }
        }
    }
    #[test]
    fn light_surfaces_keep_ink_and_status_text_legible() {
        let v = visuals(12);
        assert!(!v.dark_mode);
        let lum = |c: Color32| {
            let [r, g, b, _] = Rgba::from(c).to_array();
            0.2126 * r + 0.7152 * g + 0.0722 * b
        };
        for bg in [PAPER, MIST, LIME] {
            for fg in [INK, GREEN, ERROR, WARN] {
                assert!((lum(bg) + 0.05) / (lum(fg) + 0.05) >= 4.5);
            }
        }
    }
}
