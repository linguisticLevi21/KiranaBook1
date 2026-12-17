"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { Download, Share, X } from "lucide-react";
import { useTranslation } from "@/i18n/LanguageProvider";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "dukan_saathi_install_banner_dismissed";

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true
  );
}

function isIosSafari(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/i.test(ua);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
  return isIos && isSafari;
}

function subscribeNoop(): () => void {
  return () => {};
}

function readInitialShouldHide(): boolean {
  if (isStandaloneMode()) return true;
  try {
    return window.localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Friendly in-app PWA install prompt for Android Chrome and iPhone Safari.
 */
export function InstallPromptBanner() {
  const { t } = useTranslation();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissedLocal, setDismissedLocal] = useState(false);

  const hiddenPersisted = useSyncExternalStore(
    subscribeNoop,
    readInitialShouldHide,
    () => true,
  );
  const showIosTip = useSyncExternalStore(
    subscribeNoop,
    isIosSafari,
    () => false,
  );

  useEffect(() => {
    function onBeforeInstall(e: Event) {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    }

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, []);

  function handleDismiss() {
    setDismissedLocal(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore
    }
  }

  async function handleInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    setDismissedLocal(true);
  }

  if (hiddenPersisted || dismissedLocal || (!deferredPrompt && !showIosTip)) {
    return null;
  }

  return (
    <div className="no-print mb-3 bg-amber-100 border-2 border-amber-400 rounded-2xl p-3 flex items-center justify-between gap-2.5 shadow-sm">
      <div className="min-w-0 flex-1">
        <div className="text-sm sm:text-base font-bold text-amber-950">
          {t("pwa.bannerTitle")}
        </div>
        {deferredPrompt ? (
          <p className="text-xs sm:text-sm text-amber-900">
            {t("pwa.bannerAndroid")}
          </p>
        ) : (
          <p className="text-xs sm:text-sm text-amber-900 flex items-center gap-1 flex-wrap">
            <Share className="w-4 h-4 inline shrink-0" />
            <span>{t("pwa.bannerIos")}</span>
          </p>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {deferredPrompt && (
          <button
            type="button"
            onClick={() => void handleInstall()}
            className="min-h-[44px] px-3 rounded-xl bg-amber-800 text-white font-bold text-sm flex items-center gap-1.5"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{t("settings.installButton")}</span>
          </button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label={t("app.close")}
          className="min-h-[44px] min-w-[44px] rounded-xl text-amber-950 flex items-center justify-center"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
