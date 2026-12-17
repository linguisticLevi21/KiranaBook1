"use client";

import React, { useEffect, useState } from "react";
import {
  Copy,
  Check,
  RefreshCw,
  LogOut,
  Smartphone,
  Users,
  Store,
} from "lucide-react";
import { useTranslation } from "@/i18n/LanguageProvider";
import { useShop } from "@/context/ShopContext";
import { LanguageToggle } from "./LanguageToggle";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * Shop & Settings tab: language switch, Owner staff join code & team management,
 * PWA install guidance, and logout.
 */
export function SettingsTab() {
  const { t } = useTranslation();
  const {
    shop,
    membership,
    members,
    toggleMemberActive,
    regenerateJoinCode,
    signOut,
  } = useShop();

  const isOwner = membership?.role === "owner";

  const [copied, setCopied] = useState(false);
  const [regenBusy, setRegenBusy] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    function handleBeforeInstall(e: Event) {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    }
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  async function handleCopyCode() {
    if (!shop?.staff_join_code) return;
    try {
      await navigator.clipboard.writeText(shop.staff_join_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard may be blocked on non-HTTPS origins
    }
  }

  async function handleRegenerate() {
    setRegenBusy(true);
    try {
      await regenerateJoinCode();
    } finally {
      setRegenBusy(false);
    }
  }

  async function handleToggleMember(memberId: string, nextActive: boolean) {
    setBusyMemberId(memberId);
    try {
      await toggleMemberActive(memberId, nextActive);
    } finally {
      setBusyMemberId(null);
    }
  }

  async function handleInstallPwa() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  return (
    <div className="space-y-4">
      {/* Shop Details */}
      <div className="bg-white rounded-3xl border-2 border-amber-200 p-5 space-y-3 shadow-sm">
        <div className="flex items-center gap-2.5 text-amber-900">
          <Store className="w-6 h-6" />
          <h2 className="text-xl font-bold">{t("settings.shopInfo")}</h2>
        </div>

        <div className="grid grid-cols-1 gap-2 bg-[#FFFBF5] p-3.5 rounded-2xl border border-amber-200">
          <div>
            <div className="text-sm font-semibold text-stone-600">
              {t("settings.shopName")}
            </div>
            <div className="text-xl font-bold text-stone-900">{shop?.name}</div>
          </div>
          <div className="flex items-center justify-between pt-1">
            <div>
              <div className="text-sm font-semibold text-stone-600">
                {t("settings.yourName")}
              </div>
              <div className="text-lg font-bold text-stone-900">
                {membership?.display_name}
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-amber-100 border border-amber-300 text-amber-950 font-bold text-sm">
              {membership?.role === "owner"
                ? t("roles.owner")
                : t("roles.staff")}
            </span>
          </div>
        </div>
      </div>

      {/* Language Switcher */}
      <div className="bg-white rounded-3xl border-2 border-stone-200 p-5 space-y-3 shadow-sm">
        <h2 className="text-xl font-bold text-stone-900">
          {t("settings.languageTitle")}
        </h2>
        <LanguageToggle />
      </div>

      {/* Owner-only Staff Join Code & Team Management */}
      {isOwner && shop && (
        <>
          <div className="bg-amber-50 rounded-3xl border-2 border-amber-300 p-5 space-y-3 shadow-sm">
            <h2 className="text-xl font-bold text-stone-900">
              {t("settings.staffJoinCodeTitle")}
            </h2>
            <p className="text-base text-stone-700">
              {t("settings.staffJoinCodeHelp")}
            </p>

            <div className="bg-white rounded-2xl border-2 border-amber-400 py-3.5 px-3 text-center">
              <span className="text-2xl sm:text-3xl font-bold tracking-[0.22em] sm:tracking-[0.3em] text-amber-900 select-all">
                {shop.staff_join_code}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="min-h-[52px] px-2.5 rounded-2xl bg-amber-700 text-white font-bold text-sm sm:text-base flex items-center justify-center gap-1.5"
              >
                {copied ? (
                  <Check className="w-5 h-5 shrink-0" />
                ) : (
                  <Copy className="w-5 h-5 shrink-0" />
                )}
                <span className="truncate">
                  {copied ? t("settings.codeCopied") : t("settings.copyCode")}
                </span>
              </button>

              <button
                type="button"
                disabled={regenBusy}
                onClick={() => void handleRegenerate()}
                className="min-h-[52px] px-2.5 rounded-2xl border-2 border-amber-700 bg-white text-amber-900 font-bold text-sm sm:text-base flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-5 h-5 shrink-0 ${regenBusy ? "animate-spin" : ""}`}
                />
                <span className="truncate">{t("settings.regenerateCode")}</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-3xl border-2 border-stone-200 p-5 space-y-3 shadow-sm">
            <div className="flex items-center gap-2 text-stone-900">
              <Users className="w-6 h-6 text-amber-800" />
              <h2 className="text-xl font-bold">{t("settings.teamTitle")}</h2>
            </div>

            <div className="space-y-2.5">
              {members.map((m) => {
                const isSelf = m.user_id === membership?.user_id;
                const busy = busyMemberId === m.id;
                return (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-2xl border border-stone-200 bg-[#FFFBF5] flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-lg text-stone-900 flex items-center gap-2">
                        <span>{m.display_name}</span>
                        {isSelf && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-amber-200 text-amber-950 font-bold">
                            {t("settings.youBadge")}
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-stone-600">
                        {m.role === "owner"
                          ? t("roles.owner")
                          : t("roles.staff")}{" "}
                        •{" "}
                        <span
                          className={
                            m.is_active ? "text-emerald-700" : "text-red-700"
                          }
                        >
                          {m.is_active
                            ? t("settings.activeStatus")
                            : t("settings.inactiveStatus")}
                        </span>
                      </div>
                    </div>

                    {!isSelf && m.role === "staff" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void handleToggleMember(m.id, !m.is_active)
                        }
                        className={`min-h-[48px] px-4 rounded-2xl border-2 font-bold text-base disabled:opacity-50 ${
                          m.is_active
                            ? "border-red-300 bg-red-50 text-red-800"
                            : "border-emerald-400 bg-emerald-50 text-emerald-900"
                        }`}
                      >
                        {m.is_active
                          ? t("settings.deactivateStaff")
                          : t("settings.activateStaff")}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Install PWA on Phone */}
      <div className="bg-white rounded-3xl border-2 border-stone-200 p-5 space-y-3 shadow-sm">
        <div className="flex items-center gap-2 text-stone-900">
          <Smartphone className="w-6 h-6 text-amber-800" />
          <h2 className="text-xl font-bold">{t("settings.installTitle")}</h2>
        </div>

        {installPrompt && (
          <button
            type="button"
            onClick={() => void handleInstallPwa()}
            className="w-full min-h-[54px] rounded-2xl bg-amber-700 text-white font-bold text-lg shadow-sm"
          >
            {t("settings.installButton")}
          </button>
        )}

        <p className="text-base text-stone-700">{t("settings.installAndroid")}</p>
        <p className="text-base text-stone-700">{t("settings.installIos")}</p>
      </div>

      {/* Logout */}
      <button
        type="button"
        onClick={() => void signOut()}
        className="w-full min-h-[56px] rounded-2xl bg-stone-900 text-white font-bold text-lg flex items-center justify-center gap-2.5 shadow-sm"
      >
        <LogOut className="w-6 h-6" />
        <span>{t("auth.logout")}</span>
      </button>
    </div>
  );
}
