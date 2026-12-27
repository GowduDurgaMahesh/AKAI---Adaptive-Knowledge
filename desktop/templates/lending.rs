//! Shared by the editor and exported trackers. Dates are calendar days in UTC.
use std::collections::HashSet;

fn day(text: &str) -> Option<i64> {
    let b = text.as_bytes();
    if b.len() != 10
        || b[4] != b'-'
        || b[7] != b'-'
        || !b
            .iter()
            .enumerate()
            .all(|(i, x)| i == 4 || i == 7 || x.is_ascii_digit())
    {
        return None;
    }
    let year = text[..4].parse::<i64>().ok()?;
    let month = text[5..7].parse::<usize>().ok()?;
    let d = text[8..].parse::<i64>().ok()?;
    if year == 0 || !(1..=12).contains(&month) {
        return None;
    }
    let leap = year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
    let months = [
        31,
        if leap { 29 } else { 28 },
        31,
        30,
        31,
        30,
        31,
        31,
        30,
        31,
        30,
        31,
    ];
    if d < 1 || d > months[month - 1] {
        return None;
    }
    let y = year - 1;
    Some(365 * y + y / 4 - y / 100 + y / 400 + months[..month - 1].iter().sum::<i64>() + d - 719163)
}

pub fn validate<'a>(rows: impl Iterator<Item = &'a [String]>) -> Result<(), String> {
    let mut open = HashSet::new();
    for r in rows {
        if r.len() != 5 || day(&r[3]).is_none() {
            return Err("Enter a valid due date in YYYY-MM-DD format.".into());
        }
        if r[4] == "false" && !open.insert(&r[1]) {
            return Err("This book already has an active loan. Mark it returned first.".into());
        }
    }
    Ok(())
}

fn status_at(r: &[String], today: i64) -> String {
    if r[4] == "true" {
        return "Returned".into();
    }
    match day(&r[3]) {
        Some(d) if today > d => format!("{} days overdue", today - d),
        Some(d) if today == d => "Due today".into(),
        Some(_) => "On loan".into(),
        None => "Invalid date".into(),
    }
}
pub fn status(r: &[String]) -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    match SystemTime::now().duration_since(UNIX_EPOCH) {
        Ok(t) => status_at(r, (t.as_secs() / 86400) as i64),
        Err(_) => "Check system clock".into(),
    }
}
#[cfg(test)]
#[test]
fn calendar_and_return_status() {
    assert_eq!(day("1970-01-01"), Some(0));
    for d in [
        "1900-02-29",
        "2025-02-29",
        "2024-04-31",
        "2026-00-00",
        "２０２４",
        "2025-1-01",
    ] {
        assert_eq!(day(d), None);
    }
    let mut row = ["A", "1", "1", "2024-02-28", "false"].map(String::from);
    assert_eq!(
        status_at(&row, day("2024-03-01").unwrap()),
        "2 days overdue"
    );
    assert_eq!(status_at(&row, day("2024-02-28").unwrap()), "Due today");
    row[4] = "true".into();
    assert_eq!(status_at(&row, day("2024-03-01").unwrap()), "Returned");
}
