"use client";

import React from "react";
import { Package, BookOpenText, Settings } from "lucide-react";
import { useTranslation } from "@/i18n/LanguageProvider";

export type AppTab = "items" | "khata" | "settings";

interface BottomNavProps {
  activeTab: AppTab;
  onChange: (tab: AppTab) => void;
  isOwner: boolean;
}

/**
 * Sticky bottom navigation bar optimized for one-hand thumb reach on mobile phones.
 */
export function BottomNav({ activeTab, onChange, isOwner }: BottomNavProps) {
  const { t } = useTranslation();

  const tabs: {
    id: AppTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: "items", label: t("nav.items"), icon: Package },
    ...(isOwner
      ? [{ id: "khata" as const, label: t("nav.khata"), icon: BookOpenText }]
      : []),
    { id: "settings", label: t("nav.settings"), icon: Settings },
  ];

  return (
    <nav
      aria-label="Primary navigation"
      className="no-print fixed bottom-0 left-0 right-0 z-40 bg-white border-t-2 border-amber-200 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] pb-[env(safe-area-inset-bottom)]"
    >
      <div
        className={`max-w-lg mx-auto grid ${
          isOwner ? "grid-cols-3" : "grid-cols-2"
        }`}
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={`min-h-[64px] py-2 px-2 flex flex-col items-center justify-center gap-1 transition-colors ${
                active
                  ? "text-amber-800 bg-amber-50/90 font-bold"
                  : "text-stone-600 font-medium"
              }`}
            >
              <Icon
                className={`w-6 h-6 ${active ? "stroke-[2.5]" : "stroke-2"}`}
              />
              <span className="text-base leading-none">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
