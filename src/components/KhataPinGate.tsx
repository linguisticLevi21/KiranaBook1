"use client";

import React, { useState } from "react";
import { Delete, Lock, ShieldCheck } from "lucide-react";
import { useTranslation } from "@/i18n/LanguageProvider";
import { verifyKhataPin } from "@/lib/pinLock";

interface KhataPinGateProps {
  shopId: string;
  onUnlock: () => void;
}

/**
 * 4-digit PIN lock screen protecting the Owner's Khata tab.
 */
export function KhataPinGate({ shopId, onUnlock }: KhataPinGateProps) {
  const { t } = useTranslation();
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);

  async function handleDigit(d: string) {
    setError(false);
    if (pin.length >= 4) return;
    const next = `${pin}${d}`;
    setPin(next);

    if (next.length === 4) {
      const ok = await verifyKhataPin(shopId, next);
      if (ok) {
        setPin("");
        onUnlock();
      } else {
        setError(true);
        setTimeout(() => setPin(""), 350);
      }
    }
  }

  function handleBackspace() {
    setError(false);
    setPin((prev) => prev.slice(0, -1));
  }

  return (
    <div className="bg-white rounded-3xl border-2 border-amber-300 p-5 space-y-5 shadow-sm max-w-sm mx-auto">
      <div className="text-center space-y-2">
        <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-900 mx-auto flex items-center justify-center">
          <Lock className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold text-stone-900">
          {t("pin.enterTitle")}
        </h2>
        <p className="text-sm sm:text-base text-stone-600">
          {t("pin.enterDesc")}
        </p>
      </div>

      {/* 4 PIN Dots */}
      <div className="flex items-center justify-center gap-4 py-1">
        {[0, 1, 2, 3].map((idx) => {
          const filled = idx < pin.length;
          return (
            <div
              key={idx}
              className={`w-5 h-5 rounded-full border-2 transition-all ${
                error
                  ? "border-red-600 bg-red-600"
                  : filled
                    ? "border-amber-800 bg-amber-800"
                    : "border-stone-400 bg-stone-50"
              }`}
            />
          );
        })}
      </div>

      {error && (
        <p className="text-center text-base font-bold text-red-700">
          {t("pin.wrongPin")}
        </p>
      )}

      {/* Numeric Keypad */}
      <div className="grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => void handleDigit(d)}
            className="min-h-[54px] rounded-2xl border-2 border-stone-200 bg-stone-50 active:bg-amber-100 font-bold text-2xl text-stone-900"
          >
            {d}
          </button>
        ))}

        <div className="min-h-[54px] flex items-center justify-center text-amber-800">
          <ShieldCheck className="w-6 h-6 opacity-60" />
        </div>

        <button
          type="button"
          onClick={() => void handleDigit("0")}
          className="min-h-[54px] rounded-2xl border-2 border-stone-200 bg-stone-50 active:bg-amber-100 font-bold text-2xl text-stone-900"
        >
          0
        </button>

        <button
          type="button"
          aria-label="Backspace"
          onClick={handleBackspace}
          className="min-h-[54px] rounded-2xl border-2 border-stone-200 bg-stone-100 active:bg-stone-200 flex items-center justify-center text-stone-800"
        >
          <Delete className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
}
