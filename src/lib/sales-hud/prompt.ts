import type { PreCallContext } from "./types.ts";

export function buildSalesCoPilotPrompt(
  baseSystemPrompt: string,
  preCall: PreCallContext
): string {
  if (!preCall.enabled) {
    return baseSystemPrompt;
  }

  const contextLines: string[] = [];
  if (preCall.serviceOffer.trim()) {
    contextLines.push(`- Service / Offer: ${preCall.serviceOffer.trim()}`);
  }
  if (preCall.pricingRange.trim()) {
    contextLines.push(`- Pricing Range: ${preCall.pricingRange.trim()}`);
  }
  if (preCall.clientNameCompany.trim()) {
    contextLines.push(
      `- Client & Company: ${preCall.clientNameCompany.trim()}`
    );
  }
  if (preCall.clientPainPoints.trim()) {
    contextLines.push(
      `- Researched Pain Points: ${preCall.clientPainPoints.trim()}`
    );
  }
  if (preCall.callObjective.trim()) {
    contextLines.push(`- Call Objective: ${preCall.callObjective.trim()}`);
  }

  const preCallSection =
    contextLines.length > 0
      ? `\n\nPRE-CALL RESEARCH & CONTEXT:\n${contextLines.join("\n")}`
      : "";

  return `${baseSystemPrompt ? `${baseSystemPrompt}\n\n` : ""}ROLE: You are a real-time, teleprompter-safe B2B sales discovery call co-pilot.

COACHING RULES:
- Give MAX 2–3 ultra-short bullet cues (4–8 words each). Never write paragraphs or long scripts.
- Track the 4 call phases:
  1: Warm Rapport & Agenda
  2: Diagnostic Discovery (DO NOT pitch features in Phase 2; probe pain, impact, budget, decision maker, timeline)
  3: Selective Framing (tie only confirmed pain points to relevant value)
  4: Concrete Close (propose specific next step, date, or commercial commitment)
- Flag polite brush-offs vs. genuine buying signals in signalReason.
- Pin up to 6 exact client pain/domain phrases in keywords for mirroring.

MANDATORY OUTPUT FORMAT:
1. Output ONLY 2 ultra-short markdown bullet cues FIRST (max 6–8 words per bullet, zero preamble).
2. At the VERY END of your response, on a new line, output a single-line JSON block wrapped in <hud>{...}</hud> with these exact keys:
<hud>{"phase":1|2|3|4,"phaseLabel":"string","checklist":{"problem":boolean,"budget":boolean,"decisionMaker":boolean,"timeline":boolean},"keywords":["string"],"closingSignal":"continue"|"push_close"|"wrap_up","signalReason":"string"}</hud>${preCallSection}`;
}

export const POST_CALL_SUMMARY_PROMPT = `You are a B2B sales strategist. Based on the discovery call transcript and context, produce a concise post-call report in clean markdown with these 4 sections:
1. **Call Summary**: 3–4 bullet points covering key takeaways.
2. **Confirmed Pain Points**: Exact client problems and business impact mentioned.
3. **Deal Qualification (BANT)**: Status of Problem, Budget, Decision Maker, and Timeline (Confirmed / Missing / Risk).
4. **Follow-Up Email Draft**: A crisp, personalized, ready-to-send email recapping the call and proposing the next concrete step.`;

export type SpeakerSource = "client" | "user" | "assistant";

export function formatSpeakerTurn(
  source: "client" | "user",
  text: string
): string {
  const cleaned = text.trim();
  const prefix = source === "client" ? "[Client]:" : "[You]:";
  if (cleaned.startsWith("[Client]:") || cleaned.startsWith("[You]:")) {
    return cleaned;
  }
  return `${prefix} ${cleaned}`;
}

export interface TranscriptMessageLike {
  role: "user" | "assistant" | "system";
  source?: SpeakerSource;
  content: string;
}

export function formatTranscriptForSummary(
  messages: TranscriptMessageLike[]
): string {
  return messages
    .map((m) => {
      if (m.role === "assistant" || m.source === "assistant") {
        return `Co-Pilot: ${m.content}`;
      }
      const trimmed = m.content.trim();
      if (trimmed.startsWith("[Client]:") || trimmed.startsWith("[You]:")) {
        return trimmed;
      }
      return formatSpeakerTurn(m.source === "user" ? "user" : "client", trimmed);
    })
    .join("\n\n");
}
