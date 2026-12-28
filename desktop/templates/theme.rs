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
pub fn visuals() -> Visuals {
    let mut v = Visuals::light();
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
pub fn orb(p: &Painter, c: Pos2, r: f32) {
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
                Color32::from_rgb(color[0], color[1], color[2]),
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
        ctx.request_repaint_after(std::time::Duration::from_millis(20));
    }
    let r = ui.max_rect().expand2(vec2(40., 40.));
    let right = ui.max_rect().right() + 15.;
    let p = ui.painter();
    let mut m = Mesh::default();
    for j in 0..=56 {
        let t = j as f32 / 56.;
        let y = r.top() + t * r.height();
        let color = Color32::from_rgb(
            222 - (24. * t) as u8,
            244 - (18. * t) as u8,
            (57. * (1. - t).powi(5)) as u8,
        );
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
        orb(p, pos2(x + w * dx, y - w * dy), w * radius);
    }
}
#[cfg(test)]
mod tests {
    use super::*;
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
        let v = visuals();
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
