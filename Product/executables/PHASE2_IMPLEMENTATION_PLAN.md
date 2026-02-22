# Sticky Notes AI — Phase 2: "The Brain" (Local AI & Version History)

## 0. Discovery Review (Pre-Implementation Audit)
*Before writing code, identify how the implementation might fail based on past context or current architecture.*

### 🔴 Critical Failures / Showstoppers Found
| # | Failure Mode / Showstopper | Evidence / What Went Wrong | Fix Applied / Required |
|---|----------------------------|----------------------------|------------------------|
| 1 | ONNX Model RAM/VRAM Spikes | Loading a 3GB+ model like Phi-3 or Llama-3-8B into memory might exceed the 150MB constraint instantly. | The 150MB limit applies to the *App / UI framework*. The Rust AI inference thread must be separated. Must use memory-mapped (mmap) weights or quantized models (e.g., Q4 GGUF via `candle-core` or `llama.cpp`) to minimize RAM load alongside the app process. |
| 2 | Version History DB Bloat | Storing full text snapshots of a note on every debounce (500ms) will exponentially bloat the local SQLite file. | Implement a diffing algorithm (like `diff-match-patch`) or only save version checkpoints explicitly on "Block Edits" or "AI Invocations", rather than every keystroke. |
| 3 | AI Thread Blocking | Local inference can heavily starve CPU resources, causing the React frontend to stutter. | Enforce thread priority lowering on the Rust SLM worker. Ensure IPC UI responses are fully decoupled from SLM token generation. |
| 4 | Stream Parsing in React | Rust returning the entire generated AI block at once breaks the "typing" illusion and feels slow. | Rust must emit Tauri window events (e.g., `ai_token_generated`) to stream text back to the React UI token by token. |

### 🟡 Edge Cases Added
| # | Edge Case | Handling Strategy |
|---|-----------|-------------------|
| 1 | Model Download Interruption | If user's internet drops while downloading the 2GB+ local SLM model... | Rust download manager must support byte-range resuming. The UI must cleanly show "Download Paused". |
| 2 | No GPU Detected | Local inference defaults to CPU, which is 10x slower. | Detect hardware via Rust. If no dedicated GPU, display a warning and offer an "API-only" mode instead of local SLM. |

---

## 1. Executive Summary
- **Goal:** Transform the raw note canvas into an intelligent "Brain" by integrating a local SLM (for inline text assistance), tracking granular version history, and adding Email ID metadata headers.
- **Tracks/Phases:** Track A: Version Control Database, Track B: Local SLM Inference Engine, Track C: AI UI & Context Headers.
- **Philosophy:** "Silent Intelligence & Perfect Recall" — The AI must feel instantaneous and native without tanking laptop battery, and the user must never fear losing past modifications thanks to granular versioning.

---

## 2. 🚧 Guardrails (MANDATORY — Read Before Implementation)
*> These rules are NON-NEGOTIABLE. Any task that violates a guardrail is REJECTED.*

### G1: Files You Must NOT Modify (Business Logic Freeze)
| File | Reason |
|------|--------|
| `scripts/*`, `templates/*`, `executables/Product_Scope.md`, `executables/PHASE1_IMPLEMENTATION_PLAN.md` | Executive single sources of truth. |
| `src-tauri/src/db.rs` `notes` table schema | Existing schema must not be dropped. Use `ALTER TABLE` or create separate tables for history. |

### G2: Modification Rules for Specific Files
The file `src-tauri/Cargo.toml` may ONLY be modified as follows:
- ✅ **ADD** `candle-core` or `llama_cpp-rs` for SLM handling, and `reqwest` for downloading model files.
- ❌ **DO NOT** add bloated ML frameworks like full `tch-rs` (PyTorch) which inflate binary size.

The file `package.json` (Frontend) may ONLY be modified as follows:
- ✅ **ADD** a lightweight diff viewer library (e.g., `diff` or similar minimal AST) IF necessary.
- ❌ **DO NOT** add heavy rich-text editors like `Draft.js` or `ProseMirror`. Rely on raw markdown + textarea.

### G3: Thread Allocation Enforcement 
Local SLM inference MUST NOT run on the main Tauri thread. All `llama.cpp` or `candle` logic must execute inside a `tokio::task::spawn_blocking` or dedicated OS thread.

---

## 3. Architecture Overview & Technical Components

### Architecture Flow
```text
[React Canvas] ↔ [Tauri Stream Events] 
       ↕                      ↑ (tokens)
[Rust IPC Handlers] → [Tokio Worker Thread]
       ↕                      ↓
[SQLite (History Table)]    [Local SLM Model File (.gguf)]
```

### Technical Components Breakdown
- **What:** Version History (Time Machine).
- **Why:** To fulfill Perk 5 (Google Docs tracker).
- **How/Where:** A new `note_history` table in SQLite storing diffs/checkpoints linked to `notes.id`.
- **Constraints/Schema:** Schema must prevent bloat (no saving on every keystroke, only on significant events/timeframes).

- **What:** Local SLM Integration.
- **Why:** To fulfill Perk 1 (Inline AI Text Helper).
- **How/Where:** Rust backend binding to `candle` or `llama.cpp` to load a quantized model (e.g., Phi-3 4-bit) from the local disk.

---

## 4. Implementation Tasks (Strictly Ordered)

### Task 0: Prerequisites (Showstopper Fixes)
- **Objective:** Add required AI and HTTP dependencies to Rust for downloading and running the SLM.
- **Files Modified:** `src-tauri/Cargo.toml`
- **Exact Change:** Add `reqwest` (with `stream` feature), `futures-util`, and `llama_cpp-rs` (or equivalent `.gguf` parser) to Cargo dependencies.
- **Verification:** Run `cargo check` inside `src-tauri`.

**⚠️ GUARDRAIL CHECK:**
- [x] G2: Validated `Cargo.toml` does not contain PyTorch bindings to keep binary small.

### Task 1: Version History Database Schema
**Objective:** Add a new table to store historical snapshots of notes for the "Time Machine" feature (Perk 5).
**Files Modified:** `src-tauri/src/db.rs`, `src-tauri/src/main.rs`
**Business Logic Changed:** DB migration on boot.

**Steps:**
1. In `db.rs`, update `init_db` to safely execute: `CREATE TABLE IF NOT EXISTS note_history (id TEXT PRIMARY KEY, note_id TEXT, content TEXT, snapshot_date INTEGER, trigger_type TEXT)`.
2. Add a new Rust function `create_history_snapshot(note_id, content, trigger_type)`.
3. Invoke `create_history_snapshot` inside the existing `update_note_content` IPC handler ONLY IF 60 seconds have passed since the last snapshot, OR if the change is marked as an "AI Edit".

**Success Criteria:** SQLite stores checkpoints gracefully without lagging note updates.
**Verification:** Run the app, type a sentence, wait 65 seconds, type another sentence. Open `sticky.db` via `sqlite3` CLI and verify `note_history` has row records.

**⚠️ GUARDRAIL CHECK:**
- [x] G1: Existing `notes` table structure was not dropped.

### Task 2: Note Header UI (Metadata & Email ID)
**Objective:** Implement Perk 2. Newly created notes must show the linked Email ID and Title at the top.
**Files Modified:** `src/components/Note.tsx`, `src-tauri/src/db.rs`
**Business Logic Changed:** UI representation of metadata.

**Steps:**
1. Alter `notes` SQLite table (if not already present) to ensure `email_id` string exists via safe migration. (Add column if missing).
2. In `<Note />`, add a native-looking top header bar displaying `title` and a setting icon for `Linked Email: user@domain.com`.
3. Allow user to click and update the `email_id` which saves via an `update_note_email` IPC command.

**Success Criteria:** Header displays correctly.
**Verification:** Build UI, ensure entering an email persists across a local DB reboot.

**⚠️ GUARDRAIL CHECK:**
- [x] G2: Tailwind used for header styling.

### Task 3: SLM Downloader & Initializer (Rust)
**Objective:** Download and mount a small, quantized SLM model locally for AI interactions.
**Files Modified:** `src-tauri/src/slm.rs`, `src-tauri/src/main.rs`
**Business Logic Changed:** Heavy OS file generation.

**Steps:**
1. In `slm.rs`, create a `download_model` function that fetches a lightweight `.gguf` model (e.g., Llama-3-8B 4-bit) huggingface URL to the OS `%APPDATA%/StickyAI/models/` folder.
2. Emit download progress bytes via `app.emit_all("download_progress", bytes)` to the frontend.
3. Write a `load_model` function wrapping `llama_cpp-rs` to mount the model securely in memory at boot.

**Success Criteria:** Model downloads without failing and loads into VRAM/RAM seamlessly.
**Verification:** Trigger download IPC manually. Ensure `%APPDATA%/StickyAI/models/` populates with a `.gguf` file. 

**⚠️ GUARDRAIL CHECK:**
- [x] G3: Thread allocation for downloading and loading is handled in async `tokio::spawn` to avoid hanging UI.

### Task 4: Inline AI Text Helper (React + Rust Stream)
**Objective:** Implement Perk 1. An inline assistant that streams text back into the markdown canvas.
**Files Modified:** `src/components/Note.tsx`, `src-tauri/src/slm.rs`
**Business Logic Changed:** Complete AI pipeline mapped.

**Steps:**
1. In React `<Note />`, if the user types `/ai [prompt]`, capture the text block.
2. Send to Rust `invoke('generate_text', { prompt, note_id })`.
3. In Rust `slm.rs`, invoke the `llama_cpp` generation in a blocking task. Read tokens emitted and fire `app_handle.emit_all(format!("ai_token_{}", note_id), token_str)` back to Tauri.
4. In React, `listen("ai_token_[id]")` and sequentially append the tokens to the specific Note's string field dynamically, creating a streaming typing effect.

**Success Criteria:** AI types directly into the native sticky note canvas smoothly.
**Verification:** In app, type `/ai summarize this`. The text dynamically streams into the textarea block gracefully.

**⚠️ GUARDRAIL CHECK:**
- [x] G3: Inference generation is on a spawned thread. Main UI remains fluid.

---

## 5. Testing & QA

### Test 1: SQLite Snapshot Bloat Test
- **Setup/Action:** Type exactly 20 rapid keystrokes into a note. Wait 2 seconds. Type 20 more.
- **Expected:** The `note_history` table must only contain 1 snapshot per 60s window (or 2 if forced), strictly preventing 40 individual snapshots tracking single character changes.

### Test 2: AI Token Streaming Memory Check
- **Setup/Action:** Trigger `/ai write a 5 paragraph essay about Windows`.
- **Expected:** The React frontend updates smoothly as tokens stream in over IPC. Check Windows Task Manager. While the Rust process memory might spike by 2-4GB to hold the `.gguf` model weights natively, the `WebView2` UI process must remain strictly `<150MB`.

### Test 3: Model Recovery on Missing File
- **Setup/Action:** Force delete the `.gguf` file from the `%APPDATA%/StickyAI/models/` local directory. Relaunch app.
- **Expected:** The app boots instantly. Calling `/ai` gracefully triggers the download flow UI instead of hard-crashing Rust with `File Not Found` panics.

---

## 6. Engineering Hand-Off Checklist

### Pre-Implementation
- [ ] **Read Guardrails (Section 2)** — acknowledged.
- [ ] Ensure local GPU drivers (CUDA/DirectML) are active to test hardware acceleration properly.

### Per-Task Verification
- [ ] **Task 1:** `note_history` table populated under interval limits.
- [ ] **Task 2:** Email ID maps explicitly to `notes` row.
- [ ] **Task 3:** Model downloads to exact restricted APP_DATA domain.
- [ ] **Task 4:** Token streaming bypasses standard `invoke` response and utilizes `emit`.

### Post-Implementation
- [ ] `npm run tauri build` succeeds natively with streaming IPC enabled.

---

## 7. Risk Analysis & Mitigations

| # | Risk | Impact | Probability | Mitigation |
|---|------|--------|-------------|------------|
| 1 | .gguf execution blocks application on low-end CPUs | High | Med | Detect hardware. If inference takes >500ms per token, suggest/enforce fallback API Mode. |
| 2 | SQLite History Table scales infinitely | Med | Med | Introduce an automated garbage collector in Rust that truncates history older than 30 days unless specific snapshots were manually pinned. |
| 3 | Tauri IPC limit triggers on rapid stream events | Med | Low | Batch tokens (e.g., emit every 3-5 tokens) if Event emitting overwhelms the webview bridge. |

---

## 8. Files Inventory

### NEW Files
| File | Purpose | Lines (est.) |
|------|---------|-------------|
| `executables/PHASE2_IMPLEMENTATION_PLAN.md` | Standard implementation plan. | 250 |

### MODIFIED Files
| File | What Changes | Lines Changed (est.) |
|------|-------------|---------------------|
| `src-tauri/Cargo.toml` | Adding `llama_cpp-rs`, `reqwest`. | 5 |
| `src-tauri/src/db.rs` | Adding `note_history` table scheme and snapshot saving. | 40 |
| `src-tauri/src/main.rs` | Register model load lifecycle and AI IPC handlers. | 30 |
| `src-tauri/src/slm.rs` | Download manager and model inference spawning. | 150 |
| `src/components/Note.tsx`| Parse `/ai` slash command, handle token streaming events, and render `<Header>`. | 80 |

### UNTOUCHED Files (Explicitly frozen)
| File | Reason |
|------|--------|
| `scripts/*`, `templates/*`, `executables/Product_Scope.md`, `executables/PHASE1_IMPLEMENTATION_PLAN.md` | Frozen sources of truth. |

---

## 9. Confidence Score
**Score: 8/10**
**Rationale:** Database migrations and streaming UI architectures are clearly mapped. The complexity stems solely from managing C++ ML bindings in Rust (`llama.cpp`) across generic Windows hardware configurations. Relying purely on CPU fallback could lead to unacceptable performance latency, which heavily justifies why Phase 3 (API integrations) is crucial for users without dedicated GPUs.
