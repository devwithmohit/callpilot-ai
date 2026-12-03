import { PostHog } from "tauri-plugin-posthog-api";
import { STORAGE_KEYS } from "@/config/constants";
import { safeLocalStorage } from "./storage";

export const ANALYTICS_EVENTS = {
  APP_STARTED: "app_started",
  GET_LICENSE: "get_license",
} as const;

export function isTelemetryAllowed(): boolean {
  if (safeLocalStorage.getItem(STORAGE_KEYS.STRICT_LOCAL_ONLY) === "true") {
    return false;
  }
  return safeLocalStorage.getItem(STORAGE_KEYS.TELEMETRY_OPT_IN) === "true";
}

export const captureEvent = async (
  eventName: string,
  properties?: Record<string, any>
) => {
  if (!isTelemetryAllowed()) return;
  try {
    await PostHog.capture(eventName, properties || {});
  } catch (error) {
    console.debug("Analytics event failed:", eventName, error);
  }
};

export const trackAppStart = async (appVersion: string, instanceId: string) => {
  if (!isTelemetryAllowed()) return;
  await captureEvent(ANALYTICS_EVENTS.APP_STARTED, {
    app_version: appVersion,
    platform: navigator.platform,
    instance_id: instanceId,
  });
};
