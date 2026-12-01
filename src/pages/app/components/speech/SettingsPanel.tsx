import { useState } from "react";
import {
  Button,
  Input,
  Label,
  Slider,
  Switch,
  Textarea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SelectLabel,
  SelectGroup,
} from "@/components";
import {
  ChevronDownIcon,
  SettingsIcon,
  WandIcon,
  RotateCcwIcon,
  ChevronUpIcon,
} from "lucide-react";
import { VadConfig } from "@/hooks/useSystemAudio";
import {
  CallMode,
  ClientMemoryRecord,
  DEFAULT_MY_PLAYBOOK,
  PreCallContext,
  ResponseDepth,
} from "@/lib/sales-hud";
import {
  PROMPT_TEMPLATES,
  getPromptTemplateById,
} from "@/lib/platform-instructions";
import { cn } from "@/lib/utils";

// Sensitivity presets for simpler UX
const SENSITIVITY_PRESETS = {
  low: {
    sensitivity_rms: 0.015,
    noise_gate_threshold: 0.005,
    label: "Low",
    description: "Only picks up clear, loud speech",
  },
  normal: {
    sensitivity_rms: 0.012,
    noise_gate_threshold: 0.003,
    label: "Normal",
    description: "Balanced for typical conversations",
  },
  high: {
    sensitivity_rms: 0.008,
    noise_gate_threshold: 0.002,
    label: "High",
    description: "Picks up quieter speech",
  },
} as const;

type SensitivityPreset = keyof typeof SENSITIVITY_PRESETS;

interface SettingsPanelProps {
  // VAD Config
  vadConfig: VadConfig;
  onUpdateVadConfig: (config: VadConfig) => void;
  // Context settings
  useSystemPrompt: boolean;
  setUseSystemPrompt: (value: boolean) => void;
  contextContent: string;
  setContextContent: (content: string) => void;
  // Sales Co-Pilot Pre-Call Research & Two-Layer Memory
  preCallContext: PreCallContext;
  setPreCallContext: (next: PreCallContext) => void;
  clientMemories?: ClientMemoryRecord[];
  onSaveClientMemory?: () => Promise<ClientMemoryRecord | null>;
  onSelectClientMemory?: (clientId: string) => void;
  onDeleteClientMemory?: (clientId: string) => Promise<void>;
}

export const SettingsPanel = ({
  vadConfig,
  onUpdateVadConfig,
  useSystemPrompt,
  setUseSystemPrompt,
  contextContent,
  setContextContent,
  preCallContext,
  setPreCallContext,
  clientMemories = [],
  onSaveClientMemory,
  onSelectClientMemory,
  onDeleteClientMemory,
}: SettingsPanelProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");

  // Determine current sensitivity preset based on values
  const getCurrentPreset = (): SensitivityPreset | "custom" => {
    for (const [key, preset] of Object.entries(SENSITIVITY_PRESETS)) {
      if (
        Math.abs(vadConfig.sensitivity_rms - preset.sensitivity_rms) < 0.001 &&
        Math.abs(vadConfig.noise_gate_threshold - preset.noise_gate_threshold) <
          0.001
      ) {
        return key as SensitivityPreset;
      }
    }
    return "custom";
  };

  const currentPreset = getCurrentPreset();

  const handlePresetChange = (preset: SensitivityPreset) => {
    const presetValues = SENSITIVITY_PRESETS[preset];
    onUpdateVadConfig({
      ...vadConfig,
      sensitivity_rms: presetValues.sensitivity_rms,
      noise_gate_threshold: presetValues.noise_gate_threshold,
    });
  };

  const handleTemplateSelection = (templateId: string) => {
    const template = getPromptTemplateById(templateId);
    if (template) {
      setContextContent(template.prompt);
      setSelectedTemplate("");
    }
  };

  const handleResetDefaults = () => {
    const defaultConfig: VadConfig = {
      enabled: vadConfig.enabled, // Keep current mode
      hop_size: 1024,
      sensitivity_rms: 0.012,
      peak_threshold: 0.035,
      silence_chunks: 48,
      min_speech_chunks: 7,
      pre_speech_chunks: 12,
      noise_gate_threshold: 0.003,
      max_recording_duration_secs: 12,
    };
    onUpdateVadConfig(defaultConfig);
  };

  return (
    <div className="rounded-lg border border-border/50 bg-muted/30 overflow-hidden">
      {/* Settings Header - Always visible */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-3 hover:bg-muted/50 transition-colors"
      >
        <div className="flex items-center gap-2">
          <SettingsIcon className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="text-xs font-medium">Settings</span>
        </div>
        <ChevronDownIcon
          className={cn(
            "w-4 h-4 text-muted-foreground transition-transform",
            isOpen && "rotate-180"
          )}
        />
      </button>

      {/* Settings Content */}
      {isOpen && (
        <div className="px-3 pb-3 space-y-4">
          {/* B2B Sales Co-Pilot & Pre-Call Research */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex-1">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  B2B Sales Co-Pilot & Pre-Call Research
                </h4>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  Enables live phase/BANT HUD & teleprompter cues
                </p>
              </div>
              <Switch
                checked={preCallContext.enabled}
                onCheckedChange={(enabled) =>
                  setPreCallContext({ ...preCallContext, enabled })
                }
              />
            </div>

            {preCallContext.enabled && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-[10px] font-medium">Call Mode</Label>
                    <Select
                      value={preCallContext.callMode ?? "universal"}
                      onValueChange={(value) =>
                        setPreCallContext({
                          ...preCallContext,
                          callMode: value as CallMode,
                        })
                      }
                    >
                      <SelectTrigger className="w-full h-7 text-xs">
                        <SelectValue placeholder="Select call mode" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="universal" className="text-xs">
                          Universal (Auto-Detect)
                        </SelectItem>
                        <SelectItem value="b2b_sales" className="text-xs">
                          B2B Sales
                        </SelectItem>
                        <SelectItem value="job_interview" className="text-xs">
                          Job Interview
                        </SelectItem>
                        <SelectItem value="client_discovery" className="text-xs">
                          Client Discovery
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[10px] font-medium">
                      Response Depth
                    </Label>
                    <Select
                      value={preCallContext.responseDepth ?? "auto"}
                      onValueChange={(value) =>
                        setPreCallContext({
                          ...preCallContext,
                          responseDepth: value as ResponseDepth,
                        })
                      }
                    >
                      <SelectTrigger className="w-full h-7 text-xs">
                        <SelectValue placeholder="Response depth" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto" className="text-xs">
                          Auto (Smart)
                        </SelectItem>
                        <SelectItem value="short" className="text-xs">
                          Short Cues
                        </SelectItem>
                        <SelectItem value="detailed" className="text-xs">
                          Detailed (Interview & Tech)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Layer 1: My Company & Offer Playbook */}
                <div className="space-y-2 pt-2 border-t border-border/40">
                  <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                    Layer 1 · My Playbook (Global)
                  </p>
                  <div className="space-y-1">
                    <Label className="text-[10px] font-medium">
                      My Service, Deliverables & Pricing
                    </Label>
                    <Input
                      placeholder="e.g., AI Ops Automation ($5k–$15k, 3-week delivery)"
                      value={
                        preCallContext.playbook?.myServiceOffer ??
                        preCallContext.serviceOffer
                      }
                      onChange={(e) =>
                        setPreCallContext({
                          ...preCallContext,
                          serviceOffer: e.target.value,
                          playbook: {
                            ...(preCallContext.playbook ?? DEFAULT_MY_PLAYBOOK),
                            myServiceOffer: e.target.value,
                          },
                        })
                      }
                      className="h-7 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-medium">
                        Hard Scope Limits (Do Not Promise)
                      </Label>
                      <Input
                        placeholder="e.g., No custom ERP builds or 24/7 SLA"
                        value={preCallContext.playbook?.hardScopeLimits ?? ""}
                        onChange={(e) =>
                          setPreCallContext({
                            ...preCallContext,
                            playbook: {
                              ...(preCallContext.playbook ?? DEFAULT_MY_PLAYBOOK),
                              hardScopeLimits: e.target.value,
                            },
                          })
                        }
                        className="h-7 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-medium">
                        Proof Points / Case Studies
                      </Label>
                      <Input
                        placeholder="e.g., Cut Acme ops cost 40% in 30 days"
                        value={preCallContext.playbook?.proofPoints ?? ""}
                        onChange={(e) =>
                          setPreCallContext({
                            ...preCallContext,
                            playbook: {
                              ...(preCallContext.playbook ?? DEFAULT_MY_PLAYBOOK),
                              proofPoints: e.target.value,
                            },
                          })
                        }
                        className="h-7 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Layer 2: Client & Outreach Execution Memory */}
                <div className="space-y-2 pt-2 border-t border-border/40">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                      Layer 2 · Client Execution Memory
                    </p>
                    <div className="flex items-center gap-1">
                      {clientMemories.length > 0 && (
                        <Select
                          value={preCallContext.activeClientId || ""}
                          onValueChange={(id) => onSelectClientMemory?.(id)}
                        >
                          <SelectTrigger className="h-6 text-[10px] w-36">
                            <SelectValue placeholder="Load saved client" />
                          </SelectTrigger>
                          <SelectContent>
                            {clientMemories.map((cm) => (
                              <SelectItem
                                key={cm.id}
                                value={cm.id}
                                className="text-xs"
                              >
                                {cm.clientName || cm.clientCompany || "Client"}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                      {onSaveClientMemory && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-6 text-[10px] px-2"
                          onClick={() => void onSaveClientMemory()}
                        >
                          Save Client
                        </Button>
                      )}
                      {preCallContext.activeClientId && onDeleteClientMemory && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-6 text-[10px] px-1.5 text-destructive"
                          onClick={() =>
                            void onDeleteClientMemory(
                              preCallContext.activeClientId!
                            )
                          }
                        >
                          Del
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-medium">
                        Client Name & Company
                      </Label>
                      <Input
                        placeholder="e.g., Priya — Acme Corp"
                        value={preCallContext.clientNameCompany}
                        onChange={(e) =>
                          setPreCallContext({
                            ...preCallContext,
                            clientNameCompany: e.target.value,
                          })
                        }
                        className="h-7 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-medium">
                        Call Goal
                      </Label>
                      <Input
                        placeholder="e.g., Book 15-min technical audit"
                        value={preCallContext.callObjective}
                        onChange={(e) =>
                          setPreCallContext({
                            ...preCallContext,
                            callObjective: e.target.value,
                          })
                        }
                        className="h-7 text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[10px] font-medium">
                      Why We Reached Out (Outreach Hook)
                    </Label>
                    <Input
                      placeholder="e.g., Saw hiring spike in ops + manual CSV bottlenecks"
                      value={preCallContext.whyWeReachedOut ?? ""}
                      onChange={(e) =>
                        setPreCallContext({
                          ...preCallContext,
                          whyWeReachedOut: e.target.value,
                        })
                      }
                      className="h-7 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-medium">
                        Researched Pain Points
                      </Label>
                      <Textarea
                        placeholder="Known bottlenecks & pre-call notes..."
                        value={preCallContext.clientPainPoints}
                        onChange={(e) =>
                          setPreCallContext({
                            ...preCallContext,
                            clientPainPoints: e.target.value,
                          })
                        }
                        className="min-h-14 resize-none text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-medium">
                        Running Execution Notes
                      </Label>
                      <Textarea
                        placeholder="Auto-updated after calls; editable for follow-ups..."
                        value={preCallContext.clientExecutionNotes ?? ""}
                        onChange={(e) =>
                          setPreCallContext({
                            ...preCallContext,
                            clientExecutionNotes: e.target.value,
                          })
                        }
                        className="min-h-14 resize-none text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Recording Settings Section */}
          <div className="space-y-3 pt-3 border-t border-border/50">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Recording
            </h4>

            {/* Sensitivity Presets - Only for VAD mode */}
            {vadConfig.enabled && (
              <div className="space-y-2">
                <Label className="text-xs font-medium">
                  Speech Sensitivity
                </Label>
                <div className="flex gap-2">
                  {(
                    Object.entries(SENSITIVITY_PRESETS) as [
                      SensitivityPreset,
                      (typeof SENSITIVITY_PRESETS)[SensitivityPreset]
                    ][]
                  ).map(([key, preset]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handlePresetChange(key)}
                      className={cn(
                        "flex-1 px-3 py-2 rounded-lg text-xs font-medium transition-all border",
                        currentPreset === key
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-background border-border hover:bg-accent"
                      )}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-muted-foreground">
                  {currentPreset === "custom"
                    ? "Custom sensitivity values"
                    : SENSITIVITY_PRESETS[currentPreset as SensitivityPreset]
                        .description}
                </p>
              </div>
            )}

            {/* Max Duration - Only for Manual mode */}
            {!vadConfig.enabled && (
              <div className="space-y-2">
                <Label className="text-xs font-medium flex items-center justify-between">
                  <span>Max Recording Duration</span>
                  <span className="text-muted-foreground font-normal">
                    {Math.round(vadConfig.max_recording_duration_secs / 60)} min
                  </span>
                </Label>
                <Slider
                  value={[vadConfig.max_recording_duration_secs / 60]}
                  onValueChange={([value]) =>
                    onUpdateVadConfig({
                      ...vadConfig,
                      max_recording_duration_secs: Math.round(value * 60),
                    })
                  }
                  min={1}
                  max={3}
                  step={0.5}
                  className="w-full"
                />
              </div>
            )}
          </div>

          {/* Context Section */}
          <div className="space-y-3 pt-3 border-t border-border/50">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              AI Context
            </h4>

            <div className="flex items-center justify-between gap-4">
              <div className="flex-1">
                <Label className="text-xs font-medium">Use System Prompt</Label>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {useSystemPrompt
                    ? "Using default prompt from settings"
                    : "Using custom context below"}
                </p>
              </div>
              <Switch
                checked={useSystemPrompt}
                onCheckedChange={setUseSystemPrompt}
              />
            </div>

            {/* Custom Context */}
            {!useSystemPrompt && (
              <div className="space-y-2">
                <div className="flex justify-end">
                  <Select
                    value={selectedTemplate}
                    onValueChange={handleTemplateSelection}
                  >
                    <SelectTrigger className="w-auto h-7 text-xs">
                      <WandIcon className="w-3 h-3 mr-1.5" />
                      <SelectValue placeholder="Templates" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectLabel className="text-xs py-1">
                          Quick-fill a template
                        </SelectLabel>
                        {PROMPT_TEMPLATES.map((template) => (
                          <SelectItem
                            key={template.id}
                            value={template.id}
                            className="text-xs"
                          >
                            {template.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
                <Textarea
                  placeholder="Enter custom system prompt and context..."
                  value={contextContent}
                  onChange={(e) => setContextContent(e.target.value)}
                  className="min-h-24 resize-none text-xs"
                />
              </div>
            )}
          </div>

          {/* Advanced Settings Toggle */}
          <div className="pt-3 border-t border-border/50">
            <button
              type="button"
              className="w-full flex items-center justify-between text-xs text-muted-foreground hover:text-foreground transition-colors"
              onClick={() => setShowAdvanced(!showAdvanced)}
            >
              <span>Advanced Settings</span>
              {showAdvanced ? (
                <ChevronUpIcon className="w-3 h-3" />
              ) : (
                <ChevronDownIcon className="w-3 h-3" />
              )}
            </button>

            {showAdvanced && (
              <div className="mt-3 space-y-3">
                {/* VAD-specific advanced settings */}
                {vadConfig.enabled && (
                  <>
                    <div className="space-y-2">
                      <Label className="text-xs font-medium flex items-center justify-between">
                        <span>Speech Sensitivity (Raw)</span>
                        <span className="text-muted-foreground font-normal">
                          {(vadConfig.sensitivity_rms * 1000).toFixed(1)}
                        </span>
                      </Label>
                      <Slider
                        value={[vadConfig.sensitivity_rms * 1000]}
                        onValueChange={([value]) =>
                          onUpdateVadConfig({
                            ...vadConfig,
                            sensitivity_rms: value / 1000,
                          })
                        }
                        min={1}
                        max={20}
                        step={0.5}
                        className="w-full"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="text-xs font-medium flex items-center justify-between">
                        <span>Silence Duration</span>
                        <span className="text-muted-foreground font-normal">
                          {(
                            (vadConfig.silence_chunks * vadConfig.hop_size) /
                            44100
                          ).toFixed(1)}
                          s
                        </span>
                      </Label>
                      <Slider
                        value={[vadConfig.silence_chunks]}
                        onValueChange={([value]) =>
                          onUpdateVadConfig({
                            ...vadConfig,
                            silence_chunks: Math.round(value),
                          })
                        }
                        min={20}
                        max={180}
                        step={5}
                        className="w-full"
                      />
                      <p className="text-[10px] text-muted-foreground">
                        How long to wait after speech stops
                      </p>
                    </div>
                  </>
                )}

                {/* Noise gate - both modes */}
                <div className="space-y-2">
                  <Label className="text-xs font-medium flex items-center justify-between">
                    <span>Noise Gate</span>
                    <span className="text-muted-foreground font-normal">
                      {(vadConfig.noise_gate_threshold * 1000).toFixed(1)}
                    </span>
                  </Label>
                  <Slider
                    value={[vadConfig.noise_gate_threshold * 1000]}
                    onValueChange={([value]) =>
                      onUpdateVadConfig({
                        ...vadConfig,
                        noise_gate_threshold: value / 1000,
                      })
                    }
                    min={0}
                    max={10}
                    step={0.1}
                    className="w-full"
                  />
                  <p className="text-[10px] text-muted-foreground">
                    Filters background noise
                  </p>
                </div>

                {/* Reset button */}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleResetDefaults}
                  className="w-full text-xs"
                >
                  <RotateCcwIcon className="w-3 h-3 mr-1.5" />
                  Reset to Defaults
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
