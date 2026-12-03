import { getDatabase } from "./config";
import type { ClientMemoryRecord } from "@/lib/sales-hud";

interface DbClientMemory {
  id: string;
  client_name: string;
  client_company: string;
  designation?: string;
  country?: string;
  timezone?: string;
  business_model?: string;
  website: string;
  linkedin_url?: string;
  industry: string;
  client_role: string;
  company_services?: string;
  business_objectives?: string;
  current_workflows?: string;
  existing_tech_stack?: string;
  operational_challenges?: string;
  constraints?: string;
  automation_opportunities?: string;
  competitors?: string;
  business_priorities?: string;
  communication_preferences?: string;
  discussed_topics?: string;
  relationship_context?: string;
  questions_concerns?: string;
  deal_stage?: string;
  previous_meeting_outcomes?: string;
  opportunity_status?: string;
  proposed_solutions?: string;
  technical_feasibility?: string;
  commercial_value?: string;
  unknown_requirements?: string;
  follow_up_actions?: string;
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
    designation: row.designation ?? "",
    country: row.country ?? "",
    timezone: row.timezone ?? "",
    businessModel: row.business_model ?? "",
    website: row.website ?? "",
    linkedinUrl: row.linkedin_url ?? "",
    industry: row.industry ?? "",
    clientRole: row.client_role ?? "",
    companyServices: row.company_services ?? "",
    businessObjectives: row.business_objectives ?? "",
    currentWorkflows: row.current_workflows ?? "",
    existingTechStack: row.existing_tech_stack ?? "",
    operationalChallenges: row.operational_challenges ?? "",
    constraints: row.constraints ?? "",
    automationOpportunities: row.automation_opportunities ?? "",
    competitors: row.competitors ?? "",
    businessPriorities: row.business_priorities ?? "",
    communicationPreferences: row.communication_preferences ?? "",
    discussedTopics: row.discussed_topics ?? "",
    relationshipContext: row.relationship_context ?? "",
    questionsConcerns: row.questions_concerns ?? "",
    dealStage: row.deal_stage ?? "1",
    previousMeetingOutcomes: row.previous_meeting_outcomes ?? "",
    opportunityStatus: row.opportunity_status ?? "Unknown",
    proposedSolutions: row.proposed_solutions ?? "",
    technicalFeasibility: row.technical_feasibility ?? "",
    commercialValue: row.commercial_value ?? "",
    unknownRequirements: row.unknown_requirements ?? "",
    followUpActions: row.follow_up_actions ?? "",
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

export async function searchClientMemories(
  query: string
): Promise<ClientMemoryRecord[]> {
  const trimmed = query.trim();
  if (!trimmed) return listClientMemories();
  const db = await getDatabase();
  const like = `%${trimmed}%`;
  const rows = await db.select<DbClientMemory[]>(
    `SELECT * FROM client_memories
     WHERE client_name LIKE ? OR client_company LIKE ? OR industry LIKE ? OR client_pain_points LIKE ?
     ORDER BY updated_at DESC`,
    [like, like, like, like]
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
      id, client_name, client_company, designation, country, timezone, business_model,
      website, linkedin_url, industry, client_role, company_services, business_objectives,
      current_workflows, existing_tech_stack, operational_challenges, constraints,
      automation_opportunities, competitors, business_priorities, communication_preferences,
      discussed_topics, relationship_context, questions_concerns, deal_stage,
      previous_meeting_outcomes, opportunity_status, proposed_solutions,
      technical_feasibility, commercial_value, unknown_requirements, follow_up_actions,
      why_we_reached_out, initial_context, client_pain_points, client_requirements,
      budget_info, decision_authority, previous_objections, client_interests,
      my_previous_commitments, client_execution_notes, last_conversation_summary,
      call_goal, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      client_name = excluded.client_name,
      client_company = excluded.client_company,
      designation = excluded.designation,
      country = excluded.country,
      timezone = excluded.timezone,
      business_model = excluded.business_model,
      website = excluded.website,
      linkedin_url = excluded.linkedin_url,
      industry = excluded.industry,
      client_role = excluded.client_role,
      company_services = excluded.company_services,
      business_objectives = excluded.business_objectives,
      current_workflows = excluded.current_workflows,
      existing_tech_stack = excluded.existing_tech_stack,
      operational_challenges = excluded.operational_challenges,
      constraints = excluded.constraints,
      automation_opportunities = excluded.automation_opportunities,
      competitors = excluded.competitors,
      business_priorities = excluded.business_priorities,
      communication_preferences = excluded.communication_preferences,
      discussed_topics = excluded.discussed_topics,
      relationship_context = excluded.relationship_context,
      questions_concerns = excluded.questions_concerns,
      deal_stage = excluded.deal_stage,
      previous_meeting_outcomes = excluded.previous_meeting_outcomes,
      opportunity_status = excluded.opportunity_status,
      proposed_solutions = excluded.proposed_solutions,
      technical_feasibility = excluded.technical_feasibility,
      commercial_value = excluded.commercial_value,
      unknown_requirements = excluded.unknown_requirements,
      follow_up_actions = excluded.follow_up_actions,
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
      record.designation ?? "",
      record.country ?? "",
      record.timezone ?? "",
      record.businessModel ?? "",
      record.website ?? "",
      record.linkedinUrl ?? "",
      record.industry ?? "",
      record.clientRole ?? "",
      record.companyServices ?? "",
      record.businessObjectives ?? "",
      record.currentWorkflows ?? "",
      record.existingTechStack ?? "",
      record.operationalChallenges ?? "",
      record.constraints ?? "",
      record.automationOpportunities ?? "",
      record.competitors ?? "",
      record.businessPriorities ?? "",
      record.communicationPreferences ?? "",
      record.discussedTopics ?? "",
      record.relationshipContext ?? "",
      record.questionsConcerns ?? "",
      record.dealStage ?? "1",
      record.previousMeetingOutcomes ?? "",
      record.opportunityStatus ?? "Unknown",
      record.proposedSolutions ?? "",
      record.technicalFeasibility ?? "",
      record.commercialValue ?? "",
      record.unknownRequirements ?? "",
      record.followUpActions ?? "",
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
      | "followUpActions"
      | "unknownRequirements"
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
    followUpActions:
      updates?.followUpActions?.trim() || existing.followUpActions,
    unknownRequirements:
      updates?.unknownRequirements?.trim() || existing.unknownRequirements,
    updatedAt: Date.now(),
  });
}

export async function deleteClientMemory(id: string): Promise<void> {
  if (!id) return;
  const db = await getDatabase();
  await db.execute("DELETE FROM client_memories WHERE id = ?", [id]);
}
