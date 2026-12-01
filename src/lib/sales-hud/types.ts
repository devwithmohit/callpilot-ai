export type CallMode =
  | "universal"
  | "b2b_sales"
  | "job_interview"
  | "client_discovery";

export type ResponseDepth = "auto" | "short" | "detailed";

export interface MyPlaybook {
  myServiceOffer: string;
  hardScopeLimits: string;
  proofPoints: string;
}

export interface ClientMemoryRecord {
  id: string;
  clientName: string;
  clientCompany: string;
  whyWeReachedOut: string;
  clientPainPoints: string;
  callGoal: string;
  clientExecutionNotes: string;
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

export type CallPhase = 1 | 2 | 3 | 4;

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
  checklist: DealChecklist;
  keywords: string[];
  closingSignal: ClosingSignal;
  signalReason: string;
}

export const DEFAULT_MY_PLAYBOOK: MyPlaybook = {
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

export const DEFAULT_SALES_HUD_STATE: SalesHudState = {
  phase: 1,
  phaseLabel: "Warm Rapport & Agenda",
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
