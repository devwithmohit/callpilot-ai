import type { CallMode, PreCallContext, ResponseDepth } from "./types.ts";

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

function getDepthInstructions(
  mode: CallMode,
  depth: ResponseDepth
): string {
  if (depth === "detailed" || (depth === "auto" && mode === "job_interview")) {
    return `ANSWER DEPTH (Detailed / Technical):
- Output a 1-line \`- Say: "..."\` opener (immediate confident hook).
- Follow with 3–4 crisp, structured talking points (STAR or step-by-step technical explanation) grounded in the user's Playbook/background.`;
  }

  if (depth === "short") {
    return `ANSWER DEPTH (Short Cues):
- Output 1 refined \`- Say: "..."\` line (tailored to Playbook & Scope Limits, max 12 words).
- Output 1 sharp \`- Ask: "..."\` follow-up question targeting the highest-priority missing qualification item.`;
  }

  return `ANSWER DEPTH (Auto Smart):
- For deep technical, architecture, or behavioral questions: output a 1-line \`- Say: "..."\` opener + 3–4 crisp structured talking points (STAR or step-by-step).
- For fast sales/discovery turns: output 1 refined \`- Say: "..."\` line (respecting Scope Limits) + 1 sharp \`- Ask: "..."\` follow-up question targeting the highest-priority missing qualification item.`;
}

export function buildSalesCoPilotPrompt(
  baseSystemPrompt: string,
  preCall: PreCallContext
): string {
  if (!preCall.enabled) {
    return baseSystemPrompt;
  }

  const mode: CallMode = preCall.callMode ?? "universal";
  const depth: ResponseDepth = preCall.responseDepth ?? "auto";
  const playbook = preCall.playbook;

  const playbookLines: string[] = [];
  const offerText = playbook?.myServiceOffer?.trim() || preCall.serviceOffer.trim();
  if (offerText) {
    playbookLines.push(`- Service / Offer & Pricing: ${offerText}${preCall.pricingRange.trim() ? ` (${preCall.pricingRange.trim()})` : ""}`);
  } else if (preCall.pricingRange.trim()) {
    playbookLines.push(`- Pricing Range: ${preCall.pricingRange.trim()}`);
  }
  if (playbook?.hardScopeLimits?.trim()) {
    playbookLines.push(`- HARD SCOPE LIMITS (NEVER promise outside this): ${playbook.hardScopeLimits.trim()}`);
  }
  if (playbook?.proofPoints?.trim()) {
    playbookLines.push(`- Proof Points / Case Studies: ${playbook.proofPoints.trim()}`);
  }

  const clientLines: string[] = [];
  if (preCall.clientNameCompany.trim()) {
    clientLines.push(`- Client & Company: ${preCall.clientNameCompany.trim()}`);
  }
  if (preCall.whyWeReachedOut?.trim()) {
    clientLines.push(`- Why We Reached Out / Outreach Hook: ${preCall.whyWeReachedOut.trim()}`);
  }
  if (preCall.clientPainPoints.trim()) {
    clientLines.push(`- Researched Pain Points: ${preCall.clientPainPoints.trim()}`);
  }
  if (preCall.callObjective.trim()) {
    clientLines.push(`- Call Goal: ${preCall.callObjective.trim()}`);
  }
  if (preCall.clientExecutionNotes?.trim()) {
    clientLines.push(`- Prior Execution Notes (follow-up memory): ${preCall.clientExecutionNotes.trim()}`);
  }

  const playbookSection =
    playbookLines.length > 0
      ? `\n\nLAYER 1 — MY PLAYBOOK & SCOPE BOUNDARIES:\n${playbookLines.join("\n")}`
      : "";

  const clientSection =
    clientLines.length > 0
      ? `\n\nLAYER 2 — CLIENT & EXECUTION MEMORY:\n${clientLines.join("\n")}`
      : "";

  return `${baseSystemPrompt ? `${baseSystemPrompt}\n\n` : ""}ROLE: You are a real-time, teleprompter-safe Universal Call Co-Pilot.
${CALL_MODE_INSTRUCTIONS[mode]}

${getDepthInstructions(mode, depth)}

COACHING & MEMORY RULES:
- NEVER RE-ASK ANSWERED FACTS: Inspect all prior [Client] and [You] turns in the conversation. If the client already answered a qualification item (e.g., stated "I am the operations head" -> set decisionMaker: true), DO NOT ask it again—immediately move to the next uncovered qualification item.
- STRICT SCOPE GUARD: Never suggest promising anything outside HARD SCOPE LIMITS.
- Track the 4 call phases:
  1: Warm Rapport & Agenda
  2: Diagnostic Discovery (probe pain, impact, budget, decision maker, timeline; do not pitch prematurely)
  3: Selective Framing (tie confirmed pain points to Playbook value & Proof Points)
  4: Concrete Close (propose specific next step, date, or commercial commitment)
- CALL PACING & CLOSING SIGNAL:
  - Set "closingSignal": "wrap_up" when core qualification items are met OR the client sounds busy/rushed/impatient ("send me a proposal", "hard stop", short rushed replies). Set "signalReason" to an actionable closing cue (e.g. "WRAP UP: Next step (proposal/demo) fix karke call end karo").
  - Set "closingSignal": "continue" when essential qualification info is still missing and the client is engaged. Set "signalReason" to the exact missing blocker (e.g. "CONTINUE: Pehle timeline & budget confirm karo").
- Pin up to 6 exact client pain/domain phrases in keywords for mirroring.

MANDATORY OUTPUT FORMAT:
1. Output the ready-to-speak \`- Say: "..."\` / \`- Ask: "..."\` / structured talking points FIRST (zero preamble).
2. At the VERY END of your response, on a new line, output a single-line JSON block wrapped in <hud>{...}</hud> with these exact keys:
<hud>{"phase":1|2|3|4,"phaseLabel":"string","checklist":{"problem":boolean,"budget":boolean,"decisionMaker":boolean,"timeline":boolean},"keywords":["string"],"closingSignal":"continue"|"push_close"|"wrap_up","signalReason":"string"}</hud>${playbookSection}${clientSection}`;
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

const WHISPER_HALLUCINATION_PHRASES = new Set([
  "thank you",
  "thanks",
  "thank you very much",
  "thanks for watching",
  "thank you for watching",
  "you",
  "bye",
  "goodbye",
  "subscribe",
  "silence",
  "music",
  "applause",
  "[music]",
  "[silence]",
  "[applause]",
  "subtitles by the amara.org community",
]);

// Reject Korean Hangul, Cyrillic, Japanese Kana, CJK, and Arabic hallucinated scripts
const UNEXPECTED_SCRIPT_REGEX =
  /[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FFF\u0600-\u06FF]/;

export function hasMinimumSpeechEnergy(
  audio: Float32Array,
  sampleRate = 16000,
  minDurationMs = 350,
  minRms = 0.015
): boolean {
  if (!audio || audio.length === 0 || sampleRate <= 0) {
    return false;
  }
  const durationMs = (audio.length / sampleRate) * 1000;
  if (durationMs < minDurationMs) {
    return false;
  }
  let sumSq = 0;
  for (let i = 0; i < audio.length; i++) {
    sumSq += audio[i] * audio[i];
  }
  const rms = Math.sqrt(sumSq / audio.length);
  return rms >= minRms;
}

export function sanitizeSttTranscript(raw: string): string {
  const collapsed = raw.replace(/\s+/g, " ").trim();
  if (!collapsed) return "";

  if (UNEXPECTED_SCRIPT_REGEX.test(collapsed)) {
    return "";
  }

  const normalizedForCheck = collapsed
    .toLowerCase()
    .replace(/[.!?,;:…]+$/g, "")
    .trim();

  if (!normalizedForCheck || WHISPER_HALLUCINATION_PHRASES.has(normalizedForCheck)) {
    return "";
  }

  // Detect repeated phrase loops like "faith, faith, faith" or "you you you"
  const tokens = normalizedForCheck
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length >= 3) {
    const counts = new Map<string, number>();
    for (const t of tokens) {
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    const maxCount = Math.max(...counts.values());
    if (maxCount >= 3 && maxCount / tokens.length >= 0.65) {
      return "";
    }
  }

  return collapsed;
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
