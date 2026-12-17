"use client";

import React, { useState } from "react";
import { Store, Package, BookOpenText, WifiOff, ArrowRight } from "lucide-react";
import { useTranslation } from "@/i18n/LanguageProvider";
import { markWalkthroughSeen, triggerTapFeedback } from "@/lib/preferences";

interface OnboardingWalkthroughProps {
  onClose: () => void;
}

const SLIDE_ICONS = [Store, Package, BookOpenText, WifiOff];

/**
 * Simple 4-screen bilingual walkthrough shown on first login (and from Settings).
 */
export function OnboardingWalkthrough({ onClose }: OnboardingWalkthroughProps) {
  const { t } = useTranslation();
  const [step, setStep] = useState(0);

  const slides = [
    {
      title: t("walkthrough.steps.s1Title"),
      desc: t("walkthrough.steps.s1Desc"),
    },
    {
      title: t("walkthrough.steps.s2Title"),
      desc: t("walkthrough.steps.s2Desc"),
    },
    {
      title: t("walkthrough.steps.s3Title"),
      desc: t("walkthrough.steps.s3Desc"),
    },
    {
      title: t("walkthrough.steps.s4Title"),
      desc: t("walkthrough.steps.s4Desc"),
    },
  ];

  const Icon = SLIDE_ICONS[step];
  const isLast = step === slides.length - 1;

  function finish() {
    triggerTapFeedback();
    markWalkthroughSeen();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[70] bg-black/60 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-sm rounded-3xl border-2 border-amber-300 p-6 space-y-5 shadow-xl text-center">
        <div className="flex items-center justify-between text-sm font-bold text-stone-500">
          <span>
            {t("walkthrough.stepLabel", {
              step: step + 1,
              total: slides.length,
            })}
          </span>
          <button
            type="button"
            onClick={finish}
            className="min-h-[40px] px-2 text-amber-800 font-bold"
          >
            {t("walkthrough.skip")}
          </button>
        </div>

        <div className="w-20 h-20 rounded-3xl bg-amber-100 text-amber-800 mx-auto flex items-center justify-center">
          <Icon className="w-11 h-11" />
        </div>

        <div className="space-y-2">
          <h2 className="text-2xl font-bold text-stone-900">
            {slides[step].title}
          </h2>
          <p className="text-base text-stone-700 leading-relaxed">
            {slides[step].desc}
          </p>
        </div>

        {/* Dots */}
        <div className="flex items-center justify-center gap-2">
          {slides.map((_, idx) => (
            <span
              key={idx}
              className={`h-2.5 rounded-full transition-all ${
                idx === step ? "w-7 bg-amber-700" : "w-2.5 bg-stone-300"
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            triggerTapFeedback();
            if (isLast) {
              finish();
            } else {
              setStep((s) => s + 1);
            }
          }}
          className="w-full min-h-[54px] rounded-2xl bg-amber-700 text-white font-bold text-lg flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
        >
          <span>
            {isLast ? t("walkthrough.done") : t("walkthrough.next")}
          </span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
