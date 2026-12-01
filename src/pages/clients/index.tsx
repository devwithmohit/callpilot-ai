import { useEffect, useMemo, useState } from "react";
import { PageLayout } from "@/layouts";
import {
  Badge,
  Button,
  Card,
  Input,
  Label,
  Textarea,
} from "@/components";
import {
  deleteClientMemory,
  listClientMemories,
  upsertClientMemory,
  safeLocalStorage,
} from "@/lib";
import {
  ClientMemoryRecord,
  DEFAULT_PRE_CALL_CONTEXT,
  SALES_PRECALL_STORAGE_KEY,
} from "@/lib/sales-hud";
import {
  CheckIcon,
  PhoneCallIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  UserIcon,
} from "lucide-react";

const EMPTY_CLIENT: Omit<ClientMemoryRecord, "id" | "updatedAt"> = {
  clientName: "",
  clientCompany: "",
  website: "",
  industry: "",
  clientRole: "",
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

const CLIENT_FIELDS: Array<{
  key: keyof typeof EMPTY_CLIENT;
  label: string;
  placeholder: string;
  multiline?: boolean;
}> = [
  { key: "clientName", label: "Client Name", placeholder: "e.g., Sarah Jenkins" },
  { key: "clientCompany", label: "Company", placeholder: "e.g., Acme Logistics" },
  { key: "website", label: "Website", placeholder: "https://..." },
  { key: "industry", label: "Industry", placeholder: "SaaS, Logistics, FinTech..." },
  { key: "clientRole", label: "Client Role / Title", placeholder: "VP Engineering, Founder..." },
  { key: "callGoal", label: "Call Goal", placeholder: "Book technical discovery / Agree on 2-week paid pilot" },
  { key: "whyWeReachedOut", label: "Why We Reached Out", placeholder: "Inbound inquiry / LinkedIn outreach / Referral...", multiline: true },
  { key: "initialContext", label: "Initial Context", placeholder: "Background context before first call...", multiline: true },
  { key: "clientPainPoints", label: "Pain Points", placeholder: "Slow manual ops, high churn, legacy API bottleneck...", multiline: true },
  { key: "clientRequirements", label: "Requirements", placeholder: "Must integrate with HubSpot, Windows desktop support...", multiline: true },
  { key: "budgetInfo", label: "Budget Info", placeholder: "$8k-$15k pilot, Q2 budget approved..." },
  { key: "decisionAuthority", label: "Decision Authority", placeholder: "Final signer / Needs CTO sign-off..." },
  { key: "previousObjections", label: "Previous Objections", placeholder: "Timeline concern, security review...", multiline: true },
  { key: "clientInterests", label: "Client Interests", placeholder: "Interested in AI workflow automation...", multiline: true },
  { key: "myPreviousCommitments", label: "My Previous Commitments", placeholder: "Promised architecture diagram by Thursday...", multiline: true },
  { key: "lastConversationSummary", label: "Last Conversation Summary", placeholder: "Auto-updated after End Call & Analyze...", multiline: true },
  { key: "clientExecutionNotes", label: "Running Execution Notes", placeholder: "Timestamped notes across calls...", multiline: true },
];

export default function Clients() {
  const [clients, setClients] = useState<ClientMemoryRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [form, setForm] = useState<Omit<ClientMemoryRecord, "id" | "updatedAt">>({
    ...EMPTY_CLIENT,
  });
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [activeOverlayClientId, setActiveOverlayClientId] = useState<string>(() => {
    try {
      const raw = safeLocalStorage.getItem(SALES_PRECALL_STORAGE_KEY);
      return raw ? JSON.parse(raw).activeClientId || "" : "";
    } catch {
      return "";
    }
  });

  const loadClients = async () => {
    const records = await listClientMemories();
    setClients(records);
    return records;
  };

  useEffect(() => {
    loadClients().then((records) => {
      if (records.length > 0 && !selectedId) {
        selectRecord(records[0]);
      }
    });
  }, []);

  const selectRecord = (record: ClientMemoryRecord) => {
    setSelectedId(record.id);
    const { id: _id, updatedAt: _u, ...rest } = record;
    setForm(rest);
  };

  const handleNewClient = () => {
    setSelectedId("");
    setForm({ ...EMPTY_CLIENT });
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

  const handleSetActiveForCall = (client: ClientMemoryRecord) => {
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
  };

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
      title="Clients"
      description="Persistent client execution memory across calls. Select a client to load their full context into your live overlay."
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
                            {c.clientRole ? ` · ${c.clientRole}` : ""}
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

        {/* Right Editor */}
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
                  Stored locally in SQLite and injected into live call prompts.
                </p>
              </div>
              <div className="flex items-center gap-2">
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
                        if (found) handleSetActiveForCall(found);
                      }}
                    >
                      {activeOverlayClientId === selectedId ? (
                        <CheckIcon className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <PhoneCallIcon className="w-3.5 h-3.5" />
                      )}
                      {activeOverlayClientId === selectedId
                        ? "Active in Overlay"
                        : "Start Call with Client"}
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {CLIENT_FIELDS.map((field) => (
                <div
                  key={field.key}
                  className={field.multiline ? "md:col-span-2 space-y-1" : "space-y-1"}
                >
                  <Label className="text-xs font-medium">{field.label}</Label>
                  {field.multiline ? (
                    <Textarea
                      value={form[field.key]}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          [field.key]: e.target.value,
                        }))
                      }
                      placeholder={field.placeholder}
                      className="min-h-[70px] text-xs"
                    />
                  ) : (
                    <Input
                      value={form[field.key]}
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
          </Card>
        </div>
      </div>
    </PageLayout>
  );
}
