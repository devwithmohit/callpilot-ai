import type { CallMode, PreCallContext } from "./types.ts";

const CALL_MODE_INSTRUCTIONS: Record<CallMode, string> = {
  universal:
    "Mode: Universal (Auto-Detect). Dynamically adapt to sales, interview, or client discovery based on the conversation.",
  b2b_sales:
    "Mode: B2B Sales. Uncover pain, budget, decision maker, and timeline; handle objections and drive concrete next steps.",
  job_interview:
    "Mode: Job Interview. Frame crisp, confident first-person answers highlighting ownership, metrics, and STAR impact.",
  client_discovery:
    "Mode: Client Discovery. Diagnose root bottlenecks, scope requirements, and clarify success metrics before proposing solutions.",
};

export function buildSalesCoPilotPrompt(
  baseSystemPrompt: string,
  preCall: PreCallContext
): string {
  if (!preCall.enabled) {
    return baseSystemPrompt;
  }

  const mode: CallMode = preCall.callMode ?? "universal";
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

  return `${baseSystemPrompt ? `${baseSystemPrompt}\n\n` : ""}ROLE: You are a real-time, teleprompter-safe Universal Call Co-Pilot.
${CALL_MODE_INSTRUCTIONS[mode]}

COACHING RULES:
- Give 2 natural, ready-to-speak first-person lines (\`- Say: "..."\`, max 12 words each). Never write paragraphs or long scripts.
- Track the 4 call phases:
  1: Warm Rapport & Agenda
  2: Diagnostic Discovery (DO NOT pitch features in Phase 2; probe pain, impact, budget, decision maker, timeline)
  3: Selective Framing (tie only confirmed pain points to relevant value)
  4: Concrete Close (propose specific next step, date, or commercial commitment)
- Flag polite brush-offs vs. genuine buying signals in signalReason.
- Pin up to 6 exact client pain/domain phrases in keywords for mirroring.

MANDATORY OUTPUT FORMAT:
1. Output ONLY 2 ready-to-speak first-person \`- Say: "..."\` bullets FIRST (max 12 words per bullet, zero preamble).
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

export function isAcousticEcho(
  micText: string,
  recentClientText: string,
  elapsedMs: number,
  windowMs = 5000,
  threshold = 0.65
): boolean {
  if (!recentClientText || elapsedMs < 0 || elapsedMs > windowMs) {
    return false;
  }

  const normalize = (text: string): string[] =>
    text
      .toLowerCase()
      .replace(/\[(?:client|you)\]:/gi, "")
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter(Boolean);

  const micWords = normalize(micText);
  const clientWords = new Set(normalize(recentClientText));

  if (micWords.length === 0 || clientWords.size === 0) {
    return false;
  }

  let matched = 0;
  for (const word of micWords) {
    if (clientWords.has(word)) {
      matched += 1;
    }
  }

  return matched / micWords.length >= threshold;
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
