import { getDatabase } from "./config";
import type { ClientMemoryRecord } from "@/lib/sales-hud";

interface DbClientMemory {
  id: string;
  client_name: string;
  client_company: string;
  why_we_reached_out: string;
  client_pain_points: string;
  call_goal: string;
  client_execution_notes: string;
  updated_at: number;
}

function mapRow(row: DbClientMemory): ClientMemoryRecord {
  return {
    id: row.id,
    clientName: row.client_name,
    clientCompany: row.client_company,
    whyWeReachedOut: row.why_we_reached_out,
    clientPainPoints: row.client_pain_points,
    callGoal: row.call_goal,
    clientExecutionNotes: row.client_execution_notes,
    updatedAt: row.updated_at,
  };
}

export async function listClientMemories(): Promise<ClientMemoryRecord[]> {
  const db = await getDatabase();
  const rows = await db.select<DbClientMemory[]>(
    "SELECT * FROM client_memories ORDER BY updated_at DESC"
  );
  return rows.map(mapRow);
}

export async function upsertClientMemory(
  record: ClientMemoryRecord
): Promise<ClientMemoryRecord> {
  const db = await getDatabase();
  const updatedAt = record.updatedAt || Date.now();
  await db.execute(
    `INSERT INTO client_memories (
      id, client_name, client_company, why_we_reached_out,
      client_pain_points, call_goal, client_execution_notes, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      client_name = excluded.client_name,
      client_company = excluded.client_company,
      why_we_reached_out = excluded.why_we_reached_out,
      client_pain_points = excluded.client_pain_points,
      call_goal = excluded.call_goal,
      client_execution_notes = excluded.client_execution_notes,
      updated_at = excluded.updated_at`,
    [
      record.id,
      record.clientName,
      record.clientCompany,
      record.whyWeReachedOut,
      record.clientPainPoints,
      record.callGoal,
      record.clientExecutionNotes,
      updatedAt,
    ]
  );
  return { ...record, updatedAt };
}

export async function appendClientExecutionNotes(
  clientId: string,
  noteEntry: string
): Promise<ClientMemoryRecord | null> {
  const trimmed = noteEntry.trim();
  if (!clientId || !trimmed) return null;

  const db = await getDatabase();
  const rows = await db.select<DbClientMemory[]>(
    "SELECT * FROM client_memories WHERE id = ?",
    [clientId]
  );
  if (rows.length === 0) return null;

  const existing = mapRow(rows[0]);
  const combinedNotes = existing.clientExecutionNotes.trim()
    ? `${existing.clientExecutionNotes.trim()}\n\n${trimmed}`
    : trimmed;

  return upsertClientMemory({
    ...existing,
    clientExecutionNotes: combinedNotes,
    updatedAt: Date.now(),
  });
}

export async function deleteClientMemory(id: string): Promise<void> {
  if (!id) return;
  const db = await getDatabase();
  await db.execute("DELETE FROM client_memories WHERE id = ?", [id]);
}
