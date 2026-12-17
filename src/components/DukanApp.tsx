"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import {
  Wifi,
  WifiOff,
  Store,
  AlertCircle,
  RefreshCw,
  Lock,
} from "lucide-react";
import { ShopProvider, useShop } from "@/context/ShopContext";
import { useTranslation } from "@/i18n/LanguageProvider";
import { hasKhataPin } from "@/lib/pinLock";
import { logAppError } from "@/lib/errorLogger";
import {
  applySavedPreferences,
  hasSeenWalkthrough,
  subscribePreferences,
} from "@/lib/preferences";
import { AuthScreen } from "./AuthScreen";
import { OnboardingScreen } from "./OnboardingScreen";
import { ItemsTab } from "./ItemsTab";
import { BottomNav, type AppTab } from "./BottomNav";
import { LanguageToggle } from "./LanguageToggle";
import { InstallPromptBanner } from "./InstallPromptBanner";
import { KhataPinGate } from "./KhataPinGate";
import { OnboardingWalkthrough } from "./OnboardingWalkthrough";

const KhataTab = dynamic(
  () => import("./KhataTab").then((m) => m.KhataTab),
  { ssr: false },
);

const SettingsTab = dynamic(
  () => import("./SettingsTab").then((m) => m.SettingsTab),
  { ssr: false },
);

function AppShell() {
  const { t } = useTranslation();
  const {
    user,
    authLoading,
    dataLoading,
    dataError,
    isOnline,
    pendingSyncCount,
    syncStatus,
    shop,
    membership,
    deactivated,
    needsOnboarding,
    refreshShopData,
    flushOfflineQueue,
  } = useShop();

  const [activeTab, setActiveTab] = useState<AppTab>("items");
  const [khataUnlocked, setKhataUnlocked] = useState(false);
  const [manualWalkthrough, setManualWalkthrough] = useState(false);

  const walkthroughSeen = useSyncExternalStore(
    subscribePreferences,
    hasSeenWalkthrough,
    () => true,
  );

  // Apply persisted text size and theme mode on mount
  useEffect(() => {
    applySavedPreferences();
  }, []);

  // Global client error capture
  useEffect(() => {
    function onError(event: ErrorEvent) {
      void logAppError("window.onerror", event.error ?? event.message, {
        shopId: shop?.id,
        userId: user?.id,
      });
    }
    function onUnhandledRejection(event: PromiseRejectionEvent) {
      void logAppError("window.unhandledrejection", event.reason, {
        shopId: shop?.id,
        userId: user?.id,
      });
    }
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
    };
  }, [shop?.id, user?.id]);

  if (authLoading || (user && dataLoading && !shop && !deactivated)) {
    return (
      <main className="min-h-screen bg-[#FFFBF5] flex flex-col items-center justify-center p-6 gap-4">
        <div className="w-16 h-16 rounded-3xl bg-amber-700 text-white flex items-center justify-center animate-pulse shadow-sm">
          <Store className="w-9 h-9" />
        </div>
        <p className="text-xl font-bold text-stone-800">{t("app.loading")}</p>
      </main>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  if (dataError && !shop) {
    return (
      <div className="min-h-screen bg-[#FFFBF5] flex flex-col items-center justify-center p-6 max-w-md mx-auto text-center gap-4">
        <div className="w-16 h-16 rounded-3xl bg-red-100 text-red-700 flex items-center justify-center">
          <AlertCircle className="w-9 h-9" />
        </div>
        <h2 className="text-xl font-bold text-stone-900">
          {t("items.loadError")}
        </h2>
        <p className="text-base text-stone-600">{t("app.errorGeneric")}</p>
        <button
          type="button"
          onClick={() => void refreshShopData()}
          className="w-full min-h-[54px] rounded-2xl bg-amber-700 text-white font-bold text-lg flex items-center justify-center gap-2"
        >
          <RefreshCw className="w-5 h-5" />
          <span>{t("app.retry")}</span>
        </button>
      </div>
    );
  }

  if (deactivated || needsOnboarding || !shop || !membership) {
    return <OnboardingScreen />;
  }

  const isOwner = membership.role === "owner";
  const resolvedTab: AppTab =
    activeTab === "khata" && !isOwner ? "items" : activeTab;

  const pinEnabled = isOwner && hasKhataPin(shop.id);
  const khataLocked = resolvedTab === "khata" && pinEnabled && !khataUnlocked;

  function handleTabChange(nextTab: AppTab) {
    if (nextTab !== "khata") {
      setKhataUnlocked(false);
    }
    setActiveTab(nextTab);
  }

  return (
    <div className="min-h-screen bg-[#FFFBF5] flex flex-col">
      {/* Top Sticky App Bar */}
      <header className="no-print sticky top-0 z-30 bg-[#FFFBF5]/95 backdrop-blur border-b-2 border-amber-200 px-3 sm:px-4 py-2.5">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-stone-900 truncate">
              {shop.name}
            </h1>
            <div className="flex items-center gap-1.5 text-xs font-bold">
              {!isOnline ? (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-red-700 shrink-0" />
                  <span className="text-red-800 truncate">
                    {t("app.offlineBanner", { count: pendingSyncCount })}
                  </span>
                </>
              ) : syncStatus === "syncing" || pendingSyncCount > 0 ? (
                <button
                  type="button"
                  onClick={() => void flushOfflineQueue()}
                  className="inline-flex items-center gap-1 text-amber-800"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      syncStatus === "syncing" ? "animate-spin" : ""
                    }`}
                  />
                  <span>
                    {t("app.syncingPending", { count: pendingSyncCount })}
                  </span>
                </button>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-600 inline-block shrink-0" />
                  <Wifi className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span className="text-emerald-800">{t("app.syncing")}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {resolvedTab === "khata" && pinEnabled && khataUnlocked && (
              <button
                type="button"
                onClick={() => setKhataUnlocked(false)}
                aria-label={t("pin.lockNow")}
                className="min-h-[48px] min-w-[48px] rounded-xl border-2 border-amber-300 bg-amber-50 text-amber-900 flex items-center justify-center"
              >
                <Lock className="w-5 h-5" />
              </button>
            )}
            <LanguageToggle compact />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-lg mx-auto px-3 sm:px-4 pt-3 pb-28">
        <InstallPromptBanner />

        {!isOnline && (
          <div className="no-print mb-3 bg-red-50 border-2 border-red-300 rounded-2xl px-3.5 py-2.5 text-sm font-bold text-red-900 flex items-center justify-between gap-2">
            <span>{t("app.offlineNotice")}</span>
            {pendingSyncCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-red-700 text-white text-xs shrink-0">
                {pendingSyncCount}
              </span>
            )}
          </div>
        )}

        {resolvedTab === "items" && (
          <ItemsTab onGoToKhata={() => handleTabChange("khata")} />
        )}
        {resolvedTab === "khata" &&
          isOwner &&
          (khataLocked ? (
            <KhataPinGate
              shopId={shop.id}
              onUnlock={() => setKhataUnlocked(true)}
            />
          ) : (
            <KhataTab />
          ))}
        {resolvedTab === "settings" && (
          <SettingsTab onOpenWalkthrough={() => setManualWalkthrough(true)} />
        )}
      </main>

      {(!walkthroughSeen || manualWalkthrough) && (
        <OnboardingWalkthrough onClose={() => setManualWalkthrough(false)} />
      )}

      {/* Bottom Tab Navigation */}
      <BottomNav
        activeTab={resolvedTab}
        onChange={handleTabChange}
        isOwner={isOwner}
      />
    </div>
  );
}

/**
 * Root client container providing Shop & Realtime context.
 */
export function DukanApp() {
  return (
    <ShopProvider>
      <AppShell />
    </ShopProvider>
  );
}
