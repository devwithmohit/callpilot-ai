import { useMemo, useState } from "react";
import { ChatConversation } from "@/types";
import { Markdown, Switch, CopyButton, Button, Input } from "@/components";
import { parseStructuredLiveResponse } from "@/lib/sales-hud";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  Loader2,
  MessageSquareTextIcon,
  SearchIcon,
  SparklesIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type RefinementKind = "shorter" | "natural" | "confident" | "simplify";

type Props = {
  lastTranscription: string;
  lastAIResponse: string;
  isAIProcessing: boolean;
  conversation: ChatConversation;
  conversationMode: boolean;
  setConversationMode: (mode: boolean) => void;
  onRefine?: (kind: RefinementKind) => void;
};

export const ResultsSection = ({
  lastTranscription,
  lastAIResponse,
  isAIProcessing,
  conversation,
  conversationMode,
  setConversationMode,
  onRefine,
}: Props) => {
  const [showWhy, setShowWhy] = useState(false);
  const [showAlternative, setShowAlternative] = useState(false);
  const [showTechnical, setShowTechnical] = useState(false);
  const [showBusiness, setShowBusiness] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [transcriptQuery, setTranscriptQuery] = useState("");

  const hasResponse = Boolean(lastAIResponse || isAIProcessing);
  const structured = useMemo(
    () => parseStructuredLiveResponse(lastAIResponse),
    [lastAIResponse]
  );
  const isStructured = Boolean(structured.sayThis || structured.askNext);

  const transcriptMessages = useMemo(() => {
    const q = transcriptQuery.trim().toLowerCase();
    return [...conversation.messages]
      .filter((m) => m.role === "user")
      .sort((a, b) => a.timestamp - b.timestamp)
      .filter((m) => !q || m.content.toLowerCase().includes(q));
  }, [conversation.messages, transcriptQuery]);

  if (!hasResponse && !lastTranscription && transcriptMessages.length === 0) {
    return null;
  }

  const isMac = navigator.platform.toLowerCase().includes("mac");
  const modKey = isMac ? "⌘" : "Ctrl";
  const copyPayload = structured.sayThis || lastAIResponse;

  return (
    <div className="rounded-lg border border-border/60 bg-muted/20 p-2.5 space-y-2.5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <SparklesIcon className="w-3.5 h-3.5 text-primary" />
          <h4 className="text-xs font-semibold">
            {conversationMode ? "Live Guidance & Feed" : "Live Guidance"}
          </h4>
        </div>
        <div className="flex items-center gap-2 select-none">
          <span className="text-[9px] text-muted-foreground/60 bg-muted/50 px-1 rounded">
            {modKey}+K
          </span>
          <Switch
            checked={conversationMode}
            onCheckedChange={setConversationMode}
            className="scale-75"
          />
          {copyPayload && <CopyButton content={copyPayload} />}
        </div>
      </div>

      {/* Latest Heard Line */}
      {lastTranscription && (
        <p className="text-[11px] text-muted-foreground bg-background/50 rounded px-2 py-1 border border-border/40">
          <span className="font-semibold text-foreground/80">Heard:</span>{" "}
          {lastTranscription}
        </p>
      )}

      {/* Active AI Guidance */}
      {hasResponse && (
        <div className="space-y-2">
          {isAIProcessing && !lastAIResponse ? (
            <div className="flex items-center gap-2 py-2">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span className="text-xs text-muted-foreground">
                Crafting response...
              </span>
            </div>
          ) : isStructured ? (
            <div className="space-y-2">
              {structured.sayThis && (
                <div className="rounded-md border border-primary/30 bg-primary/5 p-2.5">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                      Say This
                    </span>
                    <CopyButton content={structured.sayThis} />
                  </div>
                  <p className="text-sm leading-relaxed text-foreground font-medium">
                    {structured.sayThis}
                    {isAIProcessing && (
                      <span className="inline-block w-1.5 h-3.5 bg-primary animate-pulse ml-1 align-middle" />
                    )}
                  </p>
                </div>
              )}

              {structured.askNext && (
                <div className="rounded-md border border-border/50 bg-background/70 p-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-0.5">
                    Ask Next
                  </span>
                  <p className="text-xs leading-relaxed text-foreground/90">
                    {structured.askNext}
                  </p>
                </div>
              )}

              {/* Collapsible Rationale */}
              {structured.whyThisResponse && (
                <div className="rounded border border-border/40 bg-background/40">
                  <button
                    type="button"
                    onClick={() => setShowWhy((prev) => !prev)}
                    className="w-full flex items-center justify-between px-2 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    <span>WHY THIS RESPONSE?</span>
                    {showWhy ? (
                      <ChevronUpIcon className="w-3 h-3" />
                    ) : (
                      <ChevronDownIcon className="w-3 h-3" />
                    )}
                  </button>
                  {showWhy && (
                    <div className="px-2 pb-2 text-[11px] text-muted-foreground">
                      {structured.whyThisResponse}
                    </div>
                  )}
                </div>
              )}

              {/* Collapsible Alternative */}
              {structured.alternativeResponse && (
                <div className="rounded border border-border/40 bg-background/40">
                  <button
                    type="button"
                    onClick={() => setShowAlternative((prev) => !prev)}
                    className="w-full flex items-center justify-between px-2 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    <span>ALTERNATIVE RESPONSE</span>
                    {showAlternative ? (
                      <ChevronUpIcon className="w-3 h-3" />
                    ) : (
                      <ChevronDownIcon className="w-3 h-3" />
                    )}
                  </button>
                  {showAlternative && (
                    <div className="px-2 pb-2 text-[11px] text-muted-foreground flex items-start justify-between gap-2">
                      <span>{structured.alternativeResponse}</span>
                      <CopyButton content={structured.alternativeResponse} />
                    </div>
                  )}
                </div>
              )}

              {/* Collapsible Technical Explanation */}
              {structured.technicalExplanation && (
                <div className="rounded border border-border/40 bg-background/40">
                  <button
                    type="button"
                    onClick={() => setShowTechnical((prev) => !prev)}
                    className="w-full flex items-center justify-between px-2 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    <span>TECHNICAL EXPLANATION</span>
                    {showTechnical ? (
                      <ChevronUpIcon className="w-3 h-3" />
                    ) : (
                      <ChevronDownIcon className="w-3 h-3" />
                    )}
                  </button>
                  {showTechnical && (
                    <div className="px-2 pb-2 text-[11px] text-muted-foreground">
                      {structured.technicalExplanation}
                    </div>
                  )}
                </div>
              )}

              {/* Collapsible Business Context */}
              {structured.businessContext && (
                <div className="rounded border border-border/40 bg-background/40">
                  <button
                    type="button"
                    onClick={() => setShowBusiness((prev) => !prev)}
                    className="w-full flex items-center justify-between px-2 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    <span>BUSINESS CONTEXT</span>
                    {showBusiness ? (
                      <ChevronUpIcon className="w-3 h-3" />
                    ) : (
                      <ChevronDownIcon className="w-3 h-3" />
                    )}
                  </button>
                  {showBusiness && (
                    <div className="px-2 pb-2 text-[11px] text-muted-foreground">
                      {structured.businessContext}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="prose prose-sm max-w-none dark:prose-invert">
              <Markdown>{structured.rawFallback || lastAIResponse}</Markdown>
              {isAIProcessing && (
                <span className="inline-block w-2 h-4 bg-primary animate-pulse ml-1 align-middle" />
              )}
            </div>
          )}

          {/* Attached Response Controls Bar */}
          {lastAIResponse && !isAIProcessing && onRefine && (
            <div className="flex items-center gap-1 flex-wrap pt-1">
              <Button
                size="sm"
                variant="outline"
                className="h-6 text-[10px] px-2"
                onClick={() => onRefine("shorter")}
              >
                Make shorter
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-6 text-[10px] px-2"
                onClick={() => onRefine("natural")}
              >
                Make more natural
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-6 text-[10px] px-2"
                onClick={() => onRefine("confident")}
              >
                More confident
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-6 text-[10px] px-2"
                onClick={() => onRefine("simplify")}
              >
                Simplify English
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Collapsed-by-default Searchable Live Transcript */}
      {conversation.messages.some((m) => m.role === "user") && (
        <div className="pt-1.5 border-t border-border/40">
          <button
            type="button"
            onClick={() => setShowTranscript((prev) => !prev)}
            className="w-full flex items-center justify-between text-[11px] font-medium text-muted-foreground hover:text-foreground py-1"
          >
            <span className="flex items-center gap-1.5">
              <MessageSquareTextIcon className="w-3.5 h-3.5" />
              Live Transcript (
              {conversation.messages.filter((m) => m.role === "user").length})
            </span>
            {showTranscript ? (
              <ChevronUpIcon className="w-3.5 h-3.5" />
            ) : (
              <ChevronDownIcon className="w-3.5 h-3.5" />
            )}
          </button>

          {showTranscript && (
            <div className="mt-1.5 space-y-2">
              <div className="relative">
                <SearchIcon className="w-3 h-3 text-muted-foreground absolute left-2 top-2" />
                <Input
                  value={transcriptQuery}
                  onChange={(e) => setTranscriptQuery(e.target.value)}
                  placeholder="Search transcript..."
                  className="h-7 pl-6 text-[11px]"
                />
              </div>
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                {transcriptMessages.map((msg, idx) => {
                  const isYou = msg.source === "user";
                  const time = new Date(msg.timestamp).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  });
                  return (
                    <div
                      key={msg.id || idx}
                      className={cn(
                        "rounded p-1.5 text-[11px] border",
                        isYou
                          ? "bg-emerald-500/5 border-emerald-500/20"
                          : "bg-primary/5 border-primary/20"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span
                          className={cn(
                            "text-[9px] font-bold uppercase",
                            isYou ? "text-emerald-500" : "text-primary"
                          )}
                        >
                          {isYou ? "[You]" : "[Client]"}
                        </span>
                        <span className="text-[9px] text-muted-foreground">
                          {time}
                        </span>
                      </div>
                      <p className="text-foreground/90 leading-snug">
                        {msg.content.replace(/^\[(Client|You)\]:\s*/i, "")}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
