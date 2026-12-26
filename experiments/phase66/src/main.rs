mod project;
// Interactive by default. Only the explicit demo mode simulates decisions.
use akai_workflow::{Event, Gate, Scenario, Session};
use std::{
    env,
    io::{self, Write},
    process::ExitCode,
};
fn main() -> ExitCode {
    let mut args = env::args().skip(1);
    let mut demo = false;
    let mut name = args.next();
    if matches!(name.as_deref(), Some("--brief" | "--resume")) {
        let (Some(path), None) = (args.next(), args.next()) else {
            eprintln!("Expected one local filename.");
            return ExitCode::from(2);
        };
        return match project::run(&path, name.as_deref() == Some("--resume")) {
            Ok(()) => ExitCode::SUCCESS,
            Err(e) => {
                eprintln!("{e}");
                ExitCode::from(2)
            }
        };
    }
    if name.as_deref() == Some("--demo") {
        demo = true;
        name = args.next()
    }
    let scenario = match (name.as_deref(), args.next()) {
        (None | Some("broken"), None) => Scenario::Broken,
        (Some("clean"), None) => Scenario::Clean,
        (Some("repeat"), None) => Scenario::Repeat,
        (Some("privacy"), None) => Scenario::Privacy,
        _ => {
            eprintln!("Usage: akai-workflow --brief FILE | --resume FILE | [--demo] [clean|broken|repeat|privacy]");
            return ExitCode::from(2);
        }
    };
    println!("BookNest · Offline dry run · No files published");
    if demo {
        println!("Simulating approvals for fictional data.")
    }
    let mut session = Session::start(scenario);
    while let Some(ticket) = session.pending() {
        println!(
            "\n{:?} · Revision {}\n{}",
            ticket.gate(),
            ticket.revision(),
            ticket.review()
        );
        let event = if demo {
            if ticket.gate() == Gate::Repair {
                session = session.suspend().unwrap().recover();
                println!("Resumed the pending repair from memory.");
            }
            session.resume(&ticket, true)
        } else {
            print!("yes / no / pause / cancel > ");
            if io::stdout().flush().is_err() {
                return ExitCode::FAILURE;
            }
            let mut answer = String::new();
            match io::stdin().read_line(&mut answer) {
                Ok(0) | Err(_) => session.cancel(),
                Ok(_) => match answer.trim() {
                    "yes" => session.resume(&ticket, true),
                    "no" => session.resume(&ticket, false),
                    "cancel" => session.cancel(),
                    "pause" => {
                        let checkpoint = session.suspend().unwrap();
                        println!("Paused in memory. Press Enter to resume or close to discard.");
                        answer.clear();
                        if !matches!(io::stdin().read_line(&mut answer),Ok(n) if n>0) {
                            return ExitCode::SUCCESS;
                        }
                        session = checkpoint.recover();
                        continue;
                    }
                    _ => {
                        println!("Choose an explicit decision.");
                        continue;
                    }
                },
            }
        };
        match event {
            Ok(Event::Finished(result)) => {
                println!(
                    "\n{:?}\n{:?} · Revision {} · {} interaction checks",
                    result.trail, result.outcome, result.revision, result.steps
                );
                if let Some(count) = result.issues {
                    println!("Privacy findings: {count}")
                }
                println!("Session cleared.");
                if result.outcome == akai_workflow::Outcome::Blocked {
                    return ExitCode::from(1);
                }
            }
            Ok(Event::Paused(_)) => continue,
            Err(error) => {
                eprintln!("{error:?}");
                return ExitCode::FAILURE;
            }
        }
    }
    ExitCode::SUCCESS
}
