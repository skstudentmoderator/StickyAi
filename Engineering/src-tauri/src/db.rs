use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::fs;
use std::sync::Mutex;
use std::time::SystemTime;
use tauri::{AppHandle, Manager, State};
use uuid::Uuid;

#[derive(Serialize, Deserialize, Debug)]
pub struct Note {
    pub id: String,
    pub title: String,
    pub content: String,
    pub color: String,
    pub email_id: Option<String>,
    pub is_cloud_attached: bool,
    pub version_clock: i64,
    pub last_synced_at: Option<i64>,
    pub created_at: i64,
    pub updated_at: i64,
}

pub struct DbState {
    pub conn: Mutex<Connection>,
}

pub fn init_db(app_handle: &AppHandle) {
    let app_data_dir = app_handle.path().app_local_data_dir().expect("Failed to get app local data dir");
    if !app_data_dir.exists() {
        fs::create_dir_all(&app_data_dir).expect("Failed to create app data dir");
    }
    
    let db_path = app_data_dir.join("sticky.db");
    
    let conn = Connection::open(&db_path).expect("Failed to open SQLite database");
    conn.execute_batch(
        "PRAGMA journal_mode=WAL;
         PRAGMA synchronous=NORMAL;
         CREATE TABLE IF NOT EXISTS notes (
             id TEXT PRIMARY KEY,
             title TEXT,
             content TEXT,
             color TEXT,
             created_at INTEGER,
             updated_at INTEGER
         );
         CREATE TABLE IF NOT EXISTS note_history (
             id TEXT PRIMARY KEY,
             note_id TEXT,
             content TEXT,
             snapshot_date INTEGER,
             trigger_type TEXT
         );
         CREATE TABLE IF NOT EXISTS sync_queue (
             id TEXT PRIMARY KEY,
             note_id TEXT,
             action TEXT,
             payload TEXT,
             queued_at INTEGER
         );
         CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(
             id UNINDEXED,
             title,
             content,
             tokenize = 'porter'
         );
         CREATE TRIGGER IF NOT EXISTS notes_ai AFTER INSERT ON notes BEGIN
             INSERT INTO notes_fts (id, title, content) VALUES (new.id, new.title, new.content);
         END;
         CREATE TRIGGER IF NOT EXISTS notes_au AFTER UPDATE ON notes BEGIN
             UPDATE notes_fts SET title = new.title, content = new.content WHERE id = new.id;
         END;
         CREATE TRIGGER IF NOT EXISTS notes_ad AFTER DELETE ON notes BEGIN
             DELETE FROM notes_fts WHERE id = old.id;
         END;
         INSERT INTO notes_fts (id, title, content) 
         SELECT id, title, content FROM notes 
         WHERE NOT EXISTS (SELECT 1 FROM notes_fts WHERE notes_fts.id = notes.id);"
    ).expect("Failed to initialize database schema");

    // Safe migrations to add columns if missing (Phase 2 + Phase 4)
    let _ = conn.execute("ALTER TABLE notes ADD COLUMN email_id TEXT;", []);
    let _ = conn.execute("ALTER TABLE notes ADD COLUMN is_cloud_attached INTEGER DEFAULT 0;", []);
    let _ = conn.execute("ALTER TABLE notes ADD COLUMN version_clock INTEGER DEFAULT 1;", []);
    let _ = conn.execute("ALTER TABLE notes ADD COLUMN last_synced_at INTEGER;", []);
    
    app_handle.manage(DbState {
        conn: Mutex::new(conn),
    });
}

#[tauri::command]
pub async fn get_all_notes(state: State<'_, DbState>) -> Result<Vec<Note>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    
    let mut stmt = conn.prepare(
        "SELECT id, title, content, color, email_id, is_cloud_attached, version_clock, last_synced_at, created_at, updated_at FROM notes"
    ).map_err(|e| e.to_string())?;
        
    let note_iter = stmt.query_map([], |row| {
        let cloud_int: i64 = row.get::<_, i64>(5).unwrap_or(0);
        Ok(Note {
            id: row.get(0)?,
            title: row.get(1)?,
            content: row.get(2)?,
            color: row.get(3)?,
            email_id: row.get(4).unwrap_or(None),
            is_cloud_attached: cloud_int != 0,
            version_clock: row.get::<_, i64>(6).unwrap_or(1),
            last_synced_at: row.get(7).unwrap_or(None),
            created_at: row.get(8)?,
            updated_at: row.get(9)?,
        })
    }).map_err(|e| e.to_string())?;
    
    let mut notes = Vec::new();
    for note in note_iter {
        notes.push(note.map_err(|e| e.to_string())?);
    }
    
    Ok(notes)
}

#[tauri::command]
pub async fn create_note(title: String, content: String, color: String, state: State<'_, DbState>) -> Result<Note, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    
    let id = Uuid::new_v4().to_string();
    let now = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).map_err(|e| e.to_string())?.as_secs() as i64;
    
    conn.execute(
        "INSERT INTO notes (id, title, content, color, is_cloud_attached, version_clock, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, 0, 1, ?5, ?6)",
        (&id, &title, &content, &color, &now, &now),
    ).map_err(|e| e.to_string())?;
    
    Ok(Note {
        id,
        title,
        content,
        color,
        email_id: None,
        is_cloud_attached: false,
        version_clock: 1,
        last_synced_at: None,
        created_at: now,
        updated_at: now,
    })
}

#[tauri::command]
pub async fn update_note_email(id: String, email: String, state: State<'_, DbState>) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let now = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).map_err(|e| e.to_string())?.as_secs() as i64;
    
    conn.execute(
        "UPDATE notes SET email_id = ?1, updated_at = ?2 WHERE id = ?3",
        (&email, &now, &id),
    ).map_err(|e| e.to_string())?;
    
    Ok(())
}

fn create_history_snapshot(conn: &Connection, note_id: &str, content: &str, trigger_type: &str, now: i64) -> Result<(), String> {
    let id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO note_history (id, note_id, content, snapshot_date, trigger_type) VALUES (?1, ?2, ?3, ?4, ?5)",
        (&id, note_id, content, &now, trigger_type),
    ).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn update_note_content(id: String, content: String, is_ai_edit: bool, state: State<'_, DbState>) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let now = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).map_err(|e| e.to_string())?.as_secs() as i64;
    
    let trigger_type = if is_ai_edit { "ai_edit" } else { "user_edit" };
    
    let needs_snapshot = if is_ai_edit {
        true
    } else {
        let last_snap: Result<i64, _> = conn.query_row(
            "SELECT MAX(snapshot_date) FROM note_history WHERE note_id = ?1",
            [&id],
            |row| row.get(0)
        );
        match last_snap {
            Ok(last_time) => now - last_time >= 60,
            Err(_) => true
        }
    };
    
    if needs_snapshot {
        create_history_snapshot(&conn, &id, &content, trigger_type, now)?;
    }

    // Increment version clock on every content update for sync conflict detection
    conn.execute(
        "UPDATE notes SET content = ?1, updated_at = ?2, version_clock = version_clock + 1 WHERE id = ?3",
        (&content, &now, &id),
    ).map_err(|e| e.to_string())?;
    
    Ok(())
}

// ── Phase 4: Cloud Sync Status Toggle ──────────────────────────────────────
#[tauri::command]
pub async fn update_cloud_attached_status(id: String, attached: bool, state: State<'_, DbState>) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let val: i64 = if attached { 1 } else { 0 };
    conn.execute(
        "UPDATE notes SET is_cloud_attached = ?1 WHERE id = ?2",
        (&val, &id),
    ).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn mark_note_synced(id: String, state: State<'_, DbState>) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let now = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).map_err(|e| e.to_string())?.as_secs() as i64;
    conn.execute(
        "UPDATE notes SET last_synced_at = ?1 WHERE id = ?2",
        (&now, &id),
    ).map_err(|e| e.to_string())?;
    Ok(())
}

// ── Phase 4: Inter-Note Resolver (Perk 9) ──────────────────────────────────
#[tauri::command]
pub async fn resolve_note(query: String, state: State<'_, DbState>) -> Result<String, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    
    // Attempt FTS5 ranked search first to simulate semantic lookup
    // Sanitize query by removing quotes and wrapping in fts5 syntax
    let sanitized_query = query.replace("\"", "");
    let fts_search = format!("\"{}\"*", sanitized_query);
    
    let fts_result: Result<String, _> = conn.query_row(
        "SELECT content FROM notes_fts WHERE notes_fts MATCH ?1 ORDER BY rank LIMIT 1",
        [&fts_search],
        |row| row.get(0),
    );
    
    if let Ok(content) = fts_result {
        return Ok(content);
    }
    
    // Provide a fallback wildcard scan if FTS syntax rejects the query string natively
    let search = format!("%{}%", query);
    let fallback: Result<String, _> = conn.query_row(
        "SELECT content FROM notes WHERE title LIKE ?1 OR content LIKE ?1 LIMIT 1",
        [&search],
        |row| row.get(0),
    );
    
    match fallback {
        Ok(content) => Ok(content),
        Err(_) => Err(format!("No note found matching reference: '{}'", query)),
    }
}

// ── Phase 2: Time Machine Snapshots (Perk 5) ──────────────────────────────────
#[derive(Serialize, Deserialize, Debug)]
pub struct NoteHistory {
    pub id: String,
    pub note_id: String,
    pub content: String,
    pub snapshot_date: i64,
    pub trigger_type: String,
}

#[tauri::command]
pub async fn get_note_history(note_id: String, state: State<'_, DbState>) -> Result<Vec<NoteHistory>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    
    let mut stmt = conn.prepare(
        "SELECT id, note_id, content, snapshot_date, trigger_type FROM note_history WHERE note_id = ?1 ORDER BY snapshot_date ASC"
    ).map_err(|e| e.to_string())?;
        
    let history_iter = stmt.query_map([&note_id], |row| {
        Ok(NoteHistory {
            id: row.get(0)?,
            note_id: row.get(1)?,
            content: row.get(2)?,
            snapshot_date: row.get(3)?,
            trigger_type: row.get(4)?,
        })
    }).map_err(|e| e.to_string())?;
    
    let mut history = Vec::new();
    for h in history_iter {
        history.push(h.map_err(|e| e.to_string())?);
    }
    
    Ok(history)
}
