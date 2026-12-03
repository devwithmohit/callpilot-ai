import { invoke } from "@tauri-apps/api/core";
import { safeLocalStorage } from "../storage";
import { STORAGE_KEYS } from "@/config";

export async function shouldUsePluelyAPI(): Promise<boolean> {
  try {
    if (safeLocalStorage.getItem(STORAGE_KEYS.STRICT_LOCAL_ONLY) === "true") {
      return false;
    }

    const pluelyApiEnabled =
      safeLocalStorage.getItem(STORAGE_KEYS.PLUELY_API_ENABLED) === "true";
    if (!pluelyApiEnabled) return false;

    const hasLicense = await invoke<boolean>("check_license_status");
    return hasLicense;
  } catch (error) {
    console.warn("Failed to check Pluely API availability:", error);
    return false;
  }
}
