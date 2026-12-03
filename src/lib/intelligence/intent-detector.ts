import type { ConfidenceLevel, SignalDetection, SignalKind } from "../sales-hud/types.ts";

export type DetectedIntent =
  | "greeting"
  | "question"
  | "requirement"
  | "pain_point"
  | "objection"
  | "pricing_objection"
  | "technical_question"
  | "interest"
  | "confusion"
  | "hesitation"
  | "budget"
  | "timeline"
  | "authority"
  | "opportunity"
  | "closing_readiness";

export interface IntentDetectionResult {
  intents: DetectedIntent[];
  primaryIntent: DetectedIntent;
  isDirectBusinessStyle: boolean;
  needsTechnicalVerification: boolean;
  signals: SignalDetection[];
}

const GREETING_RE =
  /^(?:hi|hello|hey|there|good (?:morning|afternoon|evening)|how are you|nice to meet you|thanks for joining)(?:[\s,!.]*(?:hi|hello|hey|there|good (?:morning|afternoon|evening)|how are you|nice to meet you|thanks for joining))*[.!?\s]*$/i;

const PRICING_OBJECTION_RE =
  /\b(expensive|too much|costly|over budget|cheaper|discount|lower the price|out of our budget|pricing is high|afford)\b/i;

const OBJECTION_RE =
  /\b(concerned|worried|not sure|risk|already have|in-house|competitor|too long|don't think|won't work|complicated)\b/i;

const TECHNICAL_RE =
  /\b(api|sdk|oauth|sso|webhook|latency|database|postgres|sqlite|aws|azure|docker|kubernetes|architecture|security|encryption|gdpr|soc2|hipaa|rate limit|integration|latency|llm|model)\b/i;

const PAIN_POINT_RE =
  /\b(manual|slow|bottleneck|broken|frustrating|wasting|hours|error-prone|struggling|problem|issue|pain|headache|delay|churn)\b/i;

const REQUIREMENT_RE =
  /\b(need|must have|require|looking for|want to|has to|should support|integrate with|export to)\b/i;

const BUDGET_RE =
  /\b(budget|spend|price|cost|quote|retainer|hourly|fixed price|\$\d+|k\b|usd|inr|eur)\b/i;

const TIMELINE_RE =
  /\b(timeline|deadline|when can|how fast|weeks|months|quarter|q[1-4]|launch|go live|by next|asap|urgent)\b/i;

const AUTHORITY_RE =
  /\b(ceo|cto|vp|founder|board|partner|boss|manager|team|approve|sign off|decision maker|committee)\b/i;

const INTEREST_RE =
  /\b(sounds good|interested|love that|makes sense|let's do|next step|demo|proposal|pilot|trial|send me)\b/i;

const CONFUSION_RE =
  /\b(confused|what do you mean|not clear|how does that work|explain|lost me|clarify)\b/i;

const HESITATION_RE =
  /\b(maybe|let's see|think about it|not ready|later|hold off|check internally|circle back)\b/i;

function extractEvidenceQuote(text: string, pattern: RegExp): string {
  const cleaned = text.replace(/^\[(Client|You)\]:\s*/i, "").trim();
  const sentences = cleaned.split(/(?<=[.!?])\s+/);
  const match = sentences.find((s) => pattern.test(s));
  const raw = match || cleaned;
  return raw.length > 140 ? `${raw.slice(0, 137)}...` : raw;
}

export function detectEvidenceSignals(utterance: string): SignalDetection[] {
  const cleaned = utterance.replace(/^\[(Client|You)\]:\s*/i, "").trim();
  if (!cleaned) return [];

  const rules: Array<{
    signal: SignalKind;
    re: RegExp;
    confidence: ConfidenceLevel;
    recommendedAction: string;
  }> = [
    {
      signal: "Price sensitivity",
      re: PRICING_OBJECTION_RE,
      confidence: "high",
      recommendedAction:
        "Acknowledge budget constraints, anchor on measurable business value or scoped pilot—do not discount unprompted.",
    },
    {
      signal: "Decision readiness",
      re: /\b(next step|send proposal|start next week|book a demo|pilot|contract|agreement)\b/i,
      confidence: "high",
      recommendedAction:
        "Propose one concrete, low-friction next step with date/owner.",
    },
    {
      signal: "Urgency",
      re: /\b(asap|urgent|this week|immediately|deadline|critical|losing)\b/i,
      confidence: "medium",
      recommendedAction:
        "Confirm exact target date and clarify minimum viable first milestone.",
    },
    {
      signal: "Confusion",
      re: CONFUSION_RE,
      confidence: "high",
      recommendedAction:
        "Simplify explanation into plain English with a concrete example, then confirm understanding.",
    },
    {
      signal: "Hesitation",
      re: HESITATION_RE,
      confidence: "medium",
      recommendedAction:
        "Surface the unspoken concern gently with an open clarifying question.",
    },
    {
      signal: "Concern",
      re: OBJECTION_RE,
      confidence: "medium",
      recommendedAction:
        "Follow 6-step objection flow: acknowledge, clarify root cause, give grounded evidence.",
    },
    {
      signal: "Interest",
      re: INTEREST_RE,
      confidence: "medium",
      recommendedAction:
        "Deepen discovery on their exact use case before pitching full scope.",
    },
  ];

  const signals: SignalDetection[] = [];
  for (const rule of rules) {
    if (rule.re.test(cleaned)) {
      signals.push({
        signal: rule.signal,
        evidenceQuote: extractEvidenceQuote(cleaned, rule.re),
        isInference: true,
        confidence: rule.confidence,
        recommendedAction: rule.recommendedAction,
      });
    }
  }
  return signals.slice(0, 3);
}

export function detectContextAndIntent(
  utterance: string,
  recentTurnCount = 0
): IntentDetectionResult {
  const cleaned = utterance.replace(/^\[(Client|You)\]:\s*/i, "").trim();
  const intents: DetectedIntent[] = [];

  if (GREETING_RE.test(cleaned) && recentTurnCount <= 2) {
    intents.push("greeting");
  }
  if (PRICING_OBJECTION_RE.test(cleaned)) intents.push("pricing_objection");
  if (OBJECTION_RE.test(cleaned)) intents.push("objection");
  if (TECHNICAL_RE.test(cleaned)) intents.push("technical_question");
  if (PAIN_POINT_RE.test(cleaned)) intents.push("pain_point");
  if (REQUIREMENT_RE.test(cleaned)) intents.push("requirement");
  if (BUDGET_RE.test(cleaned)) intents.push("budget");
  if (TIMELINE_RE.test(cleaned)) intents.push("timeline");
  if (AUTHORITY_RE.test(cleaned)) intents.push("authority");
  if (CONFUSION_RE.test(cleaned)) intents.push("confusion");
  if (HESITATION_RE.test(cleaned)) intents.push("hesitation");
  if (INTEREST_RE.test(cleaned)) intents.push("interest");
  if (/\?/.test(cleaned)) intents.push("question");
  if (
    PAIN_POINT_RE.test(cleaned) &&
    REQUIREMENT_RE.test(cleaned)
  ) {
    intents.push("opportunity");
  }
  if (
    /\b(next step|demo|proposal|pilot|send me|schedule)\b/i.test(cleaned)
  ) {
    intents.push("closing_readiness");
  }

  if (intents.length === 0) {
    intents.push("question");
  }

  const primaryIntent = intents[0];
  const isDirectBusinessStyle =
    !GREETING_RE.test(cleaned) &&
    (PAIN_POINT_RE.test(cleaned) ||
      REQUIREMENT_RE.test(cleaned) ||
      TECHNICAL_RE.test(cleaned) ||
      BUDGET_RE.test(cleaned));

  return {
    intents,
    primaryIntent,
    isDirectBusinessStyle,
    needsTechnicalVerification: TECHNICAL_RE.test(cleaned),
    signals: detectEvidenceSignals(cleaned),
  };
}
