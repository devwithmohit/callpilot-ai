export type CallMode =
  | "universal"
  | "b2b_sales"
  | "job_interview"
  | "client_discovery";

export type ResponseDepth = "auto" | "short" | "detailed";

export type IntelligenceStatus = "Unknown" | "Identified" | "Confirmed";

export type CallStage = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const CALL_STAGE_LABELS: Record<CallStage, string> = {
  1: "Rapport & Introduction",
  2: "Discovery",
  3: "Problem Understanding",
  4: "Solution Alignment",
  5: "Value Proposition",
  6: "Objection Handling",
  7: "Closing & Next Steps",
};

export interface ClientIntelligence {
  painPoint: IntelligenceStatus;
  budget: IntelligenceStatus;
  decisionMaker: IntelligenceStatus;
  timeline: IntelligenceStatus;
  interestLevel: IntelligenceStatus;
  serviceFit: IntelligenceStatus;
  opportunityStatus?: IntelligenceStatus;
}

export type RelationshipStage =
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12;

export const RELATIONSHIP_STAGE_LABELS: Record<RelationshipStage, string> = {
  1: "Greeting",
  2: "Light Rapport",
  3: "Understand Business",
  4: "Active Listening",
  5: "Acknowledge Concerns",
  6: "Discover Problems",
  7: "Follow-Up Questions",
  8: "Understand Requirements",
  9: "Explore Solutions",
  10: "Explain Value",
  11: "Handle Objections",
  12: "Agree Next Steps",
};

export interface MyPlaybook {
  id: string;
  professionalIntro: string;
  technicalBackground: string;
  verifiedSkills: string;
  servicesOffered: string;
  targetIndustries: string;
  idealClientProfile: string;
  valueProposition: string;
  pricingConditions: string;
  scopeLimitations: string;
  deliveryCapabilities: string;
  deliveryTimelines: string;
  portfolioProjects: string;
  verifiedCaseStudies: string;
  previousExperience: string;
  faqs: string;
  commonObjections: string;
  trialOptions: string;
  neverPromiseClaims: string;
  updatedAt: number;
  // Legacy aliases kept for backwards compatibility
  myServiceOffer?: string;
  hardScopeLimits?: string;
  proofPoints?: string;
}

export interface ClientMemoryRecord {
  id: string;
  clientName: string;
  clientCompany: string;
  designation?: string;
  country?: string;
  timezone?: string;
  businessModel?: string;
  website: string;
  linkedinUrl?: string;
  industry: string;
  clientRole: string;
  companyServices?: string;
  businessObjectives?: string;
  currentWorkflows?: string;
  existingTechStack?: string;
  operationalChallenges?: string;
  constraints?: string;
  automationOpportunities?: string;
  competitors?: string;
  businessPriorities?: string;
  communicationPreferences?: string;
  discussedTopics?: string;
  relationshipContext?: string;
  questionsConcerns?: string;
  dealStage?: string;
  previousMeetingOutcomes?: string;
  opportunityStatus?: string;
  proposedSolutions?: string;
  technicalFeasibility?: string;
  commercialValue?: string;
  unknownRequirements?: string;
  followUpActions?: string;
  whyWeReachedOut: string;
  initialContext: string;
  clientPainPoints: string;
  clientRequirements: string;
  budgetInfo: string;
  decisionAuthority: string;
  previousObjections: string;
  clientInterests: string;
  myPreviousCommitments: string;
  clientExecutionNotes: string;
  lastConversationSummary: string;
  callGoal: string;
  updatedAt: number;
}

export interface PreCallContext {
  callMode?: CallMode;
  responseDepth?: ResponseDepth;
  playbook?: MyPlaybook;
  activeClientId?: string;
  whyWeReachedOut?: string;
  clientExecutionNotes?: string;
  serviceOffer: string;
  pricingRange: string;
  clientNameCompany: string;
  clientPainPoints: string;
  callObjective: string;
  enabled: boolean;
}

export type CallPhase = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type ClosingSignal = "continue" | "push_close" | "wrap_up";

export interface DealChecklist {
  problem: boolean;
  budget: boolean;
  decisionMaker: boolean;
  timeline: boolean;
}

export interface SalesHudState {
  phase: CallPhase;
  phaseLabel: string;
  intelligence: ClientIntelligence;
  checklist: DealChecklist;
  keywords: string[];
  closingSignal: ClosingSignal;
  signalReason: string;
}

export interface StructuredLiveResponse {
  sayThis: string;
  askNext: string;
  whyThisResponse: string;
  alternativeResponse: string;
  technicalExplanation?: string;
  businessContext?: string;
  rawFallback: string;
}

export interface CommunicationCoaching {
  answerRelevance: string[];
  clarityOfCommunication: string[];
  activeListening: string[];
  professionalEnglish: string[];
  explanationOfServiceValue: string[];
  handlingOfObjections: string[];
  missedOpportunities: string[];
}

export interface PostCallReport {
  id: string;
  conversationId: string;
  clientId: string;
  callMode: CallMode;
  executiveSummary: string;
  requirements: string;
  painPoints: string;
  budgetTimeline: string;
  objections: string;
  unansweredQuestions: string;
  decisionsMade: string;
  commitments: string;
  nextSteps: string;
  followUpEmail: string;
  nextMeetingPrep: string;
  coaching: CommunicationCoaching;
  rawMarkdown: string;
  createdAt: number;
}

export const DEFAULT_MY_PLAYBOOK: MyPlaybook = {
  id: "default",
  professionalIntro: "",
  technicalBackground: "",
  verifiedSkills: "",
  servicesOffered: "",
  targetIndustries: "",
  idealClientProfile: "",
  valueProposition: "",
  pricingConditions: "",
  scopeLimitations: "",
  deliveryCapabilities: "",
  deliveryTimelines: "",
  portfolioProjects: "",
  verifiedCaseStudies: "",
  previousExperience: "",
  faqs: "",
  commonObjections: "",
  trialOptions: "",
  neverPromiseClaims: "",
  updatedAt: 0,
  myServiceOffer: "",
  hardScopeLimits: "",
  proofPoints: "",
};

export const DEFAULT_PRE_CALL_CONTEXT: PreCallContext = {
  callMode: "universal",
  responseDepth: "auto",
  playbook: { ...DEFAULT_MY_PLAYBOOK },
  activeClientId: "",
  whyWeReachedOut: "",
  clientExecutionNotes: "",
  serviceOffer: "",
  pricingRange: "",
  clientNameCompany: "",
  clientPainPoints: "",
  callObjective: "",
  enabled: true,
};

export const DEFAULT_CLIENT_INTELLIGENCE: ClientIntelligence = {
  painPoint: "Unknown",
  budget: "Unknown",
  decisionMaker: "Unknown",
  timeline: "Unknown",
  interestLevel: "Unknown",
  serviceFit: "Unknown",
  opportunityStatus: "Unknown",
};

export const DEFAULT_SALES_HUD_STATE: SalesHudState = {
  phase: 1,
  phaseLabel: CALL_STAGE_LABELS[1],
  intelligence: { ...DEFAULT_CLIENT_INTELLIGENCE },
  checklist: {
    problem: false,
    budget: false,
    decisionMaker: false,
    timeline: false,
  },
  keywords: [],
  closingSignal: "continue",
  signalReason: "Call starting — build rapport and set agenda",
};

export const SALES_PRECALL_STORAGE_KEY = "pluely_sales_precall_context";
export const MY_PLAYBOOK_STORAGE_KEY = "pluely_my_playbook";

export type InteractionSourceType =
  | "call"
  | "email"
  | "whatsapp"
  | "linkedin"
  | "meeting_note"
  | "imported_doc"
  | "manual_note";

export type VerificationStatus =
  | "confirmed_fact"
  | "client_statement"
  | "ai_inference"
  | "unknown";

export type ConfidenceLevel = "high" | "medium" | "low";

export interface ClientInteraction {
  id: string;
  clientId: string;
  sourceType: InteractionSourceType;
  sender: string;
  title: string;
  content: string;
  confidence: ConfidenceLevel;
  verificationStatus: VerificationStatus;
  sourceRef: string;
  occurredAt: number;
  createdAt: number;
  updatedAt: number;
}

export type OpportunityCategory =
  | "direct_fit"
  | "partial_fit"
  | "new_opportunity"
  | "outside_capabilities";

export interface SolutionAssessment15 {
  problemStatement: string;
  proposedProductOrService: string;
  targetUsers: string;
  coreFeatures: string[];
  optionalFeatures: string[];
  suggestedArchitecture: string;
  technologyPossibilities: string[];
  requiredIntegrations: string[];
  technicalDependencies: string[];
  securityAndPrivacyRisks: string[];
  unknownRequirements: string[];
  feasibilityAssessment: string;
  scopeConsiderations: string;
  possibleDeliveryApproach: string;
  questionsBeforeEstimating: string[];
  verifiedFactsNote?: string;
  assumptionsNote?: string;
}

export interface OpportunityRecord {
  id: string;
  clientId: string;
  title: string;
  category: OpportunityCategory;
  problemStatement: string;
  proposedSolution: string;
  feasibilityStatus: "viable" | "needs_discovery" | "partial_fit" | "out_of_scope";
  commercialValue: string;
  assessment: Partial<SolutionAssessment15>;
  nextStep: string;
  createdAt: number;
  updatedAt: number;
}

export interface ClientCommitment {
  id: string;
  clientId: string;
  conversationId: string;
  owner: "me" | "client";
  description: string;
  status: "pending" | "completed" | "cancelled";
  dueDate: string;
  createdAt: number;
  updatedAt: number;
}

export interface ResearchRecord {
  id: string;
  clientId: string;
  query: string;
  anonymizedQuery: string;
  sourceTitle: string;
  sourceUrl: string;
  publicationDate: string;
  supportingEvidence: string;
  aiAnalysis: string;
  assumptions: string;
  retrievedAt: number;
}

export interface DraftMessage {
  id: string;
  clientId: string;
  channel: "email" | "whatsapp" | "linkedin";
  subject: string;
  body: string;
  status: "draft" | "approved" | "sent" | "discarded";
  createdAt: number;
  updatedAt: number;
}

export type SignalKind =
  | "Interest"
  | "Hesitation"
  | "Confusion"
  | "Concern"
  | "Urgency"
  | "Price sensitivity"
  | "Trust-building"
  | "Lack of clarity"
  | "Decision readiness";

export interface SignalDetection {
  signal: SignalKind;
  evidenceQuote: string;
  isInference: true;
  confidence: ConfidenceLevel;
  recommendedAction: string;
}

export interface PreCallBrief {
  clientId: string;
  clientLabel: string;
  clientBackground: string;
  previousSummary: string;
  currentBusinessContext: string;
  knownPainPoints: string[];
  pendingCommitments: string[];
  unansweredQuestions: string[];
  discussionTopics: string[];
  rapportStrategy: string;
  discoveryQuestions: string[];
  meetingObjective: string;
  potentialRisks: string[];
  recommendedNextSteps: string[];
  isReturningClient: boolean;
  generatedAt: number;
}
