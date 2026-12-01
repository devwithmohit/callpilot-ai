import { SalesHudState } from "@/lib/sales-hud";
import { cn } from "@/lib/utils";
import { CheckIcon } from "lucide-react";

interface SalesHudProps {
  state: SalesHudState;
}

const PHASE_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: "P1 Rapport",
  2: "P2 Discovery",
  3: "P3 Framing",
  4: "P4 Close",
};

const SIGNAL_STYLES: Record<
  SalesHudState["closingSignal"],
  { badge: string; banner: string; label: string }
> = {
  continue: {
    badge: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    banner: "bg-emerald-500/10 text-emerald-300 border-emerald-500/25",
    label: "CONTINUE",
  },
  push_close: {
    badge: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    banner: "bg-amber-500/15 text-amber-300 border-amber-500/35",
    label: "PUSH CLOSE",
  },
  wrap_up: {
    badge: "bg-amber-500/20 text-amber-300 border-amber-400/50",
    banner: "bg-amber-500/20 text-amber-200 border-amber-400/50",
    label: "WRAP UP",
  },
};

export const SalesHud = ({ state }: SalesHudProps) => {
  const signal = SIGNAL_STYLES[state.closingSignal];
  const checklistItems = [
    { key: "problem", label: "Problem", done: state.checklist.problem },
    { key: "budget", label: "Budget", done: state.checklist.budget },
    {
      key: "decisionMaker",
      label: "Decision Maker",
      done: state.checklist.decisionMaker,
    },
    { key: "timeline", label: "Timeline", done: state.checklist.timeline },
  ];

  return (
    <div className="rounded-lg border border-border/60 bg-background/80 backdrop-blur-md p-2.5 space-y-2 shadow-sm">
      {/* Top row: Phase pill + Closing Signal badge */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/15 text-primary border border-primary/30">
          {PHASE_LABELS[state.phase]}
          {state.phaseLabel ? ` · ${state.phaseLabel}` : ""}
        </span>

        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={cn(
              "inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide border flex-shrink-0",
              signal.badge
            )}
          >
            {signal.label}
          </span>
          {state.signalReason && (
            <span
              className="text-[10px] text-muted-foreground truncate max-w-[220px]"
              title={state.signalReason}
            >
              {state.signalReason}
            </span>
          )}
        </div>
      </div>

      {/* Pacing Banner */}
      {state.signalReason && (
        <div
          className={cn(
            "flex items-center gap-1.5 px-2 py-1 rounded border text-[10px] font-medium",
            signal.banner
          )}
        >
          <span className="font-bold flex-shrink-0">{signal.label}:</span>
          <span className="truncate" title={state.signalReason}>
            {state.signalReason}
          </span>
        </div>
      )}

      {/* Middle row: 4 compact Deal Checklist pills */}
      <div className="grid grid-cols-4 gap-1.5">
        {checklistItems.map((item) => (
          <div
            key={item.key}
            className={cn(
              "flex items-center justify-center gap-1 px-1.5 py-1 rounded text-[10px] font-medium border transition-colors",
              item.done
                ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                : "bg-muted/30 text-muted-foreground border-border/40"
            )}
          >
            {item.done ? (
              <CheckIcon className="w-2.5 h-2.5 flex-shrink-0" />
            ) : (
              <span className="text-[10px] leading-none">•</span>
            )}
            <span className="truncate">{item.label}</span>
          </div>
        ))}
      </div>

      {/* Bottom row: Pinned client keyword chips */}
      {state.keywords.length > 0 && (
        <div className="flex items-center gap-1 flex-wrap pt-0.5">
          {state.keywords.map((kw) => (
            <span
              key={kw}
              className="px-1.5 py-0.5 rounded bg-muted/60 text-foreground/90 border border-border/40 text-[9px] font-medium"
            >
              {kw}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
