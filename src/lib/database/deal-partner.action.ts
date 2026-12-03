import { getDatabase } from "./config";
import type {
  ClientCommitment,
  ClientInteraction,
  ConfidenceLevel,
  DraftMessage,
  InteractionSourceType,
  OpportunityCategory,
  OpportunityRecord,
  ResearchRecord,
  SolutionAssessment15,
  VerificationStatus,
} from "@/lib/sales-hud";

// ─── Layer 3: Omnichannel Client Interactions ───────────────────────────

interface DbClientInteraction {
  id: string;
  client_id: string;
  source_type: string;
  sender: string;
  title: string;
  content: string;
  confidence: string;
  verification_status: string;
  source_ref: string;
  occurred_at: number;
  created_at: number;
  updated_at: number;
}

function mapInteraction(row: DbClientInteraction): ClientInteraction {
  return {
    id: row.id,
    clientId: row.client_id,
    sourceType: (row.source_type as InteractionSourceType) || "manual_note",
    sender: row.sender ?? "",
    title: row.title ?? "",
    content: row.content ?? "",
    confidence: (row.confidence as ConfidenceLevel) || "high",
    verificationStatus:
      (row.verification_status as VerificationStatus) || "client_statement",
    sourceRef: row.source_ref ?? "",
    occurredAt: row.occurred_at ?? 0,
    createdAt: row.created_at ?? 0,
    updatedAt: row.updated_at ?? 0,
  };
}

export async function listClientInteractions(
  clientId: string,
  limit = 50
): Promise<ClientInteraction[]> {
  if (!clientId) return [];
  const db = await getDatabase();
  const rows = await db.select<DbClientInteraction[]>(
    `SELECT * FROM client_interactions
     WHERE client_id = ?
     ORDER BY occurred_at DESC
     LIMIT ?`,
    [clientId, limit]
  );
  return rows.map(mapInteraction);
}

export async function searchClientInteractions(
  clientId: string,
  query: string,
  limit = 15
): Promise<ClientInteraction[]> {
  if (!clientId) return [];
  const trimmed = query.trim();
  if (!trimmed) return listClientInteractions(clientId, limit);
  const db = await getDatabase();
  const like = `%${trimmed}%`;
  const rows = await db.select<DbClientInteraction[]>(
    `SELECT * FROM client_interactions
     WHERE client_id = ? AND (title LIKE ? OR content LIKE ? OR sender LIKE ?)
     ORDER BY occurred_at DESC
     LIMIT ?`,
    [clientId, like, like, like, limit]
  );
  return rows.map(mapInteraction);
}

export async function addClientInteraction(
  item: Omit<ClientInteraction, "createdAt" | "updatedAt"> & {
    createdAt?: number;
    updatedAt?: number;
  }
): Promise<ClientInteraction> {
  if (!item.clientId) {
    throw new Error("clientId is required for strict per-client isolation.");
  }
  const db = await getDatabase();
  const now = Date.now();
  const createdAt = item.createdAt ?? now;
  const updatedAt = item.updatedAt ?? now;
  await db.execute(
    `INSERT INTO client_interactions (
      id, client_id, source_type, sender, title, content,
      confidence, verification_status, source_ref, occurred_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      source_type = excluded.source_type,
      sender = excluded.sender,
      title = excluded.title,
      content = excluded.content,
      confidence = excluded.confidence,
      verification_status = excluded.verification_status,
      source_ref = excluded.source_ref,
      occurred_at = excluded.occurred_at,
      updated_at = excluded.updated_at`,
    [
      item.id,
      item.clientId,
      item.sourceType,
      item.sender ?? "",
      item.title ?? "",
      item.content ?? "",
      item.confidence ?? "high",
      item.verificationStatus ?? "client_statement",
      item.sourceRef ?? "",
      item.occurredAt || now,
      createdAt,
      updatedAt,
    ]
  );
  return { ...item, createdAt, updatedAt };
}

export async function deleteClientInteraction(id: string): Promise<void> {
  if (!id) return;
  const db = await getDatabase();
  await db.execute("DELETE FROM client_interactions WHERE id = ?", [id]);
}

// ─── Opportunities & 15-Point Solution Assessments ──────────────────────

interface DbOpportunity {
  id: string;
  client_id: string;
  title: string;
  category: string;
  problem_statement: string;
  proposed_solution: string;
  feasibility_status: string;
  commercial_value: string;
  assessment_json: string;
  next_step: string;
  created_at: number;
  updated_at: number;
}

function mapOpportunity(row: DbOpportunity): OpportunityRecord {
  let assessment: Partial<SolutionAssessment15> = {};
  try {
    assessment = JSON.parse(row.assessment_json || "{}");
  } catch {
    assessment = {};
  }
  return {
    id: row.id,
    clientId: row.client_id,
    title: row.title ?? "",
    category: (row.category as OpportunityCategory) || "direct_fit",
    problemStatement: row.problem_statement ?? "",
    proposedSolution: row.proposed_solution ?? "",
    feasibilityStatus:
      (row.feasibility_status as OpportunityRecord["feasibilityStatus"]) ||
      "needs_discovery",
    commercialValue: row.commercial_value ?? "",
    assessment,
    nextStep: row.next_step ?? "",
    createdAt: row.created_at ?? 0,
    updatedAt: row.updated_at ?? 0,
  };
}

export async function listClientOpportunities(
  clientId?: string
): Promise<OpportunityRecord[]> {
  const db = await getDatabase();
  const rows = clientId
    ? await db.select<DbOpportunity[]>(
        "SELECT * FROM client_opportunities WHERE client_id = ? ORDER BY updated_at DESC",
        [clientId]
      )
    : await db.select<DbOpportunity[]>(
        "SELECT * FROM client_opportunities ORDER BY updated_at DESC"
      );
  return rows.map(mapOpportunity);
}

export async function upsertClientOpportunity(
  opp: Omit<OpportunityRecord, "createdAt" | "updatedAt"> & {
    createdAt?: number;
    updatedAt?: number;
  }
): Promise<OpportunityRecord> {
  if (!opp.clientId) {
    throw new Error("clientId is required for opportunity isolation.");
  }
  const db = await getDatabase();
  const now = Date.now();
  const createdAt = opp.createdAt ?? now;
  const updatedAt = opp.updatedAt ?? now;
  await db.execute(
    `INSERT INTO client_opportunities (
      id, client_id, title, category, problem_statement, proposed_solution,
      feasibility_status, commercial_value, assessment_json, next_step, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      category = excluded.category,
      problem_statement = excluded.problem_statement,
      proposed_solution = excluded.proposed_solution,
      feasibility_status = excluded.feasibility_status,
      commercial_value = excluded.commercial_value,
      assessment_json = excluded.assessment_json,
      next_step = excluded.next_step,
      updated_at = excluded.updated_at`,
    [
      opp.id,
      opp.clientId,
      opp.title ?? "",
      opp.category,
      opp.problemStatement ?? "",
      opp.proposedSolution ?? "",
      opp.feasibilityStatus,
      opp.commercialValue ?? "",
      JSON.stringify(opp.assessment ?? {}),
      opp.nextStep ?? "",
      createdAt,
      updatedAt,
    ]
  );
  return { ...opp, createdAt, updatedAt };
}

export async function deleteClientOpportunity(id: string): Promise<void> {
  if (!id) return;
  const db = await getDatabase();
  await db.execute("DELETE FROM client_opportunities WHERE id = ?", [id]);
}

// ─── Client Commitments ─────────────────────────────────────────────────

interface DbCommitment {
  id: string;
  client_id: string;
  conversation_id: string;
  owner: string;
  description: string;
  status: string;
  due_date: string;
  created_at: number;
  updated_at: number;
}

function mapCommitment(row: DbCommitment): ClientCommitment {
  return {
    id: row.id,
    clientId: row.client_id,
    conversationId: row.conversation_id ?? "",
    owner: row.owner === "client" ? "client" : "me",
    description: row.description ?? "",
    status: (row.status as ClientCommitment["status"]) || "pending",
    dueDate: row.due_date ?? "",
    createdAt: row.created_at ?? 0,
    updatedAt: row.updated_at ?? 0,
  };
}

export async function listClientCommitments(
  clientId?: string
): Promise<ClientCommitment[]> {
  const db = await getDatabase();
  const rows = clientId
    ? await db.select<DbCommitment[]>(
        "SELECT * FROM client_commitments WHERE client_id = ? ORDER BY updated_at DESC",
        [clientId]
      )
    : await db.select<DbCommitment[]>(
        "SELECT * FROM client_commitments ORDER BY updated_at DESC"
      );
  return rows.map(mapCommitment);
}

export async function upsertClientCommitment(
  item: Omit<ClientCommitment, "createdAt" | "updatedAt"> & {
    createdAt?: number;
    updatedAt?: number;
  }
): Promise<ClientCommitment> {
  const db = await getDatabase();
  const now = Date.now();
  const createdAt = item.createdAt ?? now;
  const updatedAt = item.updatedAt ?? now;
  await db.execute(
    `INSERT INTO client_commitments (
      id, client_id, conversation_id, owner, description, status, due_date, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      owner = excluded.owner,
      description = excluded.description,
      status = excluded.status,
      due_date = excluded.due_date,
      updated_at = excluded.updated_at`,
    [
      item.id,
      item.clientId,
      item.conversationId ?? "",
      item.owner,
      item.description,
      item.status,
      item.dueDate ?? "",
      createdAt,
      updatedAt,
    ]
  );
  return { ...item, createdAt, updatedAt };
}

export async function deleteClientCommitment(id: string): Promise<void> {
  if (!id) return;
  const db = await getDatabase();
  await db.execute("DELETE FROM client_commitments WHERE id = ?", [id]);
}

// ─── Selective Web Research Records ─────────────────────────────────────

interface DbResearch {
  id: string;
  client_id: string;
  query: string;
  anonymized_query: string;
  source_title: string;
  source_url: string;
  publication_date: string;
  supporting_evidence: string;
  ai_analysis: string;
  assumptions: string;
  retrieved_at: number;
}

function mapResearch(row: DbResearch): ResearchRecord {
  return {
    id: row.id,
    clientId: row.client_id ?? "",
    query: row.query ?? "",
    anonymizedQuery: row.anonymized_query ?? "",
    sourceTitle: row.source_title ?? "",
    sourceUrl: row.source_url ?? "",
    publicationDate: row.publication_date ?? "",
    supportingEvidence: row.supporting_evidence ?? "",
    aiAnalysis: row.ai_analysis ?? "",
    assumptions: row.assumptions ?? "",
    retrievedAt: row.retrieved_at ?? 0,
  };
}

export async function listResearchRecords(
  clientId?: string
): Promise<ResearchRecord[]> {
  const db = await getDatabase();
  const rows = clientId
    ? await db.select<DbResearch[]>(
        "SELECT * FROM research_records WHERE client_id = ? ORDER BY retrieved_at DESC LIMIT 30",
        [clientId]
      )
    : await db.select<DbResearch[]>(
        "SELECT * FROM research_records ORDER BY retrieved_at DESC LIMIT 30"
      );
  return rows.map(mapResearch);
}

export async function saveResearchRecord(
  rec: ResearchRecord
): Promise<ResearchRecord> {
  const db = await getDatabase();
  await db.execute(
    `INSERT INTO research_records (
      id, client_id, query, anonymized_query, source_title, source_url,
      publication_date, supporting_evidence, ai_analysis, assumptions, retrieved_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      supporting_evidence = excluded.supporting_evidence,
      ai_analysis = excluded.ai_analysis,
      assumptions = excluded.assumptions,
      retrieved_at = excluded.retrieved_at`,
    [
      rec.id,
      rec.clientId ?? "",
      rec.query,
      rec.anonymizedQuery,
      rec.sourceTitle,
      rec.sourceUrl,
      rec.publicationDate ?? "",
      rec.supportingEvidence,
      rec.aiAnalysis,
      rec.assumptions,
      rec.retrievedAt,
    ]
  );
  return rec;
}

// ─── Draft Messages (Read -> Analyze -> Draft -> User Approval) ─────────

interface DbDraft {
  id: string;
  client_id: string;
  channel: string;
  subject: string;
  body: string;
  status: string;
  created_at: number;
  updated_at: number;
}

function mapDraft(row: DbDraft): DraftMessage {
  return {
    id: row.id,
    clientId: row.client_id,
    channel: (row.channel as DraftMessage["channel"]) || "email",
    subject: row.subject ?? "",
    body: row.body ?? "",
    status: (row.status as DraftMessage["status"]) || "draft",
    createdAt: row.created_at ?? 0,
    updatedAt: row.updated_at ?? 0,
  };
}

export async function listDraftMessages(
  clientId: string
): Promise<DraftMessage[]> {
  if (!clientId) return [];
  const db = await getDatabase();
  const rows = await db.select<DbDraft[]>(
    "SELECT * FROM draft_messages WHERE client_id = ? ORDER BY updated_at DESC",
    [clientId]
  );
  return rows.map(mapDraft);
}

export async function saveDraftMessage(
  draft: Omit<DraftMessage, "createdAt" | "updatedAt"> & {
    createdAt?: number;
    updatedAt?: number;
  }
): Promise<DraftMessage> {
  const db = await getDatabase();
  const now = Date.now();
  const createdAt = draft.createdAt ?? now;
  const updatedAt = draft.updatedAt ?? now;
  await db.execute(
    `INSERT INTO draft_messages (
      id, client_id, channel, subject, body, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      channel = excluded.channel,
      subject = excluded.subject,
      body = excluded.body,
      status = excluded.status,
      updated_at = excluded.updated_at`,
    [
      draft.id,
      draft.clientId,
      draft.channel,
      draft.subject ?? "",
      draft.body ?? "",
      draft.status,
      createdAt,
      updatedAt,
    ]
  );
  return { ...draft, createdAt, updatedAt };
}

export async function deleteDraftMessage(id: string): Promise<void> {
  if (!id) return;
  const db = await getDatabase();
  await db.execute("DELETE FROM draft_messages WHERE id = ?", [id]);
}
