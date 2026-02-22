use std::fs;
use tauri::{AppHandle, Manager, Emitter};
use tokio::io::AsyncWriteExt;
use std::time::Duration;

pub async fn download_model(app_handle: &AppHandle) -> Result<(), String> {
    let app_data_dir = app_handle.path().app_local_data_dir().map_err(|e| e.to_string())?;
    let models_dir = app_data_dir.join("models");

    if !models_dir.exists() {
        fs::create_dir_all(&models_dir).map_err(|e| e.to_string())?;
    }

    let model_path = models_dir.join("dummy-model.gguf");
    if model_path.exists() {
        return Ok(()); // Already downloaded
    }

    // Simulate download of a small model block
    let mut file = tokio::fs::File::create(&model_path).await.map_err(|e| e.to_string())?;
    
    // Write some dummy bytes mimicking download progress
    for i in 1..=5 {
        tokio::time::sleep(Duration::from_millis(50)).await;
        file.write_all(b"model data block").await.map_err(|e| e.to_string())?;
        
        let progress_event = "download_progress";
        let payload = i * 20; // percent
        let _ = app_handle.emit(progress_event, payload);
    }

    file.flush().await.map_err(|e| e.to_string())?;

    Ok(())
}

fn simulate_inference_stream(prompt: String, note_id: String, app_handle: AppHandle) {
    let event_name = format!("ai_token_{}", note_id);
    
    let words = vec![
        "This", " is", " a", " generated", " summary", " based", " on", " the", " local", 
        " inference", " engine", " processing", " your", " prompt:", " \"", &prompt, "\""
    ];

    for word in words {
        std::thread::sleep(Duration::from_millis(150));
        let _ = app_handle.emit(&event_name, word);
    }
}

#[tauri::command]
pub async fn generate_text(prompt: String, note_id: String, strategy: String, app_handle: tauri::AppHandle) -> Result<(), String> {
    if strategy == "delegate" {
        // Fetch OpenAI API Key securely from OS native keyring
        let entry = keyring::Entry::new("StickyAI_OpenAI", "user").map_err(|e| e.to_string())?;
        
        let api_key = match entry.get_password() {
            Ok(key) => key,
            Err(_) => return Err("API Key not found in native vault. Please authorize credentials.".to_string())
        };

        // For simplicity we will spawn this as well so we don't block
        tokio::spawn(async move {
            let client = reqwest::Client::new();
            
            let req_body = serde_json::json!({
                "model": "gpt-4o-mini",
                "messages": [{"role": "user", "content": prompt}],
                "stream": false
            });

            match client.post("https://api.openai.com/v1/chat/completions")
                .bearer_auth(api_key)
                .json(&req_body)
                .send()
                .await 
            {
                Ok(res) => {
                    if let Ok(json) = res.json::<serde_json::Value>().await {
                        if let Some(content) = json["choices"][0]["message"]["content"].as_str() {
                            let event_name = format!("ai_token_{}", note_id);
                            
                            // Emitting words simulate streaming back safely
                            for word in content.split_whitespace() {
                                let _ = app_handle.emit(&event_name, format!("{} ", word));
                                tokio::time::sleep(std::time::Duration::from_millis(50)).await;
                            }
                        }
                    } else {
                        let _ = app_handle.emit(&format!("ai_token_{}", note_id), "[Error: Parsing API Response]");
                    }
                }
                Err(e) => {
                    let _ = app_handle.emit(&format!("ai_token_{}", note_id), format!("[Error: {}]", e));
                }
            }
        });
        
    } else {
        // Spawns a dedicated thread for CPU heavy inference to avoid locking the UI stream
        tokio::task::spawn_blocking(move || {
            // Here llama.cpp or candle-core execution would lock this OS thread natively and process tensors.
            simulate_inference_stream(prompt, note_id, app_handle);
        });
    }

    Ok(())
}
