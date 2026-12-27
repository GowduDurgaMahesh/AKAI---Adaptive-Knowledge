//! A workspace plan is ordinary brief text. No model output becomes a command.
use crate::workflow::Workspace;
pub const PROMPT:&str="Draft a tracker plan. Output exactly six plain lines in this format, one short phrase each, under 90 words total. No Markdown or extra lines. Mark assumptions. Propose actions only. Never claim actions or acceptance tests passed.\nGoal | intended outcome\nDesign | tables, fields and links\nCoding | validation rule\nTesting | manual test and expected outcome\nSecurity | data to protect and how\nDelivery | handover and open questions";
pub const TEMPLATE: &str = "Goal | \nDesign | \nCoding | \nTesting | \nSecurity | \nDelivery | ";
const KEYS: [&str; 6] = [
    "Goal", "Design", "Coding", "Testing", "Security", "Delivery",
];
pub struct Plan<'a>([&'a str; 6]);
impl<'a> Plan<'a> {
    pub fn parse(text: &'a str) -> Option<Self> {
        if text.chars().count() > 2000 {
            return None;
        }
        let mut fields = [""; 6];
        for line in text.lines().map(str::trim).filter(|s| !s.is_empty()) {
            let (key, value) = line.split_once('|')?;
            let i = KEYS
                .iter()
                .position(|k| k.eq_ignore_ascii_case(key.trim()))?;
            let value = value.trim();
            if !fields[i].is_empty()
                || value.is_empty()
                || value.contains('|')
                || value.chars().any(char::is_control)
            {
                return None;
            }
            fields[i] = value;
        }
        (!fields.contains(&"")).then_some(Self(fields))
    }
    pub fn task(&self, page: Workspace) -> &'a str {
        use Workspace::*;
        self.0[match page {
            Coordinator => 0,
            Design => 1,
            Coding => 2,
            Testing => 3,
            Privacy => 4,
            Delivery => 5,
        }]
    }
}
#[cfg(test)]
pub const SAMPLE:&str="Goal | Manage BookNest loans\nDesign | Link books to shelves\nCoding | Require a title\nTesting | Reject a blank title\nSecurity | Exclude reader names\nDelivery | Share an empty tracker";
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn maps_each_workspace_by_label() {
        let shuffled = SAMPLE.lines().rev().collect::<Vec<_>>().join("\r\n");
        let plan = Plan::parse(&shuffled).unwrap();
        for (page, line) in crate::workflow::WORKSPACES.into_iter().zip(SAMPLE.lines()) {
            assert_eq!(plan.task(page), line.split_once(" | ").unwrap().1);
        }
    }
    #[test]
    fn ambiguous_text_stays_plain() {
        for bad in [
            TEMPLATE.to_owned(),
            SAMPLE.replace("Goal", "Coding"),
            format!("{SAMPLE}\nApproved"),
            SAMPLE.replace("Require a title", " "),
            format!("{SAMPLE}{}", "x".repeat(2000)),
            SAMPLE.replace("loans", "loans|extra"),
        ] {
            assert!(Plan::parse(&bad).is_none());
        }
    }
}
