# Supabase Database & Edge Functions Chronology

## 2026-02-22T19:25:00+05:30 - Initial Database & Edge Function Provisioning Layer (Phase 4 Sync)

**Description:**
Configuring the Supabase project to support Phase 4 Cloud Sync and Edge Function deployment. The frontend explicitly links via standard Supabase client. Edge functions coordinate external API tasks without exposing credentials.

**Execution Plan (Dependency 1: DB & CLI Setup):**
1. Ensure the Supabase CLI is installed and link your local project to the remote Supabase project:
```bash
supabase link --project-ref your-project-ref
```
2. Execute the schema migration via the remote Supabase SQL Editor to map the local SQLite columns to the remote Postgres table:
```sql
CREATE TABLE IF NOT EXISTS notes (
    id TEXT PRIMARY KEY,
    title TEXT,
    content TEXT,
    color TEXT,
    email_id TEXT,
    version_clock INTEGER DEFAULT 1,
    last_synced_at BIGINT,
    is_cloud_attached BOOLEAN DEFAULT FALSE,
    updated_at BIGINT
);

ALTER TABLE notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own notes" ON notes
FOR ALL USING (auth.uid() = user_id);
```
3. Deploy the Edge Function:
```bash
cd Engineering
supabase functions deploy dispatch-email
```

---

## 2026-02-22T20:09:00+05:30 - Migration File Scaffolded (Full Schema)

**Description:**
Generated `supabase/migrations/20260222_001_initial_schema.sql` containing all 4 required Supabase tables derived from the local SQLite schema (`db.rs`) and cross-referenced against Phases 1-5 implementation plans.

**Tables Provisioned:**

| # | Table | Source Phase | Purpose |
|---|-------|-------------|---------|
| 1 | `notes` | Phase 1 (base) + Phase 2/4 (migrations) | Primary cloud-synced note storage with version clock for conflict detection |
| 2 | `note_history` | Phase 2 | Version snapshots for "Time Machine" (Perk 5), synced for cloud-attached notes |
| 3 | `sync_queue` | Phase 4 | Offline write queue drained on reconnection when auth token expires |
| 4 | `user_profiles` | Phase 4 | Lightweight user metadata auto-populated on OAuth signup |

**Execution:**
Run the migration via Supabase CLI:
```bash
cd Engineering
supabase db push
```
Or paste the SQL directly into the Supabase SQL Editor dashboard.
