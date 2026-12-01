import { getDatabase } from "./config";
import type { ClientMemoryRecord } from "@/lib/sales-hud";

interface DbClientMemory {
  id: string;
  client_name: string;
  client_company: string;
  website: string;
  industry: string;
  client_role: string;
  why_we_reached_out: string;
  initial_context: string;
  client_pain_points: string;
  client_requirements: string;
  budget_info: string;
  decision_authority: string;
  previous_objections: string;
  client_interests: string;
  my_previous_commitments: string;
  client_execution_notes: string;
  last_conversation_summary: string;
  call_goal: string;
  updated_at: number;
}

function mapRow(row: DbClientMemory): ClientMemoryRecord {
  return {
    id: row.id,
    clientName: row.client_name ?? "",
    clientCompany: row.client_company ?? "",
    website: row.website ?? "",
    industry: row.industry ?? "",
    clientRole: row.client_role ?? "",
    whyWeReachedOut: row.why_we_reached_out ?? "",
    initialContext: row.initial_context ?? "",
    clientPainPoints: row.client_pain_points ?? "",
    clientRequirements: row.client_requirements ?? "",
    budgetInfo: row.budget_info ?? "",
    decisionAuthority: row.decision_authority ?? "",
    previousObjections: row.previous_objections ?? "",
    clientInterests: row.client_interests ?? "",
    myPreviousCommitments: row.my_previous_commitments ?? "",
    clientExecutionNotes: row.client_execution_notes ?? "",
    lastConversationSummary: row.last_conversation_summary ?? "",
    callGoal: row.call_goal ?? "",
    updatedAt: row.updated_at ?? 0,
  };
}

export async function listClientMemories(): Promise<ClientMemoryRecord[]> {
  const db = await getDatabase();
  const rows = await db.select<DbClientMemory[]>(
    "SELECT * FROM client_memories ORDER BY updated_at DESC"
  );
  return rows.map(mapRow);
}

export async function getClientMemoryById(
  id: string
): Promise<ClientMemoryRecord | null> {
  if (!id) return null;
  const db = await getDatabase();
  const rows = await db.select<DbClientMemory[]>(
    "SELECT * FROM client_memories WHERE id = ? LIMIT 1",
    [id]
  );
  return rows.length > 0 ? mapRow(rows[0]) : null;
}

export async function upsertClientMemory(
  record: ClientMemoryRecord
): Promise<ClientMemoryRecord> {
  const db = await getDatabase();
  const updatedAt = record.updatedAt || Date.now();
  await db.execute(
    `INSERT INTO client_memories (
      id, client_name, client_company, website, industry, client_role,
      why_we_reached_out, initial_context, client_pain_points, client_requirements,
      budget_info, decision_authority, previous_objections, client_interests,
      my_previous_commitments, client_execution_notes, last_conversation_summary,
      call_goal, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      client_name = excluded.client_name,
      client_company = excluded.client_company,
      website = excluded.website,
      industry = excluded.industry,
      client_role = excluded.client_role,
      why_we_reached_out = excluded.why_we_reached_out,
      initial_context = excluded.initial_context,
      client_pain_points = excluded.client_pain_points,
      client_requirements = excluded.client_requirements,
      budget_info = excluded.budget_info,
      decision_authority = excluded.decision_authority,
      previous_objections = excluded.previous_objections,
      client_interests = excluded.client_interests,
      my_previous_commitments = excluded.my_previous_commitments,
      client_execution_notes = excluded.client_execution_notes,
      last_conversation_summary = excluded.last_conversation_summary,
      call_goal = excluded.call_goal,
      updated_at = excluded.updated_at`,
    [
      record.id,
      record.clientName ?? "",
      record.clientCompany ?? "",
      record.website ?? "",
      record.industry ?? "",
      record.clientRole ?? "",
      record.whyWeReachedOut ?? "",
      record.initialContext ?? "",
      record.clientPainPoints ?? "",
      record.clientRequirements ?? "",
      record.budgetInfo ?? "",
      record.decisionAuthority ?? "",
      record.previousObjections ?? "",
      record.clientInterests ?? "",
      record.myPreviousCommitments ?? "",
      record.clientExecutionNotes ?? "",
      record.lastConversationSummary ?? "",
      record.callGoal ?? "",
      updatedAt,
    ]
  );
  return { ...record, updatedAt };
}

export async function appendClientExecutionNotes(
  clientId: string,
  noteEntry: string,
  updates?: Partial<
    Pick<
      ClientMemoryRecord,
      | "lastConversationSummary"
      | "previousObjections"
      | "myPreviousCommitments"
      | "callGoal"
    >
  >
): Promise<ClientMemoryRecord | null> {
  const trimmed = noteEntry.trim();
  if (!clientId || (!trimmed && !updates)) return null;

  const existing = await getClientMemoryById(clientId);
  if (!existing) return null;

  const combinedNotes = trimmed
    ? existing.clientExecutionNotes.trim()
      ? `${existing.clientExecutionNotes.trim()}\n\n${trimmed}`
      : trimmed
    : existing.clientExecutionNotes;

  return upsertClientMemory({
    ...existing,
    clientExecutionNotes: combinedNotes,
    lastConversationSummary:
      updates?.lastConversationSummary?.trim() || existing.lastConversationSummary,
    previousObjections:
      updates?.previousObjections?.trim()
        ? existing.previousObjections.trim()
          ? `${existing.previousObjections.trim()}\n${updates.previousObjections.trim()}`
          : updates.previousObjections.trim()
        : existing.previousObjections,
    myPreviousCommitments:
      updates?.myPreviousCommitments?.trim()
        ? existing.myPreviousCommitments.trim()
          ? `${existing.myPreviousCommitments.trim()}\n${updates.myPreviousCommitments.trim()}`
          : updates.myPreviousCommitments.trim()
        : existing.myPreviousCommitments,
    callGoal: updates?.callGoal?.trim() || existing.callGoal,
    updatedAt: Date.now(),
  });
}

export async function deleteClientMemory(id: string): Promise<void> {
  if (!id) return;
  const db = await getDatabase();
  await db.execute("DELETE FROM client_memories WHERE id = ?", [id]);
}
