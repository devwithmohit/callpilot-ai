import {
  CALL_STAGE_LABELS,
  DEFAULT_CLIENT_INTELLIGENCE,
  DEFAULT_SALES_HUD_STATE,
  type CallMode,
  type CallPhase,
  type CallStage,
  type ClientIntelligence,
  type ClosingSignal,
  type CommunicationCoaching,
  type DealChecklist,
  type IntelligenceStatus,
  type PostCallReport,
  type SalesHudState,
  type StructuredLiveResponse,
} from "./types.ts";

export interface HudParseResult {
  hud: Partial<SalesHudState> | null;
  cleanMarkdown: string;
  isPendingHud: boolean;
}

const VALID_PHASES = new Set<CallPhase>([1, 2, 3, 4, 5, 6, 7]);
const VALID_SIGNALS = new Set<ClosingSignal>([
  "continue",
  "push_close",
  "wrap_up",
]);

const STATUS_RANK: Record<IntelligenceStatus, number> = {
  Unknown: 0,
  Identified: 1,
  Confirmed: 2,
};

function normalizeStatus(val: unknown): IntelligenceStatus | undefined {
  if (typeof val === "boolean") {
    return val ? "Confirmed" : "Unknown";
  }
  if (typeof val !== "string") return undefined;
  const lower = val.trim().toLowerCase();
  if (lower === "confirmed") return "Confirmed";
  if (lower === "identified") return "Identified";
  if (lower === "unknown") return "Unknown";
  return undefined;
}

function maxStatus(
  a: IntelligenceStatus,
  b?: IntelligenceStatus
): IntelligenceStatus {
  if (!b) return a;
  return STATUS_RANK[b] > STATUS_RANK[a] ? b : a;
}

function sanitizeHud(raw: unknown): Partial<SalesHudState> | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const obj = raw as Record<string, unknown>;
  const result: Partial<SalesHudState> = {};

  if (
    typeof obj.phase === "number" &&
    VALID_PHASES.has(obj.phase as CallPhase)
  ) {
    result.phase = obj.phase as CallPhase;
    result.phaseLabel = CALL_STAGE_LABELS[obj.phase as CallStage];
  }

  if (typeof obj.phaseLabel === "string" && obj.phaseLabel.trim()) {
    result.phaseLabel = obj.phaseLabel.trim();
  }

  if (obj.intelligence && typeof obj.intelligence === "object") {
    const intel = obj.intelligence as Record<string, unknown>;
    const parsedIntel: ClientIntelligence = {
      painPoint: normalizeStatus(intel.painPoint) ?? "Unknown",
      budget: normalizeStatus(intel.budget) ?? "Unknown",
      decisionMaker: normalizeStatus(intel.decisionMaker) ?? "Unknown",
      timeline: normalizeStatus(intel.timeline) ?? "Unknown",
      interestLevel: normalizeStatus(intel.interestLevel) ?? "Unknown",
      serviceFit: normalizeStatus(intel.serviceFit) ?? "Unknown",
      opportunityStatus: normalizeStatus(intel.opportunityStatus) ?? "Unknown",
    };
    result.intelligence = parsedIntel;
    result.checklist = {
      problem: parsedIntel.painPoint === "Confirmed",
      budget: parsedIntel.budget === "Confirmed",
      decisionMaker: parsedIntel.decisionMaker === "Confirmed",
      timeline: parsedIntel.timeline === "Confirmed",
    };
  } else if (obj.checklist && typeof obj.checklist === "object") {
    const c = obj.checklist as Record<string, unknown>;
    const checklist: DealChecklist = {
      problem: Boolean(c.problem),
      budget: Boolean(c.budget),
      decisionMaker: Boolean(c.decisionMaker),
      timeline: Boolean(c.timeline),
    };
    result.checklist = checklist;
    result.intelligence = {
      ...DEFAULT_CLIENT_INTELLIGENCE,
      painPoint: checklist.problem ? "Confirmed" : "Unknown",
      budget: checklist.budget ? "Confirmed" : "Unknown",
      decisionMaker: checklist.decisionMaker ? "Confirmed" : "Unknown",
      timeline: checklist.timeline ? "Confirmed" : "Unknown",
    };
  }

  if (Array.isArray(obj.keywords)) {
    result.keywords = obj.keywords
      .filter((k): k is string => typeof k === "string" && k.trim().length > 0)
      .map((k) => k.trim())
      .slice(0, 6);
  }

  const rawSignal = obj.closingSignal ?? obj.signal;
  if (typeof rawSignal === "string") {
    const normalized = rawSignal.trim().toLowerCase() as ClosingSignal;
    if (VALID_SIGNALS.has(normalized)) {
      result.closingSignal = normalized;
    }
  }

  if (typeof obj.signalReason === "string") {
    result.signalReason = obj.signalReason.trim();
  }

  return result;
}

function findPartialHudStart(text: string): number {
  const openIdx = text.indexOf("<hud");
  if (openIdx !== -1) {
    return openIdx;
  }

  // Check if the tail of the stream is a partial "<hud>" prefix: "<", "<h", "<hu"
  const lastLt = text.lastIndexOf("<");
  if (lastLt !== -1) {
    const tail = text.slice(lastLt);
    if (tail.length < 5 && "<hud>".startsWith(tail)) {
      return lastLt;
    }
  }

  return -1;
}

export function extractHudFromStream(rawText: string): HudParseResult {
  if (!rawText) {
    return { hud: null, cleanMarkdown: "", isPendingHud: false };
  }

  const openIdx = rawText.indexOf("<hud>");
  const closeIdx = rawText.indexOf("</hud>");

  if (openIdx !== -1 && closeIdx > openIdx) {
    const jsonStr = rawText.slice(openIdx + 5, closeIdx).trim();
    const beforeHud = rawText.slice(0, openIdx).trimEnd();
    const afterHud = rawText.slice(closeIdx + 6).trimStart();
    const cleanMarkdown = [beforeHud, afterHud].filter(Boolean).join("\n").trim();

    try {
      const parsed = JSON.parse(jsonStr);
      return {
        hud: sanitizeHud(parsed),
        cleanMarkdown,
        isPendingHud: false,
      };
    } catch {
      return {
        hud: null,
        cleanMarkdown,
        isPendingHud: false,
      };
    }
  }

  // Check for trailing partial <hud... block before </hud> arrives
  if (closeIdx === -1) {
    const partialIdx = findPartialHudStart(rawText);
    if (partialIdx !== -1) {
      return {
        hud: null,
        cleanMarkdown: rawText.slice(0, partialIdx).trimEnd(),
        isPendingHud: true,
      };
    }
  }

  return {
    hud: null,
    cleanMarkdown: rawText,
    isPendingHud: false,
  };
}

export function mergeHudState(
  prev: SalesHudState,
  incoming: Partial<SalesHudState> | null
): SalesHudState {
  if (!incoming) {
    return prev;
  }

  const mergedIntelligence: ClientIntelligence = incoming.intelligence
    ? {
        painPoint: maxStatus(
          prev.intelligence.painPoint,
          incoming.intelligence.painPoint
        ),
        budget: maxStatus(prev.intelligence.budget, incoming.intelligence.budget),
        decisionMaker: maxStatus(
          prev.intelligence.decisionMaker,
          incoming.intelligence.decisionMaker
        ),
        timeline: maxStatus(
          prev.intelligence.timeline,
          incoming.intelligence.timeline
        ),
        interestLevel: maxStatus(
          prev.intelligence.interestLevel,
          incoming.intelligence.interestLevel
        ),
        serviceFit: maxStatus(
          prev.intelligence.serviceFit,
          incoming.intelligence.serviceFit
        ),
        opportunityStatus: maxStatus(
          prev.intelligence.opportunityStatus ?? "Unknown",
          incoming.intelligence.opportunityStatus
        ),
      }
    : prev.intelligence;

  const mergedChecklist: DealChecklist = {
    problem:
      prev.checklist.problem ||
      Boolean(incoming.checklist?.problem) ||
      mergedIntelligence.painPoint === "Confirmed",
    budget:
      prev.checklist.budget ||
      Boolean(incoming.checklist?.budget) ||
      mergedIntelligence.budget === "Confirmed",
    decisionMaker:
      prev.checklist.decisionMaker ||
      Boolean(incoming.checklist?.decisionMaker) ||
      mergedIntelligence.decisionMaker === "Confirmed",
    timeline:
      prev.checklist.timeline ||
      Boolean(incoming.checklist?.timeline) ||
      mergedIntelligence.timeline === "Confirmed",
  };

  let mergedKeywords = prev.keywords;
  if (incoming.keywords && incoming.keywords.length > 0) {
    const seen = new Set(prev.keywords.map((k) => k.toLowerCase()));
    const combined = [...prev.keywords];
    for (const kw of incoming.keywords) {
      const normalized = kw.trim();
      if (normalized && !seen.has(normalized.toLowerCase())) {
        seen.add(normalized.toLowerCase());
        combined.push(normalized);
      }
    }
    mergedKeywords = combined.slice(-6);
  }

  return {
    phase: incoming.phase ?? prev.phase,
    phaseLabel: incoming.phaseLabel ?? prev.phaseLabel,
    intelligence: mergedIntelligence,
    checklist: mergedChecklist,
    keywords: mergedKeywords,
    closingSignal: incoming.closingSignal ?? prev.closingSignal,
    signalReason: incoming.signalReason ?? prev.signalReason,
  };
}

export function createInitialHudState(): SalesHudState {
  return {
    ...DEFAULT_SALES_HUD_STATE,
    intelligence: { ...DEFAULT_CLIENT_INTELLIGENCE },
    checklist: { ...DEFAULT_SALES_HUD_STATE.checklist },
    keywords: [],
  };
}

export function parseStructuredLiveResponse(
  cleanMarkdown: string
): StructuredLiveResponse {
  const text = (cleanMarkdown || "").trim();
  if (!text) {
    return {
      sayThis: "",
      askNext: "",
      whyThisResponse: "",
      alternativeResponse: "",
      rawFallback: "",
    };
  }

  const extractBlock = (labelRegex: RegExp, nextRegex: RegExp): string => {
    const match = labelRegex.exec(text);
    if (!match) return "";
    const start = match.index + match[0].length;
    const rest = text.slice(start);
    const nextMatch = nextRegex.exec(rest);
    const body = nextMatch ? rest.slice(0, nextMatch.index) : rest;
    return body.trim();
  };

  const nextHeading =
    /\n\s*\*{0,2}(?:SAY THIS|ASK NEXT|WHY THIS RESPONSE\??|WHY THIS WORKS\??|ALTERNATIVE RESPONSE|TECHNICAL EXPLANATION|BUSINESS CONTEXT)\*{0,2}:?/i;

  const sayThis = extractBlock(/\*{0,2}SAY THIS:?\*{0,2}\s*/i, nextHeading);
  const askNext = extractBlock(/\*{0,2}ASK NEXT:?\*{0,2}\s*/i, nextHeading);
  const whyThisResponse = extractBlock(
    /\*{0,2}(?:WHY THIS RESPONSE\??|WHY THIS WORKS\??):?\*{0,2}\s*/i,
    nextHeading
  );
  const alternativeResponse = extractBlock(
    /\*{0,2}ALTERNATIVE RESPONSE:?\*{0,2}\s*/i,
    nextHeading
  );
  const technicalExplanation = extractBlock(
    /\*{0,2}TECHNICAL EXPLANATION:?\*{0,2}\s*/i,
    nextHeading
  );
  const businessContext = extractBlock(
    /\*{0,2}BUSINESS CONTEXT:?\*{0,2}\s*/i,
    nextHeading
  );

  if (!sayThis && !askNext && !whyThisResponse && !alternativeResponse) {
    return {
      sayThis: "",
      askNext: "",
      whyThisResponse: "",
      alternativeResponse: "",
      technicalExplanation: "",
      businessContext: "",
      rawFallback: text,
    };
  }

  return {
    sayThis,
    askNext,
    whyThisResponse,
    alternativeResponse,
    technicalExplanation,
    businessContext,
    rawFallback: text,
  };
}

export function parsePostCallReport(
  rawMarkdown: string,
  meta: {
    id: string;
    conversationId: string;
    clientId: string;
    callMode: CallMode;
    createdAt?: number;
  }
): PostCallReport {
  const extractSection = (heading: string): string => {
    const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`##\\s+${escaped}\\s*\\n([\\s\\S]*?)(?=\\n##\\s+|$)`, "i");
    const match = rawMarkdown.match(regex);
    return match ? match[1].trim() : "";
  };

  const coachingSection = extractSection("Communication Coaching");
  const extractCoachingList = (label: string): string[] => {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(
      `[-*]\\s*\\*{0,2}${escaped}:?\\*{0,2}\\s*([^\\n]+)`,
      "gi"
    );
    const items: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = regex.exec(coachingSection)) !== null) {
      if (m[1]?.trim()) items.push(m[1].trim());
    }
    return items;
  };

  const coaching: CommunicationCoaching = {
    answerRelevance: extractCoachingList("Answer relevance"),
    clarityOfCommunication: extractCoachingList("Clarity of communication"),
    activeListening: extractCoachingList("Active listening"),
    professionalEnglish: extractCoachingList("Professional English"),
    explanationOfServiceValue: extractCoachingList(
      "Explanation of service value"
    ),
    handlingOfObjections: extractCoachingList("Handling of objections"),
    missedOpportunities: extractCoachingList("Missed opportunities"),
  };

  return {
    id: meta.id,
    conversationId: meta.conversationId,
    clientId: meta.clientId,
    callMode: meta.callMode,
    executiveSummary: extractSection("Executive Summary"),
    requirements: extractSection("Client's Actual Requirements"),
    painPoints: extractSection("Main Pain Points"),
    budgetTimeline: extractSection("Budget and Timeline Information"),
    objections: extractSection("Objections Raised"),
    unansweredQuestions: extractSection("Questions Left Unanswered"),
    decisionsMade: extractSection("Decisions Made"),
    commitments: extractSection("Commitments From Both Sides"),
    nextSteps: extractSection("Recommended Next Steps"),
    followUpEmail: extractSection("Follow-Up Email Draft"),
    nextMeetingPrep: extractSection("Next Meeting Preparation Notes"),
    coaching,
    rawMarkdown,
    createdAt: meta.createdAt ?? Date.now(),
  };
}

/**
 * Extracts only user-owned commitments ("My Commitments") from the combined
 * Commitments section so Client Commitments are never mixed into myPreviousCommitments.
 */
export function extractUserCommitments(commitmentsText: string): string {
  const text = (commitmentsText || "").trim();
  if (!text) return "";

  const myMatch = text.match(
    /[-*]?\s*\*{0,2}My Commitments:?\*{0,2}\s*([\s\S]*?)(?=\n\s*[-*]?\s*\*{0,2}Client Commitments:?|$)/i
  );
  if (myMatch && myMatch[1]) {
    const cleaned = myMatch[1].trim();
    if (/^(none|not discussed|n\/a)\.?$/i.test(cleaned)) return "";
    return cleaned;
  }

  return "";
}
