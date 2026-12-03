import { Link } from "react-router-dom";
import {
  Theme,
  AlwaysOnTopToggle,
  AppIconToggle,
  AutostartToggle,
} from "./components";
import { PageLayout } from "@/layouts";
import { Button, Card } from "@/components";

const Settings = () => {
  return (
    <PageLayout
      title="Window & General Settings"
      description="Manage theme, autostart, always-on-top, response defaults, and screenshot settings"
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
