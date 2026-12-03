import type {
  ClientCommitment,
  ClientInteraction,
  ClientMemoryRecord,
  MyPlaybook,
} from "../sales-hud/types.ts";
import {
  detectContextAndIntent,
  type IntentDetectionResult,
} from "./intent-detector.ts";
import { buildRelationshipGuidance } from "./relationship.ts";

export type OrchestratorRoute =
  | "paused"
  | "silent_skip"
  | "rapport_light"
  | "discovery_deep"
  | "technical_research"
  | "negotiation_objection"
  | "opportunity_discovery"
  | "closing_next_steps";

export interface OrchestratorPlan {
  route: OrchestratorRoute;
  shouldInvokeLlm: boolean;
  intentResult: IntentDetectionResult;
  shouldRunWebResearch: boolean;
  includeClientMemory: boolean;
  includePlaybook: boolean;
  includeNegotiationModule: boolean;
  includeOpportunityModule: boolean;
  recommendedMaxTokens: number;
  guidanceBlock: string;
}

const TRIVIAL_FILLER_RE =
  /^(?:uh+[\s-]*huh|mm+[\s-]*hm+|yeah|yep|yup|ok(?:ay)?|right|sure|got it|i see|makes sense|hm+|ah+|oh+)(?:[\s,.]*(?:uh+[\s-]*huh|mm+[\s-]*hm+|yeah|yep|yup|ok(?:ay)?|right|sure|got it|i see|makes sense|hm+|ah+|oh+))*[.!?\s]*$/i;

export function routeConversationTurn(params: {
  utterance: string;
  turnCount: number;
  hasActiveClient: boolean;
  isReturningClient: boolean;
  pauseSuggestions?: boolean;
}): OrchestratorPlan {
  const cleaned = params.utterance.replace(/^\[(Client|You)\]:\s*/i, "").trim();
  const intentResult = detectContextAndIntent(
    params.utterance,
    params.turnCount
  );

  if (params.pauseSuggestions) {
    return {
      route: "paused",
      shouldInvokeLlm: false,
      intentResult,
      shouldRunWebResearch: false,
      includeClientMemory: false,
      includePlaybook: false,
      includeNegotiationModule: false,
      includeOpportunityModule: false,
      recommendedMaxTokens: 0,
      guidanceBlock: "",
    };
  }

  if (
    TRIVIAL_FILLER_RE.test(cleaned) ||
    (cleaned.length < 10 && !cleaned.includes("?"))
  ) {
    return {
      route: "silent_skip",
      shouldInvokeLlm: false,
      intentResult,
      shouldRunWebResearch: false,
      includeClientMemory: false,
      includePlaybook: false,
      includeNegotiationModule: false,
      includeOpportunityModule: false,
      recommendedMaxTokens: 0,
      guidanceBlock: "",
    };
  }

  const { primaryIntent, intents, isDirectBusinessStyle, needsTechnicalVerification } =
    intentResult;

  let route: OrchestratorRoute = "discovery_deep";
  if (primaryIntent === "greeting" && intents.length === 1) {
    route = "rapport_light";
  } else if (
    intents.includes("pricing_objection") ||
    intents.includes("objection")
  ) {
    route = "negotiation_objection";
  } else if (needsTechnicalVerification) {
    route = "technical_research";
  } else if (intents.includes("closing_readiness")) {
    route = "closing_next_steps";
  } else if (intents.includes("opportunity") || intents.includes("requirement")) {
    route = "opportunity_discovery";
  }

  const shouldRunWebResearch =
    route === "technical_research" && primaryIntent !== "greeting";

  const relationshipBlock = buildRelationshipGuidance({
    isDirectBusinessStyle,
    isReturningClient: params.isReturningClient,
    turnCount: params.turnCount,
  });

  const routeInstructions: Record<OrchestratorRoute, string> = {
    paused: "",
    silent_skip: "",
    rapport_light:
      "ORCHESTRATOR ROUTE (Lightweight Rapport): Give a warm, natural greeting and 1 concise agenda/discovery question. Skip heavy product pitching or web research.",
    discovery_deep:
      "ORCHESTRATOR ROUTE (Discovery): Listen actively, reflect the client's words, and ask the single highest-leverage discovery question to uncover pain, workflow, budget, authority, or timeline.",
    technical_research:
      "ORCHESTRATOR ROUTE (Technical & Verification): Ground technical answers strictly in Playbook + verified facts. Separate confirmed capabilities from assumptions; if unsure, suggest a quick verification step instead of guessing.",
    negotiation_objection:
      "ORCHESTRATOR ROUTE (Negotiation & Objection Handling): Use 6-step structure (Acknowledge -> Understand root reason -> Clarify -> Evidence-based response -> Business value -> Reasonable next step). Never auto-discount.",
    opportunity_discovery:
      "ORCHESTRATOR ROUTE (Opportunity Discovery): Classify fit honestly (Direct Fit / Partial Fit / New Business Opportunity / Outside Capabilities). Do not force-fit existing services.",
    closing_next_steps:
      "ORCHESTRATOR ROUTE (Closing & Next Steps): Propose a concrete, low-friction next step (demo, 1-week paid discovery/pilot, or scoped proposal) without pressure.",
  };

  const signalsBlock =
    intentResult.signals.length > 0
      ? [
          "DETECTED CONVERSATIONAL SIGNALS (AI INFERENCES WITH EVIDENCE):",
          ...intentResult.signals.map(
            (s) =>
              `- [${s.signal} | Inference | ${s.confidence} confidence] Quote: "${s.evidenceQuote}" -> Action: ${s.recommendedAction}`
          ),
        ].join("\n")
      : "";

  return {
    route,
    shouldInvokeLlm: true,
    intentResult,
    shouldRunWebResearch,
    includeClientMemory: params.hasActiveClient && route !== "rapport_light",
    includePlaybook: route !== "rapport_light",
    includeNegotiationModule: route === "negotiation_objection",
    includeOpportunityModule: route === "opportunity_discovery",
    recommendedMaxTokens: route === "rapport_light" ? 180 : 380,
    guidanceBlock: [routeInstructions[route], relationshipBlock, signalsBlock]
      .filter(Boolean)
      .join("\n\n"),
  };
}

export function buildTargetedMemoryContext(params: {
  client: ClientMemoryRecord | null | undefined;
  interactions?: ClientInteraction[];
  commitments?: ClientCommitment[];
  playbook?: MyPlaybook | null;
  maxInteractions?: number;
}): string {
  const sections: string[] = [];

  if (params.client) {
    const c = params.client;
    const identity = [
      c.clientName && `Name: ${c.clientName}`,
      c.clientCompany && `Company: ${c.clientCompany}`,
      (c.designation || c.clientRole) && `Role: ${c.designation || c.clientRole}`,
      c.industry && `Industry: ${c.industry}`,
      c.country && `Country/TZ: ${c.country}${c.timezone ? ` (${c.timezone})` : ""}`,
    ]
      .filter(Boolean)
      .join(" | ");

    const business = [
      c.clientPainPoints && `Pain Points: ${c.clientPainPoints}`,
      c.clientRequirements && `Requirements: ${c.clientRequirements}`,
      c.existingTechStack && `Tech Stack: ${c.existingTechStack}`,
      c.budgetInfo && `Budget: ${c.budgetInfo}`,
      c.decisionAuthority && `Authority: ${c.decisionAuthority}`,
      c.previousObjections && `Previous Objections: ${c.previousObjections}`,
      c.lastConversationSummary && `Last Summary: ${c.lastConversationSummary}`,
      c.callGoal && `Call Goal: ${c.callGoal}`,
    ]
      .filter(Boolean)
      .join("\n- ");

    sections.push(
      `TARGETED CLIENT MEMORY (${identity || c.id}):\n${business ? `- ${business}` : "- New client profile"}`
    );
  }

  const targetClientId = params.client?.id;
  const pending = (params.commitments || []).filter(
    (cm) => cm.status === "pending" && (!targetClientId || cm.clientId === targetClientId)
  );
  if (pending.length > 0) {
    sections.push(
      `PENDING COMMITMENTS:\n${pending
        .slice(0, 5)
        .map((cm) => `- [${cm.owner === "me" ? "Me" : "Client"}] ${cm.description}${cm.dueDate ? ` (due ${cm.dueDate})` : ""}`)
        .join("\n")}`
    );
  }

  const recentInteractions = (params.interactions || [])
    .filter((i) => !targetClientId || i.clientId === targetClientId)
    .slice(0, params.maxInteractions ?? 4);
  if (recentInteractions.length > 0) {
    sections.push(
      `RECENT OMNICHANNEL INTERACTIONS (STRICTLY THIS CLIENT):\n${recentInteractions
        .map(
          (i) =>
            `- [${i.sourceType} | ${i.verificationStatus}] ${i.title || i.sender || "Note"}: ${i.content.slice(0, 220)}`
        )
        .join("\n")}`
    );
  }

  return sections.join("\n\n");
}
