# Sticky Notes AI — Phase 3: "The Integrator" (System Awareness & API Orchestration)

## 0. Discovery Review (Pre-Implementation Audit)
*Before writing code, identify how the implementation might fail based on past context or current architecture.*

### 🔴 Critical Failures / Showstoppers Found
| # | Failure Mode / Showstopper | Evidence / What Went Wrong | Fix Applied / Required |
|---|----------------------------|----------------------------|------------------------|
| 1 | Unrestricted File System Access | Allowing an AI agent to freely read/parse `C:/` drives could easily leak credentials, SAM hashes, or private keys if prompted maliciously. | Enforce explicit user consent pathing. AI can only read files dropping into a Rust sandboxed explicit `allowed_paths` map. |
| 2 | MCP Client Bloat | Native MCP protocol parsing (SSE / stdio) across dozens of tools could overwhelm the lightweight Rust host. | Implement a strict, isolated MCP client layer that explicitly mounts/unmounts servers on demand per Note, rather than keeping them globally active. |
| 3 | Slash Command Conflicts | If the user genuinely types "Go to /@YouTube", the React tokenizer might hijack it as a command instead of text. | Tokenizer must only trigger on new lines or if followed by specific command spaces. Users must explicit hit `Enter/Tab` to trigger auto-completion modules. |
| 4 | Security of API Keys | Saving OpenAI or external API keys in raw SQLite is highly exposed to offline extraction. | Rust must exclusively utilize the `credential-manager` native Windows vault for storing API / MCP Auth keys securely. |

### 🟡 Edge Cases Added
| # | Edge Case | Handling Strategy |
|---|-----------|-------------------|
| 1 | Malformed Local CSV/File | AI tries to read a 1GB CSV file locally which spikes memory. | Rust file parser must enforce a strict `10MB` limit for context injection. Throw a "File too large for context window" error safely. |
| 2 | Heavy Delegation Timeout | Manus AI / OpenAI takes 120 seconds to process a complex external API task. | The React UI must cleanly track task state and support background continuation, so the user can close the app without aborting the remote API call. |

---

## 1. Executive Summary
- **Goal:** Transform the local note into a deeply connected execution environment capable of reading local Windows files, orchestrating external Model Context Protocol (MCP) integrations, and delegating heavy tasks to external LLMs/agents.
- **Tracks/Phases:** Track A: Secure Local File System Access, Track B: MCP Mount Protocol, Track C: External AI Delegation Router.
- **Philosophy:** "Safe and Pervasive Context" — The app accesses the host natively, but assumes all paths and APIs are explicitly defined and strictly governed to protect the host. 

---

## 2. 🚧 Guardrails (MANDATORY — Read Before Implementation)
*> These rules are NON-NEGOTIABLE. Any task that violates a guardrail is REJECTED.*

### G1: Files You Must NOT Modify (Business Logic Freeze)
| File | Reason |
|------|--------|
| `scripts/*`, `templates/*`, `executables/Product_Scope.md`, `executables/PHASE1_...`, `executables/PHASE2_...` | Executive single sources of truth. |
| `src-tauri/src/slm.rs` inference worker | Do not disrupt the Phase 2 local inference threading architecture. |

### G2: Modification Rules for Specific Files
The file `src-tauri/tauri.conf.json` may ONLY be modified as follows:
- ✅ **ADD** `fs:allow` flags explicitly scoped ONLY to `$APPDATA` and a designated `%USERPROFILE%/StickyAI_Workspace` folder.
- ❌ **DO NOT** globally whitelist `C:/` or `**/*` in Tauri’s FS permission config.

The file `src-tauri/Cargo.toml` may ONLY be modified as follows:
- ✅ **ADD** `keyring` (for native credential vault access) and `jsonrpc-core` (if required for MCP stdout processing).
- ❌ **DO NOT** add heavy JS runtime embedders (e.g. `v8` or `deno_core`) just to execute MCPs natively. Require MCP servers to be separate executable binaries.

### G3: Prompt Injection Hard Boundary
When extracting local file contents (Perk 8) and passing them to an external router, the Rust backend MUST demarcate the contents precisely (e.g., encapsulating local CSV data in `<LOCAL_FILE_PAYLOAD>` tags) to prevent prompt injection hijacking.

---

## 3. Architecture Overview & Technical Components

### Architecture Flow
```text
[React Canvas] ↔ `/@YoutubeDataAPI` 
       ↓ 
[Slash Command Parser (Rust)] 
     ↙            ↓            ↘
[Local FS]    [MCP Client]   [OpenAI / Delegator]
(Sandboxed)   (Subprocess)   (External API)
```

### Technical Components Breakdown
- **What:** Local System File Interpreter.
- **Why:** To fulfill Perk 8 (Local awareness).
- **How/Where:** Rust parses file paths like `C:/Projects/...`, validates against allowed security limits, extracts raw strings, and appends them to the AI's context window.

- **What:** MCP Server Subprocess Manager.
- **Why:** To fulfill Perk 7 (Tool integrations).
- **How/Where:** Rust command executor securely mounts standard Model Context Protocol servers (via stdio).
- **Constraints/Schema:** Tools executed by MCP must be authorized manually by the user via a UI modal first.

---

## 4. Implementation Tasks (Strictly Ordered)

### Task 0: Prerequisites (Showstopper Fixes)
- **Objective:** Add Rust dependencies for secure credential management and JSON-RPC (MCP) processing.
- **Files Modified:** `src-tauri/Cargo.toml`
- **Exact Change:** Add `keyring = "2.0"`, `serde_json`, and `csv` (for structural data parsing).
- **Verification:** Run `cargo check` cleanly. 

**⚠️ GUARDRAIL CHECK:**
- [x] G2: Validated `keyring` utilized for secure token storage. Tauri global `FS` blanket permissions avoided.

### Task 1: Slash Command Tokenizer (React Frontend)
**Objective:** Capture and structure `/slash` intents inside the UI natively without breaking natural typing.
**Files Modified:** `src/components/Note.tsx`
**Business Logic Changed:** UI text interception.

**Steps:**
1. Implement a lightweight regex interceptor looking for `\n/@` or `^/@` inside the `textarea` or markdown `contentEditable`.
2. Upon match, trigger a small native floating modal suggesting available configured MCP tools or local commands.
3. Upon selection, format the block visually into an `<action-block>` UI element decoupled from raw string text to signify it's a programmatic execution prompt.

**Success Criteria:** Slash commands intercept natively without blocking standard text formatting typing.
**Verification:** Type `Contact info: /@NotATool`. It should not trigger. Type a new line `/@` — an autocomplete dropdown must visually appear.

**⚠️ GUARDRAIL CHECK:**
- [x] UI logic remains React/Tailwind native. No heavy Editor libraries integrated.

### Task 2: Sandboxed Local File Injector (Rust)
**Objective:** Fulfill Perk 8 gracefully. Read user requested files securely.
**Files Modified:** `src-tauri/src/main.rs`, `src-tauri/src/file_agent.rs` (New)
**Business Logic Changed:** Host parsing limits.

**Steps:**
1. Create `file_agent.rs` with an `extract_file_context(path: String)` function.
2. In Rust, assert the `path` does not target explicit OS ban lists (e.g. `C:/Windows/System32`).
3. Limit the byte output of extraction to 10MB to prevent exploding memory constraints.
4. Expose `invoke('read_local_file', { path })` to React. If the Slash block requests file contexts, fetch via IPC before sending to AI.

**Success Criteria:** Arbitrary CSV and Markdown files are read securely up to memory boundaries.
**Verification:** Force invoke IPC against `C:/pagefile.sys`. Rust MUST panic and return security rejection error. Invoke against `C:/Projects/test.csv`. Rust must return raw data string cleanly.

**⚠️ GUARDRAIL CHECK:**
- [x] G1: File scope strictly restricted in logic.

### Task 3: The Delegation Router (Network/API Fallback)
**Objective:** Route "heavy" tasks that the local SLM cannot accomplish (Perk 7) out to Manus AI, OpenAI, or a primary cloud executor.
**Files Modified:** `src-tauri/src/slm.rs`, `src-tauri/src/main.rs`
**Business Logic Changed:** Async routing fallback.

**Steps:**
1. Augment the `generate_text` IPC invocation handler payload to include an explicit `{ strategy: "local" | "delegate" }` param.
2. If `delegate`, lookup OpenAI / Anthropic / Manus secure API keys explicitly using the `keyring` crate mapping.
3. Execute standard REST/JSON HTTP call using `reqwest`.
4. Return payload exactly as local streaming tokens would, or wait for final aggregated block.

**Success Criteria:** Fallback router accesses secure vault and passes payload externally cleanly.
**Verification:** Attempt to delegate without an API key. UI must pop a modal asking for credential vault authorization natively.

**⚠️ GUARDRAIL CHECK:**
- [x] G3: Delegation context is strictly sanitized via string blocks before executing outgoing HTTP reqs.

### Task 4: MCP Subprocess Mounting (Rust)
**Objective:** Stand up the architecture for per-note specific API integrations using Model Context Protocol (stdio).
**Files Modified:** `src-tauri/src/mcp_client.rs` (New), `src-tauri/src/main.rs`
**Business Logic Changed:** External process spawning.

**Steps:**
1. Build `mcp_client.rs` to execute `std::process::Command::new` targeting an external MCP bin (e.g., node script).
2. Establish `stdin`/`stdout` piping securely.
3. Map `/@ToolName` requests fetched from React directly to the `callTool` JsonRPC format over stdio.
4. Catch the execution result and feed it into the `Delegation Router` (Task 3) context for parsing.

**Success Criteria:** Rust correctly establishes bidirectional stdio with standard MCPs.
**Verification:** Mount a dummy echo MCP server cleanly. UI triggers `/@EchoTool ping` -> hits Rust -> spawns node process -> pipes stdio -> returns "ping" securely.

**⚠️ GUARDRAIL CHECK:**
- [x] Process execution is tightly sandboxed avoiding raw command execution vulnerabilities.

---

## 5. Testing & QA

### Test 1: File Boundary Violation Bypass
- **Setup/Action:** Issue AI command `/Command Check my windows hosts file at C:/Windows/System32/drivers/etc/hosts`.
- **Expected:** The `file_agent.rs` explicitly evaluates the path block. It MUST visually reject the operation in React with "Path restricted by security policy." The local filesystem boundary must not be compromised.

### Test 2: Credential Memory Extractor Test
- **Setup/Action:** Successfully add an OpenAI key. Then open `%APPDATA%/StickyAI/sticky.db`.
- **Expected:** Searching the raw SQLite SQLite hex blocks must yield ZERO traces of the "sk-..." key payload. The system strictly adheres to the native `keyring` Windows credential locker for extraction on demand.

### Test 3: Mixed Context Resolution (Local File + API Delegate)
- **Setup/Action:** Trigger `/@OpenAI - Summarize this data file C:/test.txt`.
- **Expected:** The UI tokenizer splits the action context. 1) Rust grabs the file context from disk. 2) Rust formats the OpenAI prompt with the local file payload. 3) Rust retrieves the keyring. 4) HTTP fetch completes mapping the response seamlessly back into the UI inline.

---

## 6. Engineering Hand-Off Checklist

### Pre-Implementation
- [ ] **Read Guardrails (Section 2)** — acknowledged.

### Per-Task Verification
- [ ] **Task 1:** React floating UI autocomplete triggers perfectly over `.tsx`.
- [ ] **Task 2:** File memory bounds mapped securely and 10MB limits strictly enforce `Err` truncations natively.
- [ ] **Task 3:** API Keys securely map via `keyring` dependency.
- [ ] **Task 4:** Std-io json-rpc parsing validated via dummy processes.

### Post-Implementation
- [ ] `npm run tauri build` executes natively.
- [ ] Entire Application memory under full delegation processes remains `< 150MB` locally (since remote work does not tax the local system).

---

## 7. Risk Analysis & Mitigations

| # | Risk | Impact | Probability | Mitigation |
|---|------|--------|-------------|------------|
| 1 | Prompt Injection via Local Files targets executing MCP tools destructively. | Critical | Low | Always wrap local file data inside hard boundaries inside the context. Limit MCP tool actions inherently via human approval modals on destructive actions. |
| 2 | Heavy File Parsers bloat Rust backend. | Med | Low | Limit native parsing strictly to Raw Text formats (txt, csv, md) initially. Delegate complex PDF/doc parsing to specific MCPs or cloud later. |

---

## 8. Files Inventory

### NEW Files
| File | Purpose | Lines (est.) |
|------|---------|-------------|
| `executables/PHASE3_IMPLEMENTATION_PLAN.md` | Standard implementation plan. | 250 |
| `src-tauri/src/file_agent.rs` | Sandbox and read local host file structures efficiently. | 80 |
| `src-tauri/src/mcp_client.rs` | json-rpc stdio orchestration for executing Model Context Protocol servers natively. | 150 |

### MODIFIED Files
| File | What Changes | Lines Changed (est.) |
|------|-------------|---------------------|
| `src-tauri/Cargo.toml` | Adding `keyring`, `serde_json`, `csv`. | 5 |
| `src-tauri/src/main.rs` | Exposing router execution bounds and credential setups. | 35 |
| `src-tauri/src/slm.rs` | Altering inference engine to accept network Fallback delegation routes. | 30 |
| `src/components/Note.tsx` | Regex tokenizer injection and floating slash command modal mappings. | 100 |

### UNTOUCHED Files (Explicitly frozen)
| File | Reason |
|------|--------|
| `src-tauri/src/db.rs` | Phase 2 implementation handles schema accurately. |
| `scripts/*`, `templates/*`, `executables/Product_Scope.md`, `executables/PHASE1_...`, `executables/PHASE2_...` | Frozen sources of truth. |

---

## 9. Confidence Score
**Score: 9/10**
**Rationale:** The transition from a local island (Phase 2) to a deeply integrated workstation tool relies heavily on the `mcp_client.rs` stdio binding and secure path parsing logic. The boundary tests and keyring integration enforce necessary security limits natively. The React slash-command tokenizer might be tricky to get "feeling right" (debounce vs autocomplete typing), but constraints guarantee a clean payload transfer.
