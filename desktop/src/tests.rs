use super::*;
use std::fs;
#[test]
fn relationships_survive_rename_and_reject_dangling_delete() {
    let mut p = Project::sample(0);
    p.put(0, Some(1), vec!["AI".into()]).unwrap();
    assert_eq!(p.display(Link(0), "1"), "AI");
    assert!(p.remove(0, 1).is_err());
    assert_eq!(p.tables[0].rows.len(), 2);
    p.remove(1, 1).unwrap();
    p.remove(1, 3).unwrap();
    p.remove(0, 1).unwrap();
    p.validate().unwrap();
}
#[test]
fn custom_schema_and_invalid_edits() {
    let mut p = Project::sample(3);
    let mut t = Table::blank();
    t.name = "Films".into();
    t.fields.push(Field::new("Minutes", Count));
    p.add(t.clone()).unwrap();
    assert!(p.add(t).is_err());
    p.put(0, None, vec!["Test".into(), "100".into()]).unwrap();
    for s in ["", "-2", "3.5", "4294967296"] {
        assert!(p.put(0, Some(1), vec!["Edited".into(), s.into()]).is_err())
    }
    assert_eq!(p.tables[0].rows[0].values[0], "Test");
    assert!(p.put(0, None, vec![" test ".into(), "50".into()]).is_err());
}
#[test]
fn validate_untrusted_data() {
    for j in 0..4 {
        Project::sample(j).validate().unwrap()
    }
    let mut p = Project::sample(0);
    p.tables[1].rows[0].values[1] = "9".into();
    assert!(p.validate().is_err());
    p.tables[1].fields[1].kind = Link(usize::MAX);
    assert!(p.validate().is_err());
    p.tables[1].fields.clear();
    assert!(p.validate().is_err())
}
#[test]
fn save_reopen_no_overwrite() {
    let path = std::env::temp_dir().join(format!("akai-test-{}.json", std::process::id()));
    let p = Project::sample(0);
    p.save(&path).unwrap();
    assert!(Project::sample(3).save(&path).is_err());
    assert_eq!(
        serde_json::to_vec(&p).unwrap(),
        serde_json::to_vec(&Project::open(&path).unwrap()).unwrap()
    );
    fs::write(&path, b"{}").unwrap();
    assert!(Project::open(&path).is_err());
    fs::remove_file(path).unwrap()
}
pub(crate) fn frame(ctx: &Context, app: &mut Studio, events: Vec<Event>) -> Vec<(String, Pos2)> {
    let input = RawInput {
        screen_rect: Some(Rect::from_min_size(Pos2::ZERO, vec2(820., 560.))),
        events,
        ..Default::default()
    };
    let out = ctx.run(input, |c| app.ui(c));
    out.shapes
        .into_iter()
        .filter_map(|s| {
            if let epaint::Shape::Text(t) = s.shape {
                Some((
                    t.galley.text().to_string(),
                    t.visual_bounding_rect().center(),
                ))
            } else {
                None
            }
        })
        .collect()
}
pub(crate) fn click(ctx: &Context, app: &mut Studio, label: &str) {
    for _ in 0..3 {
        frame(ctx, app, vec![]);
    }
    let items = frame(ctx, app, vec![]);
    let pos = items
        .iter()
        .find(|(s, _)| s.trim_start_matches('+').trim() == label)
        .unwrap_or_else(|| panic!("{label} absent: {items:?}"))
        .1;
    for pressed in [true, false] {
        frame(
            ctx,
            app,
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
#[test]
fn desktop_navigation() {
    let ctx = Context::default();
    let mut app = Studio::default();
    click(&ctx, &mut app, "Add record");
    assert!(matches!(app.dialog, Some(Dialog::Record(..))));
    click(&ctx, &mut app, "Apply");
    assert!(!app.error.is_empty());
    click(&ctx, &mut app, "Cancel");
    click(&ctx, &mut app, "Machine learning");
    assert_eq!(app.active, 0);
    click(&ctx, &mut app, "Build table");
    assert!(matches!(app.dialog, Some(Dialog::Build(_))));
    click(&ctx, &mut app, "Field");
    click(&ctx, &mut app, "Cancel");
    click(&ctx, &mut app, "New project");
    click(&ctx, &mut app, "Blank project  /  Define your own tables");
    assert!(app.p.tables.is_empty())
}
