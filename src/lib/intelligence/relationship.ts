import {
  RELATIONSHIP_STAGE_LABELS,
  type RelationshipStage,
} from "../sales-hud/types.ts";

export function getRelationshipStageLabel(stage: RelationshipStage): string {
  return RELATIONSHIP_STAGE_LABELS[stage] || "Greeting";
}

export function buildRelationshipGuidance(params: {
  isDirectBusinessStyle: boolean;
  isReturningClient: boolean;
  turnCount: number;
}): string {
  const styleNote = params.isDirectBusinessStyle
    ? "CLIENT STYLE: Client is direct and business-focused. Skip small talk and respond crisply to their business/technical point."
    : "CLIENT STYLE: Match client's conversational pace naturally; keep rapport warm and concise without forced chit-chat.";

  const continuityNote = params.isReturningClient
    ? "RETURNING CLIENT: Never treat them as a first-time contact. Reference known context naturally and never re-ask answered questions."
    : "NEW / EARLY CONTACT: Build trust first through active listening and sharp discovery before pitching.";

  return [
    "RELATIONSHIP & 12-STAGE FLOW RULES:",
    "- Golden Rule: Never sell before understanding. Never promise before verifying. Never forget what the client has already told you.",
    "- 12 Stages: 1 Greeting -> 2 Light Rapport -> 3 Understand Business -> 4 Active Listening -> 5 Acknowledge Concerns -> 6 Discover Problems -> 7 Follow-Up Questions -> 8 Understand Requirements -> 9 Explore Solutions -> 10 Explain Value -> 11 Handle Objections -> 12 Agree Next Steps.",
    `- ${styleNote}`,
    `- ${continuityNote}`,
    "- Zero manipulation: No fake urgency, no manufactured scarcity, no pushy closing.",
  ].join("\n");
}
