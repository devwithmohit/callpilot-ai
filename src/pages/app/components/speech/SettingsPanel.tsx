import { useState } from "react";
import {
  Label,
  Switch,
  Textarea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components";
import { ChevronDownIcon, ChevronUpIcon, SettingsIcon } from "lucide-react";
import { VadConfig } from "@/hooks/useSystemAudio";
import {
  CallMode,
  PreCallContext,
  ResponseDepth,
} from "@/lib/sales-hud";
import { cn } from "@/lib/utils";

const SENSITIVITY_PRESETS = {
  low: {
    sensitivity_rms: 0.015,
    noise_gate_threshold: 0.005,
    label: "Low",
  },
  normal: {
    sensitivity_rms: 0.012,
    noise_gate_threshold: 0.003,
    label: "Normal",
  },
  high: {
    sensitivity_rms: 0.008,
    noise_gate_threshold: 0.002,
    label: "High",
  },
} as const;

type SensitivityPreset = keyof typeof SENSITIVITY_PRESETS;

interface SettingsPanelProps {
  vadConfig: VadConfig;
  onUpdateVadConfig: (config: VadConfig) => void;
  useSystemPrompt: boolean;
  setUseSystemPrompt: (value: boolean) => void;
  contextContent: string;
  setContextContent: (content: string) => void;
  preCallContext: PreCallContext;
  setPreCallContext: (next: PreCallContext) => void;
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
}: SettingsPanelProps) => {
  const [isOpen, setIsOpen] = useState(false);

  const getCurrentPreset = (): SensitivityPreset | "custom" => {
    for (const [key, preset] of Object.entries(SENSITIVITY_PRESETS)) {
      if (Math.abs(vadConfig.sensitivity_rms - preset.sensitivity_rms) < 0.002) {
        return key as SensitivityPreset;
      }
    }
    return "custom";
  };

  const currentPreset = getCurrentPreset();

  const handlePresetChange = (preset: SensitivityPreset) => {
    const config = SENSITIVITY_PRESETS[preset];
    onUpdateVadConfig({
      ...vadConfig,
      sensitivity_rms: config.sensitivity_rms,
      noise_gate_threshold: config.noise_gate_threshold,
    });
  };

  return (
    <div className="rounded-lg border border-border/50 bg-muted/20">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full flex items-center justify-between px-2.5 py-2 text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        <span className="flex items-center gap-1.5">
          <SettingsIcon className="w-3.5 h-3.5" />
          Overlay Settings
        </span>
        {isOpen ? (
          <ChevronUpIcon className="w-3.5 h-3.5" />
        ) : (
          <ChevronDownIcon className="w-3.5 h-3.5" />
        )}
      </button>

      {isOpen && (
        <div className="px-2.5 pb-2.5 pt-1 border-t border-border/40 space-y-2.5">
          {/* Call Mode & Response Depth */}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-[10px] text-muted-foreground">
                Call Mode
              </Label>
              <Select
                value={preCallContext.callMode ?? "universal"}
                onValueChange={(value) =>
                  setPreCallContext({
                    ...preCallContext,
                    callMode: value as CallMode,
                  })
                }
              >
                <SelectTrigger className="h-7 text-[11px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="universal">Universal</SelectItem>
                  <SelectItem value="b2b_sales">B2B Sales</SelectItem>
                  <SelectItem value="client_discovery">
                    Client Discovery
                  </SelectItem>
                  <SelectItem value="job_interview">Job Interview</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] text-muted-foreground">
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
                <SelectTrigger className="h-7 text-[11px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto</SelectItem>
                  <SelectItem value="short">Short</SelectItem>
                  <SelectItem value="detailed">Detailed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* VAD Sensitivity */}
          <div className="space-y-1">
            <Label className="text-[10px] text-muted-foreground">
              Audio Sensitivity
            </Label>
            <div className="grid grid-cols-3 gap-1.5">
              {(Object.keys(SENSITIVITY_PRESETS) as SensitivityPreset[]).map(
                (key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handlePresetChange(key)}
                    className={cn(
                      "px-2 py-1 rounded text-[11px] font-medium border transition-colors",
                      currentPreset === key
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background/50 text-muted-foreground border-border/50 hover:text-foreground"
                    )}
                  >
                    {SENSITIVITY_PRESETS[key].label}
                  </button>
                )
              )}
            </div>
          </div>

          {/* System Prompt vs Custom Context */}
          <div className="flex items-center justify-between pt-1">
            <Label className="text-[11px]">Use Default System Prompt</Label>
            <Switch
              checked={useSystemPrompt}
              onCheckedChange={setUseSystemPrompt}
              className="scale-75"
            />
          </div>

          {!useSystemPrompt && (
            <Textarea
              value={contextContent}
              onChange={(e) => setContextContent(e.target.value)}
              placeholder="Optional custom call instructions..."
              className="min-h-[60px] text-[11px]"
            />
          )}

          <p className="text-[10px] text-muted-foreground">
            Manage your 16-field Playbook and Client Profiles in the Dashboard.
          </p>
        </div>
      )}
    </div>
  );
};
