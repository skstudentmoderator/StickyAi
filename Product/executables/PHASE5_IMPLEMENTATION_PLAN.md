# Sticky Notes AI — Phase 5: "The Workbench" (UI Polish & Marketplace Export)

## 0. Discovery Review (Pre-Implementation Audit)
*Before writing code, identify how the implementation might fail based on past context, current architecture, or hardware limits.*

### 🔴 Critical Failures / Showstoppers Found
| # | Failure Mode / Showstopper | Evidence / What Went Wrong | Fix Applied / Required |
|---|----------------------------|----------------------------|------------------------|
| 1 | React UI Block on Heavy Checklists | Generating a massive 50-step interactive UI checklist string directly into a raw `textarea` element breaks the DOM and is impossible natively in basic HTML textareas. | The UI `<Note />` component must dynamically switch from a raw `textarea` into a Rich Markdown Renderer explicitly when an `<action-plan>` block is output by the AI parsing layer. |
| 2 | Invalid JSON Export Serialization | When exporting a "Note Template" out to a URL, dumping a raw SQLite row containing line breaks and quotes will corrupt the payload natively. | The Rust backend must explicitly serialize the note configuration (MCP paths, title, color, system prompt instructions) into a strictly escaped Base64 or JSON-LZW (compressed) string before appending it to a URL. |
| 3 | Malicious URL Import Injection | Importing an MCP workspace configuration from a Twitter URL natively executes arbitrary commands on the victim's host if blind-parsed. | The import URL parsing router must strictly strip executable JS block injections, and the user must be prompted with a large red native `Confirm Integration Scope` permission modal before the desktop accepts the external template. |

### 🟡 Edge Cases Added
| # | Edge Case | Handling Strategy |
|---|-----------|-------------------|
| 1 | URL Endpoint Too Long for Windows | Base64-encoded notes easily exceed the historic 2,048 character URL limits in native Windows shells. | Tauri will utilize LZ-string compression locally before Base64 encoding. If still too large, the app will generate a `.stk` workspace config JSON file locally to share instead of a pure URL. |
| 2 | Checklist State Desync | User checks a box on the AI's action plan, but instantly closes the app before SQLite registers it. | The individual checkbox state mutation directly bypasses the 500ms debounce loop, forcing an immediate, synchronous SQLite write via IPC natively. |

---

## 1. Executive Summary
- **Goal:** Complete the final missing UI/UX milestones (Perk 10 & 11) by converting standard notes into interactive action planners, and establishing the foundational "Sticky Agent" Marketplace Export loop.
- **Tracks/Phases:** Track A: Dynamic Interactive Checklists (Perk 10), Track B: Compressed URL Serialization (Export), Track C: Deep-Link Import Security Routers.
- **Philosophy:** "Interactive yet Immutable" — The AI's outputs must morph into interactive DOM elements cleanly, and exporting those setups must be highly compressed, foolproof, and intensely sandboxed against phishing vectors natively.

---

## 2. 🚧 Guardrails (MANDATORY — Read Before Implementation)
*> These rules are NON-NEGOTIABLE. Any task that violates a guardrail is REJECTED. They form the absolute laws of the execution.*

### G1: Files You Must NOT Modify (Business Logic Freeze)
| File | Reason |
|------|--------|
| `scripts/*`, `templates/*`, `executables/Product_Scope.md`, `executables/PHASE1_...` to `PHASE4_...` | Explicit single sources of truth must remain frozen. |
| `src-tauri/src/db.rs` (Primary Schema) | Do not alter the core `notes` schema fields mapping to Supabase cloud sync logic directly. |

### G2: Modification Rules for Specific Files
The file `package.json` (Frontend) may ONLY be modified as follows:
- ✅ **ADD** `react-markdown`, `remark-gfm` (for GitHub flavored checklist parsing), and `lz-string` (for URL compression).
- ❌ **DO NOT** add heavy rich-text state engines (like `Slate.js` or `Lexical`). The core editor remains native.

The file `src-tauri/tauri.conf.json` may ONLY be modified as follows:
- ✅ **ADD** `deep-link` bindings explicitly mapping generic `sticky://` protocols cleanly down into the Windows OS registry securely.
- ❌ **DO NOT** allow the deep linking API to execute CLI arguments blindly without Rust intercepting the payload strings.

### G3: URL Import Security Boundaries
*(Strict Payload Integrity)*
When resolving an imported template via URL (`sticky://import?payload=XXX`), the Rust listener MUST explicitly validate the decoded JSON object against a rigid schema (`{ title: String, color: String, system_prompt: String, mcp_commands: Array }`). Any unexpected keys or raw file-paths must instantly reject the import natively.

---

## 3. Architecture Overview & Technical Components

### Architecture Flow
```text
[Supabase/Web] → (User clicks sticky:// URL)
       ↓
[Windows OS Deep Link Handler]
       ↓
[Tauri Rust Listener] → (Validates, Decompresses, Security Modal)
       ↓
[React UI Canvas] ← (Renders AI String explicitly into Interactive GFM Checklists)
```

### Technical Components Breakdown
- **What:** Dynamic Action Planner (React/Markdown).
- **Why:** Fulfills Perk 10 (Deconstruct language to checklists).
- **How/Where:** When the AI (`slm.rs`) generates `[ ] Step 1 \n [ ] Step 2`, the React UI intercepts the text field and hot-swaps the view explicitly using `react-markdown` and `remark-gfm` injected cleanly over the active row.
- **Constraints/Schema:** Click events on the rendered checkboxes map back to modifying the underlying raw markdown string in SQLite securely.

- **What:** URL Template Serializer (Marketplace Engine).
- **Why:** Enables viral B2B loops and community "Sticky Agent" trading natively.
- **How/Where:** Rust executes `lz-string` equivalent compression on the current note's metadata state, producing a URL endpoint configuration block locally.
- **Constraints/Schema:** Deep link payloads cannot execute shell scripts inherently.

---

## 4. Implementation Tasks (Strictly Ordered)

### Task 0: Prerequisites (Showstopper Fixes / Bootstrapping)
- **Objective:** Add frontend dependencies for DOM checklists and URL string compression, alongside configuring Tauri's OS-level deep linking plugin securely.
- **Files Modified:** `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`
- **Exact Change:** 
  1. Add `lz-string`, `react-markdown`, and `remark-gfm` to `package.json`.
  2. Add `tauri-plugin-deep-link` (or relevant v2 explicit feature mappings) to `Cargo.toml`.
  3. Register `"app": { "windows": [{ "label": "main", "uriScheme": "sticky" }] }` under Tauri execution config natively.
- **Verification:** Run `npm install` and `cargo check`. Validate that compiling on Windows creates the custom URI registry scheme cleanly without throwing OS admin-prompt failures.

**⚠️ GUARDRAIL CHECK:**
- [x] G2: Excludes Lexical/Slate bloated wrappers natively.
- [x] G2: Limits URI schema execution boundary exactly to `sticky://`.

### Task 1: Action Planner UI Conversion (React Frontend)
**Objective:** Deconstruct the standard textarea when AI drops task blocks (Perk 10) into an interactive tickbox DOM layout structurally.
**Files Modified:** `src/components/Note.tsx`
**Business Logic Changed:** UI State branching explicitly injected.

**Steps:**
1. Inside `<Note />`, create a toggle state: `isEditing` (displaying textarea) vs `isRendering` (displaying `<ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>`).
2. Add a custom component mapping to `ReactMarkdown`'s `<input type="checkbox">` elements.
3. When a user clicks a rendered checkbox UI natively, trigger a string manipulation regex function that finds the exact n-th `[ ]` markdown string block and flips it to `[x]` within SQLite securely bypassing the 500ms debounce buffer synchronously.

**Success Criteria:** AI strings explicitly reading `[ ] Task` render as clickable check-boxes cleanly saving state down natively.
**Verification:** Type `[ ] Task A\n[ ] Task B` into the note. Toggle view. Click Task A checkbox. Hard close the application. Re-open. Task A must remain checked (`[x]`) definitively.

**⚠️ GUARDRAIL CHECK:**
- [x] G2: Frontend dependencies rigidly minimized. Textarea logic seamlessly handles fallback properly.

### Task 2: Sub-Agent Template Export Compression (Rust/React)
**Objective:** Bundle the specific configuration capabilities of the active note natively into an output string to kickstart the Marketplace sharing loop gracefully.
**Files Modified:** `src/components/Note.tsx`, `src-tauri/src/main.rs`, `src-tauri/src/share_agent.rs` (New)
**Business Logic Changed:** Serialization protocol generation cleanly.

**Steps:**
1. In `share_agent.rs`, create a command `invoke('generate_share_link', { note_id })`.
2. Extract the SQLite properties: `title`, `color`, and search the content for any configured `/@MCP` tool bindings cleanly.
3. Form a JSON struct locally. Utilize LZ-String logic (via Rust library or passing string back to UI `lz-string`) to compress JSON definitively.
4. Output payload exactly: `sticky://import?p=[COMPRESSED_LZ_PAYLOAD]`.
5. Expose "Export Sticky Agent" UI button on the Note Header bounds explicitly targeting the clipboard securely.

**Success Criteria:** Clicking export yields a highly dense URL schema safely bound to clipboard constraints natively.
**Verification:** Click export on a note containing specific tool parameters. Paste the payload into Notepad. It must rigidly reflect `sticky://import?p=XXXXXXX` avoiding raw JSON leakage entirely.

**⚠️ GUARDRAIL CHECK:**
- [x] Data boundaries strictly exclude personal `sk-###` OpenAI tokens natively during the JSON packaging logic to prevent immediate credential loss. 

### Task 3: Secure Payload Ingestion Router (Rust Deep Link)
**Objective:** Catch the OS-level `sticky://` execution URL and explicitly ingest the template rules securely against malicious web injections natively.
**Files Modified:** `src-tauri/src/main.rs`, `src/App.tsx`
**Business Logic Changed:** Execution boundaries mapped.

**Steps:**
1. Bind the explicit Tauri deep-link event listener inside `main.rs` setup logic securely.
2. Intercept `sticky://import?p=...`. Emit event `import_detected` to the React frontend synchronously.
3. In React `App.tsx`, listen to event, decompress `lz-string` payload, and trigger a massive, red `Configuration Request` Modal globally over the DOM canvas securely.
4. Modal must display exact requested parameters natively (e.g. "This template requests integrating: @YouTubeAPI").
5. Upon user "Confirm", map the parameters via `invoke('create_note')` locally.

**Success Criteria:** Clicking a URL in the browser fires up the desktop bounds mapping securely against phishing injections globally.
**Verification:** Type `sticky://import?p=invalid_string` in browser natively. Desktop app opens securely, intercepts the malformed string natively, and safely displays "Corrupt Template Provided" instead of crashing completely.

**⚠️ GUARDRAIL CHECK:**
- [x] G3: Imported URLs strictly undergo schema validation natively before execution. Process explicitly prompts user before DB execution.

---

## 5. Testing & QA

### Test 1: Markdown Checklist DOM Sync Bounds
- **Setup/Action:** Generate a 5-step checklist in the Note using the UI text edit block. Open another Note to serve as interference. Click Checklist Box 3. Immediately tab focus to Note 2 and type wildly.
- **Expected:** The explicit React string substitution must mutate Box 3 to `[x]` inside the parent SQLite DB identically WITHOUT interrupting or overwriting the wild typing debounce stream happening on Note 2 concurrently. 

### Test 2: URL Length Shell Extractor Check
- **Setup/Action:** Write a massive text block matching 50 paragraphs dynamically in Note A. Try to click "Export Agent URL natively".
- **Expected:** The system must recognize the LZ-string exceeds standard OS limits natively (`~2000 chars`), aborting the `sticky://` execution securely, and dropping instead into a Local File System save dialog (`note.stk`) natively. 

### Test 3: Zero-Day Import Malicious Injection Defense
- **Setup/Action:** Manually construct an LZ-String payload wrapping the JSON natively: `{ mcp_commands: { "execute": "format C:" } }`. Pass it via `sticky://import`.
- **Expected:** The strict Zod-style schema check mapping in Rust rejects the unexpected JSON keys gracefully. The red UI modal never executes, reporting directly "Invalid Workspace Rules" definitively.

---

## 6. Engineering Hand-Off Checklist

### Pre-Implementation
- [ ] **Read Guardrails (Section 2)** — understood URI restrictions natively.
- [ ] Tauri Deep Linking plugin is validated against local OS registry permissions explicitly.

### Per-Task Verification
- [ ] **Task 0:** Schema execution registers cleanly inside OS environments.
- [ ] **Task 1:** React Markdown checkbox clicks mutate background text payload immediately.
- [ ] **Task 2:** Export link maps strictly to clipboard seamlessly without api tokens.
- [ ] **Task 3:** Deep links caught globally regardless of App execution state (Idle vs Running).

### Post-Implementation
- [ ] All QA tests pass natively.
- [ ] Phase 5 fully completes the remaining UI/UX milestones from Product_Scope natively.

---

## 7. Risk Analysis & Mitigations

| # | Risk | Impact | Probability | Mitigation |
|---|------|--------|-------------|------------|
| 1 | `tari-plugin-deep-link` fails to register in Windows Registry without Admin rights | High | Medium | Graceful fallback instructing the user to drag-and-drop a `.stk` workspace config file manually into the UI canvas seamlessly if the OS rejects the deep link execution protocol rigidly. |
| 2 | React-Markdown rendering chunks massive DOM nodes consuming RAM heavily | Med | Low | Virtualize or severely truncate note sizes rendered via Markdown seamlessly to uphold the `< 150MB` application memory footprint rigidly. |

---

## 8. Files Inventory (What Gets Created/Modified/Untouched)

### NEW Files (Created from scratch)
| File | Purpose | Lines (est.) |
|------|---------|-------------|
| `executables/PHASE5_IMPLEMENTATION_PLAN.md` | Standard implementation boundary mapped natively. | 240 |
| `src-tauri/src/share_agent.rs` | Data serialization/deserialization bounds. | 80 |

### MODIFIED Files (Minimal, targeted changes)
| File | What Changes | Lines Changed (est.) |
|------|-------------|---------------------|
| `package.json` | Explicit addition of LZ-string, React-Markdown. | 5 |
| `src-tauri/tauri.conf.json` | Explicit OS execution bounds registry map. | 10 |
| `src-tauri/src/main.rs` | Explicit OS deep-link listener execution bounds. | 20 |
| `src/App.tsx` | Global interceptor explicitly managing deep-link events natively. | 50 |
| `src/components/Note.tsx` | UI State tracking explicitly rendering GFM checkboxes natively. | 90 |

### UNTOUCHED Files (Explicitly frozen)
| File | Reason |
|------|--------|
| `src-tauri/src/db.rs` | SQLite schema structure securely mapping cloud logic securely unchanged. |
| `executables/Product_Scope.md`, `PHASE1...`, etc. | Single truth bounds frozen locally. |

---

## 9. Confidence Score
**Score: 8.5/10**
**Rationale:** Implementing deep operating system execution links (`sticky://`) across disparate Windows hardware permutations introduces known reliability risks natively (due to restrictive enterprise IT policies or UAC limits natively). However, the plan mitigates this cleanly via file-exporter fallback states. The dynamic Markdown mapping securely completes the 11-perk Product Scope strictly bounding footprint and execution limits natively. Phase 5 officially caps the technical roadmap locally.
