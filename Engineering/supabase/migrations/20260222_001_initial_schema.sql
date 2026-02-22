-- ============================================================================
-- StickyAI Supabase Migration: 20260222_001_initial_schema.sql
-- Domain: aiskillup.pro
-- Generated: 2026-02-22T20:09:00+05:30
--
-- This migration creates ALL tables required for the StickyAI cloud layer.
-- It mirrors the local SQLite schema (db.rs) for the sync-eligible tables
-- and adds Supabase-specific constructs (RLS, auth bindings).
--
-- Tables:
--   1. notes              — Primary cloud-synced note storage (Phase 4)
--   2. note_history       — Version history snapshots / time machine (Phase 2)
--   3. sync_queue         — Offline-to-cloud write queue ledger (Phase 4)
--   4. user_profiles      — Lightweight user metadata (Phase 4 Auth)
-- ============================================================================


-- ────────────────────────────────────────────────────────────────────────────
-- TABLE 1: notes
-- Purpose: Cloud-synced mirror of the local SQLite `notes` table.
-- Source:  db.rs L39-46 (base schema) + L82-85 (Phase 2/4 migrations)
-- Sync:   Note.tsx `toggleCloudSync` upserts here when cloud is toggled ON.
-- ────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notes (
    id            TEXT PRIMARY KEY,               -- UUIDv4 generated locally by Rust (G3 compliance)
    user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title         TEXT,
    content       TEXT,
    color         TEXT,
    email_id      TEXT,                           -- Phase 2: linked notification email
    version_clock INTEGER NOT NULL DEFAULT 1,     -- Phase 4: monotonic conflict detector
    last_synced_at BIGINT,                        -- Phase 4: epoch seconds of last successful sync
    is_cloud_attached BOOLEAN NOT NULL DEFAULT FALSE,
    created_at    BIGINT NOT NULL,                -- epoch seconds (matches SQLite INTEGER convention)
    updated_at    BIGINT NOT NULL                 -- epoch seconds
);

-- Index: fast lookups by owner
CREATE INDEX IF NOT EXISTS idx_notes_user_id ON notes (user_id);

-- Index: conflict resolution queries ordering by version clock
CREATE INDEX IF NOT EXISTS idx_notes_version ON notes (id, version_clock);

-- RLS: Users can only see and manage their own notes
ALTER TABLE notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own notes"
    ON notes FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own notes"
    ON notes FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own notes"
    ON notes FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own notes"
    ON notes FOR DELETE
    USING (auth.uid() = user_id);


-- ────────────────────────────────────────────────────────────────────────────
-- TABLE 2: note_history
-- Purpose: Granular version snapshots for the "Time Machine" feature (Perk 5).
-- Source:  db.rs L47-53 (schema), L163-170 (snapshot creation logic)
-- Rules:   Snapshots fire every 60s of user edits OR on every AI edit.
--          Cloud sync of history is optional — only synced for cloud-attached notes.
-- ────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS note_history (
    id              TEXT PRIMARY KEY,              -- UUIDv4
    user_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    note_id         TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
    content         TEXT,
    snapshot_date   BIGINT NOT NULL,               -- epoch seconds
    trigger_type    TEXT NOT NULL                   -- 'user_edit' | 'ai_edit'
);

-- Index: fast history lookups per note, ordered chronologically
CREATE INDEX IF NOT EXISTS idx_note_history_note_id ON note_history (note_id, snapshot_date);

-- RLS: Users can only access history for their own notes
ALTER TABLE note_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own history"
    ON note_history FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own history"
    ON note_history FOR INSERT
    WITH CHECK (auth.uid() = user_id);


-- ────────────────────────────────────────────────────────────────────────────
-- TABLE 3: sync_queue
-- Purpose: Queues pending write operations when the user is offline or
--          the auth token has expired. Drained on reconnection. (Phase 4)
-- Source:  db.rs L54-60, Phase 4 Edge Case 2 (Cloud Auth Token Expiration)
-- ────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sync_queue (
    id          TEXT PRIMARY KEY,                  -- UUIDv4
    user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    note_id     TEXT NOT NULL,
    action      TEXT NOT NULL,                     -- 'upsert' | 'delete'
    payload     JSONB,                             -- full note JSON at time of queue
    queued_at   BIGINT NOT NULL                    -- epoch seconds
);

-- Index: drain queue in FIFO order per user
CREATE INDEX IF NOT EXISTS idx_sync_queue_user ON sync_queue (user_id, queued_at);

-- RLS
ALTER TABLE sync_queue ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own queue"
    ON sync_queue FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);


-- ────────────────────────────────────────────────────────────────────────────
-- TABLE 4: user_profiles
-- Purpose: Lightweight user metadata binding Supabase Auth users to
--          application-level settings (display name, default email, plan).
-- Usage:   Populated on first OAuth login via a Supabase trigger/function.
-- ────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_profiles (
    id              UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name    TEXT,
    default_email   TEXT,                          -- pre-fill for new note email_id
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own profile"
    ON user_profiles FOR SELECT
    USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
    ON user_profiles FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);


-- ────────────────────────────────────────────────────────────────────────────
-- FUNCTION + TRIGGER: Auto-create user_profiles on signup
-- ────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.user_profiles (id, display_name, default_email)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''),
        NEW.email
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Attach trigger to Supabase auth.users table
CREATE OR REPLACE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
