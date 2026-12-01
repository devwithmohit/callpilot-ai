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
}

export interface MyPlaybook {
  id: string;
  professionalIntro: string;
  technicalBackground: string;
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
  website: string;
  industry: string;
  clientRole: string;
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
