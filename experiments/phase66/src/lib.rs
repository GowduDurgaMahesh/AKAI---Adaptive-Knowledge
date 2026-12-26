//! Phase 67. Local, fixed BookNest simulation. No network, storage or model API.
#![forbid(unsafe_code)]
mod booknest;
use akai_core::{can_test, release_actions, release_reason, review_blocked, stage};
use std::sync::Arc;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Scenario {
    Clean,
    Broken,
    Repeat,
    Privacy,
}
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Gate {
    Documents,
    Design,
    Repair,
    Delivery,
}
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Visit {
    Coordinator,
    Design,
    Coding,
    Testing,
    Correction,
    Privacy,
    Delivery,
}
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Outcome {
    Ready,
    Declined,
    Blocked,
    Cancelled,
}
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Error {
    Closed,
    WrongTicket,
}

#[derive(Debug, PartialEq, Eq)]
pub struct Summary {
    pub outcome: Outcome,
    pub revision: u8,
    pub steps: usize,
    pub issues: Option<usize>,
    pub trail: Vec<Visit>,
}

#[derive(Debug, Clone)]
pub struct Ticket {
    gate: Gate,
    revision: u8,
    // Identity is private, specific to one pause and never serialized.
    identity: Arc<()>,
}
impl Ticket {
    fn new(gate: Gate, revision: u8) -> Self {
        Self {
            gate,
            revision,
            identity: Arc::new(()),
        }
    }
    pub fn gate(&self) -> Gate {
        self.gate
    }
    pub fn revision(&self) -> u8 {
        self.revision
    }
    pub fn review(&self) -> &'static str {
        match self.gate {
            Gate::Documents=>"Review the six BookNest drafts\n1. Requirements — lend one fictional copy\n2. Technical constraints — native Rust, offline\n3. Navigation — books, detail, confirmation\n4. Design — select a copy and confirm its loan\n5. Storage — temporary state only\n6. Implementation — build, test, review privacy and simulate delivery",
            Gate::Design=>"Books → Fiction → Check out → Confirmation → Books. Return uses the same screens.",
            Gate::Repair=>"Change the checkout rule for an already borrowed copy from allow to deny. Rebuild and rerun checks once.",
            Gate::Delivery=>"All 27 checks passed and no privacy findings remain. Mark this dry run ready? No files will be published.",
        }
    }
}

#[derive(Debug)]
pub enum Event {
    Paused(Ticket),
    Finished(Summary),
}

const RULES: [bool; 6] = [true, false, false, true, true, true];
struct Project {
    rules: [bool; 6],
    files: [String; 4],
}
impl Project {
    fn generate(scenario: Scenario, revision: u8) -> Self {
        let mut rules = RULES;
        // Repeat simulates a failed repair by reintroducing the same defect.
        if scenario == Scenario::Repeat || (scenario == Scenario::Broken && revision == 1) {
            rules[1] = true
        }
        let note = if scenario == Scenario::Privacy {
            "// Contact reader@example.invalid\n"
        } else {
            ""
        };
        let files=[
           "[package]\nname=\"booknest\"\nversion=\"0.1.0\"\nedition=\"2021\"\n".into(),
           format!("{note}mod booknest;\nmod rules;\nfn main() {{ println!(\"{{}} BookNest checks passed\",booknest::exercise(&rules::RULES).unwrap()); }}\n"),
           include_str!("booknest.rs").into(),
           format!("pub const RULES:[bool;6]={rules:?};\n"),
        ];
        Self { rules, files }
    }
    fn findings(&self) -> usize {
        self.files
            .iter()
            .filter(|text| {
                text.split_whitespace().any(|word| {
                    word.split_once('@')
                        .is_some_and(|(name, host)| !name.is_empty() && host.contains('.'))
                })
            })
            .count()
    }
    fn check(&self) -> Result<usize, &'static str> {
        if self.files.iter().any(|f| f.trim().is_empty()) {
            return Err("Incomplete project");
        }
        if self.rules != RULES {
            return Err("Loan policy changed");
        }
        booknest::exercise(&self.rules)
    }
    fn repairable(&self) -> bool {
        let mut candidate = self.rules;
        candidate[1] = false;
        self.rules[1] && candidate == RULES
    }
}

struct State {
    scenario: Scenario,
    current: Ticket,
    trail: Vec<Visit>,
    steps: usize,
    issues: Option<usize>,
}
impl State {
    fn pause(mut self, gate: Gate, revision: u8) -> Transition {
        self.current = Ticket::new(gate, revision);
        Transition::Pause(self)
    }
    fn end(self, outcome: Outcome) -> Transition {
        Transition::End(Summary {
            outcome,
            revision: self.current.revision,
            steps: self.steps,
            issues: self.issues,
            trail: self.trail,
        })
    }
    fn decide(mut self, yes: bool) -> Transition {
        let revision = self.current.revision;
        self.trail.push(match self.current.gate {
            Gate::Documents => Visit::Coordinator,
            Gate::Design => Visit::Design,
            Gate::Repair => Visit::Correction,
            Gate::Delivery => Visit::Delivery,
        });
        if !yes {
            return self.end(Outcome::Declined);
        }
        match self.current.gate {
            Gate::Documents => {
                if review_blocked(6, 6, false) {
                    return self.end(Outcome::Blocked);
                }
                self.pause(Gate::Design, revision)
            }
            Gate::Design => self.run_checks(revision),
            Gate::Repair if revision == 1 => self.run_checks(2),
            Gate::Repair => self.end(Outcome::Blocked),
            Gate::Delivery => {
                let project = Project::generate(self.scenario, revision);
                let clean = project.findings() == 0 && self.issues == Some(0);
                let passed = project.check() == Ok(self.steps) && self.steps == 27;
                let allowed = release_actions(
                    release_reason(true, false, false) != 0,
                    true,
                    !clean,
                    false,
                    passed,
                    yes,
                );
                self.end(if allowed & 4 != 0 {
                    Outcome::Ready
                } else {
                    Outcome::Blocked
                })
            }
        }
    }
    fn run_checks(mut self, revision: u8) -> Transition {
        self.current.revision = revision;
        self.steps = 0;
        self.issues = None;
        self.trail.push(Visit::Coding);
        // The existing core returns Local (ABI index 9) for an approved design.
        if stage(
            false, false, true, true, false, false, false, true, false, false, true, true,
        ) != 9
        {
            return self.end(Outcome::Blocked);
        }
        let project = Project::generate(self.scenario, revision);
        self.trail.push(Visit::Testing);
        if !can_test(true, true, true, false, false) {
            return self.end(Outcome::Blocked);
        }
        match project.check() {
            Ok(steps) => self.steps = steps,
            Err(_) if revision == 1 && project.repairable() => {
                return self.pause(Gate::Repair, revision)
            }
            Err(_) => return self.end(Outcome::Blocked),
        }
        self.trail.push(Visit::Privacy);
        let issues = project.findings();
        self.issues = Some(issues);
        if release_actions(false, true, issues > 0, false, self.steps == 27, false) & 2 == 0 {
            return self.end(Outcome::Blocked);
        }
        self.pause(Gate::Delivery, revision)
    }
}

enum Transition {
    Pause(State),
    End(Summary),
}
/// Only an outstanding approval retains state. Session and Checkpoint cannot be cloned.
pub struct Session(Option<State>);
pub struct Checkpoint(State);
impl Checkpoint {
    pub fn recover(self) -> Session {
        Session(Some(self.0))
    }
}
impl Session {
    pub fn start(scenario: Scenario) -> Self {
        Self(Some(State {
            scenario,
            current: Ticket::new(Gate::Documents, 1),
            trail: vec![],
            steps: 0,
            issues: None,
        }))
    }
    pub fn pending(&self) -> Option<Ticket> {
        self.0.as_ref().map(|s| s.current.clone())
    }
    pub fn suspend(mut self) -> Result<Checkpoint, Error> {
        self.0.take().map(Checkpoint).ok_or(Error::Closed)
    }
    pub fn resume(&mut self, ticket: &Ticket, yes: bool) -> Result<Event, Error> {
        let current = &self.0.as_ref().ok_or(Error::Closed)?.current;
        if !Arc::ptr_eq(&current.identity, &ticket.identity)
            || current.gate != ticket.gate
            || current.revision != ticket.revision
        {
            return Err(Error::WrongTicket);
        }
        let state = self.0.take().ok_or(Error::Closed)?;
        Ok(self.apply(state.decide(yes)))
    }
    pub fn cancel(&mut self) -> Result<Event, Error> {
        let state = self.0.take().ok_or(Error::Closed)?;
        Ok(self.apply(state.end(Outcome::Cancelled)))
    }
    fn apply(&mut self, next: Transition) -> Event {
        match next {
            Transition::Pause(state) => {
                let ticket = state.current.clone();
                self.0 = Some(state);
                Event::Paused(ticket)
            }
            Transition::End(report) => Event::Finished(report),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use Outcome::*;
    use Scenario::*;
    fn run(scenario: Scenario, answers: &[(Gate, bool)], expected: Outcome) -> Summary {
        let mut s = Session::start(scenario);
        for (i, &(gate, yes)) in answers.iter().enumerate() {
            let t = s.pending().unwrap();
            assert_eq!(t.gate(), gate);
            s = s.suspend().unwrap().recover();
            let event = s.resume(&t, yes).unwrap();
            match event {
                Event::Paused(new) => {
                    assert_eq!(s.pending().unwrap().gate(), new.gate());
                    assert_eq!(s.resume(&t, true).unwrap_err(), Error::WrongTicket);
                }
                Event::Finished(result) => {
                    assert_eq!(i + 1, answers.len());
                    assert_eq!(result.outcome, expected);
                    assert!(s.pending().is_none());
                    assert_eq!(s.resume(&t, true).unwrap_err(), Error::Closed);
                    assert_eq!(s.cancel().unwrap_err(), Error::Closed);
                    return result;
                }
            }
        }
        panic!("expected terminal state")
    }
    const DOC: (Gate, bool) = (Gate::Documents, true);
    const DESIGN: (Gate, bool) = (Gate::Design, true);
    const PATCH: (Gate, bool) = (Gate::Repair, true);
    const SHIP: (Gate, bool) = (Gate::Delivery, true);
    #[test]
    fn clean_path() {
        let r = run(Clean, &[DOC, DESIGN, SHIP], Ready);
        assert_eq!(
            r.trail,
            [
                Visit::Coordinator,
                Visit::Design,
                Visit::Coding,
                Visit::Testing,
                Visit::Privacy,
                Visit::Delivery
            ]
        );
        assert_eq!((r.steps, r.revision, r.issues), (27, 1, Some(0)));
    }
    #[test]
    fn repaired_and_retested() {
        let r = run(Broken, &[DOC, DESIGN, PATCH, SHIP], Ready);
        assert_eq!(
            r.trail,
            [
                Visit::Coordinator,
                Visit::Design,
                Visit::Coding,
                Visit::Testing,
                Visit::Correction,
                Visit::Coding,
                Visit::Testing,
                Visit::Privacy,
                Visit::Delivery
            ]
        );
        assert_eq!((r.steps, r.revision, r.issues), (27, 2, Some(0)));
    }
    #[test]
    fn one_retry_only() {
        let r = run(Repeat, &[DOC, DESIGN, PATCH], Blocked);
        assert_eq!(r.trail.last(), Some(&Visit::Testing));
        assert_eq!(r.revision, 2);
    }
    #[test]
    fn privacy_blocks_before_delivery() {
        let r = run(Privacy, &[DOC, DESIGN], Blocked);
        assert_eq!((r.steps, r.issues), (27, Some(1)));
        assert_eq!(r.trail.last(), Some(&Visit::Privacy));
    }
    #[test]
    fn documents_declined() {
        assert_eq!(
            run(Clean, &[(Gate::Documents, false)], Declined)
                .trail
                .len(),
            1
        )
    }
    #[test]
    fn design_declined() {
        assert_eq!(
            run(Clean, &[DOC, (Gate::Design, false)], Declined)
                .trail
                .len(),
            2
        )
    }
    #[test]
    fn repair_declined() {
        assert_eq!(
            run(Broken, &[DOC, DESIGN, (Gate::Repair, false)], Declined).revision,
            1
        )
    }
    #[test]
    fn delivery_declined() {
        run(Clean, &[DOC, DESIGN, (Gate::Delivery, false)], Declined);
    }
    #[test]
    fn foreign_and_modified_tickets() {
        let mut s = Session::start(Clean);
        let foreign = Session::start(Clean).pending().unwrap();
        let t = s.pending().unwrap();
        for forged in [
            foreign,
            Ticket {
                revision: 2,
                ..t.clone()
            },
            Ticket {
                gate: Gate::Delivery,
                ..t.clone()
            },
        ] {
            assert_eq!(s.resume(&forged, true).unwrap_err(), Error::WrongTicket)
        }
        assert!(s.resume(&t, true).is_ok());
    }
    #[test]
    fn cancellation_is_final() {
        let mut s = Session::start(Broken);
        let ticket = s.pending().unwrap();
        assert!(matches!(
            s.cancel(),
            Ok(Event::Finished(Summary {
                outcome: Cancelled,
                ..
            }))
        ));
        assert!(s.pending().is_none());
        assert_eq!(s.resume(&ticket, true).unwrap_err(), Error::Closed);
    }
    #[test]
    fn duplicate_clicks_advance_only_once() {
        let s = Session::start(Clean);
        let ticket = s.pending().unwrap();
        let shared = Arc::new(std::sync::Mutex::new(s));
        let threads = [0, 1].map(|_| {
            let (s, t) = (shared.clone(), ticket.clone());
            std::thread::spawn(move || s.lock().unwrap().resume(&t, true).is_ok())
        });
        assert_eq!(
            threads
                .map(|t| t.join().unwrap())
                .into_iter()
                .filter(|ok| *ok)
                .count(),
            1
        );
        assert_eq!(
            shared.lock().unwrap().pending().unwrap().gate(),
            Gate::Design
        );
    }
    #[test]
    fn all_rule_mutations_fail_closed() {
        for index in 0..6 {
            let mut p = Project::generate(Clean, 1);
            p.rules[index] = !p.rules[index];
            assert!(p.check().is_err());
            assert_eq!(p.repairable(), index == 1);
        }
    }
    #[test]
    fn generated_rust_builds_offline() {
        // Only the fixed test fixture is written into an isolated temporary folder.
        let dir = std::env::temp_dir().join(format!(
            "akai-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir(&dir).unwrap();
        struct Cleanup(std::path::PathBuf);
        impl Drop for Cleanup {
            fn drop(&mut self) {
                std::fs::remove_dir_all(&self.0).unwrap()
            }
        }
        let _guard = Cleanup(dir.clone());
        std::fs::create_dir(dir.join("src")).unwrap();
        let p = Project::generate(Broken, 2);
        for (path, value) in [
            "Cargo.toml",
            "src/main.rs",
            "src/booknest.rs",
            "src/rules.rs",
        ]
        .into_iter()
        .zip(p.files)
        {
            std::fs::write(dir.join(path), value).unwrap();
        }
        let output = std::process::Command::new(env!("CARGO"))
            .current_dir(&dir)
            .args(["run", "--offline", "--quiet", "--target-dir", "target"])
            .output()
            .unwrap();
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        assert_eq!(output.stdout, b"27 BookNest checks passed\n");
    }
}
