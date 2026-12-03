import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_MY_PLAYBOOK,
  type ClientMemoryRecord,
  type MyPlaybook,
} from "../sales-hud/types.ts";
import { routeConversationTurn, buildTargetedMemoryContext } from "./orchestrator.ts";
import { detectEvidenceSignals } from "./intent-detector.ts";
import { classifyOpportunity, parseSolutionAssessment15 } from "./opportunity.ts";
import {
  anonymizeResearchQuery,
  buildSafeIndustryQuery,
  runSelectiveWebResearch,
} from "./web-research.ts";
import {
  parseWhatsAppExport,
  parseEmailText,
  parseLinkedInCsv,
} from "./omnichannel-import.ts";
import { generatePreCallBrief } from "./pre-call-brief.ts";
import { buildNegotiationGuidance } from "./negotiation.ts";

const SAMPLE_PLAYBOOK: MyPlaybook = {
  ...DEFAULT_MY_PLAYBOOK,
  servicesOffered: "React TypeScript web apps, Tauri desktop apps, SQLite automation",
  verifiedSkills: "TypeScript, React, Rust, Tauri, SQLite, API integrations",
  scopeLimitations: "No native iOS Swift apps, no hardware firmware",
  neverPromiseClaims: "Never guarantee 100% uptime SLA or fixed price without spec",
  pricingConditions: "$4k-$12k per milestone",
  trialOptions: "1-week paid architecture audit ($1,200)",
};

const SAMPLE_CLIENT: ClientMemoryRecord = {
  id: "cli_acme",
  clientName: "Priya Sharma",
  clientCompany: "Acme Logistics",
  designation: "VP Operations",
  country: "USA",
  timezone: "EST",
  businessModel: "B2B SaaS",
  website: "https://acmelogistics.example.com",
  linkedinUrl: "",
  industry: "Logistics",
  clientRole: "VP Operations",
  whyWeReachedOut: "Manual CSV reconciliation bottleneck",
  initialContext: "Inbound LinkedIn message",
  clientPainPoints: "12 hours/week manual invoice entry",
  clientRequirements: "Export to QuickBooks",
  budgetInfo: "$8k-$12k",
  decisionAuthority: "Final signer with CFO review",
  previousObjections: "Concerned about 3-week timeline",
  clientInterests: "Automation pilot",
  myPreviousCommitments: "Send architecture outline by Friday",
  clientExecutionNotes: "[2026-11-30] Interested in Q1 pilot",
  lastConversationSummary: "Discussed QuickBooks export and 3-week milestone.",
  callGoal: "Agree on 1-week paid audit",
  updatedAt: 1700000000000,
};

test("orchestrator routes greeting to rapport_light without web research", () => {
  const plan = routeConversationTurn({
    utterance: "[Client]: Hi, good morning!",
    turnCount: 1,
    hasActiveClient: true,
    isReturningClient: false,
  });
  assert.equal(plan.route, "rapport_light");
  assert.equal(plan.shouldRunWebResearch, false);
  assert.equal(plan.includeClientMemory, false);
});

test("orchestrator routes pricing objection to negotiation_objection and technical question to technical_research", () => {
  const pricingPlan = routeConversationTurn({
    utterance: "[Client]: Your quote is too expensive and over budget for us right now.",
    turnCount: 6,
    hasActiveClient: true,
    isReturningClient: true,
  });
  assert.equal(pricingPlan.route, "negotiation_objection");
  assert.equal(pricingPlan.includeNegotiationModule, true);
  assert.equal(pricingPlan.includeClientMemory, true);

  const techPlan = routeConversationTurn({
    utterance: "[Client]: Can your integration handle OAuth webhooks and Postgres rate limits?",
    turnCount: 5,
    hasActiveClient: true,
    isReturningClient: true,
  });
  assert.equal(techPlan.route, "technical_research");
  assert.equal(techPlan.shouldRunWebResearch, true);
});

test("detectEvidenceSignals tags inferences with quoted evidence", () => {
  const signals = detectEvidenceSignals(
    "[Client]: That pricing is too expensive for our Q1 budget, let's see later."
  );
  assert.ok(signals.some((s) => s.signal === "Price sensitivity"));
  assert.ok(signals.every((s) => s.isInference === true && s.evidenceQuote.length > 0));
});

test("classifyOpportunity handles direct_fit, new_opportunity, and outside_capabilities", () => {
  const direct = classifyOpportunity(
    "We need a React TypeScript desktop app with SQLite automation and API integrations.",
    SAMPLE_PLAYBOOK
  );
  assert.equal(direct.category, "direct_fit");

  const outside = classifyOpportunity(
    "Build native Swift hardware firmware for Bluetooth beacons.",
    SAMPLE_PLAYBOOK
  );
  assert.equal(outside.category, "outside_capabilities");

  const novel = classifyOpportunity(
    "Create an autonomous drone fleet dispatch marketplace.",
    SAMPLE_PLAYBOOK
  );
  assert.equal(novel.category, "new_opportunity");
});

test("parseSolutionAssessment15 parses JSON cleanly", () => {
  const parsed = parseSolutionAssessment15(
    '```json\n{"problemStatement":"Slow CSV","proposedProductOrService":"Sync Engine","questionsBeforeEstimating":["What volume?"]}\n```'
  );
  assert.equal(parsed.problemStatement, "Slow CSV");
  assert.equal(parsed.proposedProductOrService, "Sync Engine");
  assert.deepEqual(parsed.questionsBeforeEstimating, ["What volume?"]);
});

test("anonymizeResearchQuery strips client PII, emails, URLs, and phone numbers", () => {
  const clean = anonymizeResearchQuery(
    "Priya Sharma at Acme Logistics asked about QuickBooks API rate limits via priya@acme.com or https://acme.com +1-555-123-4567",
    SAMPLE_CLIENT
  );
  assert.ok(!clean.includes("Priya"));
  assert.ok(!clean.includes("Acme"));
  assert.ok(!clean.includes("priya@acme.com"));
  assert.ok(!clean.includes("https://acme.com"));
  assert.ok(clean.includes("QuickBooks API rate limits"));
});

test("omnichannel parsers preserve sender, title, and content", () => {
  const wa = parseWhatsAppExport(
    "12/01/2026, 10:15 AM - Priya: Can we start next Monday?\n12/01/2026, 10:16 AM - Mohit: Yes, let's scope it."
  );
  assert.equal(wa.length, 1);
  assert.equal(wa[0].sourceType, "whatsapp");
  assert.match(wa[0].sender, /Priya/);
  assert.match(wa[0].content, /Can we start next Monday/);

  const email = parseEmailText(
    "From: priya@acme.com\nSubject: Q1 Pilot Scope\nDate: Mon, 01 Dec 2026 10:00:00 GMT\n\nPlease send the audit proposal."
  );
  assert.equal(email.sourceType, "email");
  assert.equal(email.title, "Q1 Pilot Scope");
  assert.match(email.sender, /priya@acme\.com/);
});

test("generatePreCallBrief and buildNegotiationGuidance enforce guardrails", () => {
  const brief = generatePreCallBrief({ client: SAMPLE_CLIENT });
  assert.equal(brief.isReturningClient, true);
  assert.ok(brief.pendingCommitments.length >= 1);
  assert.ok(brief.potentialRisks.length >= 1);

  const neg = buildNegotiationGuidance(SAMPLE_PLAYBOOK);
  assert.match(neg, /NEVER auto-recommend discounts/);

  const memCtx = buildTargetedMemoryContext({ client: SAMPLE_CLIENT });
  assert.match(memCtx, /Priya Sharma/);
});

test("balanced orchestrator skips trivial filler and respects pauseSuggestions", () => {
  const paused = routeConversationTurn({
    utterance: "[Client]: What is your pricing?",
    turnCount: 3,
    hasActiveClient: true,
    isReturningClient: true,
    pauseSuggestions: true,
  });
  assert.equal(paused.route, "paused");
  assert.equal(paused.shouldInvokeLlm, false);

  const filler = routeConversationTurn({
    utterance: "[Client]: yeah okay.",
    turnCount: 4,
    hasActiveClient: true,
    isReturningClient: true,
  });
  assert.equal(filler.route, "silent_skip");
  assert.equal(filler.shouldInvokeLlm, false);
});

test("buildTargetedMemoryContext enforces strict client_id isolation", () => {
  const ctx = buildTargetedMemoryContext({
    client: SAMPLE_CLIENT,
    interactions: [
      {
        id: "int_1",
        clientId: "cli_acme",
        sourceType: "email",
        sender: "Priya",
        title: "Acme Scope",
        content: "Need QuickBooks sync",
        confidence: "high",
        verificationStatus: "client_statement",
        sourceRef: "email",
        occurredAt: 1700000000000,
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
      },
      {
        id: "int_other",
        clientId: "cli_other",
        sourceType: "email",
        sender: "Other",
        title: "Secret Other Client",
        content: "Confidential other client data",
        confidence: "high",
        verificationStatus: "client_statement",
        sourceRef: "email",
        occurredAt: 1700000000000,
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
      },
    ],
    commitments: [
      {
        id: "c_1",
        clientId: "cli_acme",
        conversationId: "",
        owner: "me",
        description: "Send Acme audit doc",
        status: "pending",
        dueDate: "",
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
      },
      {
        id: "c_other",
        clientId: "cli_other",
        conversationId: "",
        owner: "me",
        description: "Secret other commitment",
        status: "pending",
        dueDate: "",
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
      },
    ],
  });

  assert.match(ctx, /Acme Scope/);
  assert.match(ctx, /Send Acme audit doc/);
  assert.ok(!ctx.includes("Secret Other Client"));
  assert.ok(!ctx.includes("Secret other commitment"));
});

test("parseLinkedInCsv, buildSafeIndustryQuery, and aborted web research work safely", async () => {
  const csv = [
    "FROM,TO,DATE,SUBJECT,CONTENT",
    '"Priya Sharma","Mohit","2026-12-01","Pilot","Can we integrate QuickBooks?"',
    '"Mohit","Priya Sharma","2026-12-01","Pilot","Yes, via OAuth REST API."',
  ].join("\n");
  const items = parseLinkedInCsv(csv, "messages.csv");
  assert.equal(items.length, 1);
  assert.equal(items[0].sourceType, "linkedin");
  assert.match(items[0].content, /QuickBooks/);

  const safeQuery = buildSafeIndustryQuery({
    ...SAMPLE_CLIENT,
    existingTechStack: "React, QuickBooks, OAuth",
    clientRequirements: "Priya wants secret Acme proprietary sync",
  });
  assert.ok(!safeQuery.includes("Priya"));
  assert.ok(!safeQuery.includes("Acme"));
  assert.ok(!safeQuery.includes("proprietary"));

  const ac = new AbortController();
  ac.abort();
  const aborted = await runSelectiveWebResearch({
    query: "OAuth REST API",
    client: SAMPLE_CLIENT,
    signal: ac.signal,
  });
  assert.deepEqual(aborted, []);
});
