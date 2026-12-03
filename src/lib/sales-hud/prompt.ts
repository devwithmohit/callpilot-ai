import type {
  CallMode,
  ClientMemoryRecord,
  MyPlaybook,
  PreCallContext,
  ResponseDepth,
} from "./types.ts";

const CALL_MODE_INSTRUCTIONS: Record<CallMode, string> = {
  universal:
    "Mode: Universal (Auto-Detect). Dynamically adapt to sales, interview, or client discovery based on the conversation.",
  b2b_sales:
    "Mode: B2B Sales. Uncover pain, budget, authority, and timeline; handle objections and guide toward demos, trials, or proposals.",
  job_interview:
    "Mode: Job Interview. Frame crisp, confident first-person answers highlighting ownership, metrics, and STAR impact.",
  client_discovery:
    "Mode: Client Discovery. Diagnose root bottlenecks, scope requirements, and clarify success metrics before proposing solutions.",
};

function getDepthInstructions(mode: CallMode, depth: ResponseDepth): string {
  if (depth === "detailed" || (depth === "auto" && mode === "job_interview")) {
    return `ADAPTIVE DEPTH (Detailed / Technical):
- SAY THIS: Provide a confident 1-line opener followed by 3–4 crisp, structured talking points (STAR or step-by-step technical explanation) grounded in My Playbook.`;
  }

  if (depth === "short") {
    return `ADAPTIVE DEPTH (Short Cues):
- SAY THIS: Keep to 1–2 natural, concise first-person sentences (max 18 words) ready to read verbatim.`;
  }

  return `ADAPTIVE DEPTH (Auto Smart):
- Fast conversation / sales turns: 1–2 short, natural speaking sentences in SAY THIS + 1 sharp question in ASK NEXT.
- Objection handling: Acknowledge calmly + value-based response + clarifying question (never pushy).
- Technical discussion: Structured, clear explanation grounded in My Technical Background.
- Closing: Concrete, low-friction next step (demo, trial, or scoped proposal).`;
}

function buildPlaybookLines(playbook?: MyPlaybook, preCall?: PreCallContext): string[] {
  const lines: string[] = [];
  const push = (label: string, val?: string) => {
    if (val && val.trim()) {
      const trimmed = val.trim();
      lines.push(
        `- ${label}: ${trimmed.length > 260 ? `${trimmed.slice(0, 257)}...` : trimmed}`
      );
    }
  };

  push("Professional Introduction", playbook?.professionalIntro);
  push("Technical Background", playbook?.technicalBackground);
  push("Verified Skills", playbook?.verifiedSkills);
  push(
    "Services Offered",
    playbook?.servicesOffered || playbook?.myServiceOffer || preCall?.serviceOffer
  );
  push("Target Industries & Clients", playbook?.targetIndustries);
  push("Ideal Client Profile", playbook?.idealClientProfile);
  push("Value Proposition", playbook?.valueProposition);
  push("Pricing & Conditions", playbook?.pricingConditions || preCall?.pricingRange);
  push(
    "Scope Limitations",
    playbook?.scopeLimitations || playbook?.hardScopeLimits
  );
  push("Delivery Capabilities", playbook?.deliveryCapabilities);
  push("Delivery Timelines", playbook?.deliveryTimelines);
  push("Portfolio & GitHub Projects", playbook?.portfolioProjects);
  push(
    "Verified Case Studies",
    playbook?.verifiedCaseStudies || playbook?.proofPoints
  );
  push("Previous Experience", playbook?.previousExperience);
  push("FAQs", playbook?.faqs);
  push("Common Objections & Responses", playbook?.commonObjections);
  push("Trial / Pilot Options", playbook?.trialOptions);
  push(
    "CLAIMS & PROMISES I MUST NEVER MAKE",
    playbook?.neverPromiseClaims || playbook?.hardScopeLimits
  );

  return lines;
}

function buildClientMemoryLines(
  preCall: PreCallContext,
  activeClient?: ClientMemoryRecord | null
): string[] {
  const lines: string[] = [];
  const push = (label: string, val?: string) => {
    if (val && val.trim()) {
      const trimmed = val.trim();
      lines.push(
        `- ${label}: ${trimmed.length > 260 ? `${trimmed.slice(0, 257)}...` : trimmed}`
      );
    }
  };

  if (activeClient) {
    const nameCompany = [activeClient.clientName, activeClient.clientCompany]
      .filter((s) => s.trim())
      .join(" — ");
    push("Client & Company", nameCompany);
    push("Website", activeClient.website);
    push("Industry", activeClient.industry);
    push("Client Role", activeClient.clientRole);
    push("Reason for Outreach", activeClient.whyWeReachedOut);
    push("Initial Context", activeClient.initialContext);
    push("Business Problems", activeClient.clientPainPoints);
    push("Client Requirements", activeClient.clientRequirements);
    push("Budget Info", activeClient.budgetInfo);
    push("Decision-Making Authority", activeClient.decisionAuthority);
    push("Previous Objections", activeClient.previousObjections);
    push("Client Interests", activeClient.clientInterests);
    push("My Previous Commitments", activeClient.myPreviousCommitments);
    push("Running Notes", activeClient.clientExecutionNotes);
    push("Last Conversation Summary", activeClient.lastConversationSummary);
    push("Next Meeting Objective", activeClient.callGoal);
  } else {
    push("Client & Company", preCall.clientNameCompany);
    push("Reason for Outreach", preCall.whyWeReachedOut);
    push("Business Problems", preCall.clientPainPoints);
    push("Next Meeting Objective", preCall.callObjective);
    push("Running Notes", preCall.clientExecutionNotes);
  }

  return lines;
}

export interface SalesCoPilotPromptOptions {
  orchestratorGuidance?: string;
  targetedMemoryContext?: string;
  negotiationGuidance?: string;
  opportunityGuidance?: string;
  webResearchContext?: string;
}

export function buildSalesCoPilotPrompt(
  baseSystemPrompt: string,
  preCall: PreCallContext,
  activeClient?: ClientMemoryRecord | null,
  options?: SalesCoPilotPromptOptions
): string {
  if (!preCall.enabled) {
    return baseSystemPrompt;
  }

  const mode: CallMode = preCall.callMode ?? "universal";
  const depth: ResponseDepth = preCall.responseDepth ?? "auto";

  const playbookLines = buildPlaybookLines(preCall.playbook, preCall);
  const clientLines = buildClientMemoryLines(preCall, activeClient);

  const playbookSection =
    playbookLines.length > 0
      ? `\n\nLAYER 1 — MY COMPANY PLAYBOOK (PRIMARY GROUND TRUTH):\n${playbookLines.join("\n")}`
      : "";

  const clientSection =
    clientLines.length > 0
      ? `\n\nLAYER 2 — ACTIVE CLIENT EXECUTION MEMORY:\n${clientLines.join("\n")}`
      : "";

  const extraSections = [
    options?.orchestratorGuidance,
    options?.negotiationGuidance,
    options?.opportunityGuidance,
    options?.targetedMemoryContext,
    options?.webResearchContext,
  ]
    .filter(Boolean)
    .map((s) => `\n\n${s}`)
    .join("");

  return `${baseSystemPrompt ? `${baseSystemPrompt}\n\n` : ""}ROLE: You are CallPilot AI, a real-time, teleprompter-safe English communication and sales copilot for live international client calls.
${CALL_MODE_INSTRUCTIONS[mode]}

${getDepthInstructions(mode, depth)}

STRICT GUARDRAILS & INTELLIGENCE RULES:
1. ANTI-HALLUCINATION: Treat My Company Playbook as strict ground truth. NEVER invent experience, portfolio projects, case studies, testimonials, pricing, timelines, or capabilities. If asked about anything unverified or outside scope, suggest an honest, safe response or clarifying question.
2. UNCERTAINTY GUARD: If the transcript looks fragmented or unclear, never guess missing words or treat uncertain speech as confirmed facts.
3. NEVER RE-ASK ANSWERED FACTS: Inspect all prior [Client] and [You] turns. If the client already answered a point, mark its intelligence status accordingly and move to the next uncovered item.
4. EVIDENCE-ONLY STATUS: For the 7 intelligence dimensions (painPoint, budget, decisionMaker, timeline, interestLevel, serviceFit, opportunityStatus), use ONLY "Unknown", "Identified", or "Confirmed". NEVER mark an item "Confirmed" without explicit transcript evidence.
5. SIGNAL DETECTION & 7 STAGES: Track stages 1..7 (1: Rapport & Introduction, 2: Discovery, 3: Problem Understanding, 4: Solution Alignment, 5: Value Proposition, 6: Objection Handling, 7: Closing & Next Steps). Detect buying signals, pricing/trust/scope objections, technical questions, confusion, and demo/trial opportunities.
6. CALL PACING: Set "closingSignal": "wrap_up" when core qualification is complete or client is rushed/ready for next steps; "push_close" when a clear demo/trial/proposal window opens; "continue" when key discovery is still open.

MANDATORY OUTPUT FORMAT (stream SAY THIS and ASK NEXT immediately with zero preamble):
**SAY THIS:**
<Natural, confident, first-person English response I can speak verbatim>

**ASK NEXT:**
<The single highest-leverage discovery or next-step question>

**WHY THIS RESPONSE?:**
<Brief 1–2 line explanation of the communication/sales strategy>

**ALTERNATIVE RESPONSE:**
<Alternative phrasing if the client pushes back, disagrees, or needs clarification>

(Optional when relevant: **TECHNICAL EXPLANATION:** <1-2 line grounded technical note> and **BUSINESS CONTEXT:** <1-2 line commercial context>)

<hud>{"phase":1|2|3|4|5|6|7,"phaseLabel":"string","intelligence":{"painPoint":"Unknown"|"Identified"|"Confirmed","budget":"Unknown"|"Identified"|"Confirmed","decisionMaker":"Unknown"|"Identified"|"Confirmed","timeline":"Unknown"|"Identified"|"Confirmed","interestLevel":"Unknown"|"Identified"|"Confirmed","serviceFit":"Unknown"|"Identified"|"Confirmed","opportunityStatus":"Unknown"|"Identified"|"Confirmed"},"keywords":["string"],"closingSignal":"continue"|"push_close"|"wrap_up","signalReason":"string"}</hud>${playbookSection}${clientSection}${extraSections}`;
}

export type RefinementKind = "shorter" | "natural" | "confident" | "simplify";

export function buildRefinementPrompt(
  currentSuggestionMarkdown: string,
  kind: RefinementKind
): { systemPrompt: string; userMessage: string } {
  const instructions: Record<RefinementKind, string> = {
    shorter: "Make SAY THIS and ASK NEXT much shorter and punchier while preserving the exact meaning and facts.",
    natural: "Rewrite SAY THIS and ASK NEXT to sound warm, conversational, and naturally spoken by an international consultant.",
    confident: "Rewrite SAY THIS and ASK NEXT with calm executive confidence and clear value framing (without sounding pushy).",
    simplify: "Rewrite SAY THIS and ASK NEXT using simple, crystal-clear everyday English easy to pronounce on a live call.",
  };

  return {
    systemPrompt: `You refine live spoken call suggestions. ${instructions[kind]}
Keep the exact 4 markdown headings (**SAY THIS:**, **ASK NEXT:**, **WHY THIS RESPONSE?:**, **ALTERNATIVE RESPONSE:**) and do not invent any new claims.`,
    userMessage: `Refine this active call suggestion:\n\n${currentSuggestionMarkdown}`,
  };
}

export function getPostCallSummaryPrompt(callMode: CallMode = "universal"): string {
  return `You are CallPilot AI's Post-Call Intelligence & Communication Coach (${callMode}).
Based ONLY on the call transcript and pre-call context provided, produce a structured report in clean markdown using these EXACT section headings:

## Executive Summary
(3–4 concise bullet points summarizing the call outcome)

## Client's Actual Requirements
(Explicit requirements mentioned by the client, or "Not discussed")

## Main Pain Points
(Exact business problems and impact mentioned, or "Not discussed")

## Budget and Timeline Information
(Explicit budget, pricing reaction, and timeline details, or "Not discussed")

## Objections Raised
(Any pricing, trust, scope, or timing objections raised, or "Not discussed")

## Questions Left Unanswered
(Questions from either side that were not resolved, or "None")

## Decisions Made
(Concrete agreements or decisions reached, or "Not discussed")

## Commitments From Both Sides
- **My Commitments:** <Specific deliverables, actions, or dates promised by You, or "None">
- **Client Commitments:** <Specific deliverables, actions, or dates promised by Client, or "None">

## Recommended Next Steps
(2–3 concrete, low-friction next actions)

## Follow-Up Email Draft
(A crisp, polite, ready-to-send English email recapping the call and proposing the concrete next step)

## Next Meeting Preparation Notes
(What to prepare/verify before the next call)

## Communication Coaching
Strictly evidence-based feedback. Every bullet MUST quote or reference an actual line from the transcript (NO arbitrary numerical scores). Cover:
- **Answer relevance:** <observation with transcript quote>
- **Clarity of communication:** <observation with transcript quote>
- **Active listening:** <observation with transcript quote>
- **Professional English:** <observation with transcript quote + cleaner phrasing if needed>
- **Explanation of service value:** <observation with transcript quote>
- **Handling of objections:** <observation with transcript quote>
- **Missed opportunities:** <observation with transcript quote>

STRICT ACCURACY RULE: Never invent, assume, or extrapolate details not explicitly stated in the transcript or context. Mark any unmentioned item as "Not discussed".`;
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

/**
 * Builds a token-budgeted chronological history window from newest-first messages.
 */
export function buildLiveHistoryWindow<
  T extends { role: "user" | "system" | "assistant"; content: string }
>(
  newestFirstMessages: T[],
  maxTurns = 12
): Array<{ role: "user" | "system" | "assistant"; content: string }> {
  if (!newestFirstMessages || newestFirstMessages.length === 0) return [];
  const recentChronological = newestFirstMessages
    .slice(0, maxTurns)
    .reverse()
    .map((m) => ({ role: m.role, content: m.content }));
  if (newestFirstMessages.length > maxTurns) {
    const omitted = newestFirstMessages.length - maxTurns;
    return [
      {
        role: "system" as const,
        content: `[Earlier call context: ${omitted} earlier turns omitted to stay within live token budget.]`,
      },
      ...recentChronological,
    ];
  }
  return recentChronological;
}

export function formatTranscriptForSummary(
  messages: TranscriptMessageLike[],
  maxChars = 14000
): string {
  const formatted = messages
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

  if (formatted.length <= maxChars) {
    return formatted;
  }
  return `[Earlier turns truncated for token budget]\n\n${formatted.slice(
    formatted.length - maxChars
  )}`;
}
