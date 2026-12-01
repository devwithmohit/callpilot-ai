import {
  DEFAULT_SALES_HUD_STATE,
  type CallPhase,
  type ClosingSignal,
  type DealChecklist,
  type SalesHudState,
} from "./types.ts";

export interface HudParseResult {
  hud: Partial<SalesHudState> | null;
  cleanMarkdown: string;
  isPendingHud: boolean;
}

const VALID_PHASES = new Set<CallPhase>([1, 2, 3, 4]);
const VALID_SIGNALS = new Set<ClosingSignal>([
  "continue",
  "push_close",
  "wrap_up",
]);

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
  }

  if (typeof obj.phaseLabel === "string" && obj.phaseLabel.trim()) {
    result.phaseLabel = obj.phaseLabel.trim();
  }

  if (obj.checklist && typeof obj.checklist === "object") {
    const c = obj.checklist as Record<string, unknown>;
    const checklist: DealChecklist = {
      problem: Boolean(c.problem),
      budget: Boolean(c.budget),
      decisionMaker: Boolean(c.decisionMaker),
      timeline: Boolean(c.timeline),
    };
    result.checklist = checklist;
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

  const mergedChecklist: DealChecklist = incoming.checklist
    ? {
        problem: prev.checklist.problem || incoming.checklist.problem,
        budget: prev.checklist.budget || incoming.checklist.budget,
        decisionMaker:
          prev.checklist.decisionMaker || incoming.checklist.decisionMaker,
        timeline: prev.checklist.timeline || incoming.checklist.timeline,
      }
    : prev.checklist;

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
    checklist: mergedChecklist,
    keywords: mergedKeywords,
    closingSignal: incoming.closingSignal ?? prev.closingSignal,
    signalReason: incoming.signalReason ?? prev.signalReason,
  };
}

export function createInitialHudState(): SalesHudState {
  return {
    ...DEFAULT_SALES_HUD_STATE,
    checklist: { ...DEFAULT_SALES_HUD_STATE.checklist },
    keywords: [],
  };
}
