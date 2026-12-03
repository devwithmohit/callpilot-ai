import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { PageLayout } from "@/layouts";
import {
  Badge,
  Button,
  Card,
  CopyButton,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from "@/components";
import {
  addClientInteraction,
  deleteClientCommitment,
  deleteClientInteraction,
  deleteClientMemory,
  deleteDraftMessage,
  listClientCommitments,
  listClientInteractions,
  listClientMemories,
  listClientOpportunities,
  listDraftMessages,
  safeLocalStorage,
  saveDraftMessage,
  saveResearchRecord,
  upsertClientCommitment,
  upsertClientMemory,
} from "@/lib";
import {
  buildSafeIndustryQuery,
  generatePreCallBrief,
  parseImportedFile,
  runSelectiveWebResearch,
  type ImportedInteractionItem,
} from "@/lib/intelligence";
import {
  ClientCommitment,
  ClientInteraction,
  ClientMemoryRecord,
  DEFAULT_PRE_CALL_CONTEXT,
  DraftMessage,
  InteractionSourceType,
  OpportunityRecord,
  ResearchRecord,
  SALES_PRECALL_STORAGE_KEY,
} from "@/lib/sales-hud";
import {
  CheckCircle2Icon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  FileUpIcon,
  GlobeIcon,
  PhoneCallIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  UserIcon,
} from "lucide-react";
import moment from "moment";
import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";

const EMPTY_CLIENT: Omit<ClientMemoryRecord, "id" | "updatedAt"> = {
  clientName: "",
  clientCompany: "",
  designation: "",
  country: "",
  timezone: "",
  businessModel: "",
  website: "",
  linkedinUrl: "",
  industry: "",
  clientRole: "",
  companyServices: "",
  businessObjectives: "",
  currentWorkflows: "",
  existingTechStack: "",
  operationalChallenges: "",
  constraints: "",
  automationOpportunities: "",
  competitors: "",
  businessPriorities: "",
  communicationPreferences: "",
  discussedTopics: "",
  relationshipContext: "",
  questionsConcerns: "",
  dealStage: "1",
  previousMeetingOutcomes: "",
  opportunityStatus: "Unknown",
  proposedSolutions: "",
  technicalFeasibility: "",
  commercialValue: "",
  unknownRequirements: "",
  followUpActions: "",
  whyWeReachedOut: "",
  initialContext: "",
  clientPainPoints: "",
  clientRequirements: "",
  budgetInfo: "",
  decisionAuthority: "",
  previousObjections: "",
  clientInterests: "",
  myPreviousCommitments: "",
  clientExecutionNotes: "",
  lastConversationSummary: "",
  callGoal: "",
};

type ClientFieldKey = keyof typeof EMPTY_CLIENT;

const CLIENT_FIELDS: Array<{
  key: ClientFieldKey;
  label: string;
  placeholder: string;
  multiline?: boolean;
}> = [
  { key: "clientName", label: "Client Name", placeholder: "e.g., Sarah Jenkins" },
  { key: "clientCompany", label: "Company", placeholder: "e.g., Acme Logistics" },
  { key: "designation", label: "Designation", placeholder: "VP Engineering, Founder..." },
  { key: "industry", label: "Industry", placeholder: "SaaS, Logistics, FinTech..." },
  { key: "country", label: "Country", placeholder: "USA, UK, UAE..." },
  { key: "timezone", label: "Time Zone", placeholder: "EST / UTC-5" },
  { key: "businessModel", label: "Business Model", placeholder: "B2B SaaS, Marketplace..." },
  { key: "website", label: "Website", placeholder: "https://..." },
  { key: "linkedinUrl", label: "LinkedIn URL", placeholder: "https://linkedin.com/in/..." },
  { key: "callGoal", label: "Meeting / Call Goal", placeholder: "Agree on 2-week paid discovery" },
  { key: "existingTechStack", label: "Existing Tech Stack", placeholder: "React, Node, Postgres, HubSpot..." },
  { key: "budgetInfo", label: "Budget Info", placeholder: "$8k-$15k pilot..." },
  { key: "decisionAuthority", label: "Decision Authority", placeholder: "Final signer / CTO sign-off..." },
  { key: "communicationPreferences", label: "Communication Preferences", placeholder: "Direct, concise, bullet-first..." },
  { key: "whyWeReachedOut", label: "Why We Reached Out", placeholder: "Inbound inquiry / Referral...", multiline: true },
  { key: "clientPainPoints", label: "Pain Points & Operational Challenges", placeholder: "Manual CSV work, slow onboarding...", multiline: true },
  { key: "clientRequirements", label: "Requirements & Constraints", placeholder: "SOC2, HubSpot sync, timeline constraints...", multiline: true },
  { key: "previousObjections", label: "Previous Objections & Concerns", placeholder: "Pricing, onboarding timeline...", multiline: true },
  { key: "myPreviousCommitments", label: "Commitments Made", placeholder: "Send architecture diagram by Friday...", multiline: true },
  { key: "unknownRequirements", label: "Unknown Requirements", placeholder: "API rate limits, SSO provider...", multiline: true },
  { key: "lastConversationSummary", label: "Last Conversation Summary", placeholder: "Auto-updated after End Call & Analyze...", multiline: true },
  { key: "clientExecutionNotes", label: "Running Execution Notes", placeholder: "Timestamped notes across calls...", multiline: true },
];

export default function Clients() {
  const { clientId: routeClientId } = useParams<{ clientId?: string }>();
  const [clients, setClients] = useState<ClientMemoryRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [form, setForm] = useState<Omit<ClientMemoryRecord, "id" | "updatedAt">>({
    ...EMPTY_CLIENT,
  });
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);

  // Scoped Layer 3 state
  const [interactions, setInteractions] = useState<ClientInteraction[]>([]);
  const [opportunities, setOpportunities] = useState<OpportunityRecord[]>([]);
  const [commitments, setCommitments] = useState<ClientCommitment[]>([]);
  const [drafts, setDrafts] = useState<DraftMessage[]>([]);
  const [briefExpanded, setBriefExpanded] = useState(false);
  const [researchResults, setResearchResults] = useState<ResearchRecord[]>([]);
  const [researching, setResearching] = useState(false);

  // Review-before-save Omnichannel Import state
  const [pendingImports, setPendingImports] = useState<ImportedInteractionItem[]>([]);
  const [importSourceOverride, setImportSourceOverride] = useState<
    "auto" | InteractionSourceType
  >("auto");
  const selectionGenRef = useRef(0);
  const [noteSourceType, setNoteSourceType] =
    useState<InteractionSourceType>("manual_note");
  const [noteSender, setNoteSender] = useState("");
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");

  // Commitments & Drafts
  const [newCommitmentDesc, setNewCommitmentDesc] = useState("");
  const [newCommitmentOwner, setNewCommitmentOwner] = useState<"me" | "client">("me");
  const [draftChannel, setDraftChannel] = useState<"email" | "whatsapp" | "linkedin">("email");
  const [draftSubject, setDraftSubject] = useState("");
  const [draftBody, setDraftBody] = useState("");

  const [activeOverlayClientId, setActiveOverlayClientId] = useState<string>(
    () => {
      try {
        const raw = safeLocalStorage.getItem(SALES_PRECALL_STORAGE_KEY);
        return raw ? JSON.parse(raw).activeClientId || "" : "";
      } catch {
        return "";
      }
    }
  );

  const loadClients = async () => {
    const records = await listClientMemories();
    setClients(records);
    return records;
  };

  const loadClientScopedData = async (clientId: string) => {
    const gen = ++selectionGenRef.current;
    if (!clientId) {
      setInteractions([]);
      setOpportunities([]);
      setCommitments([]);
      setDrafts([]);
      return;
    }
    const [ints, opps, comms, drs] = await Promise.all([
      listClientInteractions(clientId, 50).catch(() => []),
      listClientOpportunities(clientId).catch(() => []),
      listClientCommitments(clientId).catch(() => []),
      listDraftMessages(clientId).catch(() => []),
    ]);
    if (selectionGenRef.current !== gen) return;
    setInteractions(ints);
    setOpportunities(opps);
    setCommitments(comms);
    setDrafts(drs);
  };

  useEffect(() => {
    loadClients().then((records) => {
      if (routeClientId) {
        const match = records.find((c) => c.id === routeClientId);
        if (match) {
          selectRecord(match);
          return;
        }
      }
      if (records.length > 0 && !selectedId) {
        selectRecord(records[0]);
      }
    });
  }, [routeClientId]);

  const selectRecord = (record: ClientMemoryRecord) => {
    setSelectedId(record.id);
    const { id: _id, updatedAt: _u, ...rest } = record;
    setForm({ ...EMPTY_CLIENT, ...rest });
    setPendingImports([]);
    setResearchResults([]);
    loadClientScopedData(record.id);
  };

  const handleNewClient = () => {
    setSelectedId("");
    setForm({ ...EMPTY_CLIENT });
    setInteractions([]);
    setOpportunities([]);
    setCommitments([]);
    setDrafts([]);
    setPendingImports([]);
  };

  const handleSave = async () => {
    if (!form.clientName.trim() && !form.clientCompany.trim()) return;
    setSaving(true);
    try {
      const saved = await upsertClientMemory({
        ...form,
        id: selectedId || `client_${Date.now()}`,
        updatedAt: Date.now(),
      });
      await loadClients();
      setSelectedId(saved.id);
      await loadClientScopedData(saved.id);
      emit("callpilot:data-updated", { scope: "client" }).catch(() => {});
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteClientMemory(id);
    const remaining = await loadClients();
    if (selectedId === id) {
      if (remaining.length > 0) selectRecord(remaining[0]);
      else handleNewClient();
    }
  };

  const handleSetActiveForCall = async (
    client: ClientMemoryRecord,
    openOverlay = false
  ) => {
    let existing = { ...DEFAULT_PRE_CALL_CONTEXT };
    try {
      const raw = safeLocalStorage.getItem(SALES_PRECALL_STORAGE_KEY);
      if (raw) existing = { ...existing, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    const next = {
      ...existing,
      activeClientId: client.id,
      clientNameCompany: [client.clientName, client.clientCompany]
        .filter(Boolean)
        .join(" — "),
      whyWeReachedOut: client.whyWeReachedOut,
      clientPainPoints: client.clientPainPoints,
      callObjective: client.callGoal,
      clientExecutionNotes: client.clientExecutionNotes,
    };
    safeLocalStorage.setItem(SALES_PRECALL_STORAGE_KEY, JSON.stringify(next));
    setActiveOverlayClientId(client.id);
    emit("callpilot:data-updated", { scope: "client" }).catch(() => {});
    if (openOverlay) {
      await invoke("show_main_window", { hideDashboard: true }).catch(() => {});
    }
  };

  const handleFileImportPreview = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (!selectedId || !e.target.files?.length) return;
    const files = Array.from(e.target.files);
    const staged: ImportedInteractionItem[] = [];
    for (const file of files) {
      const parsedItems = await parseImportedFile(
        file,
        importSourceOverride === "auto" ? undefined : importSourceOverride
      );
      staged.push(...parsedItems);
    }
    setPendingImports((prev) => [...prev, ...staged]);
    e.target.value = "";
  };

  const handleApprovePendingImports = async () => {
    if (!selectedId || pendingImports.length === 0) return;
    for (const item of pendingImports) {
      await addClientInteraction({
        id: `int_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        clientId: selectedId,
        sourceType: item.sourceType,
        sender: item.sender,
        title: item.title,
        content: item.content,
        confidence: "high",
        verificationStatus: "client_statement",
        sourceRef: item.sourceRef,
        occurredAt: item.occurredAt,
      });
    }
    setPendingImports([]);
    await loadClientScopedData(selectedId);
  };

  const handleAddManualInteraction = async () => {
    if (!selectedId || !noteContent.trim()) return;
    await addClientInteraction({
      id: `int_${Date.now()}`,
      clientId: selectedId,
      sourceType: noteSourceType,
      sender: noteSender.trim() || "Manual Entry",
      title: noteTitle.trim() || `${noteSourceType} note`,
      content: noteContent.trim(),
      confidence: "high",
      verificationStatus: "client_statement",
      sourceRef: "manual",
      occurredAt: Date.now(),
    });
    setNoteSender("");
    setNoteTitle("");
    setNoteContent("");
    await loadClientScopedData(selectedId);
  };

  const handleAddCommitment = async () => {
    if (!selectedId || !newCommitmentDesc.trim()) return;
    await upsertClientCommitment({
      id: `comm_${Date.now()}`,
      clientId: selectedId,
      conversationId: "",
      owner: newCommitmentOwner,
      description: newCommitmentDesc.trim(),
      status: "pending",
      dueDate: "",
    });
    setNewCommitmentDesc("");
    await loadClientScopedData(selectedId);
  };

  const handleSaveDraft = async () => {
    if (!selectedId || !draftBody.trim()) return;
    await saveDraftMessage({
      id: `draft_${Date.now()}`,
      clientId: selectedId,
      channel: draftChannel,
      subject: draftSubject.trim(),
      body: draftBody.trim(),
      status: "draft",
    });
    setDraftSubject("");
    setDraftBody("");
    await loadClientScopedData(selectedId);
  };

  const handleIndustryResearch = async () => {
    if (!selectedId) return;
    const clientObj: ClientMemoryRecord = {
      ...form,
      id: selectedId,
      updatedAt: Date.now(),
    };
    const safeQuery = buildSafeIndustryQuery(clientObj);
    if (!safeQuery.trim()) return;
    setResearching(true);
    try {
      const recs = await runSelectiveWebResearch({
        query: safeQuery,
        client: clientObj,
      });
      setResearchResults(recs);
      for (const r of recs) {
        await saveResearchRecord(r).catch(() => {});
      }
    } finally {
      setResearching(false);
    }
  };

  const preCallBrief = useMemo(() => {
    if (!selectedId) return null;
    return generatePreCallBrief({
      client: { ...form, id: selectedId, updatedAt: Date.now() },
      interactions,
      commitments,
    });
  }, [selectedId, form, interactions, commitments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) =>
      [c.clientName, c.clientCompany, c.industry, c.clientPainPoints]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [clients, search]);

  return (
    <PageLayout
      title="Clients — Living Workspace"
      description="5-tab per-client workspace: Pre-Call Brief, Living Memory, Unified Conversations, Opportunities, and Commitments."
      rightSlot={
        <Button size="sm" onClick={handleNewClient} className="gap-1.5">
          <PlusIcon className="w-3.5 h-3.5" />
          New Client
        </Button>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pb-8">
        {/* Left List */}
        <div className="lg:col-span-4 space-y-3">
          <div className="relative">
            <SearchIcon className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search clients..."
              className="pl-8 text-xs"
            />
          </div>

          <div className="space-y-2">
            {filtered.length === 0 ? (
              <Card className="p-4 text-xs text-muted-foreground shadow-none">
                No client profiles yet. Create one on the right.
              </Card>
            ) : (
              filtered.map((c) => {
                const isSelected = c.id === selectedId;
                const isActiveOverlay = c.id === activeOverlayClientId;
                return (
                  <Card
                    key={c.id}
                    onClick={() => selectRecord(c)}
                    className={`p-3 cursor-pointer shadow-none transition-colors ${
                      isSelected
                        ? "border-primary bg-primary/5"
                        : "hover:bg-muted/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <UserIcon className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                          <p className="text-xs font-semibold truncate">
                            {c.clientName || "Unnamed Client"}
                          </p>
                        </div>
                        {c.clientCompany && (
                          <p className="text-[11px] text-muted-foreground truncate">
                            {c.clientCompany}
                            {c.designation || c.clientRole
                              ? ` · ${c.designation || c.clientRole}`
                              : ""}
                          </p>
                        )}
                      </div>
                      {isActiveOverlay && (
                        <Badge className="text-[9px] bg-emerald-500/15 text-emerald-500 border-emerald-500/30">
                          Active Call
                        </Badge>
                      )}
                    </div>
                  </Card>
                );
              })
            )}
          </div>
        </div>

        {/* Right 5-Tab Workspace */}
        <div className="lg:col-span-8 space-y-4">
          <Card className="p-4 space-y-4 shadow-none">
            <div className="flex items-center justify-between gap-2 flex-wrap border-b border-border/50 pb-3">
              <div>
                <h3 className="text-sm font-semibold">
                  {selectedId
                    ? form.clientName || form.clientCompany || "Edit Client"
                    : "New Client Profile"}
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Strict per-client SQLite isolation across calls, imports, and drafts.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {selectedId && (
                  <>
                    <Button
                      size="sm"
                      variant={
                        activeOverlayClientId === selectedId
                          ? "secondary"
                          : "outline"
                      }
                      className="gap-1.5 text-xs"
                      onClick={() => {
                        const found = clients.find((c) => c.id === selectedId);
                        if (found) handleSetActiveForCall(found, false);
                      }}
                    >
                      {activeOverlayClientId === selectedId ? (
                        <CheckIcon className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <PhoneCallIcon className="w-3.5 h-3.5" />
                      )}
                      {activeOverlayClientId === selectedId
                        ? "Active in Overlay"
                        : "Set Active Client"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() => handleDelete(selectedId)}
                    >
                      <Trash2Icon className="w-3.5 h-3.5" />
                    </Button>
                  </>
                )}
                <Button
                  size="sm"
                  onClick={handleSave}
                  disabled={
                    saving ||
                    (!form.clientName.trim() && !form.clientCompany.trim())
                  }
                >
                  {saving ? "Saving..." : "Save Client"}
                </Button>
              </div>
            </div>

            <Tabs defaultValue={selectedId ? "overview" : "memory"} className="w-full">
              <TabsList className="grid grid-cols-5 w-full">
                <TabsTrigger value="overview" className="text-xs" disabled={!selectedId}>
                  Overview
                </TabsTrigger>
                <TabsTrigger value="memory" className="text-xs">
                  Memory
                </TabsTrigger>
                <TabsTrigger
                  value="conversations"
                  className="text-xs"
                  disabled={!selectedId}
                >
                  Conversations ({interactions.length})
                </TabsTrigger>
                <TabsTrigger
                  value="opportunities"
                  className="text-xs"
                  disabled={!selectedId}
                >
                  Opportunities ({opportunities.length})
                </TabsTrigger>
                <TabsTrigger
                  value="commitments"
                  className="text-xs"
                  disabled={!selectedId}
                >
                  Commitments ({commitments.length})
                </TabsTrigger>
              </TabsList>

              {/* Tab 1: Overview & Adaptive Pre-Call Brief */}
              <TabsContent value="overview" className="pt-3 space-y-3 text-xs">
                {preCallBrief && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">
                          {preCallBrief.isReturningClient
                            ? "Returning Client"
                            : "First-Time Contact"}
                        </Badge>
                        <span className="text-muted-foreground">
                          {preCallBrief.clientBackground}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs gap-1"
                          disabled={researching}
                          onClick={handleIndustryResearch}
                        >
                          <GlobeIcon className="w-3 h-3" />
                          {researching ? "Researching..." : "Anonymized Research"}
                        </Button>
                        <Button
                          size="sm"
                          className="h-7 text-xs gap-1"
                          onClick={() => {
                            const found = clients.find((c) => c.id === selectedId);
                            if (found) handleSetActiveForCall(found, true);
                          }}
                        >
                          <PhoneCallIcon className="w-3 h-3" />
                          Launch Prepared Live Call
                        </Button>
                      </div>
                    </div>

                    {/* Concise Default Brief */}
                    <div className="rounded border p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">Pre-Call Meeting Brief</span>
                        <Badge className="text-[9px] bg-emerald-500/15 text-emerald-500">
                          Verified Profile
                        </Badge>
                      </div>
                      <p>
                        <strong>Meeting Objective:</strong>{" "}
                        {preCallBrief.meetingObjective}
                      </p>
                      <p className="text-muted-foreground">
                        <strong>Previous Summary:</strong>{" "}
                        {preCallBrief.previousSummary}
                      </p>
                      <p className="text-muted-foreground">
                        <strong>Rapport Strategy:</strong>{" "}
                        {preCallBrief.rapportStrategy}
                      </p>
                    </div>

                    {/* Progressive Disclosure: Deep Intelligence */}
                    <button
                      type="button"
                      onClick={() => setBriefExpanded((p) => !p)}
                      className="flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      {briefExpanded ? "Hide Deep Intelligence" : "Expand Deep Intelligence (Verified vs. Unverified vs. Inferred)"}
                      {briefExpanded ? (
                        <ChevronUpIcon className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDownIcon className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {briefExpanded && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="rounded border p-3 space-y-1">
                          <div className="flex items-center justify-between">
                            <p className="font-semibold">Known Pain Points</p>
                            <Badge variant="outline" className="text-[9px]">
                              Client Statement
                            </Badge>
                          </div>
                          {preCallBrief.knownPainPoints.length > 0 ? (
                            <ul className="list-disc pl-4 text-muted-foreground">
                              {preCallBrief.knownPainPoints.map((p, i) => (
                                <li key={i}>{p}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-muted-foreground">None documented yet.</p>
                          )}
                        </div>

                        <div className="rounded border p-3 space-y-1">
                          <div className="flex items-center justify-between">
                            <p className="font-semibold">Unanswered / Unknown</p>
                            <Badge variant="outline" className="text-[9px]">
                              Unverified Info
                            </Badge>
                          </div>
                          {preCallBrief.unansweredQuestions.length > 0 ? (
                            <ul className="list-disc pl-4 text-muted-foreground">
                              {preCallBrief.unansweredQuestions.map((q, i) => (
                                <li key={i}>{q}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-muted-foreground">
                              Check budget, authority, and timeline.
                            </p>
                          )}
                        </div>

                        <div className="rounded border p-3 space-y-1">
                          <div className="flex items-center justify-between">
                            <p className="font-semibold">Discovery Questions</p>
                            <Badge variant="outline" className="text-[9px]">
                              AI Inference
                            </Badge>
                          </div>
                          <ul className="list-disc pl-4 text-muted-foreground">
                            {preCallBrief.discoveryQuestions.map((q, i) => (
                              <li key={i}>{q}</li>
                            ))}
                          </ul>
                        </div>

                        <div className="rounded border p-3 space-y-1">
                          <div className="flex items-center justify-between">
                            <p className="font-semibold">Risks & Prior Objections</p>
                            <Badge variant="outline" className="text-[9px]">
                              Verified History
                            </Badge>
                          </div>
                          {preCallBrief.potentialRisks.length > 0 ? (
                            <ul className="list-disc pl-4 text-muted-foreground">
                              {preCallBrief.potentialRisks.map((r, i) => (
                                <li key={i}>{r}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-muted-foreground">No prior objections logged.</p>
                          )}
                        </div>
                      </div>
                    )}

                    {researchResults.length > 0 && (
                      <div className="rounded border border-sky-500/30 bg-sky-500/5 p-3 space-y-2">
                        <p className="font-semibold text-sky-400">
                          Anonymized Public Research (Verified Facts vs. Analysis)
                        </p>
                        {researchResults.map((r) => (
                          <div key={r.id} className="space-y-0.5">
                            <p className="font-medium">
                              {r.sourceTitle}{" "}
                              <span className="text-[10px] text-muted-foreground">
                                ({r.sourceUrl})
                              </span>
                            </p>
                            <p className="text-muted-foreground">
                              {r.supportingEvidence}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </TabsContent>

              {/* Tab 2: Memory (Full Editable Living Profile) */}
              <TabsContent value="memory" className="pt-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {CLIENT_FIELDS.map((field) => (
                    <div
                      key={field.key}
                      className={
                        field.multiline ? "md:col-span-2 space-y-1" : "space-y-1"
                      }
                    >
                      <Label className="text-xs font-medium">{field.label}</Label>
                      {field.multiline ? (
                        <Textarea
                          value={(form[field.key] as string) ?? ""}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              [field.key]: e.target.value,
                            }))
                          }
                          placeholder={field.placeholder}
                          className="min-h-[68px] text-xs"
                        />
                      ) : (
                        <Input
                          value={(form[field.key] as string) ?? ""}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              [field.key]: e.target.value,
                            }))
                          }
                          placeholder={field.placeholder}
                          className="text-xs"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </TabsContent>

              {/* Tab 3: Conversations (Unified Timeline + Review-Before-Save Omnichannel Import) */}
              <TabsContent value="conversations" className="pt-3 space-y-4">
                <div className="rounded border border-dashed p-3 flex items-center justify-between gap-3 flex-wrap">
                  <div className="text-xs">
                    <p className="font-semibold">Omnichannel File Import</p>
                    <p className="text-muted-foreground text-[11px]">
                      LinkedIn .csv, WhatsApp .txt, Email .eml/.txt, .md, .pdf, and .docx (reviewed before saving)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Select
                      value={importSourceOverride}
                      onValueChange={(v) =>
                        setImportSourceOverride(v as "auto" | InteractionSourceType)
                      }
                    >
                      <SelectTrigger className="h-8 w-36 text-xs">
                        <SelectValue placeholder="Source type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto">Auto-detect</SelectItem>
                        <SelectItem value="linkedin">LinkedIn</SelectItem>
                        <SelectItem value="whatsapp">WhatsApp</SelectItem>
                        <SelectItem value="email">Email</SelectItem>
                        <SelectItem value="meeting_note">Meeting Notes</SelectItem>
                        <SelectItem value="imported_doc">Document</SelectItem>
                      </SelectContent>
                    </Select>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-primary text-primary-foreground text-xs font-medium cursor-pointer">
                      <FileUpIcon className="w-3.5 h-3.5" />
                      Choose Files
                      <input
                        type="file"
                        multiple
                        accept=".txt,.md,.eml,.csv,.pdf,.docx"
                        className="hidden"
                        onChange={handleFileImportPreview}
                      />
                    </label>
                  </div>
                </div>

                {/* Review-before-save Extracted Preview */}
                {pendingImports.length > 0 && (
                  <div className="rounded border border-primary/40 bg-primary/5 p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold">
                        Review Extracted Imports ({pendingImports.length}) Before Saving
                      </p>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          onClick={() => setPendingImports([])}
                        >
                          Discard
                        </Button>
                        <Button
                          size="sm"
                          className="h-7 text-xs"
                          onClick={handleApprovePendingImports}
                        >
                          Approve & Save to Client Memory
                        </Button>
                      </div>
                    </div>
                    {pendingImports.map((item, idx) => (
                      <div key={idx} className="rounded border bg-background p-2 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline" className="text-[9px]">
                            {item.sourceType}
                          </Badge>
                          <span className="font-semibold">{item.title}</span>
                          <span className="text-muted-foreground">({item.sender})</span>
                        </div>
                        <p className="text-muted-foreground line-clamp-3 whitespace-pre-wrap">
                          {item.content}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Manual Interaction Entry */}
                <div className="rounded border p-3 space-y-2">
                  <p className="text-xs font-semibold">Add Note / Pasted Conversation</p>
                  <div className="grid grid-cols-3 gap-2">
                    <Select
                      value={noteSourceType}
                      onValueChange={(v) =>
                        setNoteSourceType(v as InteractionSourceType)
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="manual_note">Manual Note</SelectItem>
                        <SelectItem value="email">Email</SelectItem>
                        <SelectItem value="whatsapp">WhatsApp</SelectItem>
                        <SelectItem value="linkedin">LinkedIn</SelectItem>
                        <SelectItem value="meeting_note">Meeting Note</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input
                      value={noteSender}
                      onChange={(e) => setNoteSender(e.target.value)}
                      placeholder="Sender..."
                      className="h-8 text-xs"
                    />
                    <Input
                      value={noteTitle}
                      onChange={(e) => setNoteTitle(e.target.value)}
                      placeholder="Subject / Title..."
                      className="h-8 text-xs"
                    />
                  </div>
                  <Textarea
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Paste email, WhatsApp snippet, LinkedIn DM, or meeting note..."
                    className="min-h-[68px] text-xs"
                  />
                  <Button
                    size="sm"
                    onClick={handleAddManualInteraction}
                    disabled={!noteContent.trim()}
                  >
                    Save to Timeline
                  </Button>
                </div>

                {/* Unified Chronological Timeline */}
                <div className="space-y-2">
                  {interactions.map((item) => (
                    <div
                      key={item.id}
                      className="rounded border p-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant="outline" className="text-[10px]">
                            {item.sourceType}
                          </Badge>
                          <Badge variant="secondary" className="text-[9px]">
                            {item.verificationStatus}
                          </Badge>
                          <span className="font-semibold">
                            {item.title || item.sender}
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            · {moment(item.occurredAt).format("MMM D, YYYY")}
                          </span>
                        </div>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6 text-destructive"
                          onClick={async () => {
                            await deleteClientInteraction(item.id);
                            await loadClientScopedData(selectedId);
                          }}
                        >
                          <Trash2Icon className="w-3 h-3" />
                        </Button>
                      </div>
                      <p className="text-muted-foreground whitespace-pre-wrap line-clamp-4">
                        {item.content}
                      </p>
                    </div>
                  ))}
                </div>
              </TabsContent>

              {/* Tab 4: Opportunities */}
              <TabsContent value="opportunities" className="pt-3 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <p className="text-muted-foreground">
                    Opportunities evaluated for this client.
                  </p>
                  <Button asChild size="sm" variant="outline" className="h-7 text-xs">
                    <Link to="/opportunities">New Feasibility Assessment</Link>
                  </Button>
                </div>
                {opportunities.length === 0 ? (
                  <p className="text-muted-foreground">
                    No opportunities logged for this client yet.
                  </p>
                ) : (
                  opportunities.map((opp) => (
                    <Card key={opp.id} className="p-3 space-y-1 shadow-none">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{opp.title}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {opp.category.replace("_", " ")}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground">{opp.problemStatement}</p>
                      {opp.proposedSolution && (
                        <p>
                          <strong>Proposed:</strong> {opp.proposedSolution}
                        </p>
                      )}
                    </Card>
                  ))
                )}
              </TabsContent>

              {/* Tab 5: Commitments & Draft Approval */}
              <TabsContent value="commitments" className="pt-3 space-y-4">
                <div className="rounded border p-3 space-y-2">
                  <p className="text-xs font-semibold">Pending Commitments</p>
                  <div className="flex items-center gap-2">
                    <Select
                      value={newCommitmentOwner}
                      onValueChange={(v) =>
                        setNewCommitmentOwner(v as "me" | "client")
                      }
                    >
                      <SelectTrigger className="h-8 w-28 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="me">By Me</SelectItem>
                        <SelectItem value="client">By Client</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input
                      value={newCommitmentDesc}
                      onChange={(e) => setNewCommitmentDesc(e.target.value)}
                      placeholder="Add commitment..."
                      className="h-8 text-xs flex-1"
                    />
                    <Button
                      size="sm"
                      onClick={handleAddCommitment}
                      disabled={!newCommitmentDesc.trim()}
                    >
                      Add
                    </Button>
                  </div>
                  <div className="space-y-1.5 pt-1">
                    {commitments.map((cm) => (
                      <div
                        key={cm.id}
                        className="flex items-center justify-between text-xs p-2 rounded bg-muted/30"
                      >
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await upsertClientCommitment({
                                ...cm,
                                status:
                                  cm.status === "completed"
                                    ? "pending"
                                    : "completed",
                              });
                              await loadClientScopedData(selectedId);
                            }}
                          >
                            <CheckCircle2Icon
                              className={`w-4 h-4 ${
                                cm.status === "completed"
                                  ? "text-emerald-500"
                                  : "text-muted-foreground"
                              }`}
                            />
                          </button>
                          <Badge variant="outline" className="text-[9px]">
                            {cm.owner === "me" ? "Me" : "Client"}
                          </Badge>
                          <span
                            className={
                              cm.status === "completed"
                                ? "line-through text-muted-foreground"
                                : ""
                            }
                          >
                            {cm.description}
                          </span>
                        </div>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6 text-destructive"
                          onClick={async () => {
                            await deleteClientCommitment(cm.id);
                            await loadClientScopedData(selectedId);
                          }}
                        >
                          <Trash2Icon className="w-3 h-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded border p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold">
                      Outbound Drafts (Read → Analyze → Draft → User Approval)
                    </p>
                    <Badge variant="outline" className="text-[9px]">
                      Never Auto-Sends
                    </Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Select
                      value={draftChannel}
                      onValueChange={(v) =>
                        setDraftChannel(v as DraftMessage["channel"])
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="email">Email</SelectItem>
                        <SelectItem value="whatsapp">WhatsApp</SelectItem>
                        <SelectItem value="linkedin">LinkedIn</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input
                      value={draftSubject}
                      onChange={(e) => setDraftSubject(e.target.value)}
                      placeholder="Subject..."
                      className="h-8 text-xs col-span-2"
                    />
                  </div>
                  <Textarea
                    value={draftBody}
                    onChange={(e) => setDraftBody(e.target.value)}
                    placeholder="Draft message for review..."
                    className="min-h-[72px] text-xs"
                  />
                  <Button
                    size="sm"
                    onClick={handleSaveDraft}
                    disabled={!draftBody.trim()}
                  >
                    Save Draft for Approval
                  </Button>

                  <div className="space-y-2 pt-2">
                    {drafts.map((d) => (
                      <div
                        key={d.id}
                        className="rounded border p-2.5 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <Badge variant="outline" className="text-[9px]">
                              {d.channel}
                            </Badge>
                            <Badge
                              className={
                                d.status === "approved"
                                  ? "bg-emerald-500/15 text-emerald-500"
                                  : "bg-amber-500/15 text-amber-500"
                              }
                            >
                              {d.status}
                            </Badge>
                            {d.subject && (
                              <span className="font-semibold">{d.subject}</span>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            <CopyButton content={d.body} />
                            {d.status === "draft" && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-6 text-[10px]"
                                onClick={async () => {
                                  await saveDraftMessage({
                                    ...d,
                                    status: "approved",
                                  });
                                  await loadClientScopedData(selectedId);
                                }}
                              >
                                Approve
                              </Button>
                            )}
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-6 w-6 text-destructive"
                              onClick={async () => {
                                await deleteDraftMessage(d.id);
                                await loadClientScopedData(selectedId);
                              }}
                            >
                              <Trash2Icon className="w-3 h-3" />
                            </Button>
                          </div>
                        </div>
                        <p className="text-muted-foreground whitespace-pre-wrap">
                          {d.body}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </Card>
        </div>
      </div>
    </PageLayout>
  );
}
