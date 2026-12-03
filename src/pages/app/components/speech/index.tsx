import { useState, useCallback, useEffect } from "react";
import {
  Button,
  Popover,
  PopoverTrigger,
  PopoverContent,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components";
import {
  HeadphonesIcon,
  AlertCircleIcon,
  LoaderIcon,
  AudioLinesIcon,
  CameraIcon,
  PlusIcon,
  XIcon,
  FileTextIcon,
  MicIcon,
  PauseIcon,
  PlayIcon,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { ModeSwitcher } from "./ModeSwitcher";
import { RecordingPanel } from "./RecordingPanel";
import { ResultsSection } from "./ResultsSection";
import { SettingsPanel } from "./SettingsPanel";
import { PermissionFlow } from "./PermissionFlow";
import { QuickActions } from "./QuickActions";
import { Warning } from "./Warning";
import { SalesHud } from "./SalesHud";
import { useSystemAudioType } from "@/hooks";
import { useApp } from "@/contexts";
import { cn } from "@/lib/utils";

export const SystemAudio = (props: useSystemAudioType) => {
  const {
    capturing,
    isProcessing,
    isAIProcessing,
    lastTranscription,
    lastAIResponse,
    error,
    setupRequired,
    startCapture,
    stopCapture,
    isPopoverOpen,
    setIsPopoverOpen,
    useSystemPrompt,
    setUseSystemPrompt,
    contextContent,
    setContextContent,
    preCallContext,
    setPreCallContext,
    clientMemories,
    selectClientMemory,
    salesHudState,
    activePreCallBrief,
    liveSignals,
    liveResearchRecords,
    pauseSuggestions,
    setPauseSuggestions,
    refineActiveResponse,
    generatePostCallSummary,
    startNewConversation,
    conversation,
    resizeWindow,
    quickActions,
    addQuickAction,
    removeQuickAction,
    isManagingQuickActions,
    setIsManagingQuickActions,
    showQuickActions,
    setShowQuickActions,
    handleQuickActionClick,
    vadConfig,
    updateVadConfiguration,
    isRecordingInContinuousMode,
    recordingProgress,
    manualStopAndSend,
    startContinuousRecording,
    ignoreContinuousRecording,
    scrollAreaRef,
  } = props;

  const { supportsImages } = useApp();

  // View mode toggle
  const [conversationMode, setConversationMode] = useState(false);
  const [showBrief, setShowBrief] = useState(false);

  // Screenshot state
  const [screenshotImage, setScreenshotImage] = useState<string | null>(null);
  const [isCapturingScreenshot, setIsCapturingScreenshot] = useState(false);

  const isVadMode = vadConfig.enabled;
  const hasResponse = lastAIResponse || isAIProcessing;

  // Keyboard shortcut for Cmd+K to toggle view mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isPopoverOpen) return;

      // Cmd+K or Ctrl+K to toggle view mode
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setConversationMode((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPopoverOpen]);

  // Reset screenshot when processing starts (message is being sent)
  useEffect(() => {
    if (isProcessing && screenshotImage) {
      setScreenshotImage(null);
    }
  }, [isProcessing, screenshotImage]);

  const handleToggleCapture = async () => {
    if (capturing) {
      await stopCapture();
    } else {
      await startCapture();
    }
  };

  const handleModeChange = (vadEnabled: boolean) => {
    updateVadConfiguration({
      ...vadConfig,
      enabled: vadEnabled,
    });
  };

  // Capture screenshot functionality
  const handleCaptureScreenshot = useCallback(async () => {
    if (isCapturingScreenshot) return;

    setIsCapturingScreenshot(true);
    try {
      // Check screen recording permission on macOS
      const platform = navigator.platform.toLowerCase();
      if (platform.includes("mac")) {
        const {
          checkScreenRecordingPermission,
          requestScreenRecordingPermission,
        } = await import("tauri-plugin-macos-permissions-api");

        const hasPermission = await checkScreenRecordingPermission();
        if (!hasPermission) {
          await requestScreenRecordingPermission();
          setIsCapturingScreenshot(false);
          return;
        }
      }

      // Capture screenshot
      const base64: string = await invoke("capture_screenshot", {
        screenId: null, // Use default screen
      });

      setScreenshotImage(base64);
    } catch (err) {
      console.error("Failed to capture screenshot:", err);
    } finally {
      setIsCapturingScreenshot(false);
    }
  }, [isCapturingScreenshot]);

  const handleRemoveScreenshot = useCallback(() => {
    setScreenshotImage(null);
  }, []);

  const getButtonIcon = () => {
    if (setupRequired) return <AlertCircleIcon className="text-orange-500" />;
    if (error && !setupRequired)
      return <AlertCircleIcon className="text-red-500" />;
    if (isProcessing) return <LoaderIcon className="animate-spin" />;
    if (capturing)
      return <AudioLinesIcon className="text-green-500 animate-pulse" />;
    return <HeadphonesIcon />;
  };

  const getButtonTitle = () => {
    if (setupRequired) return "Setup required - Click for instructions";
    if (error && !setupRequired) return `Error: ${error}`;
    if (isProcessing) return "Transcribing audio...";
    if (capturing) return "Stop system audio capture";
    return "Start system audio capture";
  };

  return (
    <Popover
      open={isPopoverOpen}
      onOpenChange={(open) => {
        if (capturing && !open) {
          return;
        }
        setIsPopoverOpen(open);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          size="icon"
          title={getButtonTitle()}
          onClick={handleToggleCapture}
          className={cn(
            capturing && "bg-green-50 hover:bg-green-100",
            error && "bg-red-100 hover:bg-red-200"
          )}
        >
          {getButtonIcon()}
        </Button>
      </PopoverTrigger>

      {(capturing ||
        setupRequired ||
        error ||
        isAIProcessing ||
        !!lastAIResponse ||
        conversation.messages.length > 0) && (
        <PopoverContent
          align="end"
          side="bottom"
          className="select-none w-screen p-0 border shadow-lg overflow-hidden border-input/50"
          sideOffset={8}
          onInteractOutside={(e) => e.preventDefault()}
        >
          <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden">
            {/* Header - Mode Switcher + Actions */}
            <div className="flex-shrink-0 p-3 border-b border-border/50">
              <div className="flex items-center justify-between gap-2">
                {/* Mode Switcher + Audio/Listening Status */}
                {!setupRequired && (
                  <div className="flex items-center gap-2 min-w-0">
                    <ModeSwitcher
                      isVadMode={isVadMode}
                      onModeChange={handleModeChange}
                      disabled={
                        isRecordingInContinuousMode ||
                        isProcessing ||
                        isAIProcessing
                      }
                    />
                    <div
                      className="hidden sm:flex items-center gap-1.5 text-[10px] text-muted-foreground"
                      title={
                        capturing
                          ? "System Audio & Mic VAD active"
                          : "Audio capture idle"
                      }
                    >
                      <span
                        className={cn(
                          "inline-block w-1.5 h-1.5 rounded-full",
                          capturing
                            ? "bg-emerald-500 animate-pulse"
                            : "bg-muted-foreground/40"
                        )}
                      />
                      <HeadphonesIcon className="w-3 h-3" />
                      <MicIcon className="w-3 h-3" />
                    </div>
                  </div>
                )}
                {setupRequired && (
                  <h2 className="font-semibold text-sm">Setup Required</h2>
                )}

                {/* Action Buttons */}
                <div className="flex items-center gap-1.5 flex-shrink-0 flex-wrap justify-end">
                  {/* Pause Suggestions Toggle */}
                  {!setupRequired && (
                    <Button
                      size="sm"
                      variant={pauseSuggestions ? "default" : "outline"}
                      onClick={() => setPauseSuggestions((prev) => !prev)}
                      className={cn(
                        "h-6 text-[10px] gap-1 px-2",
                        pauseSuggestions &&
                          "bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30"
                      )}
                      title={
                        pauseSuggestions
                          ? "Resume live AI suggestions (audio capture stays active)"
                          : "Pause AI suggestions while keeping audio capture active"
                      }
                    >
                      {pauseSuggestions ? (
                        <PlayIcon className="w-3 h-3" />
                      ) : (
                        <PauseIcon className="w-3 h-3" />
                      )}
                      {pauseSuggestions ? "Paused" : "Pause AI"}
                    </Button>
                  )}

                  {/* Screenshot Button */}
                  {!setupRequired && supportsImages && (
                    <Button
                      size="sm"
                      variant={screenshotImage ? "default" : "outline"}
                      onClick={handleCaptureScreenshot}
                      disabled={isCapturingScreenshot}
                      className={cn(
                        "h-6 text-[10px] gap-1 px-2",
                        screenshotImage && "bg-primary text-primary-foreground"
                      )}
                      title="Capture screenshot to include with transcription"
                    >
                      {isCapturingScreenshot ? (
                        <LoaderIcon className="w-3 h-3 animate-spin" />
                      ) : (
                        <CameraIcon className="w-3 h-3" />
                      )}
                      Screenshot
                    </Button>
                  )}

                  {/* Client Profile Selector Pill */}
                  {!setupRequired && clientMemories.length > 0 && (
                    <Select
                      value={preCallContext.activeClientId || "none"}
                      onValueChange={(val) =>
                        selectClientMemory(val === "none" ? "" : val)
                      }
                    >
                      <SelectTrigger className="h-6 text-[10px] px-2 w-[125px] bg-background/60">
                        <SelectValue placeholder="Client profile" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">General Call</SelectItem>
                        {clientMemories.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.clientName || c.clientCompany}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}

                  {/* End Call & Analyze Button */}
                  {!setupRequired &&
                    !capturing &&
                    conversation.messages.length > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={generatePostCallSummary}
                        disabled={isAIProcessing}
                        className="h-6 text-[10px] gap-1 px-2"
                        title="End Call, Save Post-Call Report & Coaching"
                      >
                        <FileTextIcon className="w-3 h-3" />
                        End Call & Analyze
                      </Button>
                    )}

                  {/* New Conversation Button */}
                  {!setupRequired && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={startNewConversation}
                      className="h-6 text-[10px] gap-1 px-2"
                      title="Start a new conversation"
                    >
                      <PlusIcon className="w-3 h-3" />
                      New
                    </Button>
                  )}

                  {/* Close Button */}
                  {!capturing && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      title="Close"
                      onClick={() => {
                        setIsPopoverOpen(false);
                        resizeWindow(false);
                      }}
                    >
                      <XIcon className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <ScrollArea className="flex-1 min-h-0" ref={scrollAreaRef}>
              <div className="p-2 space-y-2">
                {/* Screenshot Preview */}
                {screenshotImage && (
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-primary/5 border border-primary/20">
                    <img
                      src={`data:image/png;base64,${screenshotImage}`}
                      alt="Screenshot"
                      className="h-12 w-20 object-cover rounded"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-[10px] font-medium">
                        Screenshot attached
                      </p>
                      <p className="text-[9px] text-muted-foreground">
                        Will be sent with next transcription
                      </p>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-5 w-5"
                      onClick={handleRemoveScreenshot}
                    >
                      <XIcon className="h-3 w-3" />
                    </Button>
                  </div>
                )}

                {/* Error Display */}
                {error && !setupRequired && (
                  <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-50 border border-red-200">
                    <AlertCircleIcon className="w-3.5 h-3.5 text-red-500 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="text-[10px] font-medium text-red-800">
                        Error
                      </p>
                      <p className="text-[10px] text-red-700">{error}</p>
                    </div>
                  </div>
                )}

                {/* Setup Required - Permission Flow */}
                {setupRequired ? (
                  <PermissionFlow
                    onPermissionGranted={() => {
                      startCapture();
                    }}
                    onPermissionDenied={() => {
                      // Keep showing setup instructions
                    }}
                  />
                ) : (
                  <>
                    {/* Recording Panel */}
                    <RecordingPanel
                      isVadMode={isVadMode}
                      isRecording={isRecordingInContinuousMode}
                      isProcessing={isProcessing}
                      isAIProcessing={isAIProcessing}
                      recordingProgress={recordingProgress}
                      maxDuration={vadConfig.max_recording_duration_secs}
                      onStartRecording={startContinuousRecording}
                      onStopAndSend={manualStopAndSend}
                      onIgnore={ignoreContinuousRecording}
                    />

                    {/* Compact Pre-Call Brief for Active Client */}
                    {activePreCallBrief && (
                      <div className="rounded-lg border border-border/50 bg-background/70 px-2.5 py-1.5 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setShowBrief((prev) => !prev)}
                          className="w-full flex items-center justify-between font-medium text-foreground/90"
                        >
                          <span>
                            Pre-Call Brief · {activePreCallBrief.clientLabel}
                            {activePreCallBrief.isReturningClient
                              ? " (Returning)"
                              : " (New)"}
                          </span>
                          <span className="text-muted-foreground">
                            {showBrief ? "Hide" : "Show"}
                          </span>
                        </button>
                        {showBrief && (
                          <div className="mt-1.5 pt-1.5 border-t border-border/40 space-y-1 text-muted-foreground">
                            <p>
                              <strong className="text-foreground">Goal:</strong>{" "}
                              {activePreCallBrief.meetingObjective}
                            </p>
                            {activePreCallBrief.knownPainPoints.length > 0 && (
                              <p>
                                <strong className="text-foreground">Pain:</strong>{" "}
                                {activePreCallBrief.knownPainPoints.join("; ")}
                              </p>
                            )}
                            {activePreCallBrief.pendingCommitments.length > 0 && (
                              <p>
                                <strong className="text-foreground">
                                  Commitments:
                                </strong>{" "}
                                {activePreCallBrief.pendingCommitments.join("; ")}
                              </p>
                            )}
                            <p>
                              <strong className="text-foreground">Rapport:</strong>{" "}
                              {activePreCallBrief.rapportStrategy}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Live Sales Co-Pilot HUD */}
                    {(preCallContext.enabled ||
                      salesHudState.phase > 1 ||
                      salesHudState.keywords.length > 0 ||
                      salesHudState.intelligence.painPoint !== "Unknown" ||
                      salesHudState.intelligence.budget !== "Unknown" ||
                      salesHudState.intelligence.decisionMaker !== "Unknown" ||
                      salesHudState.intelligence.timeline !== "Unknown") && (
                      <SalesHud state={salesHudState} signals={liveSignals} />
                    )}

                    {/* Selective Anonymized Web Research Evidence */}
                    {liveResearchRecords.length > 0 && (
                      <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 px-2.5 py-1.5 text-[10px] space-y-1">
                        <span className="font-semibold text-sky-400 uppercase tracking-wider text-[9px]">
                          Verified Web Reference (Anonymized Query)
                        </span>
                        {liveResearchRecords.slice(0, 2).map((rec) => (
                          <div key={rec.id} className="space-y-0.5">
                            <p className="font-medium text-foreground">
                              {rec.sourceTitle}{" "}
                              <span className="text-[9px] text-muted-foreground">
                                ({rec.sourceUrl})
                              </span>
                            </p>
                            <p className="text-muted-foreground line-clamp-2">
                              {rec.supportingEvidence}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* AI Response */}
                    <ResultsSection
                      lastTranscription={lastTranscription}
                      lastAIResponse={lastAIResponse}
                      isAIProcessing={isAIProcessing}
                      conversation={conversation}
                      conversationMode={conversationMode}
                      setConversationMode={setConversationMode}
                      onRefine={refineActiveResponse}
                    />

                    {/* Settings Panel */}
                    <SettingsPanel
                      vadConfig={vadConfig}
                      onUpdateVadConfig={updateVadConfiguration}
                      useSystemPrompt={useSystemPrompt}
                      setUseSystemPrompt={setUseSystemPrompt}
                      contextContent={contextContent}
                      setContextContent={setContextContent}
                      preCallContext={preCallContext}
                      setPreCallContext={setPreCallContext}
                    />

                    {/* Help/Keyboard Shortcuts */}
                    <Warning isVadMode={isVadMode} />
                  </>
                )}
              </div>
            </ScrollArea>

            {/* Quick Actions + Secondary Utility Actions */}
            {!setupRequired && hasResponse && (
              <div className="flex-shrink-0 border-t border-border/50 p-2 space-y-1.5">
                <QuickActions
                  actions={quickActions}
                  onActionClick={handleQuickActionClick}
                  onAddAction={addQuickAction}
                  onRemoveAction={removeQuickAction}
                  isManaging={isManagingQuickActions}
                  setIsManaging={setIsManagingQuickActions}
                  show={showQuickActions}
                  setShow={setShowQuickActions}
                />
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-5 text-[10px] px-1.5 text-muted-foreground"
                      disabled={isAIProcessing}
                      onClick={() => handleQuickActionClick("Fact-check")}
                    >
                      Fact-check
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-5 text-[10px] px-1.5 text-muted-foreground"
                      disabled={isAIProcessing}
                      onClick={() => handleQuickActionClick("Recap")}
                    >
                      Recap
                    </Button>
                  </div>
                  {conversation.messages.length > 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-5 text-[10px] px-1.5 text-primary"
                      disabled={isAIProcessing}
                      onClick={generatePostCallSummary}
                    >
                      End Call & Analyze
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </PopoverContent>
      )}
    </Popover>
  );
};
