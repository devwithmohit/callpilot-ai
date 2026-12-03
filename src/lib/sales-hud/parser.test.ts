import test from "node:test";
import assert from "node:assert/strict";
import {
  extractHudFromStream,
  mergeHudState,
  createInitialHudState,
  parseStructuredLiveResponse,
  parsePostCallReport,
  extractUserCommitments,
} from "./parser.ts";
import {
  buildSalesCoPilotPrompt,
  buildRefinementPrompt,
  buildLiveHistoryWindow,
  formatSpeakerTurn,
  formatTranscriptForSummary,
  getPostCallSummaryPrompt,
  hasMinimumSpeechEnergy,
  isAcousticEcho,
  isSpeakerEcho,
  sanitizeSttTranscript,
} from "./prompt.ts";
import { DEFAULT_MY_PLAYBOOK, DEFAULT_PRE_CALL_CONTEXT } from "./types.ts";

test("extractHudFromStream streams cues first and buffers trailing partial <hud> chunks", () => {
  const firstCue = "- Ask: How many hours weekly?";
  assert.deepEqual(extractHudFromStream(firstCue), {
    hud: null,
    cleanMarkdown: "- Ask: How many hours weekly?",
    isPendingHud: false,
  });

  const partial1 = "- Ask: How many hours weekly?\n<hu";
  assert.deepEqual(extractHudFromStream(partial1), {
    hud: null,
    cleanMarkdown: "- Ask: How many hours weekly?",
    isPendingHud: true,
  });

  const partial2 =
    '- Ask: How many hours weekly?\n<hud>{"phase":2,"phaseLabel":"Discovery"';
  assert.deepEqual(extractHudFromStream(partial2), {
    hud: null,
    cleanMarkdown: "- Ask: How many hours weekly?",
    isPendingHud: true,
  });
});

test("extractHudFromStream parses trailing <hud> block and strips it from markdown", () => {
  const complete =
    '- Ask: How many hours weekly?\n- Probe: Who owns the budget?\n<hud>{"phase":2,"phaseLabel":"Diagnostic Discovery","checklist":{"problem":true,"budget":false,"decisionMaker":false,"timeline":false},"keywords":["manual reporting","Q3 bottleneck"],"closingSignal":"continue","signalReason":"Strong pain signal"}</hud>';

  const result = extractHudFromStream(complete);
  assert.equal(result.isPendingHud, false);
  assert.equal(
    result.cleanMarkdown,
    "- Ask: How many hours weekly?\n- Probe: Who owns the budget?"
  );
  assert.deepEqual(result.hud, {
    phase: 2,
    phaseLabel: "Diagnostic Discovery",
    intelligence: {
      painPoint: "Confirmed",
      budget: "Unknown",
      decisionMaker: "Unknown",
      timeline: "Unknown",
      interestLevel: "Unknown",
      serviceFit: "Unknown",
      opportunityStatus: "Unknown",
    },
    checklist: {
      problem: true,
      budget: false,
      decisionMaker: false,
      timeline: false,
    },
    keywords: ["manual reporting", "Q3 bottleneck"],
    closingSignal: "continue",
    signalReason: "Strong pain signal",
  });
});

test("extractHudFromStream handles malformed trailing JSON gracefully without throwing", () => {
  const malformed = "- Fallback cue\n<hud>{bad json</hud>";
  const result = extractHudFromStream(malformed);

  assert.equal(result.isPendingHud, false);
  assert.equal(result.hud, null);
  assert.equal(result.cleanMarkdown, "- Fallback cue");
});

test("mergeHudState preserves confirmed checklist items and deduplicates keywords up to 6", () => {
  let state = createInitialHudState();

  state = mergeHudState(state, {
    phase: 2,
    phaseLabel: "Diagnostic Discovery",
    checklist: {
      problem: true,
      budget: false,
      decisionMaker: false,
      timeline: false,
    },
    keywords: ["manual QA", "slow deploys", "compliance"],
    closingSignal: "continue",
    signalReason: "Exploring pain",
  });

  state = mergeHudState(state, {
    phase: 3,
    phaseLabel: "Selective Framing",
    checklist: {
      problem: false, // should remain true
      budget: true,
      decisionMaker: false,
      timeline: true,
    },
    keywords: ["Manual QA", "SOC2", "onboarding lag", "ROI"],
    closingSignal: "push_close",
    signalReason: "Budget & timeline confirmed",
  });

  assert.equal(state.phase, 3);
  assert.equal(state.checklist.problem, true);
  assert.equal(state.checklist.budget, true);
  assert.equal(state.checklist.decisionMaker, false);
  assert.equal(state.checklist.timeline, true);
  assert.equal(state.keywords.length, 6);
  assert.equal(
    state.keywords.filter((k) => k.toLowerCase() === "manual qa").length,
    1
  );
  assert.equal(state.closingSignal, "push_close");
});

test("buildSalesCoPilotPrompt injects context only when enabled", () => {
  const base = "Base prompt";
  const disabledPrompt = buildSalesCoPilotPrompt(base, {
    ...DEFAULT_PRE_CALL_CONTEXT,
    serviceOffer: "AI Audit",
    enabled: false,
  });
  assert.equal(disabledPrompt, base);

  const enabledPrompt = buildSalesCoPilotPrompt(base, {
    serviceOffer: "B2B Automation",
    pricingRange: "$5k-$15k",
    clientNameCompany: "Acme Corp (VP Ops)",
    clientPainPoints: "Manual invoice entry",
    callObjective: "Book technical scoping",
    enabled: true,
  });
  assert.match(enabledPrompt, /B2B Automation/);
  assert.match(enabledPrompt, /\$5k-\$15k/);
  assert.match(enabledPrompt, /Acme Corp \(VP Ops\)/);
  assert.match(enabledPrompt, /<hud>\{/);
  assert.match(enabledPrompt, /\*\*SAY THIS:\*\*/);

  const interviewPrompt = buildSalesCoPilotPrompt(base, {
    ...DEFAULT_PRE_CALL_CONTEXT,
    callMode: "job_interview",
    enabled: true,
  });
  assert.match(interviewPrompt, /Job Interview/);
  assert.match(interviewPrompt, /STAR/);
});

test("DEFAULT_PRE_CALL_CONTEXT defaults to universal mode and enabled=true", () => {
  assert.equal(DEFAULT_PRE_CALL_CONTEXT.callMode, "universal");
  assert.equal(DEFAULT_PRE_CALL_CONTEXT.enabled, true);
});

test("getPostCallSummaryPrompt is mode-aware and forbids inventing unmentioned facts", () => {
  const salesSummary = getPostCallSummaryPrompt("b2b_sales");
  assert.match(salesSummary, /## Executive Summary/);
  assert.match(salesSummary, /## Communication Coaching/);
  assert.match(salesSummary, /Not discussed/);

  const interviewSummary = getPostCallSummaryPrompt("job_interview");
  assert.match(interviewSummary, /## Executive Summary/);
  assert.match(interviewSummary, /## Follow-Up Email Draft/);
  assert.match(interviewSummary, /Not discussed/);
});

test("isAcousticEcho checks multi-turn 8s window and allows short acknowledgments", () => {
  const now = 10_000;
  const recentTurns = [
    {
      text: "We are spending twelve hours a week on manual CSV exports",
      timestamp: now - 2000,
    },
    {
      text: "And our finance team still reconciles invoices by hand",
      timestamp: now - 6000,
    },
  ];

  // Speaker bleed within 8s window
  assert.equal(
    isAcousticEcho(
      "our finance team still reconciles invoices by hand",
      recentTurns,
      now
    ),
    true
  );

  // Short natural acknowledgment should not be suppressed
  assert.equal(isAcousticEcho("Got it, makes sense", recentTurns, now), false);

  // Stopword-heavy or reordered genuine user response should not be suppressed
  assert.equal(
    isSpeakerEcho("Yes, we can automate that for you", recentTurns, now),
    false
  );

  // Outside 8s window
  assert.equal(
    isAcousticEcho(
      "spending twelve hours a week on manual CSV",
      [{ text: recentTurns[0].text, timestamp: now - 9500 }],
      now
    ),
    false
  );

  // Distinct user question
  assert.equal(
    isAcousticEcho(
      "How many engineers maintain that pipeline?",
      recentTurns,
      now
    ),
    false
  );
});

test("formatSpeakerTurn and formatTranscriptForSummary attribute [Client] and [You] turns", () => {
  assert.equal(
    formatSpeakerTurn("client", "  We spend 12 hours a week on manual CSVs. "),
    "[Client]: We spend 12 hours a week on manual CSVs."
  );
  assert.equal(
    formatSpeakerTurn("user", "How many people touch that workflow today?"),
    "[You]: How many people touch that workflow today?"
  );
  // Idempotent if already prefixed
  assert.equal(
    formatSpeakerTurn("client", "[Client]: Already prefixed"),
    "[Client]: Already prefixed"
  );

  const summaryInput = formatTranscriptForSummary([
    {
      role: "user",
      source: "user",
      content: "[You]: What is blocking Q3 onboarding?",
    },
    {
      role: "user",
      source: "client",
      content: "[Client]: Manual data entry takes 12 hours/week.",
    },
    {
      role: "assistant",
      source: "assistant",
      content: "- Probe: Cost of those 12 hours?",
    },
    {
      role: "user",
      source: "user",
      content: "Legacy message without prefix",
    },
  ]);

  assert.equal(
    summaryInput,
    [
      "[You]: What is blocking Q3 onboarding?",
      "[Client]: Manual data entry takes 12 hours/week.",
      "Co-Pilot: - Probe: Cost of those 12 hours?",
      "[You]: Legacy message without prefix",
    ].join("\n\n")
  );
});

test("sanitizeSttTranscript drops Whisper hallucinations and unexpected scripts while keeping EN/HI/Hinglish", () => {
  assert.equal(sanitizeSttTranscript("Thank you."), "");
  assert.equal(sanitizeSttTranscript("Thanks for watching!"), "");
  assert.equal(sanitizeSttTranscript("you"), "");
  assert.equal(sanitizeSttTranscript("faith, faith, faith, faith"), "");
  assert.equal(sanitizeSttTranscript("감사합니다"), "");
  assert.equal(sanitizeSttTranscript("Спасибо"), "");
  assert.equal(
    sanitizeSttTranscript("Haan bilkul, next week demo schedule kar lete hain."),
    "Haan bilkul, next week demo schedule kar lete hain."
  );
  assert.equal(
    sanitizeSttTranscript("हमारा बजट 10 लाख के आसपास है"),
    "हमारा बजट 10 लाख के आसपास है"
  );
});

test("hasMinimumSpeechEnergy rejects short or silent fan noise and accepts real speech", () => {
  const shortAudio = new Float32Array(3000).fill(0.1); // 187ms < 350ms
  assert.equal(hasMinimumSpeechEnergy(shortAudio, 16000, 350, 0.015), false);

  const quietFanNoise = new Float32Array(8000).fill(0.004); // 500ms but RMS 0.004 < 0.015
  assert.equal(hasMinimumSpeechEnergy(quietFanNoise, 16000, 350, 0.015), false);

  const realSpeech = new Float32Array(8000).fill(0.05); // 500ms, RMS 0.05
  assert.equal(hasMinimumSpeechEnergy(realSpeech, 16000, 350, 0.015), true);
});

test("buildSalesCoPilotPrompt injects Two-Layer Playbook + Client Memory, adaptive depth, and pacing", () => {
  const salesPrompt = buildSalesCoPilotPrompt("", {
    ...DEFAULT_PRE_CALL_CONTEXT,
    callMode: "b2b_sales",
    responseDepth: "short",
    playbook: {
      ...DEFAULT_MY_PLAYBOOK,
      myServiceOffer: "AI Ops Automation ($8k)",
      hardScopeLimits: "No custom ERP builds",
      proofPoints: "Saved Acme 40% ops hours",
    },
    clientNameCompany: "Priya - Acme Corp",
    whyWeReachedOut: "Hiring spike in ops",
    clientPainPoints: "Manual CSV work",
    callObjective: "Book 15-min audit",
    clientExecutionNotes: "[2026-11-30] Interested in Q1 rollout",
    enabled: true,
  });

  assert.match(salesPrompt, /Scope Limitations: No custom ERP builds/);
  assert.match(salesPrompt, /Saved Acme 40% ops hours/);
  assert.match(salesPrompt, /Hiring spike in ops/);
  assert.match(salesPrompt, /Interested in Q1 rollout/);
  assert.match(salesPrompt, /NEVER RE-ASK ANSWERED FACTS/);
  assert.match(salesPrompt, /SAY THIS/);

  const interviewPrompt = buildSalesCoPilotPrompt("", {
    ...DEFAULT_PRE_CALL_CONTEXT,
    callMode: "job_interview",
    responseDepth: "auto",
    enabled: true,
  });
  assert.match(interviewPrompt, /STAR/);
});

test("extractHudFromStream normalizes WRAP_UP and CONTINUE pacing signals", () => {
  const wrapUp = extractHudFromStream(
    '- Say: "Let us lock Thursday 3 PM."\n<hud>{"phase":7,"phaseLabel":"Closing & Next Steps","checklist":{"problem":true,"budget":true,"decisionMaker":true,"timeline":true},"keywords":["Q1 rollout"],"signal":"WRAP_UP","signalReason":"WRAP UP: Lock next step"}</hud>'
  );
  assert.equal(wrapUp.hud?.closingSignal, "wrap_up");
  assert.equal(wrapUp.hud?.phase, 7);

  const cont = extractHudFromStream(
    '- Ask: "Who signs off on budget?"\n<hud>{"phase":2,"phaseLabel":"Discovery","checklist":{"problem":true,"budget":false,"decisionMaker":false,"timeline":false},"keywords":[],"signal":"CONTINUE","signalReason":"CONTINUE: Confirm timeline & budget"}</hud>'
  );
  assert.equal(cont.hud?.closingSignal, "continue");
});

test("mergeHudState enforces monotonic 3-state ClientIntelligence across 7 stages", () => {
  let state = createInitialHudState();
  state = mergeHudState(state, {
    phase: 3,
    phaseLabel: "Problem Understanding",
    intelligence: {
      painPoint: "Confirmed",
      budget: "Identified",
      decisionMaker: "Unknown",
      timeline: "Unknown",
      interestLevel: "Identified",
      serviceFit: "Unknown",
    },
    checklist: { problem: true, budget: false, decisionMaker: false, timeline: false },
    keywords: [],
    closingSignal: "continue",
    signalReason: "Pain confirmed",
  });

  state = mergeHudState(state, {
    phase: 5,
    phaseLabel: "Value Proposition",
    intelligence: {
      painPoint: "Unknown", // should NOT downgrade Confirmed
      budget: "Confirmed", // upgrades Identified -> Confirmed
      decisionMaker: "Identified",
      timeline: "Unknown",
      interestLevel: "Unknown", // should NOT downgrade Identified
      serviceFit: "Confirmed",
    },
    checklist: { problem: false, budget: true, decisionMaker: false, timeline: false },
    keywords: [],
    closingSignal: "push_close",
    signalReason: "Strong fit",
  });

  assert.equal(state.phase, 5);
  assert.equal(state.intelligence.painPoint, "Confirmed");
  assert.equal(state.intelligence.budget, "Confirmed");
  assert.equal(state.intelligence.decisionMaker, "Identified");
  assert.equal(state.intelligence.interestLevel, "Identified");
  assert.equal(state.intelligence.serviceFit, "Confirmed");
});

test("parseStructuredLiveResponse extracts SAY THIS, ASK NEXT, WHY, and ALTERNATIVE", () => {
  const md = `**SAY THIS:**
We can automate your weekly CSV reconciliation in three weeks.

**ASK NEXT:**
Who besides you reviews the workflow before kickoff?

**WHY THIS RESPONSE?:**
Addresses their 12-hour bottleneck directly and checks decision authority.

**ALTERNATIVE RESPONSE:**
If you prefer a smaller start, we can run a 1-week paid audit first.`;

  const parsed = parseStructuredLiveResponse(md);
  assert.match(parsed.sayThis, /automate your weekly CSV/);
  assert.match(parsed.askNext, /Who besides you/);
  assert.match(parsed.whyThisResponse, /12-hour bottleneck/);
  assert.match(parsed.alternativeResponse, /1-week paid audit/);
});

test("buildRefinementPrompt and parsePostCallReport handle refinement and coaching sections", () => {
  const refine = buildRefinementPrompt("We can build that.", "simplify");
  assert.match(refine.systemPrompt, /simple, crystal-clear everyday English/i);
  assert.match(refine.systemPrompt, /\*\*SAY THIS:\*\*/);
  assert.match(refine.userMessage, /We can build that\./);

  const reportMd = `## Executive Summary
Client needs invoice automation.

## Client Requirements & Technical Needs
Must export to QuickBooks.

## Pain Points & Business Impact
12 hours/week wasted.

## Budget, Authority & Timeline
$10k budget, Q2 launch.

## Objections & Concerns
Concerned about onboarding time.

## Unanswered Questions
API rate limits.

## Decisions Made
Agreed to technical scoping call.

## Commitments Made (By Me & By Client)
Me: send scoping doc by Friday.

## Next Steps
Thursday 3 PM demo.

## Follow-Up Email Draft
Subject: Next steps for invoice automation
Hi Priya, thanks for your time today.

## Next Meeting Preparation Notes
Prepare QuickBooks connector diagram.

## Communication Coaching
- Answer Relevance:
  - Directly answered timeline question when asked "[Client]: How fast can we launch?".
- Professional English:
  - Instead of "we will do maybe 3 weeks", say "We can deliver the first milestone in 3 weeks."`;

  const report = parsePostCallReport(reportMd, {
    id: "rep-1",
    conversationId: "conv-1",
    clientId: "cli-1",
    callMode: "b2b_sales",
  });

  assert.equal(report.executiveSummary, "Client needs invoice automation.");
  assert.match(report.followUpEmail, /Subject: Next steps/);
  assert.equal(report.coaching.answerRelevance.length, 1);
  assert.equal(report.coaching.professionalEnglish.length, 1);
});

test("buildLiveHistoryWindow caps at 12 turns chronologically and extractUserCommitments isolates user items", () => {
  const newestFirst = Array.from({ length: 15 }, (_, idx) => ({
    role: (idx % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
    content: `turn-${15 - idx}`,
  }));
  const window = buildLiveHistoryWindow(newestFirst, 12);
  assert.equal(window.length, 13); // 1 omitted note + 12 turns
  assert.match(window[0].content, /3 earlier turns omitted/);
  assert.equal(window[1].content, "turn-4");
  assert.equal(window[12].content, "turn-15");

  const userOnly = extractUserCommitments(
    "- **My Commitments:** Send architecture doc by Friday.\n- **Client Commitments:** Share sandbox API key."
  );
  assert.equal(userOnly, "Send architecture doc by Friday.");
  assert.ok(!userOnly.includes("sandbox API key"));
});
