import { useEffect, useState, useCallback, useRef } from "react";
import { useMicVAD } from "@ricky0123/vad-react";
import { useWindowResize, useGlobalShortcuts } from ".";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useApp } from "@/contexts";
import { fetchSTT, fetchAIResponse } from "@/lib/functions";
import { floatArrayToWav } from "@/lib/utils";
import {
  DEFAULT_QUICK_ACTIONS,
  DEFAULT_SYSTEM_PROMPT,
  STORAGE_KEYS,
} from "@/config";
import {
  safeLocalStorage,
  shouldUsePluelyAPI,
  generateConversationTitle,
  saveConversation,
  CONVERSATION_SAVE_DEBOUNCE_MS,
  generateConversationId,
  generateMessageId,
  listClientMemories,
  upsertClientMemory,
  appendClientExecutionNotes,
  deleteClientMemory,
  getMyPlaybook,
  savePostCallReport,
  listClientInteractions,
  listClientCommitments,
  saveResearchRecord,
} from "@/lib";
import { Message, MessageSource } from "@/types/completion";
import {
  PreCallContext,
  SalesHudState,
  ClientMemoryRecord,
  ClientInteraction,
  ClientCommitment,
  PreCallBrief,
  ResearchRecord,
  SignalDetection,
  DEFAULT_PRE_CALL_CONTEXT,
  DEFAULT_MY_PLAYBOOK,
  SALES_PRECALL_STORAGE_KEY,
  MY_PLAYBOOK_STORAGE_KEY,
  buildSalesCoPilotPrompt,
  buildRefinementPrompt,
  buildLiveHistoryWindow,
  extractHudFromStream,
  extractUserCommitments,
  mergeHudState,
  createInitialHudState,
  formatSpeakerTurn,
  formatTranscriptForSummary,
  getPostCallSummaryPrompt,
  parsePostCallReport,
  hasMinimumSpeechEnergy,
  isAcousticEcho,
  RecentClientTurn,
} from "@/lib/sales-hud";
import {
  routeConversationTurn,
  buildTargetedMemoryContext,
  buildNegotiationGuidance,
  classifyOpportunity,
  generatePreCallBrief,
  runSelectiveWebResearch,
} from "@/lib/intelligence";

// VAD Configuration interface matching Rust
export interface VadConfig {
  enabled: boolean;
  hop_size: number;
  sensitivity_rms: number;
  peak_threshold: number;
  silence_chunks: number;
  min_speech_chunks: number;
  pre_speech_chunks: number;
  noise_gate_threshold: number;
  max_recording_duration_secs: number;
}

// OPTIMIZED VAD defaults - matches backend exactly for perfect performance
const DEFAULT_VAD_CONFIG: VadConfig = {
  enabled: true,
  hop_size: 1024,
  sensitivity_rms: 0.012, // Much less sensitive - only real speech
  peak_threshold: 0.035, // Higher threshold - filters clicks/noise
  silence_chunks: 48, // ~1.0s natural pause
  min_speech_chunks: 7, // ~0.16s - captures short answers
  pre_speech_chunks: 12, // ~0.27s - enough to catch word start
  noise_gate_threshold: 0.003, // Stronger noise filtering
  max_recording_duration_secs: 12, // 12s cap so full sentences finish cleanly
};

// Chat message interface (reusing from useCompletion)
interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  source?: MessageSource;
  content: string;
  timestamp: number;
}

// Conversation interface (reusing from useCompletion)
export interface ChatConversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export type useSystemAudioType = ReturnType<typeof useSystemAudio>;

export function useSystemAudio() {
  const { resizeWindow } = useWindowResize();
  const globalShortcuts = useGlobalShortcuts();
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isAIProcessing, setIsAIProcessing] = useState(false);
  const [lastTranscription, setLastTranscription] = useState<string>("");
  const [lastAIResponse, setLastAIResponse] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [setupRequired, setSetupRequired] = useState<boolean>(false);
  const [quickActions, setQuickActions] = useState<string[]>([]);
  const [isManagingQuickActions, setIsManagingQuickActions] =
    useState<boolean>(false);
  const [showQuickActions, setShowQuickActions] = useState<boolean>(true);
  const [vadConfig, setVadConfig] = useState<VadConfig>(DEFAULT_VAD_CONFIG);
  const [recordingProgress, setRecordingProgress] = useState<number>(0); // For continuous mode
  const [isContinuousMode, setIsContinuousMode] = useState<boolean>(false);
  const [isRecordingInContinuousMode, setIsRecordingInContinuousMode] =
    useState<boolean>(false);

  const [conversation, setConversation] = useState<ChatConversation>({
    id: "",
    title: "",
    messages: [],
    createdAt: 0,
    updatedAt: 0,
  });

  // Context management states
  const [useSystemPrompt, setUseSystemPrompt] = useState<boolean>(true);
  const [contextContent, setContextContent] = useState<string>("");
  const [preCallContext, setPreCallContext] = useState<PreCallContext>(() => {
    let savedPlaybook = { ...DEFAULT_MY_PLAYBOOK };
    const rawPlaybook = safeLocalStorage.getItem(MY_PLAYBOOK_STORAGE_KEY);
    if (rawPlaybook) {
      try {
        savedPlaybook = { ...DEFAULT_MY_PLAYBOOK, ...JSON.parse(rawPlaybook) };
      } catch {
        // Ignore malformed playbook JSON
      }
    }

    const saved = safeLocalStorage.getItem(SALES_PRECALL_STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_PRE_CALL_CONTEXT,
          ...parsed,
          playbook: {
            ...savedPlaybook,
            ...(parsed?.playbook || {}),
          },
        };
      } catch {
        return { ...DEFAULT_PRE_CALL_CONTEXT, playbook: savedPlaybook };
      }
    }
    return { ...DEFAULT_PRE_CALL_CONTEXT, playbook: savedPlaybook };
  });
  const [clientMemories, setClientMemories] = useState<ClientMemoryRecord[]>([]);
  const clientMemoriesRef = useRef<ClientMemoryRecord[]>([]);
  useEffect(() => {
    clientMemoriesRef.current = clientMemories;
  }, [clientMemories]);
  const [salesHudState, setSalesHudState] = useState<SalesHudState>(
    createInitialHudState
  );
  const [activePreCallBrief, setActivePreCallBrief] =
    useState<PreCallBrief | null>(null);
  const [liveSignals, setLiveSignals] = useState<SignalDetection[]>([]);
  const [liveResearchRecords, setLiveResearchRecords] = useState<
    ResearchRecord[]
  >([]);
  const [pauseSuggestions, setPauseSuggestionsState] = useState<boolean>(false);
  const pauseSuggestionsRef = useRef<boolean>(false);
  const researchAbortRef = useRef<AbortController | null>(null);

  const setPauseSuggestions = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      setPauseSuggestionsState((prev) => {
        const resolved = typeof next === "function" ? next(prev) : next;
        pauseSuggestionsRef.current = resolved;
        if (resolved) {
          activeRequestIdRef.current += 1;
          abortControllerRef.current?.abort();
          abortControllerRef.current = null;
          setIsAIProcessing(false);
        }
        return resolved;
      });
    },
    []
  );
  const activeInteractionsRef = useRef<ClientInteraction[]>([]);
  const activeCommitmentsRef = useRef<ClientCommitment[]>([]);
  const liveResearchRecordsRef = useRef<ResearchRecord[]>([]);
  useEffect(() => {
    liveResearchRecordsRef.current = liveResearchRecords;
  }, [liveResearchRecords]);
  const preCallContextRef = useRef<PreCallContext>(preCallContext);
  useEffect(() => {
    preCallContextRef.current = preCallContext;
  }, [preCallContext]);

  const capturingRef = useRef<boolean>(capturing);
  useEffect(() => {
    capturingRef.current = capturing;
  }, [capturing]);

  const {
    selectedSttProvider,
    allSttProviders,
    selectedAIProvider,
    allAiProviders,
    systemPrompt,
    selectedAudioDevices,
  } = useApp();

  const selectedSttProviderRef = useRef(selectedSttProvider);
  useEffect(() => {
    selectedSttProviderRef.current = selectedSttProvider;
  }, [selectedSttProvider]);

  const allSttProvidersRef = useRef(allSttProviders);
  useEffect(() => {
    allSttProvidersRef.current = allSttProviders;
  }, [allSttProviders]);

  const recentClientTurnsRef = useRef<RecentClientTurn[]>([]);
  const pendingClientChunksRef = useRef<string[]>([]);
  const clientMergeTimerRef = useRef<NodeJS.Timeout | null>(null);
  const activeRequestIdRef = useRef<number>(0);
  const captureGenerationRef = useRef<number>(0);
  const sttAbortControllersRef = useRef<Set<AbortController>>(new Set());
  const pendingSaveRef = useRef<ChatConversation | null>(null);
  const saveDrainPromiseRef = useRef<Promise<void> | null>(null);
  const conversationRef = useRef<ChatConversation>(conversation);
  useEffect(() => {
    conversationRef.current = conversation;
  }, [conversation]);
  const useSystemPromptRef = useRef(useSystemPrompt);
  useEffect(() => {
    useSystemPromptRef.current = useSystemPrompt;
  }, [useSystemPrompt]);
  const systemPromptRef = useRef(systemPrompt);
  useEffect(() => {
    systemPromptRef.current = systemPrompt;
  }, [systemPrompt]);
  const contextContentRef = useRef(contextContent);
  useEffect(() => {
    contextContentRef.current = contextContent;
  }, [contextContent]);
  const conversationMessagesRef = useRef(conversation.messages);
  useEffect(() => {
    conversationMessagesRef.current = conversation.messages;
  }, [conversation.messages]);
  const processWithAIRef = useRef<
    | ((
        transcription: string,
        prompt: string,
        previousMessages: Message[],
        options?: { parseHud?: boolean; source?: MessageSource }
      ) => Promise<string | undefined>)
    | null
  >(null);

  const micAudioConstraints: MediaTrackConstraints =
    selectedAudioDevices.input.id && selectedAudioDevices.input.id !== "default"
      ? {
          deviceId: { exact: selectedAudioDevices.input.id },
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        }
      : {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        };

  const micVad = useMicVAD({
    userSpeakingThreshold: 0.75,
    startOnLoad: false,
    additionalAudioConstraints: micAudioConstraints,
    onSpeechEnd: async (audio) => {
      if (!capturingRef.current) return;
      if (!hasMinimumSpeechEnergy(audio, 16000, 350, 0.015)) return;
      const myGen = captureGenerationRef.current;
      const micAbort = new AbortController();
      sttAbortControllersRef.current.add(micAbort);

      try {
        const audioBlob = floatArrayToWav(audio, 16000, "wav");
        const usePluelyAPI = await shouldUsePluelyAPI();
        if (!capturingRef.current || captureGenerationRef.current !== myGen) return;

        const sttProvider = selectedSttProviderRef.current;
        const sttList = allSttProvidersRef.current;

        if (!sttProvider.provider && !usePluelyAPI) {
          return;
        }

        const providerConfig = sttList.find(
          (p) => p.id === sttProvider.provider
        );
        if (!providerConfig && !usePluelyAPI) {
          return;
        }

        const transcription = await fetchSTT({
          provider: usePluelyAPI ? undefined : providerConfig,
          selectedProvider: sttProvider,
          audio: audioBlob,
          signal: micAbort.signal,
        });

        if (
          transcription &&
          transcription.trim().length >= 3 &&
          capturingRef.current &&
          captureGenerationRef.current === myGen
        ) {
          const cleanedMic = transcription.trim();
          const now = Date.now();
          recentClientTurnsRef.current = recentClientTurnsRef.current.filter(
            (t) => now - t.timestamp <= 8000
          );
          if (
            isAcousticEcho(
              cleanedMic,
              recentClientTurnsRef.current,
              now
            )
          ) {
            return;
          }

          const attributed = formatSpeakerTurn("user", cleanedMic);
          const timestamp = Date.now();
          setConversation((prev) => ({
            ...prev,
            messages: [
              {
                id: generateMessageId("user", timestamp),
                role: "user" as const,
                source: "user" as const,
                content: attributed,
                timestamp,
              },
              ...prev.messages,
            ],
            updatedAt: timestamp,
            title: prev.title || generateConversationTitle(attributed),
          }));
        }
      } catch (micErr) {
        if (!micAbort.signal.aborted) {
          console.warn("Dual-stream mic transcription failed:", micErr);
        }
      } finally {
        sttAbortControllersRef.current.delete(micAbort);
      }
    },
  });

  useEffect(() => {
    try {
      if (capturing) {
        micVad.start();
      } else if (micVad.listening) {
        micVad.pause();
      }
    } catch (err) {
      console.warn("Failed to toggle dual-stream mic VAD:", err);
    }
  }, [capturing, micVad]);
  const abortControllerRef = useRef<AbortController | null>(null);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isSavingRef = useRef<boolean>(false);
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  // Load context settings and VAD config from localStorage on mount
  useEffect(() => {
    const savedContext = safeLocalStorage.getItem(
      STORAGE_KEYS.SYSTEM_AUDIO_CONTEXT
    );
    if (savedContext) {
      try {
        const parsed = JSON.parse(savedContext);
        setUseSystemPrompt(parsed.useSystemPrompt ?? true);
        setContextContent(parsed.contextContent ?? "");
      } catch (error) {
        console.error("Failed to load system audio context:", error);
      }
    }

    // Load VAD config
    const savedVadConfig = safeLocalStorage.getItem("vad_config");
    if (savedVadConfig) {
      try {
        const parsed = JSON.parse(savedVadConfig);
        setVadConfig(parsed);
      } catch (error) {
        console.error("Failed to load VAD config:", error);
      }
    }

    // Load Layer 2 client execution memories from SQLite
    listClientMemories()
      .then((records) => setClientMemories(records))
      .catch((err) =>
        console.warn("Failed to load client execution memories:", err)
      );

    // Load Layer 1 Playbook from SQLite
    getMyPlaybook()
      .then((playbook) => {
        if (playbook && playbook.updatedAt > 0) {
          setPreCallContext((prev) => {
            const next = { ...prev, playbook };
            safeLocalStorage.setItem(
              MY_PLAYBOOK_STORAGE_KEY,
              JSON.stringify(playbook)
            );
            return next;
          });
        }
      })
      .catch((err) => console.warn("Failed to load My Playbook:", err));

    // Real-time cross-window sync for Playbook & Client Profiles
    let unlistenDataSync: (() => void) | undefined;
    listen<{ scope?: string }>("callpilot:data-updated", (event) => {
      const scope = event.payload?.scope;
      if (scope === "playbook") {
        getMyPlaybook()
          .then((playbook) => {
            setPreCallContext((prev) => ({ ...prev, playbook }));
          })
          .catch(() => {});
      } else if (scope === "client") {
        listClientMemories()
          .then((records) => setClientMemories(records))
          .catch(() => {});
        const saved = safeLocalStorage.getItem(SALES_PRECALL_STORAGE_KEY);
        if (saved) {
          try {
            const parsed = JSON.parse(saved);
            setPreCallContext((prev) => ({ ...prev, ...parsed }));
          } catch {}
        }
      }
    })
      .then((fn) => {
        unlistenDataSync = fn;
      })
      .catch(() => {});

    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === MY_PLAYBOOK_STORAGE_KEY && e.newValue) {
        try {
          const playbook = JSON.parse(e.newValue);
          setPreCallContext((prev) => ({ ...prev, playbook }));
        } catch {}
      } else if (e.key === SALES_PRECALL_STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          setPreCallContext((prev) => ({ ...prev, ...parsed }));
        } catch {}
      }
    };
    window.addEventListener("storage", handleStorageSync);

    return () => {
      unlistenDataSync?.();
      window.removeEventListener("storage", handleStorageSync);
    };
  }, []);

  // Load Layer 3 targeted interactions, commitments, and Pre-Call Brief when activeClientId changes
  useEffect(() => {
    researchAbortRef.current?.abort();
    researchAbortRef.current = null;
    setLiveResearchRecords([]);

    const clientId = preCallContext.activeClientId;
    if (!clientId) {
      activeInteractionsRef.current = [];
      activeCommitmentsRef.current = [];
      setActivePreCallBrief(null);
      return;
    }
    const client = clientMemories.find((c) => c.id === clientId);
    Promise.all([
      listClientInteractions(clientId, 10).catch(() => []),
      listClientCommitments(clientId).catch(() => []),
    ]).then(([interactions, commitments]) => {
      activeInteractionsRef.current = interactions;
      activeCommitmentsRef.current = commitments;
      if (client) {
        setActivePreCallBrief(
          generatePreCallBrief({ client, interactions, commitments })
        );
      }
    });
  }, [preCallContext.activeClientId, clientMemories]);

  // Load quick actions from localStorage on mount
  useEffect(() => {
    const savedActions = safeLocalStorage.getItem(
      STORAGE_KEYS.SYSTEM_AUDIO_QUICK_ACTIONS
    );
    if (savedActions) {
      try {
        const parsed = JSON.parse(savedActions);
        setQuickActions(parsed);
      } catch (error) {
        console.error("Failed to load quick actions:", error);
        setQuickActions(DEFAULT_QUICK_ACTIONS);
      }
    } else {
      setQuickActions(DEFAULT_QUICK_ACTIONS);
    }
  }, []);

  // Handle continuous recording progress events AND error events
  useEffect(() => {
    let progressUnlisten: (() => void) | undefined;
    let startUnlisten: (() => void) | undefined;
    let stopUnlisten: (() => void) | undefined;
    let errorUnlisten: (() => void) | undefined;
    let discardedUnlisten: (() => void) | undefined;
    let sysAudioErrUnlisten: (() => void) | undefined;
    let sysAudioStopUnlisten: (() => void) | undefined;

    const setupContinuousListeners = async () => {
      try {
        // Progress updates (every second)
        progressUnlisten = await listen("recording-progress", (event) => {
          const seconds = event.payload as number;
          setRecordingProgress(seconds);
        });

        // Recording started
        startUnlisten = await listen("continuous-recording-start", () => {
          setRecordingProgress(0);
          setIsRecordingInContinuousMode(true);
        });

        // Recording stopped
        stopUnlisten = await listen("continuous-recording-stopped", () => {
          setRecordingProgress(0);
          setIsRecordingInContinuousMode(false);
        });

        // Audio encoding errors
        errorUnlisten = await listen("audio-encoding-error", (event) => {
          const errorMsg = event.payload as string;
          console.error("Audio encoding error:", errorMsg);
          setError(`Failed to process audio: ${errorMsg}`);
          setIsProcessing(false);
          setIsAIProcessing(false);
          setIsRecordingInContinuousMode(false);
        });

        // Speech discarded (too short)
        discardedUnlisten = await listen("speech-discarded", (event) => {
          const reason = event.payload as string;
          console.log("Speech discarded:", reason);
          // Don't show error - this is expected behavior
        });

        // Hardware disconnect / unrecoverable stream error
        sysAudioErrUnlisten = await listen("system-audio-error", (event) => {
          const msg = event.payload as string;
          setError(msg || "System audio disconnected");
          setCapturing(false);
          setIsProcessing(false);
          setIsPopoverOpen(true);
        });

        sysAudioStopUnlisten = await listen("system-audio-stopped", () => {
          setCapturing(false);
          setIsProcessing(false);
        });
      } catch (err) {
        console.error("Failed to setup continuous recording listeners:", err);
      }
    };

    setupContinuousListeners();

    return () => {
      if (progressUnlisten) progressUnlisten();
      if (startUnlisten) startUnlisten();
      if (stopUnlisten) stopUnlisten();
      if (errorUnlisten) errorUnlisten();
      if (discardedUnlisten) discardedUnlisten();
      if (sysAudioErrUnlisten) sysAudioErrUnlisten();
      if (sysAudioStopUnlisten) sysAudioStopUnlisten();
    };
  }, []);

  // Handle single speech detection event (both VAD and continuous modes)
  useEffect(() => {
    let speechUnlisten: (() => void) | undefined;

    const setupEventListener = async () => {
      try {
        speechUnlisten = await listen("speech-detected", async (event) => {
          try {
            if (!capturing) return;

            const base64Audio = event.payload as string;
            // Convert to blob
            const binaryString = atob(base64Audio);
            const bytes = new Uint8Array(binaryString.length);
            for (let i = 0; i < binaryString.length; i++) {
              bytes[i] = binaryString.charCodeAt(i);
            }
            const audioBlob = new Blob([bytes], { type: "audio/wav" });

            const usePluelyAPI = await shouldUsePluelyAPI();
            if (!selectedSttProvider.provider && !usePluelyAPI) {
              setError("No speech provider selected.");
              return;
            }

            const providerConfig = allSttProviders.find(
              (p) => p.id === selectedSttProvider.provider
            );

            if (!providerConfig && !usePluelyAPI) {
              setError("Speech provider config not found.");
              return;
            }

            setIsProcessing(true);

            // Add timeout wrapper + AbortController for STT request (30 seconds)
            const myGen = captureGenerationRef.current;
            const sttAbortController = new AbortController();
            sttAbortControllersRef.current.add(sttAbortController);
            let sttTimeoutId: NodeJS.Timeout | undefined;

            const sttPromise = fetchSTT({
              provider: providerConfig,
              selectedProvider: selectedSttProvider,
              audio: audioBlob,
              signal: sttAbortController.signal,
            });

            const timeoutPromise = new Promise<string>((_, reject) => {
              sttTimeoutId = setTimeout(() => {
                sttAbortController.abort();
                reject(new Error("Speech transcription timed out (30s)"));
              }, 30000);
            });

            try {
              const transcription = await Promise.race([
                sttPromise,
                timeoutPromise,
              ]);

              if (
                sttAbortController.signal.aborted ||
                captureGenerationRef.current !== myGen
              ) {
                return;
              }

              const cleanedClient = transcription.trim();
              if (cleanedClient.length > 0) {
                const now = Date.now();
                recentClientTurnsRef.current = [
                  ...recentClientTurnsRef.current.filter(
                    (t) => now - t.timestamp <= 8000
                  ),
                  { text: cleanedClient, timestamp: now },
                ];

                // Display [Client] transcript immediately in the UI
                const immediateCombined = [
                  ...pendingClientChunksRef.current,
                  cleanedClient,
                ].join(" ");
                setLastTranscription(formatSpeakerTurn("client", immediateCombined));
                setError("");

                pendingClientChunksRef.current.push(cleanedClient);

                if (clientMergeTimerRef.current) {
                  clearTimeout(clientMergeTimerRef.current);
                }

                clientMergeTimerRef.current = setTimeout(() => {
                  const chunks = pendingClientChunksRef.current.splice(0);
                  clientMergeTimerRef.current = null;
                  if (chunks.length === 0) return;

                  const mergedClientText = chunks.join(" ");
                  const attributedClientText = formatSpeakerTurn(
                    "client",
                    mergedClientText
                  );
                  setLastTranscription(attributedClientText);
                  setError("");

                  const basePrompt = useSystemPromptRef.current
                    ? systemPromptRef.current || DEFAULT_SYSTEM_PROMPT
                    : contextContentRef.current || DEFAULT_SYSTEM_PROMPT;
                  const activeClient = clientMemoriesRef.current.find(
                    (c) => c.id === preCallContextRef.current.activeClientId
                  );
                  const plan = routeConversationTurn({
                    utterance: mergedClientText,
                    turnCount: conversationMessagesRef.current.length,
                    hasActiveClient: Boolean(activeClient),
                    isReturningClient: Boolean(
                      activeClient?.lastConversationSummary?.trim() ||
                        activeInteractionsRef.current.length > 0
                    ),
                    pauseSuggestions: pauseSuggestionsRef.current,
                  });
                  setLiveSignals(plan.intentResult.signals);
                  if (!plan.shouldInvokeLlm) {
                    const timestamp = Date.now();
                    setConversation((prev) => ({
                      ...prev,
                      messages: [
                        {
                          id: generateMessageId("user", timestamp),
                          role: "user" as const,
                          source: "client" as const,
                          content: attributedClientText,
                          timestamp,
                        },
                        ...prev.messages,
                      ],
                      updatedAt: timestamp,
                    }));
                    return;
                  }

                  if (plan.shouldRunWebResearch) {
                    researchAbortRef.current?.abort();
                    const resController = new AbortController();
                    researchAbortRef.current = resController;
                    const expectedClientId = activeClient?.id || "";

                    runSelectiveWebResearch({
                      query: mergedClientText,
                      client: activeClient,
                      signal: resController.signal,
                    })
                      .then((recs) => {
                        if (
                          resController.signal.aborted ||
                          (preCallContextRef.current.activeClientId || "") !==
                            expectedClientId
                        ) {
                          return;
                        }
                        if (recs.length > 0) {
                          setLiveResearchRecords((prev) =>
                            [
                              ...recs,
                              ...prev.filter((p) => p.clientId === expectedClientId),
                            ].slice(0, 6)
                          );
                          recs.forEach((r) =>
                            saveResearchRecord(r).catch(() => {})
                          );
                        }
                      })
                      .catch(() => {});
                  }

                  const targetedMemoryContext = plan.includeClientMemory
                    ? buildTargetedMemoryContext({
                        client: activeClient,
                        interactions: activeInteractionsRef.current,
                        commitments: activeCommitmentsRef.current,
                      })
                    : undefined;
                  const negotiationGuidance = plan.includeNegotiationModule
                    ? buildNegotiationGuidance(preCallContextRef.current.playbook)
                    : undefined;
                  const opportunityGuidance =
                    plan.includeOpportunityModule &&
                    preCallContextRef.current.playbook
                      ? `OPPORTUNITY CLASSIFICATION: ${
                          classifyOpportunity(
                            mergedClientText,
                            preCallContextRef.current.playbook
                          ).label
                        } — ${
                          classifyOpportunity(
                            mergedClientText,
                            preCallContextRef.current.playbook
                          ).guidance
                        }`
                      : undefined;
                  const webResearchContext =
                    liveResearchRecordsRef.current.length > 0
                      ? `VERIFIED WEB RESEARCH REFERENCES:\n${liveResearchRecordsRef.current
                          .slice(0, 2)
                          .map(
                            (r) =>
                              `- ${r.sourceTitle} (${r.sourceUrl}): ${r.supportingEvidence.slice(0, 180)}`
                          )
                          .join("\n")}`
                      : undefined;

                  const effectiveSystemPrompt = buildSalesCoPilotPrompt(
                    basePrompt,
                    preCallContextRef.current,
                    activeClient,
                    {
                      orchestratorGuidance: plan.guidanceBlock,
                      targetedMemoryContext,
                      negotiationGuidance,
                      opportunityGuidance,
                      webResearchContext,
                    }
                  );

                  const previousMessages = buildLiveHistoryWindow(
                    conversationMessagesRef.current,
                    12
                  );

                  processWithAIRef.current?.(
                    attributedClientText,
                    effectiveSystemPrompt,
                    previousMessages,
                    { source: "client" }
                  );
                }, 500);
              } else {
                setError("");
              }
            } catch (sttError: any) {
              if (!sttAbortController.signal.aborted) {
                console.error("STT Error:", sttError);
                setError(sttError.message || "Failed to transcribe audio");
                setIsPopoverOpen(true);
              }
            } finally {
              sttAbortControllersRef.current.delete(sttAbortController);
              if (sttTimeoutId) {
                clearTimeout(sttTimeoutId);
              }
            }
          } catch (err) {
            setError("Failed to process speech");
          } finally {
            setIsProcessing(false);
          }
        });
      } catch (err) {
        setError("Failed to setup speech listener");
      }
    };

    setupEventListener();

    return () => {
      if (speechUnlisten) speechUnlisten();
    };
  }, [
    capturing,
    selectedSttProvider,
    allSttProviders,
    conversation.messages.length,
  ]);

  // Context management functions
  const saveContextSettings = useCallback(
    (usePrompt: boolean, content: string) => {
      try {
        const contextSettings = {
          useSystemPrompt: usePrompt,
          contextContent: content,
        };
        safeLocalStorage.setItem(
          STORAGE_KEYS.SYSTEM_AUDIO_CONTEXT,
          JSON.stringify(contextSettings)
        );
      } catch (error) {
        console.error("Failed to save context settings:", error);
      }
    },
    []
  );

  const updateUseSystemPrompt = useCallback(
    (value: boolean) => {
      setUseSystemPrompt(value);
      saveContextSettings(value, contextContent);
    },
    [contextContent, saveContextSettings]
  );

  const updateContextContent = useCallback(
    (content: string) => {
      setContextContent(content);
      saveContextSettings(useSystemPrompt, content);
    },
    [useSystemPrompt, saveContextSettings]
  );

  const updatePreCallContext = useCallback((next: PreCallContext) => {
    if (next.callMode !== preCallContextRef.current.callMode) {
      researchAbortRef.current?.abort();
    researchAbortRef.current = null;
    setLiveResearchRecords([]);
    setLiveSignals([]);
    setSalesHudState(createInitialHudState());
    }
    setPreCallContext(next);
    preCallContextRef.current = next;
    try {
      safeLocalStorage.setItem(SALES_PRECALL_STORAGE_KEY, JSON.stringify(next));
      if (next.playbook) {
        safeLocalStorage.setItem(
          MY_PLAYBOOK_STORAGE_KEY,
          JSON.stringify(next.playbook)
        );
      }
    } catch (err) {
      console.error("Failed to save pre-call context:", err);
    }
  }, []);

  const saveActiveClientMemory = useCallback(async () => {
    const current = preCallContextRef.current;
    const rawName = current.clientNameCompany.trim();
    if (!rawName && !current.clientPainPoints.trim() && !current.callObjective.trim()) {
      return null;
    }

    const [namePart, ...companyParts] = rawName.split(/[-–—@]/);
    const id = current.activeClientId || `client_${Date.now()}`;
    const existing = clientMemoriesRef.current.find((c) => c.id === id);
    const saved = await upsertClientMemory({
      website: "",
      industry: "",
      clientRole: "",
      initialContext: "",
      clientRequirements: "",
      budgetInfo: "",
      decisionAuthority: "",
      previousObjections: "",
      clientInterests: "",
      myPreviousCommitments: "",
      lastConversationSummary: "",
      ...(existing || {}),
      id,
      clientName: (namePart || rawName).trim(),
      clientCompany: companyParts.join("-").trim() || rawName,
      whyWeReachedOut: current.whyWeReachedOut ?? "",
      clientPainPoints: current.clientPainPoints,
      callGoal: current.callObjective,
      clientExecutionNotes: current.clientExecutionNotes ?? "",
      updatedAt: Date.now(),
    });

    updatePreCallContext({ ...current, activeClientId: saved.id });
    const refreshed = await listClientMemories();
    setClientMemories(refreshed);
    return saved;
  }, [updatePreCallContext]);

  const selectClientMemory = useCallback(
    (clientId: string) => {
      const found = clientMemories.find((c) => c.id === clientId);
      if (!found) return;
      const current = preCallContextRef.current;
      const combinedName =
        found.clientCompany && found.clientCompany !== found.clientName
          ? `${found.clientName} - ${found.clientCompany}`
          : found.clientName || found.clientCompany;

      updatePreCallContext({
        ...current,
        activeClientId: found.id,
        clientNameCompany: combinedName,
        whyWeReachedOut: found.whyWeReachedOut,
        clientPainPoints: found.clientPainPoints,
        callObjective: found.callGoal,
        clientExecutionNotes: found.clientExecutionNotes,
      });
    },
    [clientMemories, updatePreCallContext]
  );

  const deleteSavedClientMemory = useCallback(
    async (clientId: string) => {
      await deleteClientMemory(clientId);
      const refreshed = await listClientMemories();
      setClientMemories(refreshed);
      if (preCallContextRef.current.activeClientId === clientId) {
        updatePreCallContext({
          ...preCallContextRef.current,
          activeClientId: "",
        });
      }
    },
    [updatePreCallContext]
  );

  // Quick actions management
  const saveQuickActions = useCallback((actions: string[]) => {
    try {
      safeLocalStorage.setItem(
        STORAGE_KEYS.SYSTEM_AUDIO_QUICK_ACTIONS,
        JSON.stringify(actions)
      );
    } catch (error) {
      console.error("Failed to save quick actions:", error);
    }
  }, []);

  const addQuickAction = useCallback(
    (action: string) => {
      if (action && !quickActions.includes(action)) {
        const newActions = [...quickActions, action];
        setQuickActions(newActions);
        saveQuickActions(newActions);
      }
    },
    [quickActions, saveQuickActions]
  );

  const removeQuickAction = useCallback(
    (action: string) => {
      const newActions = quickActions.filter((a) => a !== action);
      setQuickActions(newActions);
      saveQuickActions(newActions);
    },
    [quickActions, saveQuickActions]
  );

  const handleQuickActionClick = async (action: string) => {
    setError("");

    const basePrompt = useSystemPrompt
      ? systemPrompt || DEFAULT_SYSTEM_PROMPT
      : contextContent || DEFAULT_SYSTEM_PROMPT;
    const activeClient = clientMemoriesRef.current.find(
      (c) => c.id === preCallContextRef.current.activeClientId
    );
    let latestResearch = liveResearchRecordsRef.current;
    if (action === "Research This Question" && lastTranscription.trim()) {
      researchAbortRef.current?.abort();
      const resController = new AbortController();
      researchAbortRef.current = resController;
      const recs = await runSelectiveWebResearch({
        query: lastTranscription,
        client: activeClient,
        signal: resController.signal,
      }).catch(() => []);
      if (recs.length > 0 && !resController.signal.aborted) {
        latestResearch = [...recs, ...latestResearch].slice(0, 6);
        setLiveResearchRecords(latestResearch);
        recs.forEach((r) => saveResearchRecord(r).catch(() => {}));
      }
    }
    const webResearchContext =
      latestResearch.length > 0
        ? `VERIFIED WEB RESEARCH REFERENCES:\n${latestResearch
            .slice(0, 3)
            .map(
              (r) =>
                `- ${r.sourceTitle} (${r.sourceUrl}): ${r.supportingEvidence.slice(0, 200)}`
            )
            .join("\n")}`
        : undefined;

    const effectiveSystemPrompt = buildSalesCoPilotPrompt(
      basePrompt,
      preCallContextRef.current,
      activeClient,
      { webResearchContext }
    );

    // Include the most recent transcription in conversation history if it exists (newest-first at [0])
    let updatedMessages = [...conversation.messages];

    if (lastTranscription && lastTranscription.trim()) {
      const newestMessage = updatedMessages[0];
      if (!newestMessage || newestMessage.content !== lastTranscription) {
        const timestamp = Date.now();
        const userMessage = {
          id: generateMessageId("user", timestamp),
          role: "user" as const,
          source: "client" as const,
          content: lastTranscription,
          timestamp,
        };
        updatedMessages = [userMessage, ...updatedMessages];

        setConversation((prev) => ({
          ...prev,
          messages: [userMessage, ...prev.messages],
          updatedAt: timestamp,
          title: prev.title || generateConversationTitle(lastTranscription),
        }));
      }
    }

    const previousMessages = buildLiveHistoryWindow(updatedMessages, 12);

    await processWithAI(action, effectiveSystemPrompt, previousMessages);
  };

  // Start continuous recording manually
  const startContinuousRecording = useCallback(async () => {
    try {
      setRecordingProgress(0);
      setError("");

      const deviceId =
        selectedAudioDevices.output.id !== "default"
          ? selectedAudioDevices.output.id
          : null;

      // Start a new continuous recording session
      await invoke<string>("start_system_audio_capture", {
        vadConfig: vadConfig,
        deviceId: deviceId,
      });
    } catch (err) {
      console.error("Failed to start continuous recording:", err);
      setError(`Failed to start recording: ${err}`);
    }
  }, [vadConfig, selectedAudioDevices.output.id]);

  // Ignore current recording (stop without transcription)
  const ignoreContinuousRecording = useCallback(async () => {
    try {
      if (!isContinuousMode || !isRecordingInContinuousMode) return;

      // Stop the capture without processing
      await invoke<string>("stop_system_audio_capture");

      // Reset states
      setRecordingProgress(0);
      setIsProcessing(false);
      setIsRecordingInContinuousMode(false);
    } catch (err) {
      console.error("Failed to ignore recording:", err);
      setError(`Failed to ignore recording: ${err}`);
    }
  }, [isContinuousMode, isRecordingInContinuousMode]);

  // AI Processing function
  const processWithAI = useCallback(
    async (
      transcription: string,
      prompt: string,
      previousMessages: Message[],
      options?: { parseHud?: boolean; source?: MessageSource }
    ) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      const requestId = ++activeRequestIdRef.current;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        setIsAIProcessing(true);
        setLastAIResponse("");
        setError("");

        let fullResponse = "";
        let latestCleanResponse = "";
        const shouldParseHud =
          (options?.parseHud ?? true) && preCallContextRef.current.enabled;

        const usePluelyAPI = await shouldUsePluelyAPI();
        if (activeRequestIdRef.current !== requestId) return;

        if (!selectedAIProvider.provider && !usePluelyAPI) {
          setError("No AI provider selected.");
          return;
        }

        const provider = allAiProviders.find(
          (p) => p.id === selectedAIProvider.provider
        );
        if (!provider && !usePluelyAPI) {
          setError("AI provider config not found.");
          return;
        }

        try {
          const pre = preCallContextRef.current;
          const isDetailedMode =
            pre.responseDepth === "detailed" ||
            (pre.responseDepth !== "short" && pre.callMode === "job_interview");
          const liveMaxTokens = (options?.parseHud ?? true)
            ? isDetailedMode
              ? 340
              : 220
            : undefined;

          for await (const chunk of fetchAIResponse({
            provider: usePluelyAPI ? undefined : provider,
            selectedProvider: selectedAIProvider,
            systemPrompt: prompt,
            history: previousMessages,
            userMessage: transcription,
            imagesBase64: [],
            signal: controller.signal,
            maxTokens: liveMaxTokens,
            skipResponseSettings: true,
          })) {
            if (activeRequestIdRef.current !== requestId) return;
            fullResponse += chunk;
            if (shouldParseHud) {
              const parsed = extractHudFromStream(fullResponse);
              if (parsed.hud) {
                setSalesHudState((prev) => mergeHudState(prev, parsed.hud));
              }
              latestCleanResponse = parsed.cleanMarkdown;
              setLastAIResponse(parsed.cleanMarkdown);
            } else {
              latestCleanResponse = fullResponse;
              setLastAIResponse((prev) => prev + chunk);
            }
          }
        } catch (aiError: any) {
          if (activeRequestIdRef.current !== requestId) return;
          setError(aiError.message || "Failed to get AI response");
          return;
        }

        if (activeRequestIdRef.current !== requestId) return;

        const responseToStore = shouldParseHud
          ? latestCleanResponse ||
            extractHudFromStream(fullResponse).cleanMarkdown
          : fullResponse;

        if (responseToStore) {
          const timestamp = Date.now();
          setConversation((prev) => ({
            ...prev,
            messages: [
              {
                id: generateMessageId("user", timestamp),
                role: "user" as const,
                source: options?.source ?? "client",
                content: transcription,
                timestamp,
              },
              {
                id: generateMessageId("assistant", timestamp + 1),
                role: "assistant" as const,
                source: "assistant" as const,
                content: responseToStore,
                timestamp: timestamp + 1,
              },
              ...prev.messages,
            ],
            updatedAt: timestamp,
            title: prev.title || generateConversationTitle(transcription),
          }));
        }
        return responseToStore || undefined;
      } catch (err) {
        if (activeRequestIdRef.current === requestId) {
          setError("Failed to get AI response");
        }
        return undefined;
      } finally {
        if (activeRequestIdRef.current === requestId) {
          setIsAIProcessing(false);
        }
        // No auto-restart - user manually controls when to start next recording
      }
    },
    [selectedAIProvider, allAiProviders, conversation.messages]
  );

  useEffect(() => {
    processWithAIRef.current = processWithAI;
  }, [processWithAI]);

  const refineActiveResponse = useCallback(
    async (kind: "shorter" | "natural" | "confident" | "simplify") => {
      const currentSuggestion =
        lastAIResponse ||
        conversation.messages.find((m) => m.role === "assistant")?.content ||
        "";
      if (!currentSuggestion.trim()) {
        setError("No active suggestion to refine.");
        return;
      }

      const requestId = ++activeRequestIdRef.current;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        setIsAIProcessing(true);
        setError("");
        setLastAIResponse("");

        const usePluelyAPI = await shouldUsePluelyAPI();
        let provider = null;
        if (!usePluelyAPI) {
          provider = allAiProviders.find(
            (p) => p.id === selectedAIProvider.provider
          );
          if (!provider) {
            setError("Please select an AI provider and model in settings.");
            return;
          }
        }

        const refinementPrompt = buildRefinementPrompt(currentSuggestion, kind);
        let fullResponse = "";

        for await (const chunk of fetchAIResponse({
          provider: usePluelyAPI ? undefined : provider ?? undefined,
          selectedProvider: selectedAIProvider,
          systemPrompt: refinementPrompt.systemPrompt,
          history: [],
          userMessage: refinementPrompt.userMessage,
          imagesBase64: [],
          signal: controller.signal,
          maxTokens: 280,
          skipResponseSettings: true,
        })) {
          if (activeRequestIdRef.current !== requestId) return;
          fullResponse += chunk;
          const parsed = extractHudFromStream(fullResponse);
          setLastAIResponse(parsed.cleanMarkdown || fullResponse);
        }
      } catch (err: any) {
        if (activeRequestIdRef.current === requestId) {
          setError(err?.message || "Failed to refine suggestion");
        }
      } finally {
        if (activeRequestIdRef.current === requestId) {
          setIsAIProcessing(false);
        }
      }
    },
    [lastAIResponse, conversation.messages, allAiProviders, selectedAIProvider]
  );

  const generatePostCallSummary = useCallback(async () => {
    if (conversation.messages.length === 0) {
      setError("No call transcript available to summarize.");
      return;
    }

    const chronological = [...conversation.messages].reverse();
    const transcriptText = formatTranscriptForSummary(chronological);

    const preCall = preCallContextRef.current;
    const activeClient = clientMemoriesRef.current.find(
      (c) => c.id === preCall.activeClientId
    );
    const preCallDetails = [
      preCall.playbook?.servicesOffered &&
        `Services Offered: ${preCall.playbook.servicesOffered}`,
      preCall.playbook?.scopeLimitations &&
        `Scope Limitations: ${preCall.playbook.scopeLimitations}`,
      preCall.playbook?.neverPromiseClaims &&
        `Never Promise: ${preCall.playbook.neverPromiseClaims}`,
      activeClient &&
        `Client: ${activeClient.clientName} (${activeClient.clientCompany})`,
      activeClient?.whyWeReachedOut &&
        `Why We Reached Out: ${activeClient.whyWeReachedOut}`,
      activeClient?.clientPainPoints &&
        `Known Pain Points: ${activeClient.clientPainPoints}`,
      activeClient?.callGoal && `Call Goal: ${activeClient.callGoal}`,
      !activeClient && preCall.serviceOffer && `Service/Offer: ${preCall.serviceOffer}`,
      !activeClient && preCall.pricingRange && `Pricing Range: ${preCall.pricingRange}`,
      !activeClient &&
        preCall.clientNameCompany &&
        `Client/Company: ${preCall.clientNameCompany}`,
      !activeClient &&
        preCall.whyWeReachedOut &&
        `Why We Reached Out: ${preCall.whyWeReachedOut}`,
      !activeClient &&
        preCall.clientPainPoints &&
        `Researched Pain Points: ${preCall.clientPainPoints}`,
      !activeClient && preCall.callObjective && `Call Goal: ${preCall.callObjective}`,
      !activeClient &&
        preCall.clientExecutionNotes &&
        `Prior Execution Notes: ${preCall.clientExecutionNotes}`,
    ]
      .filter(Boolean)
      .join("\n");

    const summaryBase = getPostCallSummaryPrompt(
      preCall.callMode ?? "universal"
    );
    const summarySystemPrompt = preCallDetails
      ? `${summaryBase}\n\nPRE-CALL CONTEXT:\n${preCallDetails}`
      : summaryBase;

    setIsPopoverOpen(true);
    const summaryMarkdown = await processWithAI(
      `Generate the post-call summary, follow-up email, and evidence-based communication coaching for this call:\n\n${transcriptText}`,
      summarySystemPrompt,
      [],
      { parseHud: false }
    );

    if (summaryMarkdown) {
      const report = parsePostCallReport(summaryMarkdown, {
        id: `report_${Date.now()}`,
        conversationId: conversation.id,
        clientId: preCall.activeClientId || "",
        callMode: preCall.callMode ?? "universal",
      });
      await savePostCallReport(report).catch((err) =>
        console.warn("Failed to save post-call report:", err)
      );

      // Auto-append takeaway note and structured fields to Layer 2 Client Execution Memory in SQLite
      if (preCall.activeClientId) {
        const dateStamp = new Date().toISOString().slice(0, 10);
        const lastCue = salesHudState.signalReason || "Call completed";
        const noteEntry = `[${dateStamp}] Stage ${salesHudState.phase} (${salesHudState.phaseLabel}) — ${lastCue}`;
        const userOnlyCommitments = extractUserCommitments(report.commitments);
        const updated = await appendClientExecutionNotes(
          preCall.activeClientId,
          noteEntry,
          {
            lastConversationSummary:
              report.executiveSummary || undefined,
            previousObjections: report.objections || undefined,
            myPreviousCommitments: userOnlyCommitments || undefined,
          }
        ).catch(() => null);
        if (updated) {
          updatePreCallContext({
            ...preCallContextRef.current,
            clientExecutionNotes: updated.clientExecutionNotes,
          });
          listClientMemories()
            .then((records) => setClientMemories(records))
            .catch(() => {});
        }
      }
    }
  }, [
    conversation.id,
    conversation.messages,
    processWithAI,
    salesHudState.phase,
    salesHudState.phaseLabel,
    salesHudState.signalReason,
    updatePreCallContext,
  ]);

  const startCapture = useCallback(async () => {
    try {
      setError("");

      const deviceId =
        selectedAudioDevices.output.id &&
        selectedAudioDevices.output.id !== "default"
          ? selectedAudioDevices.output.id
          : null;

      const hasAccess = await invoke<boolean>("check_system_audio_access", {
        deviceId,
      });
      if (!hasAccess) {
        setSetupRequired(true);
        setIsPopoverOpen(true);
        return;
      }

      const isContinuous = !vadConfig.enabled;

      // Set up conversation and reset Sales HUD for the new session
      captureGenerationRef.current += 1;
      const conversationId = generateConversationId("sysaudio");
      setConversation({
        id: conversationId,
        title: "",
        messages: [],
        createdAt: 0,
        updatedAt: 0,
      });
      researchAbortRef.current?.abort();
    researchAbortRef.current = null;
    setLiveResearchRecords([]);
    setLiveSignals([]);
    setSalesHudState(createInitialHudState());
      recentClientTurnsRef.current = [];
      pendingClientChunksRef.current = [];

      // If continuous mode
      if (isContinuous) {
        setCapturing(true);
        setIsPopoverOpen(true);
        setIsContinuousMode(true);
        setRecordingProgress(0);
        setIsRecordingInContinuousMode(false);
        return;
      }

      // VAD mode: Stop any existing capture, start new capture, and only then mark capturing=true
      await invoke<string>("stop_system_audio_capture");

      await invoke<string>("start_system_audio_capture", {
        vadConfig: vadConfig,
        deviceId: deviceId,
      });

      setCapturing(true);
      setIsPopoverOpen(true);
      setIsContinuousMode(false);
      setRecordingProgress(0);
    } catch (err) {
      setCapturing(false);
      const errorMessage = err instanceof Error ? err.message : String(err);
      setError(errorMessage);
      setIsPopoverOpen(true);
    }
  }, [vadConfig, selectedAudioDevices.output.id]);

  const stopCapture = useCallback(async () => {
    try {
      // Advance generation and abort in-flight STT requests so late transcriptions never enqueue after stop
      captureGenerationRef.current += 1;
      for (const ctrl of sttAbortControllersRef.current) {
        ctrl.abort();
      }
      sttAbortControllersRef.current.clear();

      // Stop the audio capture (Rust flushes remaining VAD buffer first)
      await invoke<string>("stop_system_audio_capture");

      // Flush any pending client chunks without discarding final speech
      if (clientMergeTimerRef.current) {
        clearTimeout(clientMergeTimerRef.current);
        clientMergeTimerRef.current = null;
      }
      const remainingChunks = pendingClientChunksRef.current.splice(0);
      if (remainingChunks.length > 0) {
        const mergedClientText = remainingChunks.join(" ");
        const attributedClientText = formatSpeakerTurn(
          "client",
          mergedClientText
        );
        const basePrompt = useSystemPromptRef.current
          ? systemPromptRef.current || DEFAULT_SYSTEM_PROMPT
          : contextContentRef.current || DEFAULT_SYSTEM_PROMPT;
        const activeClient = clientMemoriesRef.current.find(
          (c) => c.id === preCallContextRef.current.activeClientId
        );
        const effectiveSystemPrompt = buildSalesCoPilotPrompt(
          basePrompt,
          preCallContextRef.current,
          activeClient
        );
        const previousMessages = conversationMessagesRef.current.map((msg) => ({
          role: msg.role,
          content: msg.content,
        }));
        await processWithAIRef.current?.(
          attributedClientText,
          effectiveSystemPrompt,
          previousMessages,
          { source: "client" }
        );
      }

      // Reset capture UI flags (preserve conversation messages & allow autosave)
      setCapturing(false);
      setIsProcessing(false);
      setIsContinuousMode(false);
      setIsRecordingInContinuousMode(false);
      setRecordingProgress(0);
      setError("");
      setIsPopoverOpen(false);
    } catch (err) {
      setCapturing(false);
      const errorMessage = err instanceof Error ? err.message : String(err);
      setError(`Failed to stop capture: ${errorMessage}`);
      console.error("Stop capture error:", err);
    }
  }, []);

  // Manual stop for continuous recording
  const manualStopAndSend = useCallback(async () => {
    try {
      if (!isContinuousMode) {
        console.warn("Not in continuous mode");
        return;
      }

      // Show processing state immediately
      setIsProcessing(true);

      // Trigger manual stop event
      await invoke("manual_stop_continuous");
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      setError(`Failed to manually stop: ${errorMessage}`);
      setIsProcessing(false); // Clear processing state on error
      console.error("Manual stop error:", err);
    }
  }, [isContinuousMode]);

  const handleSetup = useCallback(async () => {
    try {
      const platform = navigator.platform.toLowerCase();

      if (platform.includes("mac") || platform.includes("win")) {
        await invoke("request_system_audio_access");
      }

      // Delay to give the user time to grant permissions in the system dialog.
      await new Promise((resolve) => setTimeout(resolve, 3000));

      const hasAccess = await invoke<boolean>("check_system_audio_access");
      if (hasAccess) {
        setSetupRequired(false);
        await startCapture();
      } else {
        setSetupRequired(true);
        setError("Permission not granted. Please try the manual steps.");
      }
    } catch (err) {
      setError("Failed to request access. Please try the manual steps below.");
      setSetupRequired(true);
    }
  }, [startCapture]);

  useEffect(() => {
    const shouldOpenPopover =
      capturing ||
      setupRequired ||
      isAIProcessing ||
      !!lastAIResponse ||
      !!error;
    setIsPopoverOpen(shouldOpenPopover);
    resizeWindow(shouldOpenPopover);
  }, [
    capturing,
    setupRequired,
    isAIProcessing,
    lastAIResponse,
    error,
    resizeWindow,
  ]);

  useEffect(() => {
    globalShortcuts.registerSystemAudioCallback(async () => {
      if (capturing) {
        await stopCapture();
      } else {
        await startCapture();
      }
    });
  }, [startCapture, stopCapture]);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      invoke("stop_system_audio_capture").catch(() => {});
    };
  }, []);

  const runSerializedSave = useCallback((convToSave: ChatConversation): Promise<void> => {
    if (
      !convToSave.id ||
      convToSave.updatedAt === 0 ||
      convToSave.messages.length === 0
    ) {
      return saveDrainPromiseRef.current ?? Promise.resolve();
    }

    pendingSaveRef.current = convToSave;

    if (saveDrainPromiseRef.current) {
      return saveDrainPromiseRef.current;
    }

    const drainPromise = (async () => {
      isSavingRef.current = true;
      try {
        while (pendingSaveRef.current) {
          const current = pendingSaveRef.current;
          pendingSaveRef.current = null;
          try {
            await saveConversation(current);
          } catch (error) {
            console.error("Failed to save system audio conversation:", error);
          }
        }
      } finally {
        isSavingRef.current = false;
        saveDrainPromiseRef.current = null;
      }
    })();

    saveDrainPromiseRef.current = drainPromise;
    return drainPromise;
  }, []);

  // Debounced save to prevent race conditions and improve performance
  useEffect(() => {
    // Clear any pending save
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    // Only debounce if there are messages to save
    if (
      !conversation.id ||
      conversation.updatedAt === 0 ||
      conversation.messages.length === 0
    ) {
      return;
    }

    // Debounce saves (only save 500ms after last change)
    saveTimeoutRef.current = setTimeout(() => {
      void runSerializedSave(conversation);
    }, CONVERSATION_SAVE_DEBOUNCE_MS);

    // Cleanup on unmount or dependency change
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, [
    conversation,
    runSerializedSave,
  ]);

  const startNewConversation = useCallback(async () => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }
    // Flush previous conversation to SQLite before clearing state
    await runSerializedSave(conversationRef.current);

    if (clientMergeTimerRef.current) {
      clearTimeout(clientMergeTimerRef.current);
      clientMergeTimerRef.current = null;
    }
    pendingClientChunksRef.current = [];
    recentClientTurnsRef.current = [];
    setConversation({
      id: generateConversationId("sysaudio"),
      title: "",
      messages: [],
      createdAt: 0,
      updatedAt: 0,
    });
    setLastTranscription("");
    setLastAIResponse("");
    setError("");
    setSetupRequired(false);
    setIsProcessing(false);
    setIsAIProcessing(false);
    setIsPopoverOpen(false);
    setUseSystemPrompt(true);
    researchAbortRef.current?.abort();
    researchAbortRef.current = null;
    setLiveResearchRecords([]);
    setLiveSignals([]);
    setSalesHudState(createInitialHudState());
  }, [runSerializedSave]);

  // Update VAD configuration
  const updateVadConfiguration = useCallback(async (config: VadConfig) => {
    try {
      setVadConfig(config);
      safeLocalStorage.setItem("vad_config", JSON.stringify(config));
      await invoke("update_vad_config", { config });
    } catch (error) {
      console.error("Failed to update VAD config:", error);
    }
  }, []);

  useEffect(() => {
    if (capturing) {
      setIsContinuousMode(!vadConfig.enabled);

      if (!vadConfig.enabled) {
        setIsRecordingInContinuousMode(false);
      }
    }
  }, [vadConfig.enabled, capturing]);

  // Keyboard arrow key support for scrolling (local shortcut)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isPopoverOpen) return;

      const scrollElement = scrollAreaRef.current?.querySelector(
        "[data-radix-scroll-area-viewport]"
      ) as HTMLElement;

      if (!scrollElement) return;

      const scrollAmount = 100; // pixels to scroll

      if (e.key === "ArrowDown") {
        e.preventDefault();
        scrollElement.scrollBy({ top: scrollAmount, behavior: "smooth" });
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        scrollElement.scrollBy({ top: -scrollAmount, behavior: "smooth" });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPopoverOpen]);

  // Keyboard shortcuts for continuous mode recording (local shortcuts)
  useEffect(() => {
    const handleRecordingShortcuts = (e: KeyboardEvent) => {
      if (!isPopoverOpen || !isContinuousMode) return;
      if (isProcessing || isAIProcessing) return;

      // Enter: Start recording (when not recording) or Stop & Send (when recording)
      if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        if (!isRecordingInContinuousMode) {
          startContinuousRecording();
        } else {
          manualStopAndSend();
        }
      }

      // Escape: Ignore recording (when recording)
      if (e.key === "Escape" && isRecordingInContinuousMode) {
        e.preventDefault();
        ignoreContinuousRecording();
      }

      // Space: Start recording (when not recording) - only if not typing in input
      if (
        e.key === " " &&
        !isRecordingInContinuousMode &&
        !e.metaKey &&
        !e.ctrlKey &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        startContinuousRecording();
      }
    };

    window.addEventListener("keydown", handleRecordingShortcuts);
    return () =>
      window.removeEventListener("keydown", handleRecordingShortcuts);
  }, [
    isPopoverOpen,
    isContinuousMode,
    isRecordingInContinuousMode,
    isProcessing,
    isAIProcessing,
    startContinuousRecording,
    manualStopAndSend,
    ignoreContinuousRecording,
  ]);

  return {
    capturing,
    isProcessing,
    isAIProcessing,
    lastTranscription,
    lastAIResponse,
    error,
    setupRequired,
    startCapture,
    stopCapture,
    handleSetup,
    isPopoverOpen,
    setIsPopoverOpen,
    // Conversation management
    conversation,
    setConversation,
    // AI processing
    processWithAI,
    // Context management
    useSystemPrompt,
    setUseSystemPrompt: updateUseSystemPrompt,
    contextContent,
    setContextContent: updateContextContent,
    preCallContext,
    setPreCallContext: updatePreCallContext,
    clientMemories,
    saveActiveClientMemory,
    selectClientMemory,
    deleteSavedClientMemory,
    salesHudState,
    activePreCallBrief,
    liveSignals,
    liveResearchRecords,
    pauseSuggestions,
    setPauseSuggestions,
    refineActiveResponse,
    generatePostCallSummary,
    startNewConversation,
    // Window resize
    resizeWindow,
    quickActions,
    addQuickAction,
    removeQuickAction,
    isManagingQuickActions,
    setIsManagingQuickActions,
    showQuickActions,
    setShowQuickActions,
    handleQuickActionClick,
    // VAD configuration
    vadConfig,
    updateVadConfiguration,
    // Continuous recording
    isContinuousMode,
    isRecordingInContinuousMode,
    recordingProgress,
    manualStopAndSend,
    startContinuousRecording,
    ignoreContinuousRecording,
    // Scroll area ref for keyboard navigation
    scrollAreaRef,
  };
}
