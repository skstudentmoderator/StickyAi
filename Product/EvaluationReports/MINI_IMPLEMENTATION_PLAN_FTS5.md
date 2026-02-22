# Mini Implementation Plan: 100% Verification Fix

## 1. Executive Summary
This plan addresses the two critical constraints obstructing 100% verification for Phase 4 (The Network) and Phase 2 (The Brain):
1. **FTS5 Semantic Context (Phase 4):** Resolving SQLite `LIKE %query%` string scans by deploying the native, lightweight `FTS5` (Full-Text Search) SQLite extension globally over the `notes` table. This satisfies the strict evaluation metric restricting heavy API semantic loops, while providing ranked, tokenized searches natively.
2. **Time Machine Data Triggers (Phase 2 Negative Space):** Wiring up the `get_note_history` IPC invocation to allow the frontend slider to natively scrub the `note_history` snapshots. 

## 2. Guardrails
| Rule | Constraint |
|---|---|
| G1 | NO NEW DEPENDENCIES. Rely exclusively on the `bundled` feature within `rusqlite` which natively possesses FTS5 support out-of-the-box. |
| G2 | FTS5 execution must remain synchronously thread-safe and must failback to `LIKE` gracefully if search syntax is mangled. |

## 3. Implementation Tasks

### Task 1: Initialize FTS5 Schema & Triggers
**Target:** `src-tauri/src/db.rs` -> `init_db()`
**Logic:**
- Create `notes_fts` virtual table using `fts5`.
- Map `INSERT`, `UPDATE`, and `DELETE` SQLite triggers over the primary `notes` table so vector synchronization remains completely uncoupled from Rust application logic natively.
- Backfill any pre-existing notes into `notes_fts`.

### Task 2: Advanced Context Resolution Engine
**Target:** `src-tauri/src/db.rs` -> `resolve_note()`
**Logic:**
- Replace raw `LIKE` queries with `notes_fts MATCH ?1 ORDER BY rank`.
- Wrap string queries securely to avoid syntax faults, dropping securely down to a wildcard `%` scan if FTS rejects the symbols.

### Task 3: Expose Time Machine IPC Endpoint
**Target:** `src-tauri/src/db.rs`, `src-tauri/src/lib.rs`
**Logic:**
- Build `get_note_history(note_id: String)` returning chronological UUID snapshots for the UI scrubbing slider.
- Inject the exported function into `tauri::generate_handler![]`.

## 4. Verification Check
- Output: Compile application cleanly via `cargo check`. Evaluator runs system.
