"use client";

import React, { useState } from "react";
import { Store, LogIn, UserPlus } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useTranslation } from "@/i18n/LanguageProvider";
import { LanguageToggle } from "./LanguageToggle";

/**
 * Mobile-first email + password Login / Sign Up screen.
 */
export function AuthScreen() {
  const { t } = useTranslation();
  const supabase = getSupabaseBrowserClient();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg(t("auth.errors.emptyFields"));
      return;
    }
    if (password.length < 6) {
      setErrorMsg(t("auth.errors.weakPassword"));
      return;
    }

    setBusy(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          setErrorMsg(t("auth.errors.invalidCredentials"));
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        });
        if (error) {
          if (error.message.toLowerCase().includes("already")) {
            setErrorMsg(t("auth.errors.emailInUse"));
          } else {
            setErrorMsg(error.message || t("app.errorGeneric"));
          }
        } else if (!data.session) {
          setInfoMsg(t("auth.signupConfirmEmail"));
          setMode("login");
        }
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#FFFBF5] flex flex-col px-4 py-6 max-w-md mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2.5">
          <div className="w-12 h-12 rounded-2xl bg-amber-700 text-white flex items-center justify-center shadow-sm">
            <Store className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-stone-900 leading-tight">
              {t("app.name")}
            </h1>
            <p className="text-sm text-stone-600">{t("app.tagline")}</p>
          </div>
        </div>
        <LanguageToggle compact />
      </div>

      <div className="bg-white rounded-3xl border-2 border-amber-200 p-5 shadow-sm">
        <h2 className="text-xl font-bold text-stone-900 mb-1">
          {t("auth.welcomeTitle")}
        </h2>
        <p className="text-base text-stone-600 mb-5">
          {t("auth.welcomeSubtitle")}
        </p>

        <div className="grid grid-cols-2 gap-2 p-1.5 bg-amber-50 rounded-2xl mb-5 border border-amber-200">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setErrorMsg(null);
            }}
            className={`min-h-[48px] rounded-xl font-bold text-base transition-all ${
              mode === "login"
                ? "bg-amber-700 text-white shadow-sm"
                : "text-stone-700"
            }`}
          >
            {t("auth.loginTab")}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setErrorMsg(null);
            }}
            className={`min-h-[48px] rounded-xl font-bold text-base transition-all ${
              mode === "signup"
                ? "bg-amber-700 text-white shadow-sm"
                : "text-stone-700"
            }`}
          >
            {t("auth.signupTab")}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-base font-bold text-stone-800 mb-1.5">
              {t("auth.emailLabel")}
            </label>
            <input
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("auth.emailPlaceholder")}
              className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-stone-300 bg-stone-50 text-stone-900 text-lg focus:outline-none focus:border-amber-700 focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-base font-bold text-stone-800 mb-1.5">
              {t("auth.passwordLabel")}
            </label>
            <input
              type="password"
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("auth.passwordPlaceholder")}
              className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-stone-300 bg-stone-50 text-stone-900 text-lg focus:outline-none focus:border-amber-700 focus:bg-white"
            />
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-red-50 border-2 border-red-300 text-red-900 font-semibold text-base">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border-2 border-emerald-300 text-emerald-900 font-semibold text-base">
              {infoMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[56px] rounded-2xl bg-amber-700 hover:bg-amber-800 active:scale-[0.99] text-white font-bold text-lg flex items-center justify-center gap-2.5 shadow-sm disabled:opacity-60 transition-all"
          >
            {mode === "login" ? (
              <LogIn className="w-6 h-6" />
            ) : (
              <UserPlus className="w-6 h-6" />
            )}
            <span>
              {busy
                ? mode === "login"
                  ? t("auth.loggingIn")
                  : t("auth.signingUp")
                : mode === "login"
                  ? t("auth.loginButton")
                  : t("auth.signupButton")}
            </span>
          </button>
        </form>
      </div>
    </main>
  );
}
