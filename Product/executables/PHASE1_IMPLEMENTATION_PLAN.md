# Sticky Notes AI — Phase 1 MVP: Initialize Native Desktop Canvas and Local State

## 0. Discovery Review (Pre-Implementation Audit)
*Before writing code, identify how the implementation might fail based on past context or current architecture.*

### 🔴 Critical Failures / Showstoppers Found
| # | Failure Mode / Showstopper | Evidence / What Went Wrong | Fix Applied / Required |
|---|----------------------------|----------------------------|------------------------|
| 1 | Missing Codebase Context | Directory `dir` shows no `package.json`, `.toml` or `src/`. Project is uninitialized. | Task 0 defined to violently bootstrap Tauri + React + Vite stack using strict `npm create tauri-app`. |
| 2 | High Active Memory Overhead | WebView2 running React can balloon past 150MB if UI libraries are loaded aggressively. | Hard restriction: Only TailwindCSS. Banning Material UI, Chakra, and AntD completely. |
| 3 | SQLite DB Concurrency Locks | Typing debounces and background SLM writes will lock `sticky.db` if using standard journal mode. | Must execute `PRAGMA journal_mode=WAL;` and `PRAGMA synchronous=NORMAL;` upon initialization. |
| 4 | SLM Inference Freezes UI | Calling a local ONNX/LLM model directly on the main Rust thread blocks IPC and freezes the UI. | Offload all AI generation and inference to `tokio::spawn` asynchronous background workers. |
| 5 | Markdown Re-render Thrashing | React re-rendering a heavy Markdown canvas on every keystroke spikes CPU load natively. | Use controlled textarea inputs with 500ms debouncing. Separate the display render layer from the active edit layer. |

### 🟡 Edge Cases Added
| # | Edge Case | Handling Strategy |
|---|-----------|-------------------|
| 1 | VRAM constraints for AI | Gracefully fallback to an inline "Remote Cloud processing" loading state or "Hardware restricted" error. Avoid hard-crashing OS memory. |
| 2 | Rapid Window Close Data Loss | Trap Tauri's `RunEvent::ExitRequested` to ensure SQLite connection cleanly flushes before dropping the process execution. |

---

## 1. Executive Summary
- **Goal:** Establish a native-feeling, ultra-lightweight Windows desktop app using Tauri (Rust + React/Vite) that consumes `<150MB` of RAM, perfectly mimicking Sticky Notes functionality before adding heavy AI capabilities.
- **Tracks/Phases:** Track A: Scaffolding and File Architecture, Track B: Robust SQLite Local State, Track C: Desktop Canvas UI.
- **Philosophy:** "Extreme Constraint & Native Feel" — Zero heavy JS frameworks, rigorous RAM management, and non-blocking asynchronous architecture.

---

## 2. 🚧 Guardrails (MANDATORY — Read Before Implementation)
*> These rules are NON-NEGOTIABLE. Any task that violates a guardrail is REJECTED.*

### G1: Files You Must NOT Modify (Business Logic Freeze)
| File | Reason |
|------|--------|
| `scripts/Product_Scope.md` | The executive single source of truth. Cannot be altered during engineering execution. |
| `scripts/scope-to-plan-agent-prompt.md` | Core framework constraints. |
| `scripts/implementation-plan-generator-agent-prompt.md` | Core framework constraints. |
| `templates/IMPLEMENTATION_PLAN_TEMPLATE.md` | Structure template rules. |

### G2: Modification Rules for Specific Files
The file `src-tauri/tauri.conf.json` may ONLY be modified as follows:
- ✅ **ADD** `fullscreen: false`, `resizable: true`, `decorations: false` (to support custom transparent/fluent borders).
- ❌ **DO NOT** enable wide-open IPC wildcard permissions. Only exact IPC commands mapped to Rust functions are permitted.

The file `src-tauri/Cargo.toml` may ONLY be modified as follows:
- ✅ **ADD** `rusqlite = { version = "0.29", features = ["bundled"] }`, `tokio`, and `uuid` under `[dependencies]`.
- ❌ **DO NOT** add heavy SQL ORMs like `diesel` or `sea-orm` which bloat the final binary footprint.

The file `package.json` (Frontend) may ONLY be modified as follows:
- ✅ **ADD** `lucide-react` (for icons), and `@tailwindcss/vite` (for styling).
- ❌ **DO NOT** add heavy enterprise UI libraries or bloated state managers (e.g., Redux).

### G3: UUID Schema Key Enforcement 
*(Data Integrity)*
You must strictly use `UUIDv4` for all SQLite primary keys (`id TEXT PRIMARY KEY`). Do not use `AUTOINCREMENT` integer IDs since they will instantly conflict when Phase 4 Remote Syncing is activated later.

---

## 3. Architecture Overview & Technical Components

### Architecture Flow
```text
[React Canvas Frontend (Vite)]
       ↕ (Tauri IPC async calls `invoke()`)
[Rust Command Handlers (main.rs)]  ← [Validates payloads & controls SQLite connections]
       ↕ (tokio async executions)
[SQLite Local File with WAL] + [Isolated Worker Thread]
```

### Technical Components Breakdown
- **What:** Tauri Desktop App Framework.
- **Why:** Extremely low RAM footprint compared to Electron. Uses native OS webviews.
- **How/Where:** Configured via `src-tauri` and web UI in `src`.
- **Constraints/Schema:** Final production binary must remain under 30MB.

- **What:** Local SQLite Database (WAL Mode).
- **Why:** Instantaneous note storage with concurrent background writes.
- **How/Where:** Saved to OS application data directory (`app_data_dir()`).
- **Constraints/Schema:** A single table `notes` with schema `id TEXT PRIMARY KEY, title TEXT, content TEXT, color TEXT, created_at INTEGER, updated_at INTEGER`.

---

## 4. Implementation Tasks (Strictly Ordered)

### Task 0: Prerequisites (Showstopper Fixes)
- **Objective:** Project is completely empty. We must bootstrap the Tauri environment securely before any code can be written.
- **Files Modified:** Creates total file scaffolding (`project root directory`).
- **Exact Change:** 
  1. In the `StickyAI` directory, run `npm create tauri-app@latest . -- --manager npm --template react-ts`.
  2. Inside `src-tauri/Cargo.toml`, under `[dependencies]`, exactly add `rusqlite = { version = "0.29", features = ["bundled"] }`, `tokio = { version = "1.28", features = ["full"] }`, and `uuid = { version = "1.4", features = ["v4", "fast-rng"] }`.
  3. Inside `package.json`, install Tailwind dependencies using `npm install tailwindcss @tailwindcss/vite lucide-react`.
- **Verification:** Run `cargo check` inside `src-tauri` folder to verify Rust deps, and `npm run tauri info` to verify correct builder installation.

**⚠️ GUARDRAIL CHECK:**
- [x] G2: Validated `package.json` contains no forbidden bloated libraries.
- [x] G2: Validated `Cargo.toml` uses `rusqlite` exclusively.

### Task 1: Initialize Local SQLite DB with WAL mode
**Objective:** Securely establish a local SQLite connection to store note states using Write-Ahead Logging to prevent lock errors.
**Files Modified:** `src-tauri/src/main.rs`
**Files Created:** `src-tauri/src/db.rs`
**Business Logic Changed:** Additive only. Bootstrapping application data store.

**Steps:**
1. Create `src-tauri/src/db.rs`. Write an `init_db(app_handle: &tauri::AppHandle)` function that resolves the local `%APPDATA%/StickyAI` directory.
2. Formulate the connection: execute `PRAGMA journal_mode=WAL;` immediately upon opening the connection.
3. Add 1 precise SQL execution line safely wrapping: `CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, title TEXT, content TEXT, color TEXT, created_at INTEGER, updated_at INTEGER)`.
4. In `main.rs`, inject `db::init_db(&app.handle())` inside the `tauri::Builder::default().setup()` closure.

**Success Criteria:** Application compiles and the OS file system registers the DB file dynamically without crashing.
**Verification:** Run `npm run tauri dev`. Navigate to your OS local app data folder via PowerShell: `Test-Path $env:APPDATA\com.sticky.dev\sticky.db` and expect `True`.

**⚠️ GUARDRAIL CHECK:**
- [x] G3: Primary key is set explicitly to `id TEXT` to support `UUIDv4`.
- [x] G2: No ORMs initialized.

### Task 2: Create Rust IPC Handlers for Notes (CRUD)
**Objective:** Expose the Rust database SQLite queries to the React frontend asynchronously via Tauri's exact IPC boundaries without exposing raw SQL strings to the client.
**Files Modified:** `src-tauri/src/main.rs`, `src-tauri/src/db.rs`
**Files Created:** None
**Business Logic Changed:** Modified `main.rs` strictly to expose commands.

**Steps:**
1. In `db.rs`, write asynchronous CRUD functions leveraging `rusqlite` returning `Result<T, String>`: `get_all_notes`, `create_note(title, content, color)`, `update_note_content(id, content)`.
2. Generate `UUIDv4` cleanly inside the Rust `create_note` handler before inserting into SQLite.
3. In `main.rs`, register the exact functions exactly at line `tauri::Builder::default().invoke_handler(tauri::generate_handler![get_all_notes, create_note, update_note_content])`.

**Success Criteria:** Backend IPC endpoints exist and validate incoming payloads safely.
**Verification:** In PowerShell, navigate to `src-tauri` and run `cargo test` to execute a local module test asserting UUID strings are exactly 36 chars long.

**⚠️ GUARDRAIL CHECK:**
- [x] G2: Functions are precisely typed. Wildcards disabled.

### Task 3: Build the Sticky Note Canvas (Frontend UI)
**Objective:** Replace the boilerplate Vite start screen with the native-feeling Sticky grid.
**Files Modified:** `src/App.tsx`, `src/index.css`
**Files Created:** `src/components/Note.tsx`
**Business Logic Changed:** Additive UI composition.

**Steps:**
1. Wipe `src/App.tsx` entirely. Replace with a responsive Tailwind grid layout (`grid-cols-1 md:grid-cols-2 lg:grid-cols-4`).
2. Build `<Note />` component: fetch data via Tauri's `invoke('get_all_notes')` inside a `useEffect`.
3. Inside `<Note />`, add a controlled textarea. Wrap the `invoke('update_note_content', { id, content })` network call inside a `setTimeout` debounce hook (500ms delay) so typing doesn't instantly flood the Rust backend layer.

**Success Criteria:** Note elements display correctly out of the DB and text modifications sync seamlessly.
**Verification:** In UI (running via `npm run tauri dev`), type "Hello World" into a note. Wait 1 second, forcefully close the app, open it again, and verify "Hello World" persists natively.

**⚠️ GUARDRAIL CHECK:**
- [x] G2: Tailwind used for absolute grid positioning. No external component libraries included.

---

## 5. Testing & QA

### Test 1: SQLite Concurrency WAL Verification
- **Setup/Action:** In the running application, rapidly hold down a highly repetitive key inside the frontend Canvas inside two separate Note blocks (simulating concurrent save spikes via IPC).
- **Expected:** The React UI must remain buttery smooth under extreme debounce pressure. Check the CLI running `npm run tauri dev` — if it reports `Err: database is locked`, the WAL implementation failed.
- **Edge case:** What if the UUID generation string is flawed? Ensure inserts don't collide.

### Test 2: Unclean App Exit Flush Check
- **Setup/Action:** Type a new sentence ("Testing ungraceful exit data loss") into a Note. Before the 500ms React debounce hook finishes, immediately click the Tauri window 'X' to close it hard.
- **Expected:** Re-launching the app should ideally preserve the payload. If it defaults to an empty string, the UI debounce logic must be flushed `onUnmount()` or `RunEvent::ExitRequested` inside Rust.

### Test 3: Constraint Memory Check
- **Setup/Action:** Start the application. Open Windows Task Manager (`Ctrl+Shift+Esc`). Locate the `StickyAI.exe` process (WebView2 sub-process).
- **Expected:** The application consumes strictly `< 150MB` active memory. If > 150MB, audit the Vite build output for bloated JS bundles.

---

## 6. Engineering Hand-Off Checklist

### Pre-Implementation
- [ ] **Read Guardrails (Section 2)** — acknowledged and understood limits.
- [ ] Rust toolchain (`cargo`), Node.js, and Tauri dependencies are proven installed natively.

### Per-Task Verification
- [ ] **Task 0:** Application initialized safely with strict dependencies.
- [ ] **Task 1:** `sqlite3` CLI verifies the `.db` exists and `PRAGMA` is set to `wal`.
- [ ] **Task 2:** Cargo strictly complies without compilation warnings or typing mismatches.
- [ ] **Task 3:** UI debouncing proven via console `invoke` trace logs.

### Post-Implementation
- [ ] All QA tests pass natively.
- [ ] Run `npm run tauri build` — verifies native executable compiles with zero warnings.

---

## 7. Risk Analysis & Mitigations

| # | Risk | Impact | Probability | Mitigation |
|---|------|--------|-------------|------------|
| 1 | Tauri WebView bloat pushes over 150MB RAM limit constraint | High | Medium | Enforce strict `package.json` rules. Consider switching to pre-compiled WinUI3 C# natively if the footprint breaks constraints long term. |
| 2 | SQLite locking during concurrent User/Agent writes | High | Low | Initializing with `PRAGMA journal_mode=WAL;` guarantees high-volume concurrent read/write locks are bypassed. |
| 3 | Debounce interval creates visual desync on multiple clients | Low | Med | Implement a visually subtle local loading icon ("Syncing...") to show background queue state. |

---

## 8. Files Inventory (What Gets Created/Modified/Untouched)

### NEW Files (Created from scratch)
| File | Purpose | Lines (est.) |
|------|---------|-------------|
| `executables/PHASE1_IMPLEMENTATION_PLAN.md` | This precise standard implementation plan. | 260 |
| `src-tauri/src/db.rs` | Local SQLite database abstractions securely mapping OS directories. | 150 |
| `src/components/Note.tsx`| The core React functional UI layer containing the debounced Canvas. | 120 |

*(Note: Standard Tauri initializations `main.rs`, `App.tsx` created by CLI are considered heavily modified below)*

### MODIFIED Files (Minimal, targeted changes)
| File | What Changes | Lines Changed (est.) |
|------|-------------|---------------------|
| `src-tauri/tauri.conf.json` | Add scopes and exact window decorations configuration. | 15 |
| `src-tauri/Cargo.toml` | Add Rust dependencies under `[dependencies]`. | 5 |
| `package.json` | Add `@tailwindcss/vite` and `lucide-react`. | 5 |
| `src-tauri/src/main.rs` | Add `db::init_db` execution and `invoke_handler` mapping. | 25 |
| `src/App.tsx` | Clear Vite scaffolding entirely and render `Note` grid. | 40 |

### UNTOUCHED Files (Explicitly frozen)
| File | Reason |
|------|--------|
| `scripts/Product_Scope.md` | Single source of truth. Frozen. |
| `scripts/scope-to-plan-agent-prompt.md` | System instruction set. Frozen. |
| `scripts/implementation-plan-generator-agent-prompt.md` | System instruction set. Frozen. |
| `templates/IMPLEMENTATION_PLAN_TEMPLATE.md` | Read-only rules module. Frozen. |

---

## 9. Confidence Score
**Score: 9.5/10**
**Rationale:** The transition from abstract product scope to strict codebase initialization is exceedingly clear. High engineering confidence on the Tauri/React frontend coupled with the SQLite WAL implementation stack on Rust backend. The plan is strictly defensive and isolates exact commands for generation. The missing 0.5 stems from the reliance on Tauri's WebView2 to manage `<150MB` RAM purely via JS bundle trimming—if Microsoft WebView2 natively inflates base RAM usage, we may need to pivot to native C++ later.
