# External Integrations & AI APIs Chronology

## 2026-02-22T19:25:00+05:30 - Desktop Keyring Vault Provisioning (Phase 3 AI Orchestration)

**Description:**
The application relies on Phase 3 integration layers to perform advanced LLM delegation (e.g., OpenAI API) and remote API tasks (e.g., YouTube Data API). To safely bypass hardcoded strings or raw sqlite storage vulnerabilities, users configure the system by adding raw token values into the native Windows/macOS/Linux credential vaults.

**Execution Plan (Dependency 3: Desktop Setup):**
1. Navigate to the OpenAI Platform dashboard and generate a new Project-level or User-level API Key.
2. Navigate to Google Cloud Console, enable "YouTube Data API v3", and mint an explicit restricted API Key.
3. Upon desktop launch locally within StickyAI, open the Command Slash modal (`/@OpenAI`) or the settings toggle, and supply the generated keys into the sandboxed React Prompt natively. 
4. Verify execution completes gracefully without storing "sk-..." blocks into the `.db` payload natively stringing through `keyring`.
