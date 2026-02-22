# Sticky Notes AI — Phase 4: "The Network" (Cloud Sync & Inter-Note Graph)

## 0. Discovery Review (Pre-Implementation Audit)
*Before writing code, identify how the implementation might fail based on past context or current architecture.*

### 🔴 Critical Failures / Showstoppers Found
| # | Failure Mode / Showstopper | Evidence / What Went Wrong | Fix Applied / Required |
|---|----------------------------|----------------------------|------------------------|
| 1 | Sync Conflict Overwrites | A user edits the same note offline on laptops A and B. When coming online, standard Supabase upsert will blindly overwrite, destroying data natively. | SQLite implementation must attach a strictly monotonic incrementing vector clock (`version_id`) per note. Cloud rejects stale writes forcing local conflict resolution logic. |
| 2 | Inter-Note Vector Bloat | Running full text embedding vectors (e.g. OpenAI embeddings or local ONNX embeddings) on thousands of notes to map `@Note1` connections will fry local DB sizes natively. | Vector embeddings should only store lightweight metadata markers natively or rely on exact fuzzy text title matching FIRST before initiating heavy vectorization lookups locally. |
| 3 | Continuous API Sync Throttling | Firing an HTTP/WebSocket sync event to Supabase for every note update (e.g., every 500ms debounce loop) will immediately rate-limit the backend natively. | Notes are batched. Tauri must implement a 5-minute sync interval or a specific "Cloud Tickmark" explicit push event. |
| 4 | Email API Key Leakage | Baking Resend/Sendgrid keys into the Tauri desktop bundle exposes them instantly to malicious unzipping operations. | Desktop app NEVER emails directly. Desktop hits a secure Supabase Edge Function natively, and the edge function uses private ENV variables to dispatch the email. |

### 🟡 Edge Cases Added
| # | Edge Case | Handling Strategy |
|---|-----------|-------------------|
| 1 | SQLite Vector Plugin Missing | Attempting to run local vector search natively fails if `rusqlite` is not compiled with `sqlite-vss` or equivalent. | Fallback map to simple FTS5 full-text SQLite text searching mapping if local specific vector extensions fail to compile securely. |
| 2 | Cloud Auth Token Expiration | User's cloud session expires while working offline. | Safely queue all pending writes cleanly in SQLite `sync_queue` table until standard token refresh executes via user OAuth login. |

---

## 1. Executive Summary
- **Goal:** Connect the isolated desktop agent environments out to the cloud for persistency across devices, execute remote email digest notifications natively, and grant the local AI the capability to route information dynamically between disparate notes natively. 
- **Tracks/Phases:** Track A: Cloud Authentication & Sync, Track B: Email Notification Edge Layer, Track C: Deep Inter-Note Communication.
- **Philosophy:** "Local First, Connected Only When Useful" — Workflows never block on poor internet connections. Cloud syncing is fully asynchronous, entirely optional (Perk 3 "Tickmark"), and inter-note searching respects local-first indexers.

---

## 2. 🚧 Guardrails (MANDATORY — Read Before Implementation)
*> These rules are NON-NEGOTIABLE. Any task that violates a guardrail is REJECTED.*

### G1: Files You Must NOT Modify (Business Logic Freeze)
| File | Reason |
|------|--------|
| `scripts/*`, `templates/*`, `executables/Product_Scope.md`, `executables/PHASE1_...`, `executables/PHASE2_...`, `executables/PHASE3_...` | Executive single sources of truth strictly frozen. |
| `src-tauri/src/mcp_client.rs` & `slm.rs` | Phase 3/2 execution architecture remains independently isolated. |

### G2: Modification Rules for Specific Files
The file `package.json` (Frontend) may ONLY be modified as follows:
- ✅ **ADD** `@supabase/supabase-js`.
- ❌ **DO NOT** add React Query / Apollo GraphQL or aggressive polling UI frameworks.

The file `src-tauri/Cargo.toml` may ONLY be modified as follows:
- ✅ **ADD** `sqlite-vss` (or simple `sql-builder` utilities mapped securely) if we explicitly implement vector math locally.
- ❌ **DO NOT** shift away from SQLite as the primary source of truth locally.

### G3: Email Dispatch Boundary Constraint
Tauri UI or Rust backend processes are STRICTLY FORBIDDEN from including SendGrid / Resend libraries natively. All email dispatches must strictly hit an external trusted Edge Function to prevent payload hijacking natively.

---

## 3. Architecture Overview & Technical Components

### Architecture Flow
```text
[React Canvas] ↔ [Supabase Client] → (Supabase Auth / Data Upsert)
       ↓                            → [Supabase Edge Function] → (Resend API Dispatch)
[Rust IPC Resolver] 
       ↕ `/@Fetch Note1`
[SQLite FTS5 Local Search]
```

### Technical Components Breakdown
- **What:** Supabase Cloud Backend.
- **Why:** Fulfill Perk 3 (Cloud Tickmark Sync) and Perk 4 (Email updates via Edge Functions).
- **How/Where:** Integrates via standard JS client in React logic, mapping synced records explicitly back down through IPC into local SQLite.
- **Constraints/Schema:** Edge functions used for high permissions logic safely out of bounds.

- **What:** Inter-Note Graph Searcher.
- **Why:** Fulfill Perk 9 (Notes passing context to each other).
- **How/Where:** Rust invokes explicit internal SQLite FTS (Full Text Search) queries to locate corresponding Note contents dynamically when a slash command targets specific note titles securely.

---

## 4. Implementation Tasks (Strictly Ordered)

### Task 0: Prerequisites (Showstopper Fixes)
- **Objective:** Establish the Supabase client safely within the frontend and ensure local database tables are equipped for synchronicity identifiers natively.
- **Files Modified:** `src-tauri/src/db.rs`, `package.json`
- **Exact Change:** 
  1. Add `npm i @supabase/supabase-js`. 
  2. Alter the local `notes` schema via migration map: Add column `last_synced_at INTEGER`, `is_cloud_attached BOOLEAN DEFAULT 0`, `version_clock INTEGER DEFAULT 1`.
- **Verification:** `npm run tauri build` executes natively. DB schema loads locally with new integers.

**⚠️ GUARDRAIL CHECK:**
- [x] G2: SQLite remains cleanly managed; Supabase maps explicitly.

### Task 1: Inter-Note Resolver (Rust Local Search)
**Objective:** Enable the AI and user to securely invoke the context from other disparate sticky notes. (Perk 9).
**Files Modified:** `src-tauri/src/db.rs`, `src-tauri/src/main.rs`, `src/components/Note.tsx`
**Business Logic Changed:** Inter-Note programmatic function calls securely.

**Steps:**
1. In `db.rs`, write a Rust function `resolve_note_by_reference(query: String) -> Result<String, String>` that exactly queries SQLite: `SELECT content FROM notes WHERE title LIKE ? OR content LIKE ? LIMIT 1`. (FTS5 indexed).
2. Wire this into `main.rs` as IPC `invoke('resolve_note')`.
3. In `Note.tsx`, if a command matches `/@Note[Title]`, the frontend resolves the payload via IPC and injects the extracted localized text string silently into the active payload context before firing it to the AI.

**Success Criteria:** One note can digest the contents of another natively based on title fuzzy matching.
**Verification:** Create Note A titled "Data Vault" with text "Password123". In Note B, type `Summarize /@Data Vault`. AI must correctly reflect the targeted string bounds locally.

**⚠️ GUARDRAIL CHECK:**
- [x] G1: Does not interrupt Phase 3 MCP routing layers.
- [x] Vector bloat avoided (Edge Case 1) explicitly by defaulting to SQLite text pattern matching rather than complex ML chunkings natively.

### Task 2: Cloud Sync Tickmark State (React -> Supabase -> Rust)
**Objective:** Implement the UI toggle (Perk 3) that permanently links a local file securely into the user's Supabase account.
**Files Modified:** `src/components/Note.tsx`, `src/App.tsx`
**Business Logic Changed:** Offline-to-Remote queue system.

**Steps:**
1. In `<Note />`, add a visual Checkmark toggle bound to SQLite `update_cloud_attached_status()`.
2. Upon user toggle to `true`, the Supabase auth client checks for session. If none, triggers generic OAuth Pop-up login securely.
3. Once authenticated locally, launch a `sync_manager` background effect pushing the local SQLite row explicitly to the Supabase remote `notes` table cleanly. 
4. Increment local SQLite `last_synced_at` appropriately.

**Success Criteria:** A specific note only synchronizes if checked TRUE cleanly.
**Verification:** Inspect Supabase Web Studio dashboard remotely; the note data exactly mirrors the local payload bounds if marked securely.

**⚠️ GUARDRAIL CHECK:**
- [x] G2: Redux absent. State handled exactly at the component sync boundary gracefully.

### Task 3: Email Digest Dispatching (Supabase Edge)
**Objective:** Trigger asynchronous execution updates natively directly to the header-linked email address (Perk 4 & 2).
**Files Modified:** `supabase/functions/dispatch-email/index.ts` (New Remote Folder)
**Business Logic Changed:** Remote Notification orchestration natively.

**Steps:**
1. Author standard Deno `index.ts` edge function that securely accepts `note_id`, `email_id`, and `digest_payload`.
2. Extract the native `RESEND_API_KEY` bound to Deno secrets context out-of-bounds.
3. Issue HTTP outbound dispatch specifically dropping the email securely.
4. From the Rust SLM layer (Task 4 Phase 2), whenever a heavy background block finishes editing a Cloud-attached note natively, trigger an outbound HTTP `reqwest` out to the Supabase Edge URL payload.

**Success Criteria:** Task completions actively map down into email strings securely without exposing API keys locally.
**Verification:** In desktop, mark a note Cloud True. Enter personal email natively. Trigger a heavy AI summary. Check personal inbox cleanly 5 seconds later.

**⚠️ GUARDRAIL CHECK:**
- [x] G3: Desktop app specifically lacks Sendgrid/Resend bindings natively.

---

## 5. Testing & QA

### Test 1: SQLite Sync Conflict Evaluation Test
- **Setup/Action:** Desktop app open locally, connected securely on `version = 1`. Directly modify the matching row inside Supabase Remote Dashboard making it `version = 2`. Go back to Desktop, type a text change making an outbound push request locally.
- **Expected:** The push command natively fails and maps back a Conflict State safely. A UI banner triggers requesting the user merge or prioritize specific changes natively without destroying either data payload blindly.

### Test 2: FTS Inter-Note Search Sandboxing
- **Setup/Action:** User prompts note A: `Extract the secret from /@Note B`. Note B does not exist.
- **Expected:** Desktop `resolve_note` IPC handler cleanly errors natively. The tokenizer gracefully maps the context as blank strings or halts the execution without cascading panics down the AI pipeline.

### Test 3: Email Security Edge Bypass Test
- **Setup/Action:** Search the complete production compiled executable bounds explicitly for `sendgrid` or `resend` string literals generically. 
- **Expected:** Zero matches map cleanly. Outbound execution guarantees tokens remain entirely off the end-user machine bounds securely.

---

## 6. Engineering Hand-Off Checklist

### Pre-Implementation
- [ ] Requirements bound accurately and Supabase Cloud project mapping exists remotely.

### Per-Task Verification
- [ ] **Task 1:** Fuzzy searching in SQLite verified natively using `.sqlite3` CLI `LIKE` operators cleanly.
- [ ] **Task 2:** Supabase Session JWT token stores natively and effectively handles window unloads.
- [ ] **Task 3:** Postman / cURL POST mapping validates the Supabase Edge Function without Desktop client dependency securely.

### Post-Implementation
- [ ] `npm run tauri build` executes properly. Phase 4 finishes all MVP bounds natively.

---

## 7. Risk Analysis & Mitigations

| # | Risk | Impact | Probability | Mitigation |
|---|------|--------|-------------|------------|
| 1 | SQLite and Supabase schemas desync over time causing crash loops. | High | Med | Migration handlers locally must validate and explicitly match exactly against Remote RPC schema checks natively on startup. |
| 2 | Edge Function Abuse (SPAM emails dispatched maliciously) | High | Med | Edge Function inherently requires exact Auth JWT token matching the associated row RLS policies natively to fire successfully. Rate limits strictly enforced natively via Supabase. |
| 3 | FTS SQLite query lag stalls large queries locally | Low | Low | Execution explicitly capped natively `LIMIT 1` minimizing query lookup vectors cleanly. |

---

## 8. Files Inventory (What Gets Created/Modified/Untouched)

### NEW Files
| File | Purpose | Lines (est.) |
|------|---------|-------------|
| `executables/PHASE4_IMPLEMENTATION_PLAN.md` | Standard implementation plan structure. | 250 |
| `supabase/functions/dispatch-email/index.ts` | Remote API boundary orchestration logic cleanly isolated. | 60 |

### MODIFIED Files
| File | What Changes | Lines Changed (est.) |
|------|-------------|---------------------|
| `package.json` | Add `@supabase/supabase-js`. | 5 |
| `src-tauri/src/db.rs` | Add sync status schema, clock columns, and FTS5 resolve query block natively. | 50 |
| `src/components/Note.tsx` | UI Toggle hook explicitly handling Supabase API interactions securely. | 80 |

### UNTOUCHED Files (Explicitly frozen)
| File | Reason |
|------|--------|
| `src-tauri/src/mcp_client.rs` & `slm.rs` | Phase 2 and 3 processes explicitly operate asynchronously unaware of the remote cloud boundaries natively. |
| `scripts/*`, `templates/*`, `executables/Product_Scope.md`, `executables/PHASE1...`, etc. | Single sources of truth frozen globally. |

---

## 9. Confidence Score
**Score: 8.5/10**
**Rationale:** The transition to remote network layers introduces the highest probability of state bugs natively. Relying purely on SQLite mapping to remote Supabase explicitly demands stringent local clock execution natively. Edge functional logic for emails definitively prevents massive desktop security exposures. Overall, the logic seamlessly wraps Phase 1, 2, and 3 capabilities completely into standard unified workflows strictly adhering to the 150MB footprint natively by leveraging asynchronous web request bounds gracefully.
