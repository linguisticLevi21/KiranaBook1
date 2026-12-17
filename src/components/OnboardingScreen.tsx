"use client";

import React, { useState } from "react";
import { Store, Users, LogOut, ArrowLeft, ShieldAlert } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useTranslation } from "@/i18n/LanguageProvider";
import { useShop } from "@/context/ShopContext";
import { LanguageToggle } from "./LanguageToggle";

/**
 * Lets a newly signed-up user create a shop as Owner OR join an existing shop as Staff.
 * Also displays a clear paused-access screen if deactivated by the owner.
 */
export function OnboardingScreen() {
  const { t } = useTranslation();
  const { deactivated, refreshShopData, signOut } = useShop();
  const supabase = getSupabaseBrowserClient();

  const [roleChoice, setRoleChoice] = useState<"choose" | "owner" | "staff">(
    "choose",
  );
  const [shopName, setShopName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (deactivated) {
    return (
      <main className="min-h-screen bg-[#FFFBF5] px-4 py-8 max-w-md mx-auto flex flex-col justify-center">
        <div className="bg-white rounded-3xl border-2 border-red-300 p-6 text-center space-y-4 shadow-sm">
          <div className="w-16 h-16 rounded-full bg-red-100 text-red-700 mx-auto flex items-center justify-center">
            <ShieldAlert className="w-9 h-9" />
          </div>
          <h1 className="text-2xl font-bold text-stone-900">
            {t("onboarding.deactivatedTitle")}
          </h1>
          <p className="text-lg text-stone-700">
            {t("onboarding.deactivatedDesc")}
          </p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full min-h-[54px] rounded-2xl bg-stone-800 text-white font-bold text-lg flex items-center justify-center gap-2"
          >
            <LogOut className="w-5 h-5" />
            <span>{t("auth.logout")}</span>
          </button>
        </div>
      </main>
    );
  }

  async function handleCreateShop(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (!shopName.trim() || !displayName.trim()) {
      setErrorMsg(t("onboarding.errors.missingShopInfo"));
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.rpc("create_shop_with_owner", {
        p_shop_name: shopName.trim(),
        p_owner_name: displayName.trim(),
      });
      if (error) {
        setErrorMsg(error.message || t("app.errorGeneric"));
        return;
      }
      await refreshShopData();
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinShop(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const cleanCode = joinCode.trim().toUpperCase();
    if (cleanCode.length !== 6 || !displayName.trim()) {
      setErrorMsg(t("onboarding.errors.missingJoinInfo"));
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.rpc("join_shop_by_code", {
        p_join_code: cleanCode,
        p_display_name: displayName.trim(),
      });
      if (error) {
        if (error.message.includes("INVALID_JOIN_CODE")) {
          setErrorMsg(t("onboarding.errors.invalidJoinCode"));
        } else if (error.message.includes("MEMBER_DEACTIVATED")) {
          setErrorMsg(t("onboarding.errors.memberDeactivated"));
        } else {
          setErrorMsg(error.message || t("app.errorGeneric"));
        }
        return;
      }
      await refreshShopData();
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#FFFBF5] px-4 py-6 max-w-md mx-auto flex flex-col">
      <div className="flex items-center justify-between mb-6">
        <span className="text-xl font-bold text-amber-900">{t("app.name")}</span>
        <div className="flex items-center gap-2">
          <LanguageToggle compact />
          <button
            type="button"
            onClick={() => void signOut()}
            className="min-h-[48px] px-3 rounded-xl border-2 border-stone-300 bg-white text-stone-800 flex items-center gap-1.5 font-semibold text-base"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      {roleChoice === "choose" && (
        <div className="space-y-4">
          <div>
            <h1 className="text-2xl font-bold text-stone-900">
              {t("onboarding.title")}
            </h1>
            <p className="text-lg text-stone-700 mt-1">
              {t("onboarding.subtitle")}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setRoleChoice("owner");
              setErrorMsg(null);
            }}
            className="w-full text-left bg-white rounded-3xl border-2 border-amber-400 p-5 shadow-sm active:scale-[0.99] transition-transform flex items-start gap-4"
          >
            <div className="w-14 h-14 rounded-2xl bg-amber-700 text-white flex items-center justify-center shrink-0">
              <Store className="w-8 h-8" />
            </div>
            <div>
              <div className="text-xl font-bold text-stone-900">
                {t("onboarding.ownerCardTitle")}
              </div>
              <p className="text-base text-stone-600 mt-1">
                {t("onboarding.ownerCardDesc")}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setRoleChoice("staff");
              setErrorMsg(null);
            }}
            className="w-full text-left bg-white rounded-3xl border-2 border-stone-300 p-5 shadow-sm active:scale-[0.99] transition-transform flex items-start gap-4"
          >
            <div className="w-14 h-14 rounded-2xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
              <Users className="w-8 h-8" />
            </div>
            <div>
              <div className="text-xl font-bold text-stone-900">
                {t("onboarding.staffCardTitle")}
              </div>
              <p className="text-base text-stone-600 mt-1">
                {t("onboarding.staffCardDesc")}
              </p>
            </div>
          </button>
        </div>
      )}

      {roleChoice === "owner" && (
        <form
          onSubmit={handleCreateShop}
          className="bg-white rounded-3xl border-2 border-amber-300 p-5 space-y-4 shadow-sm"
        >
          <button
            type="button"
            onClick={() => setRoleChoice("choose")}
            className="min-h-[48px] px-3 -ml-2 rounded-xl text-amber-900 font-bold flex items-center gap-1.5"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>{t("app.back")}</span>
          </button>

          <h2 className="text-xl font-bold text-stone-900">
            {t("onboarding.ownerCardTitle")}
          </h2>

          <div>
            <label className="block text-base font-bold text-stone-800 mb-1.5">
              {t("onboarding.shopNameLabel")}
            </label>
            <input
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              placeholder={t("onboarding.shopNamePlaceholder")}
              className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-stone-300 bg-stone-50 text-stone-900 text-lg focus:outline-none focus:border-amber-700 focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-base font-bold text-stone-800 mb-1.5">
              {t("onboarding.yourNameLabel")}
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t("onboarding.yourNamePlaceholder")}
              className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-stone-300 bg-stone-50 text-stone-900 text-lg focus:outline-none focus:border-amber-700 focus:bg-white"
            />
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-red-50 border-2 border-red-300 text-red-900 font-semibold">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[56px] rounded-2xl bg-amber-700 text-white font-bold text-lg shadow-sm disabled:opacity-60"
          >
            {busy ? t("onboarding.creatingShop") : t("onboarding.createShopButton")}
          </button>
        </form>
      )}

      {roleChoice === "staff" && (
        <form
          onSubmit={handleJoinShop}
          className="bg-white rounded-3xl border-2 border-emerald-300 p-5 space-y-4 shadow-sm"
        >
          <button
            type="button"
            onClick={() => setRoleChoice("choose")}
            className="min-h-[48px] px-3 -ml-2 rounded-xl text-emerald-900 font-bold flex items-center gap-1.5"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>{t("app.back")}</span>
          </button>

          <h2 className="text-xl font-bold text-stone-900">
            {t("onboarding.staffCardTitle")}
          </h2>

          <div>
            <label className="block text-base font-bold text-stone-800 mb-1.5">
              {t("onboarding.joinCodeLabel")}
            </label>
            <input
              type="text"
              maxLength={6}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder={t("onboarding.joinCodePlaceholder")}
              className="w-full min-h-[56px] px-4 rounded-2xl border-2 border-stone-300 bg-stone-50 text-stone-900 text-2xl font-bold tracking-[0.25em] uppercase text-center focus:outline-none focus:border-emerald-700 focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-base font-bold text-stone-800 mb-1.5">
              {t("onboarding.yourNameLabel")}
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t("onboarding.yourNamePlaceholder")}
              className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-stone-300 bg-stone-50 text-stone-900 text-lg focus:outline-none focus:border-emerald-700 focus:bg-white"
            />
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-red-50 border-2 border-red-300 text-red-900 font-semibold">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[56px] rounded-2xl bg-emerald-700 text-white font-bold text-lg shadow-sm disabled:opacity-60"
          >
            {busy ? t("onboarding.joiningShop") : t("onboarding.joinShopButton")}
          </button>
        </form>
      )}
    </main>
  );
}
