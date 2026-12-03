import { Link } from "react-router-dom";
import { CursorSelection, ShortcutManager } from "./components";
import { PageLayout } from "@/layouts";
import { Button, Card } from "@/components";

const Shortcuts = () => {
  return (
    <PageLayout
      title="Shortcuts & Overlay"
      description="Manage cursor visibility, global keyboard shortcuts, and overlay preferences"
    >
      <div className="flex flex-col gap-6 pb-8">
        {/* Quick Links to Consolidated Overlay & Window Settings */}
        <Card className="p-4 flex items-center justify-between gap-3 flex-wrap shadow-none">
          <div>
            <h3 className="text-sm font-semibold">
              Overlay, Window & Response Preferences
            </h3>
            <p className="text-xs text-muted-foreground">
              Configure theme, always-on-top, response length/language, and screenshot capture.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button asChild size="sm" variant="outline">
              <Link to="/settings">Window & Theme</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/responses">Response Settings</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/screenshot">Screenshot Settings</Link>
            </Button>
          </div>
        </Card>

        {/* Cursor Selection */}
        <CursorSelection />

        {/* Keyboard Shortcuts */}
        <ShortcutManager />
      </div>
    </PageLayout>
  );
};

export default Shortcuts;
