"use client";

import React from "react";
import { Languages } from "lucide-react";
import { useTranslation } from "@/i18n/LanguageProvider";

/**
 * Large touch-friendly toggle switching between Hindi (default) and English.
 */
export function LanguageToggle({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useTranslation();

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => setLang(lang === "hi" ? "en" : "hi")}
        aria-label="Toggle language"
        className="min-h-[48px] px-3.5 rounded-xl border-2 border-amber-300 bg-amber-50 text-amber-950 font-bold text-base flex items-center gap-2 active:scale-95 transition-transform"
      >
        <Languages className="w-5 h-5 text-amber-800 shrink-0" />
        <span>{lang === "hi" ? "English" : "हिंदी"}</span>
      </button>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 w-full">
      <button
        type="button"
        onClick={() => setLang("hi")}
        className={`min-h-[52px] rounded-2xl border-2 font-bold text-lg transition-all ${
          lang === "hi"
            ? "bg-amber-700 text-white border-amber-800 shadow-sm"
            : "bg-white text-stone-800 border-stone-300"
        }`}
      >
        हिंदी
      </button>
      <button
        type="button"
        onClick={() => setLang("en")}
        className={`min-h-[52px] rounded-2xl border-2 font-bold text-lg transition-all ${
          lang === "en"
            ? "bg-amber-700 text-white border-amber-800 shadow-sm"
            : "bg-white text-stone-800 border-stone-300"
        }`}
      >
        English
      </button>
    </div>
  );
}
