# Implementation Plan Standardization Template

This document serves as the absolute blueprint for generating phase-specific Implementation Plans. It enforces safe, predictable, and verifiable code changes through strict defensive engineering, zero-trust constraints (guardrails), and deterministic ordered tasks.

## Core Philosophy
The foundation of every Implementation Plan must be **defensive engineering, extreme clarity, absolute constraints (guardrails), and verifiable outcomes.** Every plan must assume the implementing agent or engineer requires explicit boundaries to prevent system regression, resource bloat, or architectural decay.

## 🚧 Template Instructions for the Prompt Architect / AI Agent
- **DO NOT** deviate from the structure below when generating new plans. Keep every header and section intact.
- **DO NOT** use generic, passive text. Fill each section with highly specific, actionable, and constraint-driven technical directives.
- **ALWAYS** include explicit Guardrails (G1, G2, etc.) and reference them directly in the per-task `⚠️ GUARDRAIL CHECK`.
- **PRIORITIZE** strict constraints such as maximum memory footprint, UI framework restrictions, dependency bloat limits, and concurrency/database safety mechanisms. 
- The plan must reek of robust system architecture, boundaries, and concrete steps.

---

## The Standardized Structure Template

```markdown
# [Project Name] — [Phase Name/Version]: [High-Level Objective]

## 0. Discovery Review (Pre-Implementation Audit)
*Before writing code, identify how the implementation might fail based on past context, current architecture, or hardware limits.*

### 🔴 Critical Failures / Showstoppers Found
| # | Failure Mode / Showstopper | Evidence / What Went Wrong | Fix Applied / Required |
|---|----------------------------|----------------------------|------------------------|
| 1 | [Issue description]        | [Trace/Log/Code reference/Architecture flaw] | [Precise instruction on how it must be fixed/bypassed] |

### 🟡 Edge Cases Added
| # | Edge Case | Handling Strategy |
|---|-----------|-------------------|
| 1 | [Scenario/Constraint boundary] | [Specific fallback, UI state, graceful degradation, or handling logic] |

---

## 1. Executive Summary
- **Goal:** [1-sentence summary of the definitive outcome mapping to Product Scope]
- **Tracks/Phases:** [High-level subdivision of work streams, e.g., Track A: Scaffolding, Track B: Data Layer]
- **Philosophy:** [Core architectural or product design principle guiding this phase, e.g., "Extreme Constraint & Native Feel"]

---

## 2. 🚧 Guardrails (MANDATORY — Read Before Implementation)
*> These rules are NON-NEGOTIABLE. Any task that violates a guardrail is REJECTED. They form the absolute laws of the execution.*

### G1: Files You Must NOT Modify (Business Logic Freeze)
| File | Reason |
|------|--------|
| `[path/to/frozen/file]` | [Explicit reason why this file is out of bounds for current execution] |

### G2: Modification Rules for Specific Files
The file `[path/to/modifiable_file]` may ONLY be modified as follows:
- ✅ **ADD** [Specific additions allowed, e.g., exact dependencies, specific configuration rules]
- ❌ **DO NOT** [Specific actions strictly prohibited, e.g., adding heavy ORMs, wildcard IPC permissions, or bloated frameworks]

### G3-GN: [Specific Architectural/Domain Constraints]
*(e.g., Memory constraints, UUID Schema Key Enforcement, strict payload limits. Clearly delineate what must strictly happen and what must never happen)*

---

## 3. Architecture Overview & Technical Components

### Architecture Flow
\`\`\`text
[Component A / Frontend Layer]
       ↕ (Communication Protocol / IPC / API)
[Component B / Core Logic Layer]  ← [Security, Payload validation, or System boundary note]
       ↕ (Async / Worker execution)
[Component C / Storage Layer]
\`\`\`

### Technical Components Breakdown
*(For each major moving part introduced in this plan)*
- **What:** [System/Framework definition]
- **Why:** [Reason for existence, specifically referencing performance or constraints]
- **How/Where:** [Implementation detail, target directory/file]
- **Constraints/Schema:** [Data models, absolute rules, memory limits, or payload schemas]

---

## 4. Implementation Tasks (Strictly Ordered)

### Task 0: Prerequisites (Showstopper Fixes / Bootstrapping)
*(Issues that must be resolved, environments initialized, or tooling enforced before main work begins)*
- **Objective:** [Goal of prerequisite task]
- **Files Modified:** [Target directory or file array]
- **Exact Change:** 
  1. [Specific command or code change instruction]
- **Verification:** [CLI command or manual check to verify prereq success (e.g., `cargo check`)]

**⚠️ GUARDRAIL CHECK:**
- [ ] [Guardrail ID]: [Validation that constraint was respected]

### Task N: [Task Name]
**Objective:** [What this task strictly achieves]
**Files Modified:** [List of paths or "None"]
**Files Created:** [List of paths or "None"]
**Business Logic Changed:** [Additive only, Modified, or None]

**Steps:**
1. [Precise implementation instruction step-by-step]
2. [Ensure clear mapping to APIs, hooks, or queries]

**Success Criteria:** [Definitive proof the task is completed and functioning properly]
**Verification:** [Commands to run, explicit UI interactions, or test scenarios to validate]

**⚠️ GUARDRAIL CHECK:**
- [ ] [Guardrail ID]: [Validation that constraint was respected, e.g., Schema UUIDv4 used correctly]
- [ ] [Guardrail ID]: [Validation that forbidden dependencies or methods were avoided]

---

## 5. Testing & QA
*(Provide chronological, deterministic, constraint-focused testing steps)*

### Test [N]: [Test Name]
- **Setup/Action:** [What the user/agent must do, especially pushing bounds like extreme concurrency, IPC floods, or race conditions]
- **Expected:** [Precise outcome, including logs, specific UI changes, or strict hardware metrics like RAM consumption]
- **Edge case:** [Alternative path check, error handling, force-quit resilience, or fallback validation]

---

## 6. Engineering Hand-Off Checklist

### Pre-Implementation
- [ ] **Read Guardrails (Section 2)** — acknowledged and understood limits.
- [ ] [Prerequisite steps, tooling natively installed, environment setup proven]

### Per-Task Verification
- [ ] **Task 0:** [Verification proof]
- [ ] **Task [N]:** [Verification proof]

### Post-Implementation
- [ ] All QA tests pass natively.
- [ ] [Compile/Build commands pass with strictly zero warnings/errors]

---

## 7. Risk Analysis & Mitigations

| # | Risk | Impact | Probability | Mitigation |
|---|------|--------|-------------|------------|
| 1 | [Structural/Resource/Architecture risk] | [High/Med/Low] | [High/Med/Low] | [Defensive architectural choice or system constraint bypassing the risk] |

---

## 8. Files Inventory (What Gets Created/Modified/Untouched)

### NEW Files (Created from scratch)
| File | Purpose | Lines (est.) |
|------|---------|-------------|
| `path/to/new_file` | [Description of standard purpose] | [Size est.] |

### MODIFIED Files (Minimal, targeted changes)
| File | What Changes | Lines Changed (est.) |
|------|-------------|---------------------|
| `path/to/modified_file` | [Precise description of the diff/injection] | [Size est.] |

### UNTOUCHED Files (Explicitly frozen)
| File | Reason |
|------|--------|
| `path/to/frozen_file` | [Why it is excluded from scope, referencing Guardrails] |

---

## 9. Confidence Score
**Score:** [X.X/10]
**Rationale:** [Rigorous explanation of why this score was assigned. Highlight engineering confidence, risks mitigated by explicit guardrails, remaining architectural uncertainties (e.g., underlying OS quirks, heavy dependency limits), and final alignment with project constraints.]
```

---

## Key Standardization Elements to Emphasize
1. **Visual Cues:** Heavy use of `✅`, `❌`, `🚧`, `🔴`, and `⚠️` to immediately draw attention to strict boundaries and safety checks.
2. **Extreme Constraints:** Use Guardrails (Section 2) as active, aggressive bounds. List exactly what cannot be done (e.g., "DO NOT USE HEAVY ORMs", "DO NOT BLOAT JS BUNDLE").
3. **Explicit "Untouched" Assets:** Explicitly name the files and systems that *must not* receive edits, capping the blast radius of the AI/Engineer and enforcing the business logic freeze.
4. **Poka-yoke Verification:** Including "Guardrail Checks" at the end of every individual task to force an absolute review against the rules before moving to the next task.
5. **Idempotency/Isolation:** Writing tasks in a way where they gracefully degrade, handle extreme edge cases locally, and cleanly survive ungraceful exits.
6. **Hardware & Resource Limits:** Always rigidly account for memory thresholds, concurrency deadlocks, or IPC threading blockers in the constraints and QA tests.
7. **Exact Diffs:** Dictating where exactly the code logic inserts (e.g., "Add 1 exact DB execute execution immediately inside the setup closure...").
