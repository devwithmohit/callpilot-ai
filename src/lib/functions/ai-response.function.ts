import {
  buildDynamicMessages,
  deepVariableReplacer,
  extractVariables,
  getByPath,
  getStreamingContent,
} from "./common.function";
import { Message, TYPE_PROVIDER } from "@/types";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import curl2Json from "@bany/curl-to-json";
import { shouldUsePluelyAPI } from "./pluely.api";
import { CHUNK_POLL_INTERVAL_MS } from "../chat-constants";
import { getResponseSettings, RESPONSE_LENGTHS, LANGUAGES } from "@/lib";
import { MARKDOWN_FORMATTING_INSTRUCTIONS, STORAGE_KEYS } from "@/config/constants";
import { safeLocalStorage } from "../storage";

const FALLBACK_STATUS_CODES = new Set([404, 429, 503]);

function extractGroqKeyFromStorageKey(storageKey: string): string | null {
  try {
    const raw = safeLocalStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const providerId = String(parsed?.provider || "").toLowerCase();
    if (!providerId.includes("groq")) return null;
    const vars = parsed?.variables || {};
    const key = vars.api_key || vars.API_KEY || vars.groq_api_key;
    return typeof key === "string" && key.trim() ? key.trim() : null;
  } catch {
    return null;
  }
}

function resolveGroqFallbackKey(): string | null {
  return (
    extractGroqKeyFromStorageKey(STORAGE_KEYS.SELECTED_AI_PROVIDER) ||
    extractGroqKeyFromStorageKey(STORAGE_KEYS.SELECTED_STT_PROVIDER)
  );
}

function buildEnhancedSystemPrompt(
  baseSystemPrompt?: string,
  skipResponseSettings = false
): string {
  const responseSettings = getResponseSettings();
  const prompts: string[] = [];

  if (baseSystemPrompt) {
    prompts.push(baseSystemPrompt);
  }

  if (!skipResponseSettings) {
    const lengthOption = RESPONSE_LENGTHS.find(
      (l) => l.id === responseSettings.responseLength
    );
    if (lengthOption?.prompt?.trim()) {
      prompts.push(lengthOption.prompt);
    }
  }

  const languageOption = LANGUAGES.find(
    (l) => l.id === responseSettings.language
  );
  if (languageOption?.prompt?.trim()) {
    prompts.push(languageOption.prompt);
  }

  // Add markdown formatting instructions
  prompts.push(MARKDOWN_FORMATTING_INSTRUCTIONS);

  return prompts.join(" ");
}

// Pluely AI streaming function
async function* fetchPluelyAIResponse(params: {
  systemPrompt?: string;
  userMessage: string;
  imagesBase64?: string[];
  history?: Message[];
  signal?: AbortSignal;
}): AsyncIterable<string> {
  try {
    const {
      systemPrompt,
      userMessage,
      imagesBase64 = [],
      history = [],
      signal,
    } = params;

    // Check if already aborted before starting
    if (signal?.aborted) {
      return;
    }

    // Convert history to the expected format
    let historyString: string | undefined;
    if (history.length > 0) {
      // Create a copy before reversing to avoid mutating the original array
      const formattedHistory = [...history].reverse().map((msg) => ({
        role: msg.role,
        content: [{ type: "text", text: msg.content }],
      }));
      historyString = JSON.stringify(formattedHistory);
    }

    // Handle images - can be string or array
    let imageBase64: any = undefined;
    if (imagesBase64.length > 0) {
      imageBase64 = imagesBase64.length === 1 ? imagesBase64[0] : imagesBase64;
    }

    // Set up request-correlated streaming event listeners
    const requestId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    let streamComplete = false;
    let streamError: string | null = null;
    const streamChunks: string[] = [];

    const unlisten = await listen<{ request_id?: string; chunk?: string } | string>(
      "chat_stream_chunk",
      (event) => {
        if (typeof event.payload === "string") {
          streamChunks.push(event.payload);
        } else if (
          event.payload?.request_id === requestId &&
          typeof event.payload.chunk === "string"
        ) {
          streamChunks.push(event.payload.chunk);
        }
      }
    );

    const unlistenComplete = await listen<{ request_id?: string } | string>(
      "chat_stream_complete",
      (event) => {
        if (
          typeof event.payload === "string" ||
          event.payload?.request_id === requestId
        ) {
          streamComplete = true;
        }
      }
    );

    const unlistenError = await listen<{ request_id?: string; error?: string }>(
      "chat_stream_error",
      (event) => {
        if (event.payload?.request_id === requestId) {
          streamError = event.payload.error || "Stream error";
          streamComplete = true;
        }
      }
    );

    try {
      // Check if aborted before starting invoke
      if (signal?.aborted) {
        return;
      }

      // Start the streaming request without awaiting completion before consuming chunks
      let invokeError: unknown = null;
      const invokePromise = invoke("chat_stream_response", {
        userMessage,
        systemPrompt,
        imageBase64,
        history: historyString,
        requestId,
      }).catch((err) => {
        invokeError = err;
        streamComplete = true;
      });

      // Yield chunks as they come in
      let lastIndex = 0;
      while (!streamComplete) {
        // Check if aborted during streaming
        if (signal?.aborted) {
          void invoke("cancel_chat_stream", { requestId }).catch(() => {});
          return;
        }

        // Wait a bit for chunks to accumulate
        await new Promise((resolve) =>
          setTimeout(resolve, CHUNK_POLL_INTERVAL_MS)
        );

        // Check again after timeout
        if (signal?.aborted) {
          void invoke("cancel_chat_stream", { requestId }).catch(() => {});
          return;
        }

        // Yield any new chunks
        for (let i = lastIndex; i < streamChunks.length; i++) {
          yield streamChunks[i];
        }
        lastIndex = streamChunks.length;
      }

      await invokePromise;
      if (streamError) {
        throw new Error(streamError);
      }
      if (invokeError) {
        throw invokeError instanceof Error
          ? invokeError
          : new Error(String(invokeError));
      }

      // Final abort check before yielding remaining chunks
      if (signal?.aborted) {
        return;
      }

      // Yield any remaining chunks
      for (let i = lastIndex; i < streamChunks.length; i++) {
        yield streamChunks[i];
      }
    } finally {
      unlisten();
      unlistenComplete();
      unlistenError();
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new Error(`Pluely API Error: ${errorMessage}`);
  }
}

export async function* fetchAIResponse(params: {
  provider: TYPE_PROVIDER | undefined;
  selectedProvider: {
    provider: string;
    variables: Record<string, string>;
  };
  systemPrompt?: string;
  history?: Message[];
  userMessage: string;
  imagesBase64?: string[];
  signal?: AbortSignal;
  maxTokens?: number;
  skipResponseSettings?: boolean;
}): AsyncIterable<string> {
  try {
    const {
      provider,
      selectedProvider,
      systemPrompt,
      history = [],
      userMessage,
      imagesBase64 = [],
      signal,
      maxTokens,
      skipResponseSettings = false,
    } = params;

    // Check if already aborted
    if (signal?.aborted) {
      return;
    }

    const enhancedSystemPrompt = buildEnhancedSystemPrompt(
      systemPrompt,
      skipResponseSettings
    );

    // Check if we should use Pluely API instead
    const usePluelyAPI = await shouldUsePluelyAPI();
    if (usePluelyAPI) {
      yield* fetchPluelyAIResponse({
        systemPrompt: enhancedSystemPrompt,
        userMessage,
        imagesBase64,
        history,
        signal,
      });
      return;
    }
    if (!provider) {
      throw new Error(`Provider not provided`);
    }
    if (!selectedProvider) {
      throw new Error(`Selected provider not provided`);
    }

    let curlJson;
    try {
      curlJson = curl2Json(provider.curl);
    } catch (error) {
      throw new Error(
        `Failed to parse curl: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }

    const extractedVariables = extractVariables(provider.curl);
    const requiredVars = extractedVariables.filter(
      ({ key }) => key !== "SYSTEM_PROMPT" && key !== "TEXT" && key !== "IMAGE"
    );
    for (const { key } of requiredVars) {
      if (
        !selectedProvider.variables?.[key] ||
        selectedProvider.variables[key].trim() === ""
      ) {
        throw new Error(
          `Missing required variable: ${key}. Please configure it in settings.`
        );
      }
    }

    if (!userMessage) {
      throw new Error("User message is required");
    }
    if (imagesBase64.length > 0 && !provider.curl.includes("{{IMAGE}}")) {
      throw new Error(
        `Provider ${provider?.id ?? "unknown"} does not support image input`
      );
    }

    let bodyObj: any = curlJson.data
      ? JSON.parse(JSON.stringify(curlJson.data))
      : {};
    const messagesKey = Object.keys(bodyObj).find((key) =>
      ["messages", "contents", "conversation", "history"].includes(key)
    );

    if (messagesKey && Array.isArray(bodyObj[messagesKey])) {
      const finalMessages = buildDynamicMessages(
        bodyObj[messagesKey],
        history,
        userMessage,
        imagesBase64
      );
      bodyObj[messagesKey] = finalMessages;
    }

    const allVariables = {
      ...Object.fromEntries(
        Object.entries(selectedProvider.variables).map(([key, value]) => [
          key.toUpperCase(),
          value,
        ])
      ),
      SYSTEM_PROMPT: enhancedSystemPrompt || "",
    };

    bodyObj = deepVariableReplacer(bodyObj, allVariables);
    let url = deepVariableReplacer(curlJson.url || "", allVariables);

    const headers = deepVariableReplacer(curlJson.header || {}, allVariables);
    headers["Content-Type"] = "application/json";

    if (provider?.streaming) {
      if (typeof bodyObj === "object" && bodyObj !== null) {
        const streamKey = Object.keys(bodyObj).find(
          (k) => k.toLowerCase() === "stream"
        );
        if (streamKey) {
          bodyObj[streamKey] = true;
        } else {
          bodyObj.stream = true;
        }
      }
    }

    if (typeof maxTokens === "number" && maxTokens > 0) {
      if (typeof bodyObj === "object" && bodyObj !== null) {
        bodyObj.max_tokens = maxTokens;
      }
    }

    const fetchFunction = tauriFetch;
    const requestInit: RequestInit = {
      method: curlJson.method || "POST",
      headers,
      body: curlJson.method === "GET" ? undefined : JSON.stringify(bodyObj),
      signal,
    };

    let response: Response | null = null;
    let primaryError: Error | null = null;
    try {
      response = await fetchFunction(url, requestInit);
      if (
        (response.status === 429 || response.status === 503) &&
        !signal?.aborted
      ) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        if (!signal?.aborted) {
          response = await fetchFunction(url, requestInit);
        }
      }
    } catch (fetchError) {
      // Check if aborted
      if (
        signal?.aborted ||
        (fetchError instanceof Error && fetchError.name === "AbortError")
      ) {
        return; // Silently return on abort
      }
      primaryError =
        fetchError instanceof Error
          ? fetchError
          : new Error(String(fetchError));
    }

    let activeStreaming = Boolean(provider?.streaming);
    let activeContentPath = provider?.responseContentPath || "";

    const shouldFallbackToGroq =
      provider.id !== "groq" &&
      !signal?.aborted &&
      (primaryError !== null ||
        (response !== null &&
          !response.ok &&
          FALLBACK_STATUS_CODES.has(response.status)));

    if (shouldFallbackToGroq) {
      const groqKey = resolveGroqFallbackKey();
      if (groqKey) {
        const fallbackMessages: Array<{ role: string; content: string }> = [];
        if (enhancedSystemPrompt) {
          fallbackMessages.push({ role: "system", content: enhancedSystemPrompt });
        }
        for (const msg of [...history].reverse()) {
          if (typeof msg.content === "string") {
            fallbackMessages.push({ role: msg.role, content: msg.content });
          }
        }
        fallbackMessages.push({ role: "user", content: userMessage });

        try {
          const fallbackResp = await tauriFetch(
            "https://api.groq.com/openai/v1/chat/completions",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${groqKey}`,
              },
              body: JSON.stringify({
                model: "llama-3.1-8b-instant",
                messages: fallbackMessages,
                stream: true,
                max_tokens: maxTokens ?? 220,
              }),
              signal,
            }
          );
          if (fallbackResp.ok) {
            response = fallbackResp;
            primaryError = null;
            activeStreaming = true;
            activeContentPath = "choices[0].message.content";
          }
        } catch {
          // Keep original error if fallback fails
        }
      }
    }

    if (primaryError) {
      throw new Error(`Network error during API request: ${primaryError.message}`);
    }

    if (!response) {
      throw new Error("No response received from AI provider");
    }

    if (!response.ok) {
      let errorText = "";
      try {
        errorText = await response.text();
      } catch {}
      let conciseMessage = errorText;
      if (errorText) {
        try {
          const parsed = JSON.parse(errorText);
          conciseMessage =
            parsed?.error?.message ||
            parsed?.message ||
            parsed?.error ||
            errorText;
          if (typeof conciseMessage !== "string") {
            conciseMessage = JSON.stringify(conciseMessage);
          }
        } catch {
          // Keep plain text
        }
      }
      throw new Error(
        `AI provider error (${response.status} ${response.statusText})${
          conciseMessage ? `: ${conciseMessage.slice(0, 220)}` : ""
        }`
      );
    }

    if (!activeStreaming) {
      let json;
      try {
        json = await response.json();
      } catch (parseError) {
        yield `Failed to parse non-streaming response: ${
          parseError instanceof Error ? parseError.message : "Unknown error"
        }`;
        return;
      }
      const content = getByPath(json, activeContentPath) || "";
      yield content;
      return;
    }

    if (!response.body) {
      yield "Streaming not supported or response body missing";
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      // Check if aborted
      if (signal?.aborted) {
        reader.cancel();
        return;
      }

      let readResult;
      try {
        readResult = await reader.read();
      } catch (readError) {
        // Check if aborted
        if (
          signal?.aborted ||
          (readError instanceof Error && readError.name === "AbortError")
        ) {
          return; // Silently return on abort
        }
        yield `Error reading stream: ${
          readError instanceof Error ? readError.message : "Unknown error"
        }`;
        return;
      }
      const { done, value } = readResult;
      if (done) {
        buffer += decoder.decode();
        if (buffer.trim()) {
          for (const line of buffer.split("\n")) {
            if (line.startsWith("data:")) {
              const trimmed = line.substring(5).trim();
              if (!trimmed || trimmed === "[DONE]") continue;
              try {
                const parsed = JSON.parse(trimmed);
                const delta = getStreamingContent(parsed, activeContentPath);
                if (delta) {
                  yield delta;
                }
              } catch {
                // Ignore incomplete final JSON
              }
            }
          }
        }
        break;
      }

      // Check if aborted before processing
      if (signal?.aborted) {
        reader.cancel();
        return;
      }

      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (line.startsWith("data:")) {
          const trimmed = line.substring(5).trim();
          if (!trimmed || trimmed === "[DONE]") continue;
          try {
            const parsed = JSON.parse(trimmed);
            const delta = getStreamingContent(
              parsed,
              activeContentPath
            );
            if (delta) {
              yield delta;
            }
          } catch (e) {
            // Ignore parsing errors for partial JSON chunks
          }
        }
      }
    }
  } catch (error) {
    throw new Error(
      `Error in fetchAIResponse: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
  }
}
