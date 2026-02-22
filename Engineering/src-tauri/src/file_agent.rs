use std::fs;
use std::path::Path;

#[tauri::command]
pub fn read_local_file(path: String) -> Result<String, String> {
    let p = Path::new(&path);
    
    // Hard boundary path security assertion
    let lower_path = path.to_lowercase();
    if lower_path.contains("c:\\windows") || lower_path.contains("c:/windows") || lower_path.contains("system32") {
        return Err("Security Error: Path restricted by security policy.".to_string());
    }

    if !p.exists() || !p.is_file() {
        return Err("File does not exist or is not a readable file.".to_string());
    }

    // Limit to 10MB
    let metadata = fs::metadata(p).map_err(|e| e.to_string())?;
    if metadata.len() > 10 * 1024 * 1024 {
        return Err("File too large for context window (exceeds 10MB).".to_string());
    }

    let raw_content = fs::read_to_string(p).map_err(|e| e.to_string())?;
    
    // Encapsulate payload
    let encapsulated = format!("<LOCAL_FILE_PAYLOAD>\n{}\n</LOCAL_FILE_PAYLOAD>", raw_content);
    Ok(encapsulated)
}
