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

const SUMMARY_MODE_SECTIONS: Record<CallMode, string> = {
  universal: `1. **Call Summary**: 3–4 bullet points covering key takeaways.
2. **Confirmed Pain Points / Key Topics**: Exact problems, needs, or topics mentioned.
3. **Qualification & Open Items**: Status of Problem, Budget, Decision Maker, and Timeline (Confirmed / Missing / Not discussed).
4. **Follow-Up Email Draft**: A crisp, personalized, ready-to-send email recapping the call and proposing the next concrete step.`,
  b2b_sales: `1. **Call Summary**: 3–4 bullet points covering key takeaways.
2. **Confirmed Pain Points**: Exact client problems and business impact mentioned.
3. **Deal Qualification (BANT)**: Status of Problem, Budget, Decision Maker, and Timeline (Confirmed / Missing / Not discussed).
4. **Follow-Up Email Draft**: A crisp, personalized, ready-to-send email recapping the call and proposing the next concrete step.`,
  job_interview: `1. **Interview Summary**: 3–4 bullet points covering role fit and key discussion themes.
2. **Questions & Key Strengths Highlighted**: Technical/behavioral topics covered and strong points made.
3. **Gaps / Follow-Up Items**: Any unaddressed questions, compensation/timeline items, or next steps (mark unmentioned items as "Not discussed").
4. **Thank-You & Follow-Up Email Draft**: A crisp, personalized thank-you note reinforcing fit and next steps.`,
  client_discovery: `1. **Discovery Summary**: 3–4 bullet points covering current workflow and bottlenecks.
2. **Diagnosed Requirements & Pain Points**: Exact client bottlenecks, systems, and success metrics mentioned.
3. **Scope & Readiness (BANT)**: Status of Problem, Budget, Decision Maker, and Timeline (Confirmed / Missing / Not discussed).
4. **Discovery Recap Email Draft**: A crisp, personalized email summarizing findings and proposing the next scoping step.`,
};

export function getPostCallSummaryPrompt(callMode: CallMode = "universal"): string {
  return `You are an expert call strategist. Based ONLY on the call transcript and context provided, produce a concise post-call report in clean markdown with these 4 sections:
${SUMMARY_MODE_SECTIONS[callMode]}

STRICT ACCURACY RULE: Never invent, assume, or extrapolate details not explicitly stated in the transcript or pre-call context. Mark any unmentioned item as "Not discussed".`;
}

export const POST_CALL_SUMMARY_PROMPT = getPostCallSummaryPrompt("universal");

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

export interface RecentClientTurn {
  text: string;
  timestamp: number;
}

const ECHO_STOPWORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
  "am", "i", "you", "we", "they", "he", "she", "it", "this", "that",
  "these", "those", "and", "or", "but", "if", "of", "in", "on", "at",
  "to", "for", "with", "as", "by", "from", "so", "just", "very", "really",
  // Common Hindi/Hinglish fillers/stopwords
  "hai", "hain", "ho", "ka", "ki", "ke", "ko", "me", "mein", "se", "par",
  "aur", "toh", "bhi", "kya", "nahi", "haan", "ji", "ye", "wo", "hum", "aap",
]);

function hasOrderedContiguousMatch(
  micTokens: string[],
  clientTokens: string[],
  ngramSize = 3
): boolean {
  if (micTokens.length < ngramSize || clientTokens.length < ngramSize) {
    return false;
  }
  const clientGrams = new Set<string>();
  for (let i = 0; i <= clientTokens.length - ngramSize; i++) {
    clientGrams.add(clientTokens.slice(i, i + ngramSize).join(" "));
  }
  for (let i = 0; i <= micTokens.length - ngramSize; i++) {
    if (clientGrams.has(micTokens.slice(i, i + ngramSize).join(" "))) {
      return true;
    }
  }
  return false;
}

export function isAcousticEcho(
  micText: string,
  recentClientTurns: string | RecentClientTurn[],
  elapsedOrNowMs: number,
  windowMs = 8000,
  threshold = 0.65
): boolean {
  const normalize = (text: string): string[] =>
    text
      .toLowerCase()
      .replace(/\[(?:client|you)\]:/gi, "")
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter(Boolean);

  const micAll = normalize(micText);
  if (micAll.length === 0) {
    return false;
  }

  const micContent = micAll.filter((w) => !ECHO_STOPWORDS.has(w));
  const micJoined = micAll.join(" ");

  const turns: Array<{ text: string; elapsed: number }> =
    typeof recentClientTurns === "string"
      ? [{ text: recentClientTurns, elapsed: elapsedOrNowMs }]
      : recentClientTurns.map((t) => ({
          text: t.text,
          elapsed: elapsedOrNowMs - t.timestamp,
        }));

  for (const turn of turns) {
    if (!turn.text || turn.elapsed < 0 || turn.elapsed > windowMs) {
      continue;
    }

    const clientAll = normalize(turn.text);
    if (clientAll.length === 0) continue;

    // Exact multi-word contiguous substring match
    const clientJoined = clientAll.join(" ");
    if (micJoined.length >= 12 && clientJoined.includes(micJoined)) {
      return true;
    }

    // Require >= 4 non-stopword tokens or a contiguous 3-gram match so short user replies are never suppressed
    if (micContent.length <= 2) {
      continue;
    }

    if (hasOrderedContiguousMatch(micAll, clientAll, 3)) {
      return true;
    }

    // Ordered subsequence coverage over content (non-stopword) tokens
    const clientContent = clientAll.filter((w) => !ECHO_STOPWORDS.has(w));
    if (clientContent.length === 0) continue;

    let ci = 0;
    let orderedMatches = 0;
    for (const mw of micContent) {
      while (ci < clientContent.length && clientContent[ci] !== mw) {
        ci++;
      }
      if (ci < clientContent.length) {
        orderedMatches++;
        ci++;
      }
    }

    if (orderedMatches / micContent.length >= threshold) {
      return true;
    }
  }

  return false;
}

export const isSpeakerEcho = isAcousticEcho;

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
