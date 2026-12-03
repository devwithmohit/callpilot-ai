import type { MyPlaybook } from "../sales-hud/types.ts";

export function buildNegotiationGuidance(playbook?: MyPlaybook | null): string {
  const pricing = playbook?.pricingConditions?.trim()
    ? `Pricing & Commercial Conditions: ${playbook.pricingConditions}`
    : "Pricing & Commercial Conditions: Not configured in Playbook — ask clarifying scope questions before quoting.";
  const pilots = playbook?.trialOptions?.trim()
    ? `Low-Risk Pilot / Discovery Options: ${playbook.trialOptions}`
    : "Low-Risk Pilot / Discovery Options: Suggest a scoped 1-week paid discovery/audit or small milestone.";

  return [
    "6-STEP OBJECTION & NEGOTIATION PROTOCOL:",
    "1. Acknowledge concern calmly without defensiveness.",
    "2. Understand the underlying reason (budget, risk, timing, trust, or authority).",
    "3. Ask 1 sharp clarifying question before proposing a concession.",
    "4. Respond with grounded evidence from My Playbook (never invent metrics).",
    "5. Explain concrete business value / ROI / risk reduction.",
    "6. Suggest a reasonable next step (e.g., scoped pilot or phased milestone).",
    "",
    "STRICT NEGOTIATION GUARDRAILS:",
    "- NEVER auto-recommend discounts, fake urgency, fabricated scarcity, or dishonest competitor claims.",
    "- Any price, scope change, or formal commitment requires explicit user approval.",
    `- ${pricing}`,
    `- ${pilots}`,
  ].join("\n");
}
