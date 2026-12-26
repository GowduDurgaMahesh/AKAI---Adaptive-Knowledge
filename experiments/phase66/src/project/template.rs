// Generated offline by AKAI. Records last for this process only.
use std::io::{self, BufRead, Write};

#[derive(Default)]
struct App {
    rows: Vec<(String, u32)>,
}
impl App {
    fn list(&self, filter: &str) -> String {
        let mut text = String::new();
        for (index, (name, n)) in self.rows.iter().enumerate() {
            if !name.to_lowercase().contains(&filter.to_lowercase()) {
                continue;
            }
            let state = if STOCK {
                format!("{n} units")
            } else if *n == 0 {
                "pending".into()
            } else {
                "done".into()
            };
            text.push_str(&format!("{}. {name} · {state}\n", index + 1));
        }
        if text.is_empty() {
            text.push_str("No matching records.\n")
        }
        if !STOCK {
            let pending = self.rows.iter().filter(|(_, n)| *n == 0).count();
            text.push_str(&format!("Pending: {pending}\n"));
        }
        text
    }
    fn command(&mut self, input: &str) -> Result<String, &'static str> {
        let (verb, arg) = input.trim().split_once(' ').unwrap_or((input.trim(), ""));
        let arg = arg.trim();
        match verb {
            "list" if arg.is_empty() => return Ok(self.list("")),
            "find" if FIND && !arg.is_empty() => return Ok(self.list(arg)),
            "add" => {
                if arg.is_empty() || arg.len() > 120 || arg.chars().any(char::is_control) {
                    return Err("Use a name of 1–120 bytes.");
                }
                if self.rows.len() >= 500 {
                    return Err("Record limit reached.");
                }
                if self
                    .rows
                    .iter()
                    .any(|(name, _)| name.to_lowercase() == arg.to_lowercase())
                {
                    return Err("Name already exists.");
                }
                self.rows.push((arg.to_string(), 0));
            }
            "done" if DONE => self.update(arg, Some(1), false)?,
            "reopen" if REOPEN => self.update(arg, Some(0), false)?,
            "receive" if RECEIVE => self.update(arg, None, true)?,
            "issue" if ISSUE => self.update(arg, None, false)?,
            _ => return Err("Unknown command. Type help."),
        }
        Ok(self.list(""))
    }
    fn update(&mut self, arg: &str, flag: Option<u32>, increase: bool) -> Result<(), &'static str> {
        let mut words = arg.split_whitespace();
        let index = words
            .next()
            .and_then(|s| s.parse::<usize>().ok())
            .and_then(|v| v.checked_sub(1))
            .ok_or("Use a valid row number.")?;
        let (_, count) = self.rows.get_mut(index).ok_or("Unknown row.")?;
        let next = if let Some(value) = flag {
            value
        } else {
            let n = words
                .next()
                .and_then(|s| s.parse::<u32>().ok())
                .filter(|&v| v > 0)
                .ok_or("Use a positive whole quantity.")?;
            if increase {
                count.checked_add(n).ok_or("Quantity too large.")?
            } else {
                count.checked_sub(n).ok_or("Insufficient stock.")?
            }
        };
        if words.next().is_some() {
            return Err("Too many arguments.");
        }
        *count = next;
        Ok(())
    }
}

fn main() {
    let mut app = App::default();
    println!("{TITLE} · Temporary session\n{HELP}");
    let mut input = io::stdin().lock().lines();
    loop {
        print!("> ");
        if io::stdout().flush().is_err() {
            break;
        }
        let Some(Ok(line)) = input.next() else { break };
        match line.trim() {
            "quit" => break,
            "help" => println!("{HELP}"),
            _ => match app.command(&line) {
                Ok(text) => print!("{text}"),
                Err(error) => println!("{error}"),
            },
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn add_and_list() {
        let mut a = App::default();
        assert!(a.command("add").is_err());
        a.command("add Physics").unwrap();
        assert!(a.command("add physics").is_err());
        let list = a.command("list").unwrap();
        assert!(
            list.contains("1. Physics")
                && list.contains(if STOCK { "0 units" } else { "Pending: 1" })
        );
    }
    #[test]
    fn enabled_features() {
        let mut a = App::default();
        a.command("add Physics").unwrap();
        a.command("add Geometry").unwrap();
        if DONE {
            assert!(a.command("done 1").unwrap().contains("Pending: 1"))
        }
        if REOPEN {
            assert!(a.command("reopen 1").unwrap().contains("Pending: 2"))
        }
        if RECEIVE {
            assert!(a.command("receive 1 5").unwrap().contains("5 units"))
        }
        if ISSUE {
            assert!(a.command("issue 1 6").is_err());
            assert!(a.command("issue 1 2").unwrap().contains("3 units"));
            assert_eq!(a.rows[1].1, 0);
        }
        if FIND {
            let hits = a.command("find GEOM").unwrap();
            assert!(hits.contains("2. Geometry") && !hits.contains("Physics"));
        }
    }
    #[test]
    fn disabled_and_invalid_commands_leave_state_unchanged() {
        let mut a = App::default();
        a.command("add Example").unwrap();
        for (enabled, cmd) in [
            (DONE, "done 1"),
            (REOPEN, "reopen 1"),
            (RECEIVE, "receive 1 2"),
            (ISSUE, "issue 1 1"),
            (FIND, "find Ex"),
        ] {
            if !enabled {
                assert!(a.command(cmd).is_err())
            }
        }
        for cmd in [
            "done 0",
            "reopen 2",
            "issue 1 -1",
            "receive 1 0",
            "receive 1 4 extra",
            "done 1 extra",
        ] {
            assert!(a.command(cmd).is_err())
        }
        assert_eq!(a.rows[0].1, 0);
    }
}
