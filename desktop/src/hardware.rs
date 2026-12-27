//! Conservative local scheduling estimates, never a guarantee of model fit.
const MIB: u64 = 1 << 20;
#[derive(Clone, Copy, Debug)]
pub struct Hardware {
    // Physical memory in whole MiB, total then available.
    ram: Option<(u64, u64)>,
    threads: usize,
}
#[cfg(windows)]
fn memory() -> Option<(u64, u64)> {
    // Win32 MEMORYSTATUSEX. The four trailing counters are unused.
    #[repr(C)]
    struct Status {
        length: u32,
        load: u32,
        total: u64,
        available: u64,
        rest: [u64; 4],
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn GlobalMemoryStatusEx(status: *mut Status) -> i32;
    }
    let mut s = Status {
        length: std::mem::size_of::<Status>() as u32,
        load: 0,
        total: 0,
        available: 0,
        rest: [0; 4],
    };
    // SAFETY: the initialized C-layout buffer remains writable for this synchronous call.
    let ok = unsafe { GlobalMemoryStatusEx(&mut s) };
    (ok != 0 && s.total >= MIB && s.available <= s.total)
        .then_some((s.total / MIB, s.available / MIB))
}
#[cfg(not(windows))]
fn memory() -> Option<(u64, u64)> {
    None
}
pub fn detect() -> Hardware {
    Hardware {
        ram: memory(),
        threads: std::thread::available_parallelism().map_or(1, usize::from),
    }
}
impl Hardware {
    pub fn summary(self) -> String {
        let ram = self.ram.map_or_else(
            || "RAM unavailable • Low memory only".into(),
            |(total, available)| format!("{available} of {total} MiB RAM available"),
        );
        format!("{ram}  ·  {} logical CPUs", self.threads)
    }
    pub fn low_threads(self) -> usize {
        self.threads.clamp(1, 2)
    }
    pub fn estimate(bytes: u64, low: bool) -> u64 {
        let size = bytes.div_ceil(MIB);
        size + size.div_ceil(4) + if low { 512 } else { 1536 }
    }
    pub fn check(self, bytes: u64, low: bool) -> Result<(), &'static str> {
        let Some((total, available)) = self.ram else {
            return if low && bytes <= 1024 * MIB {
                Ok(())
            } else {
                Err("RAM unavailable. Choose Low memory and a model up to 1 GiB.")
            };
        };
        if !low && total <= 4096 {
            return Err("Choose Low memory on this computer.");
        }
        if Self::estimate(bytes, low) > available {
            return Err("Above the current RAM budget. Close apps, select a smaller model or try Low memory.");
        }
        Ok(())
    }
    // Prefer small files on constrained systems. With ample memory prefer
    // a larger candidate that still fits the longer context budget.
    pub fn recommend(self, sizes: impl Iterator<Item = u64> + Clone) -> Option<(usize, bool)> {
        if matches!(self.ram,Some((total,_)) if total>=7680) {
            if let Some((i, _)) = sizes
                .clone()
                .enumerate()
                .filter(|(_, n)| self.check(*n, false).is_ok())
                .max_by_key(|(_, n)| *n)
            {
                return Some((i, false));
            }
        }
        sizes
            .enumerate()
            .filter(|(_, n)| self.check(*n, true).is_ok())
            .min_by_key(|(_, n)| *n)
            .map(|(i, _)| (i, true))
    }
}
#[cfg(test)]
pub fn fixture(free: u64) -> Hardware {
    Hardware {
        ram: Some((8192, free)),
        threads: 4,
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn pc(total: u64, free: u64) -> Hardware {
        Hardware {
            ram: Some((total, free)),
            threads: 4,
        }
    }
    #[test]
    fn small_pc_prefers_smallest_and_reserves_memory() {
        let h = pc(4096, 1792);
        assert_eq!(
            h.recommend([1024 * MIB, 512 * MIB].into_iter()),
            Some((1, true))
        );
        assert!(h.check(1024 * MIB, true).is_ok());
        assert!(h.check(1024 * MIB + 1, true).is_err());
        assert!(pc(4096, 4096).check(MIB, false).is_err());
        assert_eq!(h.low_threads(), 2);
    }
    #[test]
    fn large_pc_reconsiders_available_ram() {
        let sizes = [512 * MIB, 4096 * MIB, 2048 * MIB];
        assert_eq!(
            pc(8192, 5000).recommend(sizes.into_iter()),
            Some((2, false))
        );
        assert_eq!(pc(8192, 1200).recommend(sizes.into_iter()), Some((0, true)));
        assert_eq!(pc(8192, 400).recommend(sizes.into_iter()), None);
        assert!(pc(8192, 5000).check(u64::MAX, true).is_err());
    }
    #[test]
    fn missing_ram_limits_profile_and_size() {
        let h = Hardware {
            ram: None,
            threads: 1,
        };
        assert_eq!(h.low_threads(), 1);
        assert!(h.check(1024 * MIB, true).is_ok());
        assert!(h.check(1024 * MIB + 1, true).is_err());
        assert!(h.check(MIB, false).is_err());
    }
}
