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

#[test]
fn shell_controls_fit_at_laptop_and_compact_sizes() {
    let ctx = Context::default();
    let mut app = Studio::default();
    for size in [vec2(1366., 768.), vec2(820., 560.), vec2(1100., 700.)] {
        let mut seen = Vec::new();
        for _ in 0..5 {
            seen.clear();
            let output = ctx.run(
                RawInput {
                    screen_rect: Some(Rect::from_min_size(Pos2::ZERO, size)),
                    ..Default::default()
                },
                |ctx| app.ui(ctx),
            );
            for shape in output.shapes {
                if let epaint::Shape::Text(t) = shape.shape {
                    let label = t.galley.text().to_owned();
                    let bounds = t.visual_bounding_rect();
                    if shape.clip_rect.contains(bounds.center())
                        && Rect::from_min_size(Pos2::ZERO, size).contains_rect(bounds)
                    {
                        seen.push(label);
                    }
                }
            }
        }
        for label in [
            "BETA",
            "Project history",
            "Save a copy",
            "Projects",
            "Workspace",
            "Project chat",
            "Security & Privacy",
            "Final Delivery",
            "Subjects",
            "Edit table",
            "Submitted",
            "Train a classifier",
        ] {
            assert!(seen.iter().any(|s| s == label), "{label} outside {size:?}");
        }
    }
}
#[test]
fn focus_mode_preserves_project_and_search() {
    let ctx = Context::default();
    let mut app = Studio {
        filter: "routing".into(),
        ..Default::default()
    };
    let original = serde_json::to_vec(&app.p).unwrap();
    click(&ctx, &mut app, "Workspace");
    assert!(app.hide_nav);
    let labels = frame(&ctx, &mut app, vec![]);
    assert!(labels.iter().any(|(text, _)| text == "1 of 3 records"));
    assert!(!labels.iter().any(|(text, _)| text == "Coordinator"));
    click(&ctx, &mut app, "Workspace");
    assert_eq!(app.filter, "routing");
    click(&ctx, &mut app, "Clear");
    assert!(app.filter.is_empty() && !app.hide_nav && !app.dirty);
    assert_eq!(original, serde_json::to_vec(&app.p).unwrap());
}
#[test]
fn search_finds_computed_values_and_keeps_full_totals() {
    let ctx = Context::default();
    let mut app = Studio::default();
    crate::calc::apply(
        &mut app.p,
        "Assignments | Doubled | add | Minutes | Minutes | - | true",
    )
    .unwrap();
    app.filter = "90".into();
    let mut labels = vec![];
    for _ in 0..4 {
        labels = frame(&ctx, &mut app, vec![]);
    }
    assert!(labels.iter().any(|(text, _)| text == "Train a classifier"));
    assert!(labels.iter().any(|(text, _)| text == "1 of 3 records"));
    assert!(labels
        .iter()
        .any(|(text, _)| text.contains("All rows · 190")));
}

#[test]
fn portable_table_links_remap_ids_and_exclude_calculated_columns() {
    let mut p = Project::sample(0);
    crate::calc::apply(
        &mut p,
        "Assignments | Double | add | Minutes | Minutes | - | true",
    )
    .unwrap();
    let mut dest = p.clone();
    for t in &mut dest.tables {
        t.rows.clear()
    }
    let mut source = p.clone();
    source.tables[0].rows[0].id = 42;
    for r in &mut source.tables[1].rows {
        if r.values[1] == "1" {
            r.values[1] = "42".into()
        }
    }
    source.validate().unwrap();
    let restored = transfer::round_trip(&source, dest, 2);
    assert_eq!(restored.tables[1].rows[0].values[1], "1");
    assert_eq!(restored.tables[1].rows[0].values.len(), 4);
    assert_eq!(
        restored.tables[1].columns[0]
            .calc
            .value(&restored.tables[1].rows[0].values),
        Some(90)
    );
}

#[test]
fn transfer_ui_confirms_reviewed_bytes_only() {
    let root = std::env::temp_dir().join(format!("akai-transfer-ui-{}", std::process::id()));
    let dir = root.join("Transfers");
    fs::create_dir_all(&dir).unwrap();
    let path = dir.join("fictional.csv");
    fs::write(
        &path,
        "Name,Subject,Minutes,Submitted\nPractice,Machine learning,10,false",
    )
    .unwrap();
    let mut app = Studio {
        test_folder: Some(root.clone()),
        ..Default::default()
    };
    let ctx = Context::default();
    click(&ctx, &mut app, "Import / Export");
    click(&ctx, &mut app, "fictional.csv");
    assert_eq!(app.p.tables[1].rows.len(), 3);
    fs::write(&path, "corrupt").unwrap();
    click(&ctx, &mut app, "Confirm append");
    assert_eq!(app.p.tables[1].rows[3].values[0], "Practice");
    assert!(app.dirty && app.dialog.is_none());
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn invalid_batch_leaves_prior_rows_and_approval_state_untouched() {
    use crate::transfer::Tracker;
    let mut p = Project::sample(0);
    crate::rules::apply(&mut p, "Assignments | Minutes | 1..60").unwrap();
    let original = serde_json::to_vec(&p).unwrap();
    for bad in [
        ["Too long", "1", "90", "false"],
        ["Unknown", "99", "1", "false"],
        ["practice", "1", "1", "false"],
        ["Wrong", "1", "1", "yes"],
    ] {
        let rows = vec![
            ["Practice", "1", "10", "false"].map(String::from).to_vec(),
            bad.map(String::from).to_vec(),
        ];
        assert!(p.appended(1, rows).is_err());
        assert_eq!(original, serde_json::to_vec(&p).unwrap());
    }
}

#[test]
#[ignore = "manual headless performance measurement"]
fn large_tracker_benchmark() {
    let mut app = Studio::default();
    app.p.tables[1].rows = (1..=10000)
        .map(|id| Row {
            id,
            values: vec![
                format!("Task {id:05}"),
                "1".into(),
                "45".into(),
                "false".into(),
            ],
        })
        .collect();
    app.p.validate().unwrap();
    let ctx = Context::default();
    for q in ["", "", "Task 09999", "Task 09999"] {
        app.filter = q.into();
        let now = Instant::now();
        let labels = frame(&ctx, &mut app, vec![]);
        eprintln!("query={q:?} {:?} labels={}", now.elapsed(), labels.len());
        if !q.is_empty() {
            assert!(labels.iter().any(|(s, _)| s == "Task 09999"));
        }
    }
    let now = Instant::now();
    app.p
        .put(
            1,
            Some(9999),
            vec!["Updated".into(), "1".into(), "45".into(), "true".into()],
        )
        .unwrap();
    eprintln!("edit {:?}", now.elapsed());
    if let Ok(s) = fs::read_to_string("/proc/self/status") {
        eprintln!("{:?}", s.lines().find(|l| l.starts_with("VmHWM:")));
    }
}

#[test]
fn paging_search_edit_and_last_partial_page() {
    let mut app = Studio::default();
    let ctx = Context::default();
    app.p.tables[1].rows = (1..=103)
        .map(|id| Row {
            id,
            values: vec![
                format!("Task {id:03}"),
                "1".into(),
                "45".into(),
                "false".into(),
            ],
        })
        .collect();
    crate::calc::apply(
        &mut app.p,
        "Assignments | Doubled | add | Minutes | Minutes | - | true",
    )
    .unwrap();
    click(&ctx, &mut app, "Next");
    assert!(frame(&ctx, &mut app, vec![])
        .iter()
        .any(|(s, _)| s == "Task 051"));
    click(&ctx, &mut app, "Last");
    let labels = frame(&ctx, &mut app, vec![]);
    assert!(labels.iter().any(|(s, _)| s == "101–103 of 103"));
    assert!(labels.iter().any(|(s, _)| s == "Task 103"));
    click(&ctx, &mut app, "Previous");
    click(&ctx, &mut app, "First");
    assert!(frame(&ctx, &mut app, vec![])
        .iter()
        .any(|(s, _)| s == "Task 001"));
    app.filter = "task 103".into();
    let labels = frame(&ctx, &mut app, vec![]);
    assert!(labels.iter().any(|(s, _)| s == "Task 103"));
    assert_eq!(app.pages.totals, vec![(9270, 0)]);
    app.p
        .put(
            1,
            Some(103),
            vec!["Updated".into(), "1".into(), "10".into(), "true".into()],
        )
        .unwrap();
    app.changed();
    frame(&ctx, &mut app, vec![]);
    assert_eq!(app.pages.count(), 0);
    assert_eq!(app.pages.totals, vec![(9200, 0)]);
}

#[test]
fn rejected_row_edits_and_inserts_leave_project_intact() {
    let mut p = Project::sample(0);
    let original = serde_json::to_vec(&p).unwrap();
    for id in [Some(2), None, Some(999)] {
        assert!(p.put(1, id, p.tables[1].rows[0].values.clone()).is_err());
        assert_eq!(serde_json::to_vec(&p).unwrap(), original);
    }
}

#[test]
fn beta_panel_saves_and_restores_after_restart() {
    let root = std::env::temp_dir().join(format!("akai-beta-ui-{}", std::process::id()));
    fs::create_dir(&root).unwrap();
    let ctx = Context::default();
    let mut app = Studio {
        test_folder: Some(root.clone()),
        ..Default::default()
    };
    app.p
        .put(0, Some(1), vec!["Fictional subject".into()])
        .unwrap();
    app.changed();
    click(&ctx, &mut app, "Project check");
    assert!(matches!(app.dialog, Some(Dialog::Check(Ok(_), _))));
    assert_eq!(fs::read_dir(&root).unwrap().count(), 0);
    click(&ctx, &mut app, "Save verified copy");
    assert!(!app.dirty && app.dialog.is_none());
    drop(app);
    let mut reopened = Studio {
        test_folder: Some(root.clone()),
        ..Default::default()
    };
    let ctx = Context::default();
    click(&ctx, &mut reopened, "Project history");
    click(&ctx, &mut reopened, "Preview latest valid");
    click(&ctx, &mut reopened, "Restore this version");
    assert_eq!(reopened.p.display(Link(0), "1"), "Fictional subject");
    assert!(!reopened.history.enabled && !reopened.dirty);
    fs::remove_dir_all(root).unwrap();
}
#[test]
fn beta_panel_blocks_invalid_data_and_keeps_failed_saves_open() {
    let ctx = Context::default();
    let mut app = Studio {
        test_folder: Some(std::env::current_exe().unwrap()),
        ..Default::default()
    };
    app.p.name.clear();
    app.changed();
    click(&ctx, &mut app, "Project check");
    assert!(matches!(app.dialog, Some(Dialog::Check(Err(_), _))));
    assert!(!frame(&ctx, &mut app, vec![])
        .iter()
        .any(|(s, _)| s == "Save verified copy"));
    click(&ctx, &mut app, "Close");
    app.p.name = "Study planner".into();
    click(&ctx, &mut app, "Project check");
    click(&ctx, &mut app, "Save verified copy");
    assert!(app.dirty && !app.error.is_empty() && app.dialog.is_some());
}

#[test]
fn clock_switches_open_studio_without_changing_project() {
    let ctx = Context::default();
    let mut app = Studio::default();
    let before = app.p.save_bytes().unwrap();
    for hour in [17u32, 18, 23, 0, 5, 6] {
        ctx.data_mut(|data| data.insert_temp(Id::new("test-local-hour"), hour));
        let night = !(6..18).contains(&hour);
        for page in std::iter::once(None).chain(workflow::WORKSPACES.into_iter().map(Some)) {
            app.workspace = page;
            let out = ctx.run(
                RawInput {
                    screen_rect: Some(Rect::from_min_size(Pos2::ZERO, vec2(820., 560.))),
                    ..Default::default()
                },
                |c| app.ui(c),
            );
            assert_eq!(ctx.style().visuals.dark_mode, night);
            let mut lime = false;
            for cp in ctx.tessellate(out.shapes, out.pixels_per_point) {
                if let epaint::Primitive::Mesh(m) = cp.primitive {
                    for vertex in m.vertices {
                        let c = vertex.color;
                        lime |= c == theme::LIME;
                        if night {
                            assert!(c.r() == c.g() && c.g() == c.b(), "{page:?} {c:?}");
                        }
                    }
                }
            }
            if !night && page.is_none() {
                assert!(lime);
            }
        }
    }
    assert_eq!(app.p.save_bytes().unwrap(), before);
}

#[test]
fn saved_button_requires_verified_copy_and_resets_on_edit() {
    let root = std::env::temp_dir().join(format!("akai-save-button-{}", std::process::id()));
    fs::create_dir(&root).unwrap();
    let ctx = Context::default();
    let mut app = Studio {
        test_folder: Some(root.clone()),
        ..Default::default()
    };
    let saved = |app: &mut Studio| frame(&ctx, app, vec![]).iter().any(|(s, _)| s == "✓ Saved");
    click(&ctx, &mut app, "Save a copy");
    assert!(saved(&mut app));
    app.changed();
    assert!(!saved(&mut app));
    app.test_folder = Some(std::env::current_exe().unwrap());
    click(&ctx, &mut app, "Save a copy");
    assert!(!saved(&mut app));
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn chat_home_keeps_projects_left_and_tools_right() {
    let root = std::env::temp_dir().join(format!("akai-chat-{}", std::process::id()));
    fs::create_dir_all(&root).unwrap();
    let mut app = Studio::chat_home();
    assert!(app.show_chat && app.p.tables.is_empty() && app.workspace.is_none());
    app.test_folder = Some(root.clone());
    app.p = Project::sample(1);
    app.save().unwrap();
    let ctx = Context::default();
    let output = ctx.run(
        RawInput {
            screen_rect: Some(Rect::from_min_size(Pos2::ZERO, vec2(1366., 768.))),
            ..Default::default()
        },
        |c| app.ui(c),
    );
    let labels: Vec<_> = output
        .shapes
        .iter()
        .filter_map(|s| {
            if let epaint::Shape::Text(t) = &s.shape {
                Some((t.galley.text(), t.pos.x))
            } else {
                None
            }
        })
        .collect();
    assert!(labels.iter().any(|(s, x)| *s == "BookNest" && *x < 202.));
    assert!(labels.iter().any(|(s, x)| *s == "WORKSPACES" && *x > 1000.));
    assert!(labels
        .iter()
        .any(|(s, x)| *s == "Project chat" && *x > 202. && *x < 1000.));
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn project_and_workspace_buttons_are_independent_on_wide_windows() {
    let mut app = Studio::default();
    for (right, left_visible, right_visible) in [
        (false, false, true),
        (true, false, false),
        (false, true, false),
        (true, true, true),
    ] {
        app.toggle_rail(true, right);
        assert_eq!(
            (app.rail_open(true, false), app.rail_open(true, true)),
            (left_visible, right_visible)
        );
    }
    app.toggle_rail(false, false);
    assert!(app.rail_open(false, false) && !app.rail_open(false, true));
    app.toggle_rail(false, true);
    assert!(!app.rail_open(false, false) && app.rail_open(false, true));
}
