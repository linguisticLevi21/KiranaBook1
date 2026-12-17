"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import {
  Copy,
  Check,
  RefreshCw,
  LogOut,
  Smartphone,
  Users,
  Store,
  Lock,
  Download,
  Upload,
  FileSpreadsheet,
  AlertTriangle,
  Type,
  HelpCircle,
} from "lucide-react";
import { useTranslation } from "@/i18n/LanguageProvider";
import { useShop } from "@/context/ShopContext";
import {
  clearKhataPin,
  hasKhataPin,
  setKhataPin,
} from "@/lib/pinLock";
import {
  readTextSize,
  readThemeMode,
  saveTextSize,
  saveThemeMode,
  subscribePreferences,
  triggerTapFeedback,
  type TextSizeOption,
  type ThemeMode,
} from "@/lib/preferences";
import {
  downloadItemsTemplateCsv,
  exportItemsToCsv,
  exportKhataToCsv,
  exportKhataToExcel,
  parseAndValidateItemsFile,
  type ImportValidationError,
  type ImportedItemRow,
} from "@/lib/backupExportImport";
import { LanguageToggle } from "./LanguageToggle";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * Shop & Settings tab: language switch, Owner staff join code & team management,
 * 4-digit Khata PIN lock, CSV/Excel backup export & validated item import,
 * PWA install instructions, and logout.
 */
export function SettingsTab({
  onOpenWalkthrough,
}: {
  onOpenWalkthrough?: () => void;
}) {
  const { t } = useTranslation();
  const textSize = useSyncExternalStore<TextSizeOption>(
    subscribePreferences,
    readTextSize,
    () => "large",
  );
  const themeMode = useSyncExternalStore<ThemeMode>(
    subscribePreferences,
    readThemeMode,
    () => "light",
  );
  const {
    shop,
    membership,
    members,
    categories,
    items,
    customers,
    customerBalances,
    khataEntries,
    toggleMemberActive,
    regenerateJoinCode,
    importItemsBatch,
    signOut,
  } = useShop();

  const isOwner = membership?.role === "owner";

  const [copied, setCopied] = useState(false);
  const [regenBusy, setRegenBusy] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // PIN lock management state
  const [pinEnabled, setPinEnabled] = useState(() =>
    shop ? hasKhataPin(shop.id) : false,
  );
  const [newPin, setNewPin] = useState("");
  const [pinMsg, setPinMsg] = useState<string | null>(null);

  // CSV / Excel import preview state
  const [importPreview, setImportPreview] = useState<{
    fileName: string;
    validRows: ImportedItemRow[];
    errors: ImportValidationError[];
    totalRows: number;
  } | null>(null);
  const [importBusy, setImportBusy] = useState(false);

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

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }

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
    if (!window.confirm(t("settings.confirmRegenerateCode"))) return;
    setRegenBusy(true);
    try {
      await regenerateJoinCode();
    } finally {
      setRegenBusy(false);
    }
  }

  async function handleToggleMember(memberId: string, nextActive: boolean) {
    if (!nextActive && !window.confirm(t("settings.confirmDeactivateStaff"))) {
      return;
    }
    setBusyMemberId(memberId);
    try {
      await toggleMemberActive(memberId, nextActive);
    } finally {
      setBusyMemberId(null);
    }
  }

  async function handleSavePin(e: React.FormEvent) {
    e.preventDefault();
    if (!shop) return;
    setPinMsg(null);
    if (!/^\d{4}$/.test(newPin)) {
      setPinMsg(t("pin.invalidFormat"));
      return;
    }
    await setKhataPin(shop.id, newPin);
    setPinEnabled(true);
    setNewPin("");
    showToast(t("pin.savedToast"));
  }

  function handleDisablePin() {
    if (!shop) return;
    if (!window.confirm(t("pin.confirmDisable"))) return;
    clearKhataPin(shop.id);
    setPinEnabled(false);
    showToast(t("pin.disabledToast"));
  }

  async function handlePickImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const result = await parseAndValidateItemsFile(file, categories);
    setImportPreview({
      fileName: file.name,
      ...result,
    });
  }

  async function handleConfirmImport() {
    if (!importPreview || importPreview.validRows.length === 0) return;
    setImportBusy(true);
    try {
      const count = await importItemsBatch(importPreview.validRows);
      setImportPreview(null);
      showToast(t("settings.importSuccess", { count }));
    } catch {
      showToast(t("app.errorGeneric"));
    } finally {
      setImportBusy(false);
    }
  }

  async function handleInstallPwa() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  function handleSignOut() {
    if (!window.confirm(t("settings.confirmLogout"))) return;
    void signOut();
  }

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed top-16 left-3 right-3 z-50 max-w-lg mx-auto bg-stone-900 text-white px-4 py-3 rounded-2xl text-base font-bold shadow-lg text-center">
          {toast}
        </div>
      )}

      {/* Shop Details */}
      <div className="bg-white rounded-3xl border-2 border-amber-200 p-4 sm:p-5 space-y-3 shadow-sm">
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
      <div className="bg-white rounded-3xl border-2 border-stone-200 p-4 sm:p-5 space-y-3 shadow-sm">
        <h2 className="text-xl font-bold text-stone-900">
          {t("settings.languageTitle")}
        </h2>
        <LanguageToggle />
      </div>

      {/* Display & Accessibility: Text Size (Normal / Large / Extra Large), Theme Mode & How-To Guide */}
      <div className="bg-white rounded-3xl border-2 border-stone-200 p-4 sm:p-5 space-y-3.5 shadow-sm">
        <div className="flex items-center gap-2 text-stone-900">
          <Type className="w-6 h-6 text-amber-800" />
          <h2 className="text-xl font-bold">{t("a11y.displayTitle")}</h2>
        </div>

        <div className="space-y-1.5">
          <div className="text-sm font-bold text-stone-700">
            {t("a11y.textSizeLabel")}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["normal", t("a11y.sizeNormal")],
                ["large", t("a11y.sizeLarge")],
                ["xlarge", t("a11y.sizeXlarge")],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  triggerTapFeedback();
                  saveTextSize(val);
                }}
                className={`min-h-[48px] px-2 rounded-2xl border-2 font-bold text-sm transition-all ${
                  textSize === val
                    ? "bg-amber-700 text-white border-amber-800"
                    : "bg-stone-50 text-stone-800 border-stone-300"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-sm font-bold text-stone-700">
            {t("a11y.themeLabel")}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                triggerTapFeedback();
                saveThemeMode("light");
              }}
              className={`min-h-[48px] px-3 rounded-2xl border-2 font-bold text-base ${
                themeMode === "light"
                  ? "bg-amber-700 text-white border-amber-800"
                  : "bg-stone-50 text-stone-800 border-stone-300"
              }`}
            >
              {t("a11y.themeLight")}
            </button>
            <button
              type="button"
              onClick={() => {
                triggerTapFeedback();
                saveThemeMode("dark");
              }}
              className={`min-h-[48px] px-3 rounded-2xl border-2 font-bold text-base ${
                themeMode === "dark"
                  ? "bg-amber-700 text-white border-amber-800"
                  : "bg-stone-50 text-stone-800 border-stone-300"
              }`}
            >
              {t("a11y.themeDark")}
            </button>
          </div>
        </div>

        {onOpenWalkthrough && (
          <button
            type="button"
            onClick={() => {
              triggerTapFeedback();
              onOpenWalkthrough();
            }}
            className="w-full min-h-[48px] px-4 rounded-2xl border-2 border-amber-300 bg-amber-50 text-amber-950 font-bold text-base flex items-center justify-center gap-2"
          >
            <HelpCircle className="w-5 h-5 shrink-0" />
            <span>{t("a11y.openWalkthrough")}</span>
          </button>
        )}
      </div>

      {/* Owner-only Features: Join Code, Team, Khata PIN, Backup & Import */}
      {isOwner && shop && (
        <>
          {/* Staff Join Code */}
          <div className="bg-amber-50 rounded-3xl border-2 border-amber-300 p-4 sm:p-5 space-y-3 shadow-sm">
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

          {/* Shop Team */}
          <div className="bg-white rounded-3xl border-2 border-stone-200 p-4 sm:p-5 space-y-3 shadow-sm">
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
                    <div className="min-w-0">
                      <div className="font-bold text-lg text-stone-900 flex items-center gap-2">
                        <span className="truncate">{m.display_name}</span>
                        {isSelf && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-amber-200 text-amber-950 font-bold shrink-0">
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
                        className={`min-h-[48px] px-4 rounded-2xl border-2 font-bold text-base shrink-0 disabled:opacity-50 ${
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

          {/* 4-Digit Khata PIN Lock */}
          <div className="bg-white rounded-3xl border-2 border-stone-200 p-4 sm:p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-stone-900">
                <Lock className="w-6 h-6 text-amber-800" />
                <h2 className="text-xl font-bold">{t("pin.settingsTitle")}</h2>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                  pinEnabled
                    ? "bg-emerald-100 text-emerald-900"
                    : "bg-stone-100 text-stone-600"
                }`}
              >
                {pinEnabled ? t("pin.statusOn") : t("pin.statusOff")}
              </span>
            </div>

            <p className="text-sm sm:text-base text-stone-600">
              {t("pin.settingsDesc")}
            </p>

            <form onSubmit={handleSavePin} className="flex gap-2">
              <input
                type="password"
                inputMode="numeric"
                pattern="\d{4}"
                maxLength={4}
                value={newPin}
                onChange={(e) =>
                  setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                }
                placeholder={t("pin.placeholder")}
                className="flex-1 min-h-[50px] px-4 rounded-2xl border-2 border-stone-300 bg-stone-50 text-xl font-bold tracking-[0.35em] text-center"
              />
              <button
                type="submit"
                className="min-h-[50px] px-4 rounded-2xl bg-amber-700 text-white font-bold text-base shrink-0"
              >
                {pinEnabled ? t("pin.changePin") : t("pin.enablePin")}
              </button>
            </form>

            {pinMsg && (
              <p className="text-sm font-bold text-red-700">{pinMsg}</p>
            )}

            {pinEnabled && (
              <button
                type="button"
                onClick={handleDisablePin}
                className="w-full min-h-[48px] rounded-2xl border-2 border-red-300 bg-red-50 text-red-800 font-bold text-base"
              >
                {t("pin.disablePin")}
              </button>
            )}
          </div>

          {/* Backup & Export (CSV / Excel) */}
          <div className="bg-white rounded-3xl border-2 border-stone-200 p-4 sm:p-5 space-y-3 shadow-sm">
            <div className="flex items-center gap-2 text-stone-900">
              <FileSpreadsheet className="w-6 h-6 text-amber-800" />
              <h2 className="text-xl font-bold">{t("settings.backupTitle")}</h2>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => exportItemsToCsv(items, categories, shop.name)}
                className="w-full min-h-[50px] px-4 rounded-2xl border-2 border-amber-300 bg-amber-50 text-amber-950 font-bold text-base flex items-center justify-center gap-2"
              >
                <Download className="w-5 h-5" />
                <span>{t("settings.exportItemsCsv")}</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    exportKhataToCsv(
                      customers,
                      customerBalances,
                      khataEntries,
                      shop.name,
                    )
                  }
                  className="min-h-[50px] px-3 rounded-2xl border-2 border-emerald-300 bg-emerald-50 text-emerald-950 font-bold text-sm sm:text-base flex items-center justify-center gap-1.5"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t("settings.exportKhataCsv")}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void exportKhataToExcel(
                      customers,
                      customerBalances,
                      khataEntries,
                      shop.name,
                    )
                  }
                  className="min-h-[50px] px-3 rounded-2xl border-2 border-emerald-500 bg-emerald-700 text-white font-bold text-sm sm:text-base flex items-center justify-center gap-1.5"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {t("settings.exportKhataExcel")}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Import Items from CSV / Excel */}
          <div className="bg-white rounded-3xl border-2 border-stone-200 p-4 sm:p-5 space-y-3 shadow-sm">
            <div className="flex items-center gap-2 text-stone-900">
              <Upload className="w-6 h-6 text-amber-800" />
              <h2 className="text-xl font-bold">{t("settings.importTitle")}</h2>
            </div>

            <p className="text-sm sm:text-base text-stone-600">
              {t("settings.importDesc")}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={downloadItemsTemplateCsv}
                className="min-h-[50px] px-3 rounded-2xl border-2 border-stone-300 bg-stone-50 text-stone-900 font-bold text-sm sm:text-base flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>{t("settings.downloadTemplate")}</span>
              </button>

              <label className="min-h-[50px] px-3 rounded-2xl bg-amber-700 text-white font-bold text-sm sm:text-base flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-4 h-4 shrink-0" />
                <span>{t("settings.chooseImportFile")}</span>
                <input
                  type="file"
                  accept=".csv,.xlsx"
                  onChange={(e) => void handlePickImportFile(e)}
                  className="hidden"
                />
              </label>
            </div>

            {/* Preview & Validation Errors */}
            {importPreview && (
              <div className="bg-[#FFFBF5] border-2 border-amber-300 rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-base text-stone-900 truncate">
                    {importPreview.fileName}
                  </div>
                  <button
                    type="button"
                    onClick={() => setImportPreview(null)}
                    className="text-sm font-bold text-stone-600 px-2 py-1"
                  >
                    {t("app.cancel")}
                  </button>
                </div>

                <div className="text-sm font-bold text-stone-800">
                  {t("settings.importSummary", {
                    valid: importPreview.validRows.length,
                    errors: importPreview.errors.length,
                  })}
                </div>

                {importPreview.errors.length > 0 && (
                  <div className="bg-red-50 border border-red-300 rounded-xl p-2.5 space-y-1 max-h-36 overflow-y-auto">
                    <div className="text-xs font-bold text-red-900 flex items-center gap-1">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{t("settings.importErrorsTitle")}</span>
                    </div>
                    {importPreview.errors.slice(0, 15).map((err, idx) => (
                      <div key={idx} className="text-xs text-red-800">
                        Row {err.rowNumber}: {t(err.messageKey)} ({err.detail})
                      </div>
                    ))}
                  </div>
                )}

                {importPreview.validRows.length > 0 && (
                  <>
                    <div className="max-h-40 overflow-y-auto border border-stone-200 rounded-xl bg-white divide-y divide-stone-100">
                      {importPreview.validRows.slice(0, 10).map((r) => (
                        <div
                          key={r.rowNumber}
                          className="px-3 py-2 text-xs sm:text-sm flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-stone-900 truncate">
                              {r.name_hi} ({r.name_en})
                            </div>
                            <div className="text-stone-500 truncate">
                              {r.categoryName}
                            </div>
                          </div>
                          <div className="font-bold text-stone-800 shrink-0">
                            ₹{r.price} • {r.quantity} {r.unit}
                          </div>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={importBusy}
                      onClick={() => void handleConfirmImport()}
                      className="w-full min-h-[52px] rounded-2xl bg-emerald-700 text-white font-bold text-base disabled:opacity-60"
                    >
                      {importBusy
                        ? t("app.saving")
                        : t("settings.confirmImport", {
                            count: importPreview.validRows.length,
                          })}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* Install PWA on Phone */}
      <div className="bg-white rounded-3xl border-2 border-stone-200 p-4 sm:p-5 space-y-3 shadow-sm">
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

        <p className="text-base text-stone-700">
          {t("settings.installAndroid")}
        </p>
        <p className="text-base text-stone-700">{t("settings.installIos")}</p>
      </div>

      {/* Logout */}
      <button
        type="button"
        onClick={handleSignOut}
        className="w-full min-h-[56px] rounded-2xl bg-stone-900 text-white font-bold text-lg flex items-center justify-center gap-2.5 shadow-sm"
      >
        <LogOut className="w-6 h-6" />
        <span>{t("auth.logout")}</span>
      </button>
    </div>
  );
}
