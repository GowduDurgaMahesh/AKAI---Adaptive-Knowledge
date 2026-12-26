//! Fixed BookNest exercise. The rule index is 2 * action + current loan state.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Screen {
    #[default]
    Books,
    Detail,
    Confirmation,
}

#[derive(Default)]
pub struct BookNest {
    pub screen: Screen,
    pub selected: Option<&'static str>,
    pub borrowed: bool,
    pub temporary: bool,
    pub writes: usize,
}
impl BookNest {
    pub fn select(&mut self) -> bool {
        if self.screen != Screen::Books {
            return false;
        }
        self.selected = Some("Fiction");
        self.screen = Screen::Detail;
        true
    }
    pub fn back(&mut self) -> bool {
        if self.screen == Screen::Books {
            return false;
        }
        self.screen = match self.screen {
            Screen::Confirmation => Screen::Detail,
            _ => Screen::Books,
        };
        if self.screen == Screen::Books {
            self.selected = None
        }
        true
    }
    pub fn next(&mut self, rules: &[bool; 6], storage: Result<bool, ()>) -> bool {
        if self.screen == Screen::Books {
            return self.select();
        }
        let action = if self.screen == Screen::Confirmation {
            2
        } else {
            usize::from(self.borrowed)
        };
        if !self.temporary {
            match storage {
                Ok(current) => self.borrowed = current,
                Err(()) => self.temporary = true,
            }
        }
        if !rules[2 * action + usize::from(self.borrowed)] {
            return false;
        }
        if action == 2 {
            self.screen = Screen::Books;
            self.selected = None;
        } else {
            self.borrowed = action == 0;
            if !self.temporary {
                self.writes += 1
            }
            self.screen = Screen::Confirmation;
        }
        true
    }
}

pub fn exercise(rules: &[bool; 6]) -> Result<usize, &'static str> {
    use Screen::*;
    let mut b = BookNest::default();
    let mut steps = 0;
    macro_rules! check {
        ($expr:expr) => {{
            if !$expr {
                return Err(stringify!($expr));
            }
            steps += 1;
        }};
    }
    check!(b.screen == Books);
    check!(b.select() && b.screen == Detail);
    check!(b.back() && b.screen == Books);
    check!(b.selected.is_none());
    check!(b.select());
    check!(b.selected == Some("Fiction"));
    check!(b.back());
    check!(b.select() && b.screen == Detail);
    check!(b.next(rules, Ok(false)) && b.screen == Confirmation);
    check!(b.borrowed);
    check!(b.next(rules, Ok(true)) && b.screen == Books);
    check!(b.selected.is_none() && b.writes == 1);
    check!(b.borrowed);
    check!(b.select());
    check!(b.screen == Detail && b.borrowed);
    check!(b.next(rules, Ok(true)) && b.screen == Confirmation);
    check!(!b.borrowed);
    check!(b.next(rules, Ok(false)) && b.screen == Books);
    check!(!b.borrowed && b.writes == 2);
    let mut stale = BookNest::default();
    check!(stale.select());
    check!(
        !stale.next(rules, Ok(true))
            && stale.screen == Detail
            && stale.borrowed
            && stale.writes == 0
    );
    check!(stale.back() && stale.select());
    check!(
        !stale.next(rules, Ok(false))
            && stale.screen == Detail
            && !stale.borrowed
            && stale.writes == 0
    );
    let mut temp = BookNest::default();
    check!(temp.select());
    check!(temp.next(rules, Err(())) && temp.screen == Confirmation);
    check!(temp.temporary && temp.writes == 0 && temp.borrowed);
    let fresh = BookNest::default();
    check!(fresh.screen == Books && !fresh.borrowed && fresh.selected.is_none());
    Ok(steps)
}
