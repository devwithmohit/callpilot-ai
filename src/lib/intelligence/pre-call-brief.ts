import type {
  ClientCommitment,
  ClientInteraction,
  ClientMemoryRecord,
  PreCallBrief,
} from "../sales-hud/types.ts";

function splitList(raw?: string): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/\n|;|•/)
    .map((s) => s.replace(/^[-*]\s*/, "").trim())
    .filter(Boolean);
}

export function generatePreCallBrief(params: {
  client: ClientMemoryRecord;
  interactions?: ClientInteraction[];
  commitments?: ClientCommitment[];
}): PreCallBrief {
  const { client, interactions = [], commitments = [] } = params;

  const isReturningClient = Boolean(
    client.lastConversationSummary.trim() ||
      client.clientExecutionNotes.trim() ||
      interactions.length > 0
  );

  const clientLabel =
    [client.clientName, client.clientCompany].filter(Boolean).join(" — ") ||
    "Client";

  const backgroundParts = [
    client.designation || client.clientRole,
    client.industry && `${client.industry} industry`,
    client.businessModel,
    client.country && `${client.country}${client.timezone ? ` (${client.timezone})` : ""}`,
    client.existingTechStack && `Tech stack: ${client.existingTechStack}`,
  ].filter(Boolean);

  const knownPainPoints = [
    ...splitList(client.clientPainPoints),
    ...splitList(client.operationalChallenges),
  ].slice(0, 6);

  const pendingCommitments = [
    ...commitments
      .filter((c) => c.status === "pending")
      .map((c) => `[${c.owner === "me" ? "My commitment" : "Client commitment"}] ${c.description}`),
    ...splitList(client.myPreviousCommitments),
  ].slice(0, 6);

  const unansweredQuestions = splitList(client.unknownRequirements).slice(0, 5);

  const discussionTopics = [
    ...splitList(client.discussedTopics),
    ...splitList(client.businessPriorities),
    ...splitList(client.clientRequirements),
  ].slice(0, 6);

  const discoveryQuestions: string[] = [];
  if (!client.budgetInfo.trim()) {
    discoveryQuestions.push("What budget range or ROI target have you allocated for solving this?");
  }
  if (!client.decisionAuthority.trim()) {
    discoveryQuestions.push("Who else besides you is involved in evaluating or approving this?");
  }
  if (knownPainPoints.length === 0) {
    discoveryQuestions.push("Where is your team losing the most manual time or reliability right now?");
  }
  if (unansweredQuestions.length > 0) {
    discoveryQuestions.push(`Clarify open requirement: ${unansweredQuestions[0]}`);
  }

  const potentialRisks = [
    ...splitList(client.previousObjections).map((o) => `Prior objection: ${o}`),
    ...splitList(client.constraints).map((c) => `Constraint: ${c}`),
  ].slice(0, 5);

  const rapportStrategy = client.communicationPreferences?.trim()
    ? `Match stated preference: ${client.communicationPreferences}`
    : isReturningClient
      ? "Warmly reference your previous discussion and review pending commitments before asking new discovery questions."
      : "Start with concise, respectful rapport, confirm agenda, and listen for their top priority before pitching.";

  return {
    clientId: client.id,
    clientLabel,
    clientBackground:
      backgroundParts.join(" · ") ||
      client.initialContext ||
      "Background not yet documented.",
    previousSummary:
      client.lastConversationSummary.trim() ||
      (interactions[0]?.content.slice(0, 260) ?? "No previous call summary recorded."),
    currentBusinessContext:
      client.businessObjectives ||
      client.whyWeReachedOut ||
      client.initialContext ||
      "Not yet captured.",
    knownPainPoints,
    pendingCommitments,
    unansweredQuestions,
    discussionTopics,
    rapportStrategy,
    discoveryQuestions,
    meetingObjective:
      client.callGoal.trim() ||
      "Understand core problem, verify fit, and agree on one concrete next step.",
    potentialRisks,
    recommendedNextSteps: splitList(client.followUpActions).length
      ? splitList(client.followUpActions)
      : ["Confirm top priority and propose a scoped next step (demo, audit, or follow-up)."],
    isReturningClient,
    generatedAt: Date.now(),
  };
}
