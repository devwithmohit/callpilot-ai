import { useEffect, useState } from "react";
import { PageLayout } from "@/layouts";
import {
  Badge,
  Button,
  Card,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@/components";
import {
  deleteClientOpportunity,
  getMyPlaybook,
  listClientMemories,
  listClientOpportunities,
  shouldUsePluelyAPI,
  upsertClientOpportunity,
} from "@/lib";
import { fetchAIResponse } from "@/lib/functions";
import { useApp } from "@/contexts";
import {
  buildSolutionAssessmentPrompt,
  classifyOpportunity,
  parseSolutionAssessment15,
} from "@/lib/intelligence";
import {
  ClientMemoryRecord,
  DEFAULT_MY_PLAYBOOK,
  MyPlaybook,
  OpportunityRecord,
} from "@/lib/sales-hud";
import {
  LightbulbIcon,
  Loader2Icon,
  SparklesIcon,
  Trash2Icon,
} from "lucide-react";

const CATEGORY_BADGES: Record<
  OpportunityRecord["category"],
  { label: string; className: string }
> = {
  direct_fit: {
    label: "Direct Service Fit",
    className: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30",
  },
  partial_fit: {
    label: "Partial Service Fit",
    className: "bg-sky-500/15 text-sky-500 border-sky-500/30",
  },
  new_opportunity: {
    label: "New Business Opportunity",
    className: "bg-amber-500/15 text-amber-500 border-amber-500/30",
  },
  outside_capabilities: {
    label: "Outside Capabilities",
    className: "bg-red-500/15 text-red-500 border-red-500/30",
  },
};

export default function Opportunities() {
  const { selectedAIProvider, allAiProviders } = useApp();
  const [clients, setClients] = useState<ClientMemoryRecord[]>([]);
  const [playbook, setPlaybook] = useState<MyPlaybook>({
    ...DEFAULT_MY_PLAYBOOK,
  });
  const [opportunities, setOpportunities] = useState<OpportunityRecord[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [problemStatement, setProblemStatement] = useState("");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  const loadAll = async () => {
    const [cls, pb, opps] = await Promise.all([
      listClientMemories().catch(() => []),
      getMyPlaybook().catch(() => ({ ...DEFAULT_MY_PLAYBOOK })),
      listClientOpportunities().catch(() => []),
    ]);
    setClients(cls);
    setPlaybook(pb);
    setOpportunities(opps);
    if (cls.length > 0 && !selectedClientId) {
      setSelectedClientId(cls[0].id);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const liveClassification = problemStatement.trim()
    ? classifyOpportunity(problemStatement, playbook)
    : null;

  const handleAnalyzeAndSave = async () => {
    if (!selectedClientId || !problemStatement.trim()) {
      setError("Select a client and enter a problem statement first.");
      return;
    }
    setError("");
    setGenerating(true);

    try {
      const classification = classifyOpportunity(problemStatement, playbook);
      const client = clients.find((c) => c.id === selectedClientId);
      const clientCtx = client
        ? `${client.clientName} (${client.clientCompany}) — ${client.industry}, Stack: ${client.existingTechStack || "Unknown"}`
        : "";

      let assessment: OpportunityRecord["assessment"] = {
        problemStatement,
        feasibilityAssessment: classification.rationale,
      };

      const usePluelyAPI = await shouldUsePluelyAPI();
      const provider = allAiProviders.find(
        (p) => p.id === selectedAIProvider.provider
      );

      if (usePluelyAPI || provider) {
        const prompt = buildSolutionAssessmentPrompt({
          problemStatement,
          clientContext: clientCtx,
          playbook,
        });
        let raw = "";
        for await (const chunk of fetchAIResponse({
          provider: usePluelyAPI ? undefined : provider,
          selectedProvider: selectedAIProvider,
          systemPrompt: prompt,
          history: [],
          userMessage: "Generate the 15-point solution feasibility assessment JSON.",
          imagesBase64: [],
          maxTokens: 900,
          skipResponseSettings: true,
        })) {
          raw += chunk;
        }
        assessment = parseSolutionAssessment15(raw);
      }

      await upsertClientOpportunity({
        id: `opp_${Date.now()}`,
        clientId: selectedClientId,
        title:
          title.trim() ||
          assessment.proposedProductOrService ||
          problemStatement.slice(0, 60),
        category: classification.category,
        problemStatement,
        proposedSolution: assessment.proposedProductOrService || "",
        feasibilityStatus:
          classification.category === "direct_fit"
            ? "viable"
            : classification.category === "partial_fit"
              ? "partial_fit"
              : classification.category === "outside_capabilities"
                ? "out_of_scope"
                : "needs_discovery",
        commercialValue: assessment.scopeConsiderations || "",
        assessment,
        nextStep:
          assessment.questionsBeforeEstimating?.[0] || classification.guidance,
      });

      setTitle("");
      setProblemStatement("");
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Failed to analyze opportunity.");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <PageLayout
      title="Opportunities & Solution Intelligence"
      description="Classify client problems (Direct Fit, Partial Fit, New Business Opportunity, Outside Capabilities) and generate 15-point feasibility assessments."
    >
      <div className="space-y-6 pb-8">
        <Card className="p-4 space-y-3 shadow-none">
          <h3 className="text-sm font-semibold flex items-center gap-1.5">
            <LightbulbIcon className="w-4 h-4 text-primary" />
            Discover & Evaluate Opportunity
          </h3>
          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Client</Label>
              <Select
                value={selectedClientId}
                onValueChange={setSelectedClientId}
              >
                <SelectTrigger className="text-xs">
                  <SelectValue placeholder="Select client..." />
                </SelectTrigger>
                <SelectContent>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.clientName || c.clientCompany}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Opportunity Title (optional)</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Automated Invoice Reconciliation"
                className="text-xs"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Client Problem / New Need</Label>
            <Textarea
              value={problemStatement}
              onChange={(e) => setProblemStatement(e.target.value)}
              placeholder="Describe the client's problem, workflow bottleneck, or new product idea..."
              className="min-h-[84px] text-xs"
            />
          </div>

          {liveClassification && (
            <div className="rounded border border-border/60 bg-muted/30 p-2.5 text-xs space-y-1">
              <div className="flex items-center gap-2">
                <Badge
                  className={CATEGORY_BADGES[liveClassification.category].className}
                >
                  {liveClassification.label}
                </Badge>
                <span className="text-muted-foreground">
                  {liveClassification.rationale}
                </span>
              </div>
              <p className="text-[11px] text-foreground/80">
                <strong>Recommended Approach:</strong> {liveClassification.guidance}
              </p>
            </div>
          )}

          <Button
            size="sm"
            onClick={handleAnalyzeAndSave}
            disabled={generating || !selectedClientId || !problemStatement.trim()}
            className="gap-1.5"
          >
            {generating ? (
              <Loader2Icon className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <SparklesIcon className="w-3.5 h-3.5" />
            )}
            Run 15-Point Feasibility Assessment & Save
          </Button>
        </Card>

        {/* Saved Opportunities */}
        <div className="space-y-3">
          {opportunities.length === 0 ? (
            <Card className="p-4 text-xs text-muted-foreground shadow-none">
              No opportunities evaluated yet.
            </Card>
          ) : (
            opportunities.map((opp) => {
              const client = clients.find((c) => c.id === opp.clientId);
              const badge = CATEGORY_BADGES[opp.category];
              const a = opp.assessment || {};
              return (
                <Card key={opp.id} className="p-4 space-y-2.5 shadow-none">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-semibold">{opp.title}</h4>
                        <Badge className={badge.className}>{badge.label}</Badge>
                        {client && (
                          <Badge variant="outline" className="text-[10px]">
                            {client.clientName || client.clientCompany}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {opp.problemStatement}
                      </p>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-destructive h-7 w-7"
                      onClick={async () => {
                        await deleteClientOpportunity(opp.id);
                        await loadAll();
                      }}
                    >
                      <Trash2Icon className="w-3.5 h-3.5" />
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs pt-2 border-t border-border/40">
                    {a.proposedProductOrService && (
                      <div>
                        <span className="font-semibold">Proposed Solution: </span>
                        {a.proposedProductOrService}
                      </div>
                    )}
                    {a.suggestedArchitecture && (
                      <div>
                        <span className="font-semibold">Architecture: </span>
                        {a.suggestedArchitecture}
                      </div>
                    )}
                    {a.feasibilityAssessment && (
                      <div>
                        <span className="font-semibold">Feasibility: </span>
                        {a.feasibilityAssessment}
                      </div>
                    )}
                    {a.unknownRequirements && a.unknownRequirements.length > 0 && (
                      <div>
                        <span className="font-semibold">Unknown Requirements: </span>
                        {a.unknownRequirements.join("; ")}
                      </div>
                    )}
                    {a.questionsBeforeEstimating &&
                      a.questionsBeforeEstimating.length > 0 && (
                        <div className="md:col-span-2">
                          <span className="font-semibold">
                            Questions Before Estimating:{" "}
                          </span>
                          {a.questionsBeforeEstimating.join(" | ")}
                        </div>
                      )}
                  </div>
                </Card>
              );
            })
          )}
        </div>
      </div>
    </PageLayout>
  );
}
