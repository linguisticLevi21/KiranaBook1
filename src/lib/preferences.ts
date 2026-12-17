"use client";

export type TextSizeOption = "normal" | "large" | "xlarge";
export type ThemeMode = "light" | "dark";

const TEXT_SIZE_KEY = "dukan_saathi_text_size";
const THEME_KEY = "dukan_saathi_theme";
const WALKTHROUGH_KEY = "dukan_saathi_walkthrough_done";
const PREFS_EVENT = "dukan-saathi-prefs-change";

const TEXT_SIZE_PX: Record<TextSizeOption, string> = {
  normal: "16px",
  large: "19px",
  xlarge: "22px",
};

export function readTextSize(): TextSizeOption {
  if (typeof window === "undefined") return "large";
  try {
    const val = window.localStorage.getItem(TEXT_SIZE_KEY);
    if (val === "normal" || val === "large" || val === "xlarge") return val;
    return "large";
  } catch {
    return "large";
  }
}

export function saveTextSize(size: TextSizeOption): void {
  try {
    window.localStorage.setItem(TEXT_SIZE_KEY, size);
    document.documentElement.style.fontSize = TEXT_SIZE_PX[size];
    window.dispatchEvent(new Event(PREFS_EVENT));
  } catch {
    // Ignore storage error
  }
}

export function readThemeMode(): ThemeMode {
  if (typeof window === "undefined") return "light";
  try {
    const val = window.localStorage.getItem(THEME_KEY);
    return val === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function saveThemeMode(mode: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_KEY, mode);
    document.documentElement.classList.toggle("dark-theme", mode === "dark");
    window.dispatchEvent(new Event(PREFS_EVENT));
  } catch {
    // Ignore storage error
  }
}

export function applySavedPreferences(): void {
  if (typeof window === "undefined") return;
  const size = readTextSize();
  const mode = readThemeMode();
  document.documentElement.style.fontSize = TEXT_SIZE_PX[size];
  document.documentElement.classList.toggle("dark-theme", mode === "dark");
}

export function subscribePreferences(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(PREFS_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(PREFS_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function hasSeenWalkthrough(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(WALKTHROUGH_KEY) === "1";
  } catch {
    return true;
  }
}

export function markWalkthroughSeen(): void {
  try {
    window.localStorage.setItem(WALKTHROUGH_KEY, "1");
    window.dispatchEvent(new Event(PREFS_EVENT));
  } catch {
    // Ignore
  }
}

export function resetWalkthroughSeen(): void {
  try {
    window.localStorage.removeItem(WALKTHROUGH_KEY);
    window.dispatchEvent(new Event(PREFS_EVENT));
  } catch {
    // Ignore
  }
}

/**
 * Triggers a subtle tactile vibration on Android phones where supported.
 */
export function triggerTapFeedback(ms = 12): void {
  if (typeof window === "undefined") return;
  try {
    if ("vibrate" in window.navigator) {
      window.navigator.vibrate(ms);
    }
  } catch {
    // Ignore on unsupported devices (iOS Safari)
  }
}
