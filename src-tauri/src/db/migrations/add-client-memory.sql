-- Create client_memories table for persistent Layer 2 per-client execution memory
CREATE TABLE IF NOT EXISTS client_memories (
    id TEXT PRIMARY KEY,
    client_name TEXT NOT NULL DEFAULT '',
    client_company TEXT NOT NULL DEFAULT '',
    why_we_reached_out TEXT NOT NULL DEFAULT '',
    client_pain_points TEXT NOT NULL DEFAULT '',
    call_goal TEXT NOT NULL DEFAULT '',
    client_execution_notes TEXT NOT NULL DEFAULT '',
    updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_client_memories_updated_at ON client_memories(updated_at DESC);
