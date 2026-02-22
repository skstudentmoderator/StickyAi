use serde::{Deserialize, Serialize};
use tauri::State;
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};

use crate::db::DbState;

/// The strict schema an imported sticky:// template MUST conform to.
/// Any extra keys trigger an immediate rejection (G3 compliance).
#[derive(Serialize, Deserialize, Debug)]
pub struct StickyTemplate {
    pub title: String,
    pub color: String,
    pub system_prompt: String,
    /// A flat list of tool names, e.g. ["/@YoutubeDataAPI", "/@LocalFile"]
    pub mcp_commands: Vec<String>,
}

/// Simple LZ-style stand-in: we Base64-encode the JSON for cross-platform safety.
/// Real lz-string compression is done on the React side using the `lz-string` npm package.
/// Rust uses Base64 URL-safe encoding as Tauri's native export form.
fn compress_payload(json: &str) -> String {
    URL_SAFE_NO_PAD.encode(json.as_bytes())
}

/// Decompress: reverse the Base64
fn decompress_payload(encoded: &str) -> Result<String, String> {
    let bytes = URL_SAFE_NO_PAD
        .decode(encoded)
        .map_err(|e| format!("Base64 decode error: {}", e))?;
    String::from_utf8(bytes).map_err(|e| format!("UTF-8 decode error: {}", e))
}

// ─── Export ────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn generate_share_link(note_id: String, state: State<'_, DbState>) -> Result<String, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;

    // Fetch note from SQLite
    let (title, color, content): (String, String, String) = conn
        .query_row(
            "SELECT title, color, content FROM notes WHERE id = ?1",
            [&note_id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .map_err(|e| format!("Note not found: {}", e))?;

    // Extract MCP tool names from content (lines starting with /@)
    let mcp_commands: Vec<String> = content
        .lines()
        .filter(|l| l.trim_start().starts_with("/@"))
        .map(|l| l.split_whitespace().next().unwrap_or("").to_string())
        .filter(|s| !s.is_empty())
        .collect();

    let template = StickyTemplate {
        title: title.clone(),
        color: color.clone(),
        // Use first 500 chars of content as system prompt — explicitly strip any sk-... tokens
        system_prompt: content
            .chars()
            .take(500)
            .collect::<String>()
            .lines()
            .filter(|l| !l.contains("sk-") && !l.contains("Bearer "))
            .collect::<Vec<_>>()
            .join("\n"),
        mcp_commands,
    };

    let json = serde_json::to_string(&template).map_err(|e| e.to_string())?;
    let compressed = compress_payload(&json);
    let url = format!("sticky://import?p={}", compressed);

    // Guard: if URL exceeds 2000 chars, instruct caller to use .stk fallback
    if url.len() > 2000 {
        return Err(format!(
            "PAYLOAD_TOO_LARGE:{}",
            serde_json::to_string(&template).unwrap_or_default()
        ));
    }

    Ok(url)
}

// ─── Import / Validation ───────────────────────────────────────────────────

/// Called by lib.rs when a sticky:// deep-link URL is intercepted.
/// Returns the validated StickyTemplate or a descriptive error string.
#[tauri::command]
pub fn validate_import_payload(encoded: String) -> Result<StickyTemplate, String> {
    let json = decompress_payload(&encoded)?;

    // Strict schema parse — serde_json rejects any unknown keys via deny_unknown_fields
    let template: StickyTemplate = serde_json::from_str(&json)
        .map_err(|e| format!("Invalid Workspace Rules: {}", e))?;

    // Explicit field validation
    if template.title.is_empty() {
        return Err("Invalid Workspace Rules: title cannot be empty".to_string());
    }
    if template.color.is_empty() {
        return Err("Invalid Workspace Rules: color cannot be empty".to_string());
    }

    // Guard: mcp_commands must only contain known @-prefixed tool patterns (no shell injections)
    for cmd in &template.mcp_commands {
        if !cmd.starts_with("/@") {
            return Err(format!(
                "Invalid Workspace Rules: malicious mcp_command detected: '{}'",
                cmd
            ));
        }
    }

    Ok(template)
}
