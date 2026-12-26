# Local tracker

From this folder run `cargo test --offline` and `cargo run --offline`. Open the printed loopback URL on this computer. The Rust process serves the interface until you stop it with Ctrl+C. Other users or software on this machine may reach the local port. Use only on a trusted computer with non-sensitive data.

Use Overview to add a record and Records to open its detail page. Settings offers Plum, Paper and Ocean. Changing themes and editing records stay in memory until you choose **Save locally** and **Confirm save**. The single unencrypted file `records.akai-data` in this project stores the theme and records. Save before stopping the program. Closing a tab leaves the Rust process running.

After restarting, use **Settings → Open local copy → Confirm open**. Opening replaces unsaved changes. Use one process per folder. The app checks for changes before replacing a saved copy. Keep the data file private and out of version control. Only the generated source and interface are needed to share a blank app.
