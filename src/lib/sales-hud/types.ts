export type CallMode =
  | "universal"
  | "b2b_sales"
  | "job_interview"
  | "client_discovery";

export interface PreCallContext {
  callMode?: CallMode;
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

export const DEFAULT_PRE_CALL_CONTEXT: PreCallContext = {
  callMode: "universal",
  serviceOffer: "",
  pricingRange: "",
  clientNameCompany: "",
  clientPainPoints: "",
  callObjective: "",
  enabled: false,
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
