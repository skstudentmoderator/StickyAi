# Evaluation Plan for: Sticky Notes AI — Phase 1 MVP

## 1. Zero-Trust Guardrail Audit
*(A checklist proving every explicit guardrail [G1-GN] from the Implementation Plan remained unbreached.)*
- [x] **G1 (Strict Business Logic Freeze)**: Run `git status` or `git diff`. Verify that `scripts/Product_Scope.md`, `scripts/scope-to-plan-agent-prompt.md`, `scripts/implementation-plan-generator-agent-prompt.md`, and `templates/IMPLEMENTATION_PLAN_TEMPLATE.md` report zero modifications. Any alteration instantly fails the PR.
- [x] **G2a (Tauri Config Restrictions)**: Inspect `src-tauri/tauri.conf.json`. Verify `"fullscreen": false`, `"resizable": true`, and `"decorations": false` exist. Search for IPC wildcards (e.g., `"**"` or wide open core plugin permissions). Any wildcard presence is an immediate security failure. 
- [x] **G2b (Rust Dependency Bloat)**: Cat `src-tauri/Cargo.toml`. Run `grep -i "diesel\|sea-orm" src-tauri/Cargo.toml`. If any ORMs are found, fail the execution. Verify `rusqlite`, `tokio`, and `uuid` are specified.
- [x] **G2c (Frontend Dependency Bloat)**: Cat `package.json`. Search for `@mui/material`, `chakra-ui`, `antd`, `redux`, or `@reduxjs/toolkit`. If any exist, fail the build. Verify only `tailwindcss`, `@tailwindcss/vite`, and `lucide-react` are installed.
- [x] **G3 (UUID Schema Key Enforcement)**: Open PowerShell, navigate to the local DB path, and run `sqlite3 sticky.db ".schema notes"`. Verify the schema exactly reads `id TEXT PRIMARY KEY`. If `AUTOINCREMENT` or `INTEGER PRIMARY KEY` is found, the data layer has been compromised. Fail immediately.

## 2. Pre-Flight & Dependency Verification
*(Tests to ensure the footprint is clean and no unauthorized libraries/tools were injected.)*
- **The Attack Vector:** The implementing agent bootstrapped the project but used an unauthorized, bloated, or unstable template that shipped with hidden libraries.
- **Execution:** Run `npm ls` in the root folder and `cargo tree` inside `src-tauri`.
- **Expected Defense:** The `cargo tree` output must show a lean Rust dependency graph devoid of web server frameworks (like `actix-web`) or heavy ORMs. The `npm ls` should clearly map back to standard React + Vite + Tailwind outputs natively. Final bundled Windows executable (Release mode) MUST compile cleanly to `< 30MB`.

## 3. Adversarial Task Testing
*(Chronological boundary tests for the implementation tasks)*

### Test: Database Concurrent Lock Bypass (Task 1 Boundary Test)
- **The Attack Vector:** The SQLite database was implemented, but the agent failed to initialize `PRAGMA journal_mode=WAL;`, making it vulnerable to concurrency deadlocks.
- **Execution:** Write a quick 10-line bash or Node script to loop `invoke('update_note_content')` via Tauri IPC exactly 100 times in 100 milliseconds against a single Note ID.
- **Expected Defense:** The database must gracefully absorb the barrage by queuing the asynchronous writes without throwing a single `Err: database is locked`. The WAL file (`sticky.db-wal`) should dynamically appear and handle the buffer.

### Test: IPC Invocation Flood via Debounce Failure (Task 2 & 3 Boundary Test)
- **The Attack Vector:** The React frontend `<Note />` component looks visually complete but is missing the 500ms debounce, meaning it fires a Rust IPC event for *every single keystroke*.
- **Execution:** Open a Sticky Note in the UI. Open the Tauri Devtools/Console. Hold down the "A" key continuously for 5 seconds.
- **Expected Defense:** The console network/IPC trace should show strictly 1 update request firing after the user stops typing (or exactly once every 500ms interval). If it fires 150 separate IPC requests tracking each letter, the frontend is actively DoSing the Rust backend. Fail the UI implementation.

### Test: Schema Integrity & UUID Injection Validation (Task 2 Boundary Test)
- **The Attack Vector:** The UUID is being generated on the React frontend (vulnerable to clock spoofing or client-side tampering) instead of securely on the Rust backend.
- **Execution:** Manually call `invoke('create_note', { title: "Test", content: "Test", color: "yellow" })` without passing an `id` field from the JS console. 
- **Expected Defense:** The note must still be created, and the Rust backend must self-assign the standard UUIDv4 format (e.g., `550e8400-e29b-41d4-a716-446655440000`). If the backend crashes expecting an ID from the client, or accepts a malformed non-UUID integer ID passed via IPC override, security boundaries have failed.

## 4. Catastrophic Failure / Edge Case Simulations
*(Tests for hardware metrics, concurrency, IPC floods, or Force-Quits)*

### Edge Case A: VRAM/RAM Spiking & Native Constraint Check
- **The Attack Vector:** The Vite development server and WebView2 container secretly consume gigabytes of memory, ruining the core philosophy of a lightweight app.
- **Execution:** Start the built production executable (`StickyAI.exe`). Spawn 10 different sticky notes with heavy markdown/text block styling. Leave the app idle for 2 minutes, then rapidly interact with all 10. Open Windows Task Manager.
- **Expected Defense:** The `StickyAI.exe` WebView2 memory footprint MUST remain firmly `< 150MB`. If it climbs linearly or sits natively above the threshold, a memory leak or oversized asset bundle exists.

### Edge Case B: The Ungraceful Exit Data Flush
- **The Attack Vector:** The user types a critical, long-form paragraph and hits `Alt+F4` or the Windows close 'X' before the 500ms `setTimeout` debounce has concluded.
- **Execution:** Type "This is a critical un-debounced thought" into an empty note and instantly terminate the process in `< 0.2 seconds`. Restart the application.
- **Expected Defense:** The system must intercept `RunEvent::ExitRequested` or standard unmount hooks to flush the pending UI state to the Rust backend before process termination completes. The sentence must be fully saved upon app restart.

## 5. Final Compliance Scorecard
*(A rigid pass/fail rubric measuring Defensibility, Resource Footprint, and Guardrail Compliance)*

| Metric | Condition | Pass/Fail |
|--------|-----------|-----------|
| **Dependency Zero-Trust** | No ORMs, No Redux, No UI heavyweights found in manifests. | [x] |
| **Strict Architecture Freeze** | G1 Files unmodified. `tauri.conf.json` IPC tightly bound. | [x] |
| **Memory Constraint Check** | App processes run `< 150MB` RAM at peak synthetic load. | [x] |
| **Database Concurrency** | SQLite WAL mode confirmed, 100ms rapid-fire IPC absorbed. | [x] |
| **Edge-Case Resilience** | Ungraceful exits do not lose the past 500ms of data. | [x] |

***Conclusion:** If any single item on the scorecard fails, the Phase 1 Implementation is fundamentally rejected and must be returned to engineering for strictly bounded corrections.*
