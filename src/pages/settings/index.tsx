import { Link } from "react-router-dom";
import {
  Theme,
  AlwaysOnTopToggle,
  AppIconToggle,
  AutostartToggle,
} from "./components";
import { PageLayout } from "@/layouts";
import { Button, Card, Label, Switch } from "@/components";
import { useApp } from "@/contexts";

const Settings = () => {
  const {
    strictLocalOnly,
    setStrictLocalOnly,
    telemetryEnabled,
    setTelemetryEnabled,
  } = useApp();

  return (
    <PageLayout
      title="Window & General Settings"
      description="Manage theme, autostart, always-on-top, privacy mode, response defaults, and screenshot settings"
    >
      <Card className="p-4 flex items-center justify-between gap-3 flex-wrap shadow-none">
        <div>
          <h3 className="text-sm font-semibold">Related Overlay Controls</h3>
          <p className="text-xs text-muted-foreground">
            Customize response depth/language, screenshot capture, and global shortcuts.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button asChild size="sm" variant="outline">
            <Link to="/responses">Response Settings</Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link to="/screenshot">Screenshot Settings</Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link to="/shortcuts">Shortcuts & Overlay</Link>
          </Button>
        </div>
      </Card>

      {/* Privacy & Local-Only Controls */}
      <Card className="p-4 space-y-4 shadow-none">
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label className="text-sm font-semibold">Strict Local-Only Mode</Label>
            <p className="text-xs text-muted-foreground">
              Blocks all non-LLM outbound requests (telemetry, updater checks, public web research, and cloud endpoints). Only your BYOK AI/STT endpoints are contacted.
            </p>
          </div>
          <Switch
            checked={strictLocalOnly}
            onCheckedChange={setStrictLocalOnly}
          />
        </div>

        <div className="flex items-center justify-between gap-4 pt-3 border-t border-border/50">
          <div>
            <Label className="text-sm font-semibold">
              Opt-In Anonymous Telemetry
            </Label>
            <p className="text-xs text-muted-foreground">
              Disabled by default. When enabled (and Strict Local-Only is off), sends basic startup diagnostics.
            </p>
          </div>
          <Switch
            checked={telemetryEnabled && !strictLocalOnly}
            disabled={strictLocalOnly}
            onCheckedChange={setTelemetryEnabled}
          />
        </div>
      </Card>

      {/* Theme */}
      <Theme />

      {/* Autostart Toggle */}
      <AutostartToggle />

      {/* App Icon Toggle */}
      <AppIconToggle />

      {/* Always On Top Toggle */}
      <AlwaysOnTopToggle />
    </PageLayout>
  );
};

export default Settings;
