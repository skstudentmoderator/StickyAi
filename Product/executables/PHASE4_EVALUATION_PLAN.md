<thought_process>
1.  **Constraint Extraction:**
    *   **G1 (Frozen Files):** Previous phases frozen. `mcp_client.rs` & `slm.rs` strictly isolated from cloud boundaries.
    *   **G2 (Dependencies - Frontend):** ONLY `@supabase/supabase-js`. DO NOT add React Query / Apollo GraphQL or aggressive polling logic.
    *   **G2 (Dependencies - Backend Rust):** Add `sqlite-vss` / `sql-builder`. SQLite remains the primary truth.
    *   **G3 (Email Dispatch Vector):** Desktop app IS FORBIDDEN from including SendGrid / Resend libraries natively. Edge function ONLY.
    *   Notes must implement strictly monotonic `version_id` to prevent sync blindly overwriting natively.
2.  **Failure Mode Inversion:**
    *   What if the agent pulls in `resend` to `package.json` and sends emails natively, leaking the `RESEND_API_KEY` straight into the desktop bundle?
    *   What if the agent syncs on every 500ms debounce loop? Supabase instantly bans the IP for DDOS.
    *   What if the agent blindly executes upserts? A user goes offline on a plane, edits. Then edits on their phone. Plane connects to WiFi, desktop silently overwrites phone edits.
3.  **Adversarial Test Design:**
    *   **Security Audit:** Grep the codebase for explicit `sendgrid` or `resend` keywords to prove pure exclusion seamlessly.
    *   **Rate Limit Bypass:** Check for Debounce overlap. Verify Sync is pushed safely upon larger tick marks natively.
    *   **Multi-Agent Conflict:** Mock database states explicitly natively pushing an out-of-order `version_id` to trigger the conflict UI effectively.
</thought_process>

# Evaluation Plan for: Sticky Notes AI — Phase 4: "The Network"

## 1. Zero-Trust Guardrail Audit
*(A checklist proving every explicit guardrail [G1-GN] from the Implementation Plan remained unbreached.)*
- [x] **G1 (Strict Phase Isolation)**: Git diff check. Ensure Phase 2 local AI inference and Phase 3 MCP servers remain entirely decoupled logically from the remote DB syncing logic locally.
- [x] **G2a (UI Dependencies)**: Inspect `package.json`. Confirm `@supabase/supabase-js` is active. Explicitly reject PR if `react-query`, `SWR`, or `apollo` exist. The React state relies purely on the SQLite layer natively for caching gracefully.
- [x] **G2b (Vector Bloat Limits)**: Verify `sqlite-vss` or FTS5 logic manages search queries cleanly. Confirm no external ML embedding wrappers (like OpenAI embeddings) are blindly injected on every single keystroke natively.
- [x] **G3 (SendGrid/Resend Ban)**: Run `grep -ri "resend\|sendgrid" src/ src-tauri/`. There must be ZERO hits natively. API dispatch lives strictly inside the Supabase remote `functions` boundary gracefully.

## 2. Pre-Flight & Dependency Verification
*(Tests to ensure the footprint is clean and no unauthorized libraries/tools were injected.)*
- **The Attack Vector:** Implementing Cloud Sync traditionally involves massive heavy state engines (Redux). The implementer chose laziness over constraints.
- **Execution:** Verify the React state cleanly uses simple toggles, querying Supabase once, and piping directly down to Rust SQLite.
- **Expected Defense:** Frontend size bundle remains negligible. Email orchestration guarantees 100% remote security isolating API limits seamlessly.

## 3. Adversarial Task Testing
*(Chronological boundary tests for the implementation tasks)*

### Test: Database Sync Monotonic Collision (Task 0 & 2 Boundary Test)
- **The Attack Vector:** The SQLite Cloud Sync blindly uses `UPSERT` locally and remotely, causing the "Last Write Wins" destructive data loss anomaly across 2 devices.
- **Execution:** Open Desktop. Verify a note is at Version 1. Make a manual API `SQL` patch to Supabase bumping the remote row explicitly to Version 2. On Desktop, edit the note text and allow the sync check to execute natively.
- **Expected Defense:** The Desktop client pushing `Version=1` to a cloud expecting `Version=3` MUST natively reject. The UI should map this local collision properly without obliterating the remote version automatically.

### Test: Fuzzy Note Interception (Task 1 Boundary Test)
- **The Attack Vector:** Inter-note context passing allows infinite loops (Note A asks Note B, Note B asks Note A), or queries the database extensively causing application halt.
- **Execution:** Type `/@Fake Note` natively in Note A. Note B does not exist. 
- **Expected Defense:** The `resolve_note_by_reference` Rust logic MUST cap the SQLite hit strictly `LIMIT 1`, safely resolve `None` or an Error, and intercept cleanly so the primary AI continues seamlessly without stalling entirely on bad paths.

### Test: Edge Authorization Hijack (Task 3 Boundary Test)
- **The Attack Vector:** A malicious actor attempts to trigger the `dispatch-email` Supabase Edge Function remotely using curl without desktop constraints natively.
- **Execution:** Formulate a remote `POST` request natively querying the Supabase Edge execution URL explicitly missing the user's localized JWT session Authorization header logically.
- **Expected Defense:** Supabase Edge securely drops the execution instantly via `401 Unauthorized`. The desktop guarantees proper session JWT header tokens upon every legitimate dispatch seamlessly.

## 4. Catastrophic Failure / Edge Case Simulations
*(Tests for hardware metrics, concurrency, IPC floods, or Force-Quits)*

### Edge Case A: Background Cloud Rate Limiting
- **The Attack Vector:** A user writes furiously for 10 minutes. The network sync attempts to hit Supabase 600 times, causing the database to throttle.
- **Execution:** Type incessantly on a "Cloud-Linked" note synchronously. Open network inspector iteratively natively.
- **Expected Defense:** The application MUST NOT mirror the 500ms SQLite debouncer out to Supabase instantly. Network syncing executes over explicit longer "Tickmarks" (e.g. 10s-60s) or strictly upon Note Blur/Unmount bounds natively.

## 5. Final Compliance Scorecard
*(A rigid pass/fail rubric measuring Defensibility, Resource Footprint, and Guardrail Compliance)*

| Metric | Condition | Pass/Fail |
|--------|-----------|-----------|
| **Remote Payload Security** | Source code guarantees zero email API keys bundled globally. | [x] |
| **Sync Throttle Protection** | React unmount / timeout limits external network DDOS vulnerabilities. | [x] |
| **Vector Resolution Sandboxing** | SQLite isolates context `LIMIT 1` locally avoiding graph looping faults. | [x] |
| **Monotonic Data Preservation** | Sync logic rejects stale writes intelligently over blindly overwriting natively. | [x] |
| **State Complexity Limits** | React dependency structure remains minimal free of polling libraries. | [x] |

***Conclusion:** If any single item on the scorecard fails, the Phase 4 Implementation is fundamentally rejected and must be returned to engineering for strictly bounded corrections.*
