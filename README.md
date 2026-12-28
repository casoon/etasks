# eTasks

A local-first productivity desktop app for focused daily planning, time tracking, and project management. Built with Tauri, Astro, and Svelte — no cloud required.

## Features

**Daily Planning**
- Task list for today with duration estimates and progress bar
- Drag tasks into the calendar for visual timeboxing
- Auto-scheduling: fills free time slots automatically

**Calendar & Time Tracking**
- Day view with drag-and-drop scheduling
- Per-task timer with time entry history
- Analytics: tracked vs. planned time per week/category

**Projects & Clients**
- Project management with Kanban board per project
- Client management with hourly rate
- CSV export per client for invoicing
- Project templates for recurring setups
- PDF status reports generated locally via [renderreport](https://github.com/casoon/renderreport)

**Invoices & Offers**
- Invoices from tracked time, billable appointments, project positions and a service catalog; what is already billed is marked
- Issued invoices are locked and corrected with a cancellation invoice
- PDF invoices and offers, optionally as e-invoice (ZUGFeRD), with support for the German small-business rule (§ 19 UStG)

**Focus & Planning**
- Pomodoro timer bound to tasks
- Weekly planning with focus projects and a weekly outcome note
- Quick add with Cmd/Ctrl+K
- Guided morning planning and daily shutdown workflow
- Recurring tasks on selected weekdays

**Data & Privacy**
- All data stored locally in a SQLite database per workspace — no account, no sync, no telemetry
- Daily JSON snapshots to a local `Sicherungen` folder inside the export folder (last 14 kept, without bank and tax data)
- Full JSON export/import at any time

## Tech Stack

| Layer | Technology |
|---|---|
| Desktop shell | [Tauri v2](https://tauri.app) |
| Frontend framework | [Astro 6](https://astro.build) + [Svelte 4](https://svelte.dev) |
| State management | [nanostores](https://github.com/nanostores/nanostores) |
| PDF reports | [renderreport](https://github.com/casoon/renderreport) (Rust + Typst) |
| PDF invoices and offers | [typstgen](https://crates.io/crates/typstgen) with the templates in `src-tauri/templates/` |
| Storage | SQLite per workspace (rusqlite); localStorage only when the UI runs in a browser |
| Tests | [vitest](https://vitest.dev) |

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org) 22+
- [Rust](https://rustup.rs) (stable)
- [Tauri CLI](https://tauri.app/start/prerequisites/): `cargo install tauri-cli --version "^2"`

### Setup

```bash
# Install frontend dependencies
npm ci --legacy-peer-deps --prefix ui

# Generate app icons (already committed, only needed after icon changes)
npm run icons
```

### Development

```bash
cargo tauri dev
```

Starts the Astro dev server on port 4321 and opens the Tauri window.

### Build

```bash
cargo tauri build
```

Produces a native macOS `.app` bundle in `src-tauri/target/release/bundle/`.

### Tests

```bash
npm test                          # UI
npm run check --prefix ui         # Svelte type check
cargo test --manifest-path src-tauri/Cargo.toml
```

## Project Structure

```
etasks/
├── src-tauri/               # Tauri Rust backend
│   ├── src/
│   │   ├── commands/
│   │   │   ├── config.rs    # Profile, workspaces, file dialogs
│   │   │   ├── database.rs  # Schema and migrations
│   │   │   ├── entities.rs  # Read and write the tables
│   │   │   ├── export.rs    # File export, daily snapshots, import
│   │   │   ├── invoice.rs   # Invoice, cancellation and offer PDFs
│   │   │   ├── notification.rs
│   │   │   └── report.rs    # Status report PDF
│   │   ├── lib.rs
│   │   └── main.rs
│   ├── templates/           # Typst templates for invoices and offers
│   ├── capabilities/
│   └── tauri.conf.json
├── ui/                      # Astro + Svelte frontend
│   └── src/
│       ├── components/      # Svelte UI components
│       ├── domain/          # Pure domain logic + tests
│       ├── lib/             # Services (export, reports, storage)
│       ├── stores/          # nanostores state
│       └── styles/          # Global CSS
└── assets/
    └── icon.svg
```

## CI / Release

**CI** runs on pull requests and every push to `main`:
- Tests (vitest), type check and Astro build
- `cargo check` for the Tauri core

**Release builds** trigger automatically on version tags:

```bash
git tag v0.1.0-alpha.1
git push origin v0.1.0-alpha.1
```

This builds and uploads to GitHub Releases:
- `eTasks_0.1.0-alpha.1_aarch64.dmg` — macOS Apple Silicon
- `eTasks_0.1.0-alpha.1_x64_en-US.msi` — Windows installer
- `eTasks_0.1.0-alpha.1_x64-setup.exe` — Windows NSIS

### Verify a download

Official installers come only from the
[GitHub releases of `casoon/etasks`](https://github.com/casoon/etasks/releases) —
built there by the release workflow, never on a developer machine. Each file has
a `.sha256` next to it and a signed build provenance attestation:

```bash
shasum -a 256 -c <file>.sha256
gh attestation verify <file> --repo casoon/etasks
```

### macOS: App ohne Apple-Zertifikat öffnen

Releases are ad-hoc signed (no paid Apple Developer account). macOS will warn on first launch:

1. Right-click the app → **Open** → confirm
2. Or: System Settings → Privacy & Security → **Open Anyway**
3. Or via Terminal: `xattr -cr /Applications/eTasks.app`

After the first launch, the app opens normally.

## License

MIT
