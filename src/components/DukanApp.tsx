"use client";

import React, { useState } from "react";
import { Wifi, WifiOff, Store, AlertCircle, RefreshCw } from "lucide-react";
import { ShopProvider, useShop } from "@/context/ShopContext";
import { useTranslation } from "@/i18n/LanguageProvider";
import { AuthScreen } from "./AuthScreen";
import { OnboardingScreen } from "./OnboardingScreen";
import { ItemsTab } from "./ItemsTab";
import { KhataTab } from "./KhataTab";
import { SettingsTab } from "./SettingsTab";
import { BottomNav, type AppTab } from "./BottomNav";
import { LanguageToggle } from "./LanguageToggle";

function AppShell() {
  const { t } = useTranslation();
  const {
    user,
    authLoading,
    dataLoading,
    dataError,
    isOnline,
    shop,
    membership,
    deactivated,
    needsOnboarding,
    refreshShopData,
  } = useShop();

  const [activeTab, setActiveTab] = useState<AppTab>("items");

  if (authLoading || (user && dataLoading && !shop && !deactivated)) {
    return (
      <div className="min-h-screen bg-[#FFFBF5] flex flex-col items-center justify-center p-6 gap-4">
        <div className="w-16 h-16 rounded-3xl bg-amber-700 text-white flex items-center justify-center animate-pulse shadow-sm">
          <Store className="w-9 h-9" />
        </div>
        <p className="text-xl font-bold text-stone-800">{t("app.loading")}</p>
      </div>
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

  return (
    <div className="min-h-screen bg-[#FFFBF5] flex flex-col">
      {/* Top Sticky App Bar */}
      <header className="sticky top-0 z-30 bg-[#FFFBF5]/95 backdrop-blur border-b-2 border-amber-200 px-4 py-3">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-stone-900 truncate">
              {shop.name}
            </h1>
            <div className="flex items-center gap-1.5 text-xs font-bold">
              {isOnline ? (
                <>
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
                  <Wifi className="w-3.5 h-3.5 text-emerald-700" />
                  <span className="text-emerald-800">{t("app.syncing")}</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-red-700" />
                  <span className="text-red-800">{t("app.offlineNotice")}</span>
                </>
              )}
            </div>
          </div>

          <LanguageToggle compact />
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-lg mx-auto px-3 sm:px-4 pt-3 pb-28">
        {resolvedTab === "items" && <ItemsTab />}
        {resolvedTab === "khata" && isOwner && <KhataTab />}
        {resolvedTab === "settings" && <SettingsTab />}
      </main>

      {/* Bottom Tab Navigation */}
      <BottomNav
        activeTab={resolvedTab}
        onChange={setActiveTab}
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
