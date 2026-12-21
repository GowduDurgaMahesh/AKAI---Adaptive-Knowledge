//! Local coordinator decisions. No I/O, saved state, credentials or project text.
//! The browser passes only flags and counts. ABI indices are checked by parity tests.
#[repr(u32)]
enum Stage {
    Brief,
    Plan,
    Documents,
    Design,
    Changed,
    Incomplete,
    Review,
    Approve,
    Resolve,
    Local,
    Results,
}

#[no_mangle]
pub extern "C" fn stage(
    empty: bool,
    pending_review: bool,
    design: bool,
    approved: bool,
    stale: bool,
    proposal: bool,
    current: bool,
    brief: bool,
    changed: bool,
    accepted: bool,
    docs: bool,
    planned: bool,
) -> u32 {
    use Stage::*;
    let next = if empty {
        Incomplete
    } else if pending_review {
        Review
    } else if design {
        if !approved {
            Approve
        } else if stale || proposal {
            Resolve
        } else if current {
            Results
        } else {
            Local
        }
    } else if !brief {
        Brief
    } else if changed && !accepted {
        Changed
    } else if docs {
        Design
    } else if planned {
        Documents
    } else {
        Plan
    };
    next as u32
}

#[no_mangle]
pub extern "C" fn review_blocked(count: u32, reviewed: u32, blank: bool) -> bool {
    count != 0 && (count != 6 || reviewed != 6 || blank)
}

#[no_mangle]
pub extern "C" fn can_advance(active: bool, locked: bool, model: bool, consent: bool) -> bool {
    active && !locked && (!model || consent)
}

#[no_mangle]
pub extern "C" fn can_test(
    active: bool,
    automatic: bool,
    current: bool,
    blocked: bool,
    running: bool,
) -> bool {
    active && automatic && current && !blocked && !running
}

#[no_mangle]
pub extern "C" fn release_reason(approved: bool, stale: bool, proposal: bool) -> u32 {
    if !approved {
        1
    } else if stale {
        2
    } else if proposal {
        3
    } else {
        0
    }
}

const RUN: u32 = 1;
const REVIEW: u32 = 2;
const PACKAGE: u32 = 4;
const BACKUP: u32 = 8;

#[no_mangle]
pub extern "C" fn release_actions(
    locked: bool,
    checked: bool,
    blocked: bool,
    running: bool,
    passed: bool,
    consent: bool,
) -> u32 {
    if locked || !checked || blocked {
        return 0;
    }
    if running {
        return BACKUP;
    }
    if !passed {
        return BACKUP | RUN;
    }
    BACKUP | RUN | REVIEW | if consent { PACKAGE } else { 0 }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn review_is_complete_or_absent() {
        assert!(!review_blocked(0, 0, false));
        assert!(!review_blocked(6, 6, false));
        assert!(review_blocked(6, 6, true));
        assert!(review_blocked(6, 5, false));
        assert!(review_blocked(5, 6, false));
    }
    #[test]
    fn drafts_precede_design() {
        assert_eq!(
            stage(true, true, true, true, false, false, true, true, false, true, true, true),
            Stage::Incomplete as u32
        );
        assert_eq!(
            stage(false, true, true, true, false, false, true, true, false, true, true, true),
            Stage::Review as u32
        );
    }
    #[test]
    fn model_needs_consent() {
        assert!(!can_advance(true, false, true, false));
        assert!(can_advance(true, false, false, false));
        assert!(!can_advance(true, true, true, true));
    }
    #[test]
    fn no_package_while_running() {
        assert_eq!(
            release_actions(false, true, false, true, true, true),
            BACKUP
        );
        assert_eq!(release_actions(false, true, true, false, true, true), 0);
        assert_eq!(
            release_actions(false, true, false, false, true, false) & PACKAGE,
            0
        );
        assert_ne!(
            release_actions(false, true, false, false, true, true) & PACKAGE,
            0
        );
    }
}

// Two actors each read once and write once. A set bit represents actor B.
// Return positive replies, remaining stock and unique decisions in three bytes.
#[no_mangle]
pub extern "C" fn reservation(units: u32, schedule: u32, replay: bool, atomic: bool) -> u32 {
    if units > 2 || schedule > 15 || schedule.count_ones() != 2 {
        return u32::MAX;
    }
    let mut stock = units;
    let mut reads = [None; 2];
    let mut decisions = [None; 2];
    let mut positive = 0;
    for i in 0..4 {
        let actor = ((schedule >> i) & 1) as usize;
        let key = if replay { 0 } else { actor };
        if let Some(before) = reads[actor] {
            if let (true, Some(ok)) = (atomic, decisions[key]) {
                positive += u32::from(ok);
                continue;
            }
            let available = if atomic { stock } else { before };
            let ok = available > 0;
            if ok {
                stock = available - 1;
            }
            decisions[key] = Some(ok);
            positive += u32::from(ok);
        } else {
            reads[actor] = Some(stock);
        }
    }
    positive | (stock << 8) | ((decisions.iter().flatten().count() as u32) << 16)
}

// Evaluate the candidate against every bounded stock/quantity pair.
// The first false positive determines the tighter limit for the next pass.
#[no_mangle]
pub extern "C" fn quantity_trial(limit: u32, candidate: u32) -> u32 {
    if !(1..=99).contains(&limit) || candidate > 100 {
        return u32::MAX;
    }
    let mut passed = 0;
    let mut first = None;
    for stock in 0..=100 {
        for qty in 0..=101 {
            let expected = qty >= 1 && qty <= stock.min(limit);
            let actual = qty > 0 && stock >= qty && qty <= candidate;
            if expected == actual {
                passed += 1;
            } else if first.is_none() {
                first = Some((stock, qty));
            }
        }
    }
    let (stock, qty) = first.unwrap_or_default();
    passed | (stock << 16) | (qty << 24)
}

#[cfg(test)]
mod numerical {
    use super::*;
    #[test]
    fn schedules() {
        for s in [3, 5, 6, 9, 10, 12] {
            assert_eq!(reservation(1, s, false, true), 0x020001);
            assert_eq!(reservation(1, s, true, true), 0x010002);
        }
        assert_eq!(reservation(1, 10, false, false), 0x020002);
        assert_eq!(reservation(2, 0, false, true), u32::MAX);
    }
    #[test]
    fn refinement() {
        for limit in 1..=99 {
            let trial = quantity_trial(limit, 100);
            assert_eq!((trial >> 24) - 1, limit);
            assert_eq!(quantity_trial(limit, limit), 10302);
        }
    }
}
