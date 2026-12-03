import { useEffect, useMemo, useRef, useState } from "react";
import { PageLayout } from "@/layouts";
import {
  Badge,
  Button,
  Card,
  Input,
  Label,
  Textarea,
} from "@/components";
import { getMyPlaybook, saveMyPlaybook, safeLocalStorage } from "@/lib";
import {
  DEFAULT_MY_PLAYBOOK,
  MY_PLAYBOOK_STORAGE_KEY,
  MyPlaybook,
} from "@/lib/sales-hud";
import { CheckIcon, Loader2Icon, SaveIcon } from "lucide-react";
import { emit } from "@tauri-apps/api/event";

type PlaybookFieldKey = Exclude<
  keyof MyPlaybook,
  "id" | "updatedAt" | "myServiceOffer" | "hardScopeLimits" | "proofPoints"
>;

export const PLAYBOOK_FIELDS: Array<{
  key: PlaybookFieldKey;
  label: string;
  placeholder: string;
  multiline?: boolean;
}> = [
  {
    key: "professionalIntro",
    label: "Professional Intro",
    placeholder: "Who you are and how you introduce yourself in 1-2 sentences...",
    multiline: true,
  },
  {
    key: "technicalBackground",
    label: "Technical Background",
    placeholder: "Core stack, years of experience, architecture strengths...",
    multiline: true,
  },
  {
    key: "verifiedSkills",
    label: "Verified Skills",
    placeholder: "TypeScript, React, Rust, Tauri, Python, SQLite, LLM orchestration...",
    multiline: true,
  },
  {
    key: "servicesOffered",
    label: "Services Offered",
    placeholder: "Exact services you deliver (e.g., Full-stack AI apps, Tauri/React/Node systems)...",
    multiline: true,
  },
  {
    key: "targetIndustries",
    label: "Target Industries",
    placeholder: "SaaS, FinTech, Healthcare, B2B Ops...",
  },
  {
    key: "idealClientProfile",
    label: "Ideal Client Profile",
    placeholder: "Founders, CTOs, Engineering Managers at seed-to-Series B teams...",
    multiline: true,
  },
  {
    key: "valueProposition",
    label: "Value Proposition",
    placeholder: "Measurable business outcomes clients get by working with you...",
    multiline: true,
  },
  {
    key: "pricingConditions",
    label: "Pricing & Commercial Conditions",
    placeholder: "Hourly/retainer/milestone ranges, deposit terms, minimum engagement...",
    multiline: true,
  },
  {
    key: "scopeLimitations",
    label: "Scope Limitations",
    placeholder: "What is explicitly out of scope or requires a separate phase...",
    multiline: true,
  },
  {
    key: "deliveryCapabilities",
    label: "Delivery Capabilities",
    placeholder: "Solo vs team capacity, QA, CI/CD, post-launch support...",
    multiline: true,
  },
  {
    key: "deliveryTimelines",
    label: "Typical Delivery Timelines",
    placeholder: "Discovery: 1 wk, MVP: 4-6 wks, Production rollout: 8-12 wks...",
  },
  {
    key: "portfolioProjects",
    label: "Portfolio Projects",
    placeholder: "Verified projects you have shipped (only real ones)...",
    multiline: true,
  },
  {
    key: "verifiedCaseStudies",
    label: "Verified Case Studies & Metrics",
    placeholder: "Only real, verifiable client outcomes and numbers...",
    multiline: true,
  },
  {
    key: "previousExperience",
    label: "Previous Experience",
    placeholder: "Verified past roles, engagements, and domains...",
    multiline: true,
  },
  {
    key: "faqs",
    label: "Frequently Asked Questions",
    placeholder: "Common client questions & your crisp answers...",
    multiline: true,
  },
  {
    key: "commonObjections",
    label: "Common Objections & Responses",
    placeholder: "Budget, timeline, timezone, agency vs solo...",
    multiline: true,
  },
  {
    key: "trialOptions",
    label: "Low-Risk Trial / Next Step Options",
    placeholder: "Paid 1-week technical audit, clickable prototype, architecture workshop...",
    multiline: true,
  },
  {
    key: "neverPromiseClaims",
    label: "Never-Promise Guardrails",
    placeholder: "Claims you must NEVER make (e.g., 100% uptime SLA, fixed price without spec, unverified certs)...",
    multiline: true,
  },
];

export default function Playbook() {
  const [playbook, setPlaybook] = useState<MyPlaybook>({ ...DEFAULT_MY_PLAYBOOK });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isInitialLoadRef = useRef(true);

  useEffect(() => {
    getMyPlaybook()
      .then((data) => {
        setPlaybook(data);
        if (data.updatedAt > 0) setSavedAt(data.updatedAt);
      })
      .finally(() => {
        setLoading(false);
        isInitialLoadRef.current = false;
      });
  }, []);

  const persistPlaybook = async (next: MyPlaybook) => {
    setSaving(true);
    try {
      const saved = await saveMyPlaybook(next);
      setPlaybook(saved);
      setSavedAt(saved.updatedAt);
      safeLocalStorage.setItem(MY_PLAYBOOK_STORAGE_KEY, JSON.stringify(saved));
      emit("callpilot:data-updated", { scope: "playbook" }).catch(() => {});
    } finally {
      setSaving(false);
    }
  };

  const handleFieldChange = (key: PlaybookFieldKey, value: string) => {
    const next: MyPlaybook = { ...playbook, [key]: value };
    setPlaybook(next);

    if (isInitialLoadRef.current) return;
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(() => {
      persistPlaybook(next);
    }, 800);
  };

  const filledCount = useMemo(
    () =>
      PLAYBOOK_FIELDS.filter((f) => Boolean(playbook[f.key]?.trim())).length,
    [playbook]
  );

  return (
    <PageLayout
      title="My Playbook"
      description="Your source-of-truth capabilities, pricing, proof points, and guardrails injected into every live call."
      rightSlot={
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs">
            {filledCount} / {PLAYBOOK_FIELDS.length} fields filled
          </Badge>
          {savedAt && !saving && (
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <CheckIcon className="w-3.5 h-3.5 text-emerald-500" />
              Saved
            </span>
          )}
          <Button
            size="sm"
            onClick={() => persistPlaybook(playbook)}
            disabled={saving || loading}
            className="gap-1.5"
          >
            {saving ? (
              <Loader2Icon className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <SaveIcon className="w-3.5 h-3.5" />
            )}
            Save Playbook
          </Button>
        </div>
      }
    >
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-8">
          <Loader2Icon className="w-4 h-4 animate-spin" />
          Loading Playbook from SQLite...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-8">
          {PLAYBOOK_FIELDS.map((field) => (
            <Card key={field.key} className="p-4 space-y-2 shadow-none">
              <Label htmlFor={field.key} className="text-xs font-semibold">
                {field.label}
              </Label>
              {field.multiline ? (
                <Textarea
                  id={field.key}
                  value={playbook[field.key]}
                  onChange={(e) => handleFieldChange(field.key, e.target.value)}
                  placeholder={field.placeholder}
                  className="min-h-[84px] text-xs"
                />
              ) : (
                <Input
                  id={field.key}
                  value={playbook[field.key]}
                  onChange={(e) => handleFieldChange(field.key, e.target.value)}
                  placeholder={field.placeholder}
                  className="text-xs"
                />
              )}
            </Card>
          ))}
        </div>
      )}
    </PageLayout>
  );
}
