import type {
  MyPlaybook,
  OpportunityCategory,
  SolutionAssessment15,
} from "../sales-hud/types.ts";

export interface OpportunityClassification {
  category: OpportunityCategory;
  label: string;
  rationale: string;
  guidance: string;
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4)
  );
}

export function classifyOpportunity(
  problemText: string,
  playbook: MyPlaybook
): OpportunityClassification {
  const problemTokens = tokenize(problemText);
  const neverTokens = tokenize(
    `${playbook.neverPromiseClaims} ${playbook.scopeLimitations}`
  );
  const serviceTokens = tokenize(
    `${playbook.servicesOffered} ${playbook.verifiedSkills} ${playbook.technicalBackground} ${playbook.deliveryCapabilities}`
  );

  let neverHits = 0;
  for (const t of problemTokens) {
    if (neverTokens.has(t)) neverHits += 1;
  }

  let serviceHits = 0;
  for (const t of problemTokens) {
    if (serviceTokens.has(t)) serviceHits += 1;
  }

  if (neverHits >= 2 && serviceHits === 0) {
    return {
      category: "outside_capabilities",
      label: "Outside Current Capabilities",
      rationale:
        "Matches stated scope limitations / never-promise boundaries with no direct service overlap.",
      guidance:
        "Be transparent. Do not invent experience or promise delivery. Identify what external expertise/research would be needed.",
    };
  }

  if (serviceHits >= 3 && neverHits === 0) {
    return {
      category: "direct_fit",
      label: "Direct Service Fit",
      rationale:
        "Strong overlap with your verified services and technical capabilities.",
      guidance:
        "Connect relevant service features to measurable business value, ask confirming discovery questions, and propose a concrete next step.",
    };
  }

  if (serviceHits >= 1) {
    return {
      category: "partial_fit",
      label: "Partial Service Fit",
      rationale:
        "Overlaps with parts of your verified stack, but includes gaps or scope constraints that need clarification.",
      guidance:
        "Clearly state what you can deliver directly vs. what needs discovery, third-party integration, or scoping.",
    };
  }

  return {
    category: "new_opportunity",
    label: "New Business Opportunity",
    rationale:
      "Clear client problem without a pre-packaged service match in your Playbook.",
    guidance:
      "Do NOT force-fit existing services. Ask deeper discovery questions, evaluate technical feasibility, and propose a paid discovery/feasibility phase.",
  };
}

export function buildSolutionAssessmentPrompt(params: {
  problemStatement: string;
  clientContext: string;
  playbook: MyPlaybook;
}): string {
  return [
    "You are a Staff Solutions Architect evaluating a client opportunity for CallPilot AI.",
    "STRICT RULE: Separate VERIFIED FACTS (from Playbook/Client Context) from TECHNICAL ASSUMPTIONS and UNVERIFIED ESTIMATES. Never fabricate case studies, pricing guarantees, or timelines.",
    "",
    `PLAYBOOK CAPABILITIES: ${params.playbook.servicesOffered || "Not specified"}`,
    `VERIFIED SKILLS: ${params.playbook.verifiedSkills || params.playbook.technicalBackground || "Not specified"}`,
    `SCOPE LIMITATIONS: ${params.playbook.scopeLimitations || "None specified"}`,
    `CLIENT CONTEXT: ${params.clientContext || "General"}`,
    `PROBLEM STATEMENT: ${params.problemStatement}`,
    "",
    "Output ONLY valid JSON matching this 15-point schema:",
    JSON.stringify({
      problemStatement: "string",
      proposedProductOrService: "string",
      targetUsers: "string",
      coreFeatures: ["string"],
      optionalFeatures: ["string"],
      suggestedArchitecture: "string",
      technologyPossibilities: ["string"],
      requiredIntegrations: ["string"],
      technicalDependencies: ["string"],
      securityAndPrivacyRisks: ["string"],
      unknownRequirements: ["string"],
      feasibilityAssessment: "string",
      scopeConsiderations: "string",
      possibleDeliveryApproach: "string",
      questionsBeforeEstimating: ["string"],
      verifiedFactsNote: "string",
      assumptionsNote: "string",
    }),
  ].join("\n");
}

export function parseSolutionAssessment15(
  raw: string
): Partial<SolutionAssessment15> {
  const trimmed = raw.trim();
  const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return {
      problemStatement: trimmed.slice(0, 300),
      feasibilityAssessment: "Needs structured JSON review.",
    };
  }
  try {
    return JSON.parse(jsonMatch[0]) as Partial<SolutionAssessment15>;
  } catch {
    return {
      problemStatement: trimmed.slice(0, 300),
      feasibilityAssessment: "Failed to parse structured JSON; raw text saved.",
    };
  }
}
