mod db;
mod slm;
mod file_agent;
mod mcp_client;
mod share_agent;
use tauri::{Emitter, Listener};

#[tauri::command]
async fn execute_slash_command(note_id: String, command: String, args: String, app_handle: tauri::AppHandle) -> Result<(), String> {
    if command == "/@LocalFile" || command == "/@ReadCSV" {
        let file_content = file_agent::read_local_file(args.clone())?;
        let prompt = format!("Summarize or process this local file data: {}", file_content);
        return slm::generate_text(prompt, note_id, "delegate".to_string(), app_handle).await;
    } else if command == "/@EchoTool" || command == "/@YoutubeDataAPI" {
        let result = mcp_client::execute_mcp_tool(&command, &args)?;
        let event_name = format!("ai_token_{}", note_id);
        let _ = app_handle.emit(&event_name, format!("\n[{} Tool Output]: {}\n", command, result));
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_deep_link::init())
        .setup(|app| {
            db::init_db(app.handle());
            // Pre-warm simulated model download in background
            let handle = app.handle().clone();
            tokio::spawn(async move {
                let _ = slm::download_model(&handle).await;
            });

            // Phase 5: Listen for sticky:// deep-link events from OS
            let handle2 = app.handle().clone();
            app.listen("deep-link://new-url", move |event: tauri::Event| {
                let raw = event.payload();
                // payload arrives as a JSON string like ["sticky://import?p=XXX"]
                // Strip surrounding brackets and quotes
                let cleaned = raw.trim_start_matches('[').trim_end_matches(']');
                let url_str = cleaned.trim_matches('"');

                match extract_p_param(url_str) {
                    Some(encoded) => { let _ = handle2.emit("import_detected", encoded); }
                    None => { let _ = handle2.emit("import_detected", "INVALID"); }
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            db::get_all_notes,
            db::create_note,
            db::update_note_content,
            db::update_note_email,
            db::update_cloud_attached_status,
            db::mark_note_synced,
            db::resolve_note,
            db::get_note_history,
            slm::generate_text,
            file_agent::read_local_file,
            execute_slash_command,
            share_agent::generate_share_link,
            share_agent::validate_import_payload,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

/// Extract the `p` query parameter value from a `sticky://import?p=XXX` URL.
fn extract_p_param(url: &str) -> Option<String> {
    // Find the query string after `?`
    let query = url.split('?').nth(1)?;
    for pair in query.split('&') {
        let mut kv = pair.splitn(2, '=');
        let key = kv.next()?;
        let val = kv.next().unwrap_or("");
        if key == "p" {
            return Some(val.to_string());
        }
    }
    None
}
