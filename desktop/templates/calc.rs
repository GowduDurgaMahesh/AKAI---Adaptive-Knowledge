#[derive(Clone, Copy, Debug, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Calc {
    pub left: usize,
    pub right: Option<usize>,
    pub multiply: bool,
    pub when: Option<(usize, bool)>,
}
impl Calc {
    pub fn value(&self, row: &[String]) -> Option<u128> {
        if let Some((index, expected)) = self.when {
            if row.get(index)?.parse::<bool>().ok()? != expected {
                return Some(0);
            }
        }
        let read = |i: usize| row.get(i)?.parse::<u32>().ok().map(u128::from);
        let left = read(self.left)?;
        match self.right {
            None => Some(left),
            Some(i) if self.multiply => left.checked_mul(read(i)?),
            Some(i) => left.checked_add(read(i)?),
        }
    }
    pub fn total<'a>(&self, rows: impl Iterator<Item = &'a [String]>) -> (u128, usize) {
        rows.fold((0, 0), |(sum, missing), row| match self.value(row) {
            Some(n) => (sum + n, missing),
            None => (sum, missing + 1),
        })
    }
}
