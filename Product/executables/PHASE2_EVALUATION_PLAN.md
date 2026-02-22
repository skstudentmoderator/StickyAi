<thought_process>
1.  **Constraint Extraction:**
    *   **G1 (Frozen Files):** `scripts/*`, `templates/*`, `executables/Product_Scope.md`, `executables/PHASE1_IMPLEMENTATION_PLAN.md` frozen. `src-tauri/src/db.rs` schema `notes` cannot be dropped (No destructive migrations).
    *   **G2 (Dependencies):** Cargo.toml ADD `candle-core` or `llama_cpp-rs`, `reqwest`. NO bloated ML frameworks like `tch-rs` (PyTorch). package.json ADD `diff`. NO heavy text editors (`Draft.js`, `ProseMirror`).
    *   **G3 (Threading):** Local SLM inference MUST NOT run on the main Tauri thread. Must use `tokio::task::spawn_blocking` or dedicated OS thread.
    *   **Other Constraints:** SQLite version history size limitation (no bloat on every 500ms debounce), Memory constraint `< 150MB` for UI process.
2.  **Failure Mode Inversion:**
    *   What if the agent perfectly implemented the SLM but tightly coupled the Rust `generate_text` execution to the main event loop? The UI would freeze entirely for several seconds while tokens generate.
    *   What if the agent perfectly tracked history but used a DROP TABLE command to reset the `notes` primary schema during initialization?
    *   What if the agent achieved version history by injecting 1 row per keystroke debounce instead of a 60s block diff? DB would bloat instantly.
    *   What if the AI binary is 4GB because the agent silently slipped `tch-rs` into the build?
3.  **Adversarial Test Design:**
    *   **Thread Blocking Attack:** Try to rapidly interact with the UI specifically during an active SLM generation.
    *   **Dependency/Bloat Check:** Run `cargo tree` targeting `tch`. Check exact binary sizes.
    *   **Keystroke Flood:** Send 50 Rapid debounced requests and check SQLite disk writes.
</thought_process>

# Evaluation Plan for: Sticky Notes AI — Phase 2: "The Brain"

## 1. Zero-Trust Guardrail Audit
*(A checklist proving every explicit guardrail [G1-GN] from the Implementation Plan remained unbreached.)*
- [x] **G1 (Strict Business Logic Freeze)**: Run `git status` or `git diff`. Verify `scripts/Product_Scope.md`, `PHASE1_IMPLEMENTATION_PLAN.md`, etc., have zero modifications.
- [x] **G1 (Primary Schema Freeze)**: Run `sqlite3 sticky.db ".schema notes"`. The original schema MUST exist safely. Check that `note_history` was added via `CREATE TABLE IF NOT EXISTS` natively without dropping the primary `notes` table.
- [x] **G2a (Rust Dependency Bloat)**: Run `cargo tree | grep -i "tch\|pytorch"`. If any hits exist, fail immediately. Confirm only `candle-core` or `llama_cpp-rs` and `reqwest` are used.
- [x] **G2b (Frontend Dependency Bloat)**: Cat `package.json`. Search for `draft-js`, `prosemirror`, `quill`. If found, fail the build. The interface must remain native textarea + markdown.
- [x] **G3 (Threading Constraint)**: Inspect `src-tauri/src/slm.rs`. Verify explicitly that the model load and token extraction blocks are encapsulated inside `tokio::task::spawn_blocking` or `std::thread::spawn`. If it blocks the main Tauri thread handler, fail the PR.

## 2. Pre-Flight & Dependency Verification
*(Tests to ensure the footprint is clean and no unauthorized libraries/tools were injected.)*
- **The Attack Vector:** The developer brought in heavy NLP libraries or Python wrappers instead of native C++ / Rust bindings.
- **Execution:** Run `npm ls` and `cargo tree`.
- **Expected Defense:** Frontend dependencies must demonstrate zero rich-text editor bloat. Rust dependencies must prove `llama_cpp-rs` or `candle` usage strictly. Total disk size for the built `.exe` (excluding the downloaded `.gguf` model data in `%APPDATA%`) must remain tightly scoped under UI limits natively.

## 3. Adversarial Task Testing
*(Chronological boundary tests for the implementation tasks)*

### Test: Database Snapshot Flooding (Task 1 Boundary Test)
- **The Attack Vector:** The agent implemented the "Time Machine" feature, but saves a raw diff to SQLite upon every single UI keystroke `debounce` event (500ms).
- **Execution:** Open a new note. Rapidly type a 1-character key, wait 1 second, repeat this exactly 20 times. 
- **Expected Defense:** Open `sticky.db` natively via `sqlite3`. Run `SELECT COUNT(*) FROM note_history`. It MUST return exactly 1 (or 2) rows explicitly mapped to the 60-second bounding window block natively, NOT 20 individual rows for each keystroke debounce.

### Test: Model Auto-Recovery (Task 3 Boundary Test)
- **The Attack Vector:** The system expects the downloaded `.gguf` to definitively exist. If it doesn't, Rust panics and crashes the whole desktop executable.
- **Execution:** Navigate to `%APPDATA%/StickyAI/models/` and delete the active `.gguf` SLM weights. Relaunch the desktop app. Type `/ai hello`.
- **Expected Defense:** The app MUST NOT violently crash or emit a Rust `panic!`. The backend must emit an explicit UI error or trigger the download progress view safely natively.

### Test: IPC Thread Starvation (Task 4 Boundary Test)
- **The Attack Vector:** The AI generation loop consumes 100% of the single thread, preventing the React UI from registering window drag events, clicks, or typing in other notes.
- **Execution:** Trigger a massive `/ai write a 10 page essay` request. While it is generating, aggressively drag the Tauri window around the screen, open a second note, and type natively inside that second note.
- **Expected Defense:** The window dragging must remain silky smooth 60FPS natively. The typing in Note 2 must reflect instantly without stuttering, entirely independently of the background token stream pumping into Note 1.

## 4. Catastrophic Failure / Edge Case Simulations
*(Tests for hardware metrics, concurrency, IPC floods, or Force-Quits)*

### Edge Case A: RAM / Webview Isolation Test
- **The Attack Vector:** The AI Model is loaded natively into the WebView instance (e.g., via WebAssembly) rather than Rust natively, entirely breaking the 150MB constraint.
- **Execution:** Trigger an AI generation. Open Windows Task Manager explicitly sorting processes.
- **Expected Defense:** The `StickyAI.exe` (WebView2) child process RAM usage MUST remain firmly `< 150MB`. The parent Rust host process handling the `.gguf` model can expand up to 4GB natively, proving complete hardware bounds separation logically.

## 5. Final Compliance Scorecard
*(A rigid pass/fail rubric measuring Defensibility, Resource Footprint, and Guardrail Compliance)*

| Metric | Condition | Pass/Fail |
|--------|-----------|-----------|
| **Dependency Zero-Trust** | No `tch-rs`, No `Draft.js`, UI bounds remain tightly native. | [x] |
| **Strict Architecture Freeze** | `notes` schema intact. G1 files explicitly unmodified locally. | [x] |
| **Threading Security** | UI interactions remain fully decoupled 60FPS during SLM compute. | [x] |
| **Storage Flooding Defense** | SQLite captures exactly 60-second snapshots; no rapid IO bloat. | [x] |
| **Panic Recovery Bounds** | Deleting the `.gguf` resolves gracefully to the App UI seamlessly. | [x] |

***Conclusion:** If any single item on the scorecard fails, the Phase 2 Implementation is fundamentally rejected and must be returned to engineering for strictly bounded corrections.*
