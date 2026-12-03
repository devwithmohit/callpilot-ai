import { useState } from "react";
import {
  CALL_STAGE_LABELS,
  CallStage,
  IntelligenceStatus,
  SalesHudState,
  SignalDetection,
} from "@/lib/sales-hud";
import { cn } from "@/lib/utils";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";

interface SalesHudProps {
  state: SalesHudState;
  signals?: SignalDetection[];
}

const SIGNAL_STYLES: Record<
  SalesHudState["closingSignal"],
  { badge: string; label: string }
> = {
  continue: {
    badge: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    label: "CONTINUE",
  },
  push_close: {
    badge: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    label: "PUSH CLOSE",
  },
  wrap_up: {
    badge: "bg-amber-500/20 text-amber-300 border-amber-400/50",
    label: "WRAP UP",
  },
};

const STATUS_STYLES: Record<IntelligenceStatus, string> = {
  Unknown: "bg-muted/30 text-muted-foreground border-border/40",
  Identified: "bg-sky-500/10 text-sky-400 border-sky-500/30",
  Confirmed: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
};

export const SalesHud = ({ state, signals = [] }: SalesHudProps) => {
  const [expanded, setExpanded] = useState(false);
  const signal = SIGNAL_STYLES[state.closingSignal];
  const stageLabel =
    state.phaseLabel ||
    CALL_STAGE_LABELS[state.phase as CallStage] ||
    "Rapport & Introduction";

  const dimensions: Array<{
    key: keyof SalesHudState["intelligence"];
    label: string;
    status: IntelligenceStatus;
  }> = [
    { key: "painPoint", label: "Pain Point", status: state.intelligence.painPoint },
    { key: "budget", label: "Budget", status: state.intelligence.budget },
    {
      key: "decisionMaker",
      label: "Authority",
      status: state.intelligence.decisionMaker,
    },
    { key: "timeline", label: "Timeline", status: state.intelligence.timeline },
    {
      key: "interestLevel",
      label: "Interest",
      status: state.intelligence.interestLevel,
    },
    {
      key: "serviceFit",
      label: "Service Fit",
      status: state.intelligence.serviceFit,
    },
    {
      key: "opportunityStatus",
      label: "Opportunity",
      status: state.intelligence.opportunityStatus ?? "Unknown",
    },
  ];

  const confirmedCount = dimensions.filter(
    (d) => d.status === "Confirmed"
  ).length;
  const identifiedCount = dimensions.filter(
    (d) => d.status === "Identified"
  ).length;

  return (
    <div className="rounded-lg border border-border/60 bg-background/85 backdrop-blur-md px-2.5 py-2 space-y-1.5 shadow-sm">
      {/* Compact 1-2 line default header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/15 text-primary border border-primary/30 flex-shrink-0">
            Stage {state.phase}/7 · {stageLabel}
          </span>
          <span
            className={cn(
              "inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide border flex-shrink-0",
              signal.badge
            )}
          >
            {signal.label}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground px-1.5 py-0.5 rounded hover:bg-muted/50 flex-shrink-0"
          title={expanded ? "Collapse intelligence" : "Expand 7-dimension intelligence"}
        >
          <span>
            {confirmedCount}✓ {identifiedCount}•
          </span>
          {expanded ? (
            <ChevronUpIcon className="w-3 h-3" />
          ) : (
            <ChevronDownIcon className="w-3 h-3" />
          )}
        </button>
      </div>

      {state.signalReason && (
        <p
          className="text-[10px] text-muted-foreground truncate"
          title={state.signalReason}
        >
          {state.signalReason}
        </p>
      )}

      {/* Expanded 7-dimension Client Intelligence + Signals + Keywords */}
      {expanded && (
        <div className="pt-1.5 border-t border-border/40 space-y-2">
          <div className="grid grid-cols-4 gap-1.5">
            {dimensions.map((item) => (
              <div
                key={item.key}
                className={cn(
                  "flex flex-col px-2 py-1 rounded border text-[10px]",
                  STATUS_STYLES[item.status]
                )}
              >
                <span className="font-medium truncate">{item.label}</span>
                <span className="text-[9px] opacity-85">{item.status}</span>
              </div>
            ))}
          </div>

          {signals.length > 0 && (
            <div className="space-y-1">
              {signals.map((sig, i) => (
                <div
                  key={`${sig.signal}-${i}`}
                  className="rounded border border-amber-500/30 bg-amber-500/5 px-2 py-1 text-[10px] space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-amber-400">
                      {sig.signal}
                    </span>
                    <span className="text-[9px] text-muted-foreground">
                      Inference · {sig.confidence} confidence
                    </span>
                  </div>
                  <p className="text-muted-foreground italic truncate">
                    “{sig.evidenceQuote}”
                  </p>
                </div>
              ))}
            </div>
          )}

          {state.keywords.length > 0 && (
            <div className="flex items-center gap-1 flex-wrap">
              {state.keywords.slice(0, 6).map((kw) => (
                <span
                  key={kw}
                  className="px-1.5 py-0.5 rounded bg-muted/60 text-[9px] text-muted-foreground border border-border/40"
                >
                  {kw}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
