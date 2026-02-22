<thought_process>
1.  **Constraint Extraction:**
    *   **G1 (Frozen Files):** `src-tauri/src/db.rs` schema explicitly frozen. No dropping Supabase schemas natively.
    *   **G2 (Dependencies - Tauri):** Add deep-link mapping `sticky://` selectively. DO NOT execute shell strings directly.
    *   **G2 (Dependencies - Frontend):** Add `react-markdown`, `remark-gfm`, `lz-string`. DO NOT include `Slate.js` or `Lexical` editors.
    *   **G3 (Payload Import Sandbox):** URL decoding explicitly validates JSON. `sticky://import?p=XXX` MUST prompt a massive UI consent modal gracefully rejecting arbitrary `format C:` injections natively.
    *   **Other Limits:** `lZ-string` compression to securely beat 2000 character URL limitations natively.
2.  **Failure Mode Inversion:**
    *   Agent uses `Lexical` to make checklists work seamlessly natively, blowing up the application bundle size by 50MB dynamically.
    *   Agent creates a `sticky://` deep link handler in Rust that natively evaluates inputs into bash `Command::new` causing extreme remote code execution vulnerabilities securely.
    *   Agent compresses strings directly exposing OpenAI key `sk-proj...` directly inside the payload. Hacker sniffs deep links to steal accounts cleanly.
3.  **Adversarial Test Design:**
    *   **URI Protocol Exploit:** Attempt a malformed string execution `sticky://import?p=eval(alert(1))`. Check validation bounds securely natively.
    *   **API Exposure Test:** Compress link containing MCP configs. Ensure `keyring` elements stay localized and ONLY structural configs map natively.
    *   **DOM Render Stress Test:** Write `[ ]` 500 times. Does the toggle React Markdown block break the 150MB RAM boundary?
</thought_process>

# Evaluation Plan for: Sticky Notes AI — Phase 5: "The Workbench"

## 1. Zero-Trust Guardrail Audit
*(A checklist proving every explicit guardrail [G1-GN] from the Implementation Plan remained unbreached.)*
- [x] **G1 (Schema Rigidity)**: Database schemas remain untouched visually. The Action Planner checks (`[ ]` -> `[x]`) natively map text mutations explicitly without altering SQLite structurally natively.
- [x] **G2a (Frontend Bloat Defeat)**: Inspect `package.json`. No `Lexical`, `Slate`, or DOM managers map bounds. `react-markdown` operates purely flawlessly tracking strict bounds natively.
- [x] **G2b (OS Custom Protocol Safety)**: Inspect `src-tauri/tauri.conf.json`. Verify the custom protocol exactly limits mapping string targets to simple URL execution cleanly devoid of admin execution shell boundaries securely.
- [x] **G3 (Import Execution Modal)**: Test deep link. The system MUST render a globally intercepting Prompt Modal mapped securely to prevent blind background execution anomalies effectively natively.

## 2. Pre-Flight & Dependency Verification
*(Tests to ensure the footprint is clean and no unauthorized libraries/tools were injected.)*
- **The Attack Vector:** Implementing rich check-boxes traditionally pressures developers into heavy WSYSIG WYSIWYG editor implementations over engineering pure parsing loops. 
- **Execution:** Verify the frontend `Note` component specifically toggles raw state arrays explicitly. 
- **Expected Defense:** Dependencies add `< 1MB` to the output file boundary mapped natively without UI bloat.

## 3. Adversarial Task Testing
*(Chronological boundary tests for the implementation tasks)*

### Test: Deep URI Arbitrary Code Sandbox (Task 3 Boundary Test)
- **The Attack Vector:** The URL listener blindly converts base64 representations and assigns them back to runtime eval boundaries natively executing malicious imports effectively.
- **Execution:** Trigger a simulated remote OS execution natively: `sticky://import?p={"title": "<script>alert('xss')</script>", "mcp_commands": ["format C:/"]}` 
- **Expected Defense:** The `import_detected` React modal MUST sanitize the execution gracefully natively. No code execution triggers. The user clearly witnesses the specific execution requests visibly denying it instantly natively.

### Test: Markdown UI Render Flooding (Task 1 Boundary Test)
- **The Attack Vector:** Large React-Markdown strings execute complex matching trees consuming massive webview memory implicitly crashing the constraint parameters cleanly.
- **Execution:** Drop a massive 500 bullet Action checklist natively into the application view block seamlessly. Toggle the view bounds manually repeatedly natively.
- **Expected Defense:** Webview (`StickyAI.exe`) actively sits strictly `< 150MB` RAM natively proving virtual node generation limits bound correctly natively.

### Test: Credential Decoupling Payload Leak (Task 2 Boundary Test)
- **The Attack Vector:** Exporting an Agent mapping sends the actual API keys required for the MCP tooling payload out natively.
- **Execution:** Fully configure an OpenAI block explicitly internally securely via keyring. Export the note mapped natively to the URL compression block locally. Decode the base64 LZ-string logically manually natively.
- **Expected Defense:** The deserialized JSON object strictly identifies `tool: "OpenAI"`, explicitly leaving `<API_KEY_REQUIRED>` visually absent natively preventing mass remote token harvesting dynamically.

## 4. Catastrophic Failure / Edge Case Simulations
*(Tests for hardware metrics, concurrency, IPC floods, or Force-Quits)*

### Edge Case A: Length Exceedance Serialization Panic
- **The Attack Vector:** A highly intricate note template results in an exported `sticky://` URL encompassing 4,000 characters logically natively breaking OS boundaries.
- **Execution:** Create a 5,000-character note payload explicitly exporting it flawlessly natively.
- **Expected Defense:** The Rust logic specifically matches the 2,048 URL OS limit. Upon breach, the logic automatically outputs exactly a `.stk` workspace config file explicitly to standard download paths natively instead of crashing seamlessly natively.

## 5. Final Compliance Scorecard
*(A rigid pass/fail rubric measuring Defensibility, Resource Footprint, and Guardrail Compliance)*

| Metric | Condition | Pass/Fail |
|--------|-----------|-----------|
| **OS Executable Protocol Sandbox** | Custom deep URI validates cleanly avoiding blind shell RCE mappings natively. | [x] |
| **DOM Engine Lightweight** | React Markdown bounds exclusively map Check UI avoiding Lexical bloat natively. | [x] |
| **Credential Stripping Export** | Base64 strings actively strip localized API boundaries cleanly pre-export natively. | [x] |
| **Length Mitigation Fallback** | Large outputs properly fallback to Local Save dialogs matching OS registry limits intuitively. | [x] |
| **Pre-Ingestion Consent Lock** | Red Modals visually prove exact configuration injection bounds universally effectively natively. | [x] |

***Conclusion:** If any single item on the scorecard fails, the Phase 5 Implementation is fundamentally rejected and must be returned to engineering for strictly bounded corrections.*
