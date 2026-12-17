"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpenText,
  TrendingUp,
  History,
  ShoppingCart,
  MessageCircle,
  Copy,
  X,
  Trash2,
} from "lucide-react";
import { useTranslation } from "@/i18n/LanguageProvider";
import { useShop } from "@/context/ShopContext";
import { triggerTapFeedback } from "@/lib/preferences";

function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatQty(qty: number): string {
  return Number.isInteger(qty) ? String(qty) : String(Number(qty.toFixed(3)));
}

function isSameLocalDay(iso: string, today: Date): boolean {
  const d = new Date(iso);
  return (
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate()
  );
}

interface OwnerDashboardProps {
  onGoToKhata: () => void;
}

/**
 * Compact Owner-only summary card above Items:
 * - Low stock & Out of stock counts (opens Reorder List + WhatsApp supplier share)
 * - Pending Khata total (jumps to Khata tab)
 * - Today's Sales Estimate + Wastage breakdown
 * - Recent Activity feed (who changed what, with name & time)
 */
export function OwnerDashboard({ onGoToKhata }: OwnerDashboardProps) {
  const { t, lang } = useTranslation();
  const {
    shop,
    membership,
    items,
    stockLogs,
    memberNames,
    customers,
    customerBalances,
    khataEntries,
  } = useShop();

  const [modal, setModal] = useState<
    "reorder" | "activity" | "sales" | null
  >(null);
  const [toast, setToast] = useState<string | null>(null);

  const isOwner = membership?.role === "owner";

  const { outItems, lowItems } = useMemo(() => {
    const out = items.filter((i) => i.quantity <= 0);
    const low = items.filter(
      (i) => i.quantity > 0 && i.quantity <= i.low_stock_threshold,
    );
    return { outItems: out, lowItems: low };
  }, [items]);

  const totalPendingKhata = useMemo(() => {
    if (customerBalances.length > 0) {
      return customerBalances.reduce(
        (sum, b) => (b.balance > 0 ? sum + b.balance : sum),
        0,
      );
    }
    const map = new Map<string, number>();
    for (const e of khataEntries) {
      const prev = map.get(e.customer_id) ?? 0;
      map.set(e.customer_id, prev + (e.type === "udhar" ? e.amount : -e.amount));
    }
    let due = 0;
    for (const c of customers) {
      const bal = map.get(c.id) ?? 0;
      if (bal > 0) due += bal;
    }
    return due;
  }, [customerBalances, customers, khataEntries]);

  const itemById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );

  const { todaySalesTotal, todaySalesCount, todaySoldLines, todayWastedLines } =
    useMemo(() => {
      const today = new Date();
      const soldAgg = new Map<string, { qty: number; value: number }>();
      const wastedAgg = new Map<string, { qty: number; value: number }>();
      let salesSum = 0;
      let salesEntries = 0;

      for (const log of stockLogs) {
        if (!isSameLocalDay(log.created_at, today)) continue;
        const item = itemById.get(log.item_id);
        const price = item?.price ?? 0;

        if (log.reason === "sold" && log.change < 0) {
          const qty = Math.abs(log.change);
          const val = qty * price;
          salesSum += val;
          salesEntries += 1;
          const prev = soldAgg.get(log.item_id) ?? { qty: 0, value: 0 };
          soldAgg.set(log.item_id, {
            qty: Math.round((prev.qty + qty) * 1000) / 1000,
            value: Math.round((prev.value + val) * 100) / 100,
          });
        } else if (log.reason === "wasted" && log.change < 0) {
          const qty = Math.abs(log.change);
          const val = qty * price;
          const prev = wastedAgg.get(log.item_id) ?? { qty: 0, value: 0 };
          wastedAgg.set(log.item_id, {
            qty: Math.round((prev.qty + qty) * 1000) / 1000,
            value: Math.round((prev.value + val) * 100) / 100,
          });
        }
      }

      const soldLines = Array.from(soldAgg.entries())
        .map(([itemId, info]) => ({
          itemId,
          item: itemById.get(itemId),
          ...info,
        }))
        .sort((a, b) => b.value - a.value);

      const wastedLines = Array.from(wastedAgg.entries()).map(
        ([itemId, info]) => ({
          itemId,
          item: itemById.get(itemId),
          ...info,
        }),
      );

      return {
        todaySalesTotal: Math.round(salesSum),
        todaySalesCount: salesEntries,
        todaySoldLines: soldLines,
        todayWastedLines: wastedLines,
      };
    }, [itemById, stockLogs]);

  if (!isOwner) return null;

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  }

  function buildReorderText(): string {
    const allReorder = [...outItems, ...lowItems];
    const header = t("reorder.whatsappHeader", {
      shop: shop?.name ?? t("app.name"),
    });
    const lines = allReorder.map((item, idx) => {
      const name = lang === "hi" ? item.name_hi : item.name_en;
      const unitLabel = t(`items.units.${item.unit}`);
      const suggested = Math.max(
        1,
        Math.ceil(item.low_stock_threshold * 2 - item.quantity),
      );
      return `${idx + 1}. ${name} — ${suggested} ${unitLabel} (left: ${formatQty(item.quantity)})`;
    });
    return `${header}\n\n${lines.join("\n")}`;
  }

  function handleShareReorderWhatsApp() {
    triggerTapFeedback();
    const text = buildReorderText();
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  async function handleCopyReorder() {
    triggerTapFeedback();
    try {
      await navigator.clipboard.writeText(buildReorderText());
      showToast(t("reorder.copiedToast"));
    } catch {
      // Ignore clipboard failures
    }
  }

  const recentLogs = stockLogs.slice(0, 30);

  return (
    <section
      aria-label={t("dashboard.title")}
      className="bg-white rounded-3xl border-2 border-amber-200 p-3.5 space-y-2.5 shadow-sm"
    >
      {toast && (
        <div className="fixed top-16 left-3 right-3 z-[70] max-w-lg mx-auto bg-stone-900 text-white px-4 py-3 rounded-2xl text-base font-bold shadow-lg text-center">
          {toast}
        </div>
      )}

      {/* 2x2 Summary Tiles */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            triggerTapFeedback();
            setModal("reorder");
          }}
          className="text-left rounded-2xl border border-amber-300 bg-amber-50 p-2.5 active:scale-[0.98] transition-transform"
        >
          <div className="text-xs font-bold text-amber-950 flex items-center justify-between">
            <span>{t("dashboard.lowStockCard")}</span>
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
          </div>
          <div className="text-xl font-bold text-amber-900 mt-0.5">
            {lowItems.length}{" "}
            <span className="text-sm font-semibold text-red-700">
              ({outItems.length} {t("dashboard.outOfStockCard")})
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerTapFeedback();
            onGoToKhata();
          }}
          className="text-left rounded-2xl border border-red-200 bg-red-50 p-2.5 active:scale-[0.98] transition-transform"
        >
          <div className="text-xs font-bold text-red-900 flex items-center justify-between">
            <span>{t("dashboard.khataPendingCard")}</span>
            <BookOpenText className="w-4 h-4 text-red-700 shrink-0" />
          </div>
          <div className="text-xl font-bold text-red-800 mt-0.5 truncate">
            {t("app.rupee")}
            {formatINR(totalPendingKhata)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerTapFeedback();
            setModal("sales");
          }}
          className="col-span-2 text-left rounded-2xl border border-emerald-300 bg-emerald-50 p-2.5 flex items-center justify-between gap-2 active:scale-[0.99] transition-transform"
        >
          <div>
            <div className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{t("dashboard.todaySalesEstimate")}</span>
            </div>
            <div className="text-xs text-emerald-800 mt-0.5">
              {t("dashboard.todaySalesSub", { count: todaySalesCount })}
              {todayWastedLines.length > 0 &&
                ` • ${t("dashboard.todayWastage")}: ${todayWastedLines.length}`}
            </div>
          </div>
          <div className="text-xl font-bold text-emerald-900 shrink-0">
            {t("app.rupee")}
            {formatINR(todaySalesTotal)}
          </div>
        </button>
      </div>

      {/* Action Pills: Reorder List & Recent Activity */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            triggerTapFeedback();
            setModal("reorder");
          }}
          className="min-h-[44px] px-2.5 rounded-2xl border border-amber-400 bg-amber-100 text-amber-950 font-bold text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
        >
          <ShoppingCart className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {t("reorder.button")} ({outItems.length + lowItems.length})
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerTapFeedback();
            setModal("activity");
          }}
          className="min-h-[44px] px-2.5 rounded-2xl border border-stone-300 bg-stone-50 text-stone-900 font-bold text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
        >
          <History className="w-4 h-4 shrink-0" />
          <span className="truncate">{t("dashboard.recentActivityButton")}</span>
        </button>
      </div>

      {/* ================= REORDER LIST MODAL ================= */}
      {modal === "reorder" && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 space-y-3.5 max-h-[90vh] flex flex-col pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-stone-900">
                {t("reorder.title")} ({outItems.length + lowItems.length})
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="min-h-[48px] min-w-[48px] rounded-2xl bg-stone-100 flex items-center justify-center"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {outItems.length + lowItems.length === 0 ? (
              <p className="text-lg text-stone-600 py-6 text-center">
                {t("reorder.empty")}
              </p>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                  {outItems.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-sm font-bold text-red-800">
                        {t("reorder.outSection")} ({outItems.length})
                      </div>
                      {outItems.map((item) => {
                        const unitLabel = t(`items.units.${item.unit}`);
                        const suggested = Math.max(
                          1,
                          Math.ceil(item.low_stock_threshold * 2),
                        );
                        return (
                          <div
                            key={item.id}
                            className="p-3 rounded-2xl border border-red-300 bg-red-50 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-base text-stone-900 truncate">
                                {lang === "hi" ? item.name_hi : item.name_en}
                              </div>
                              <div className="text-xs text-red-800 font-semibold">
                                {t("items.inStock", {
                                  qty: 0,
                                  unit: unitLabel,
                                })}
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-xl bg-white border border-red-300 text-red-900 font-bold text-xs shrink-0">
                              {t("reorder.needQty", {
                                qty: suggested,
                                unit: unitLabel,
                              })}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {lowItems.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-sm font-bold text-amber-900">
                        {t("reorder.lowSection")} ({lowItems.length})
                      </div>
                      {lowItems.map((item) => {
                        const unitLabel = t(`items.units.${item.unit}`);
                        const suggested = Math.max(
                          1,
                          Math.ceil(
                            item.low_stock_threshold * 2 - item.quantity,
                          ),
                        );
                        return (
                          <div
                            key={item.id}
                            className="p-3 rounded-2xl border border-amber-300 bg-amber-50 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-base text-stone-900 truncate">
                                {lang === "hi" ? item.name_hi : item.name_en}
                              </div>
                              <div className="text-xs text-amber-900 font-semibold">
                                {t("items.inStock", {
                                  qty: formatQty(item.quantity),
                                  unit: unitLabel,
                                })}
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-xl bg-white border border-amber-300 text-amber-950 font-bold text-xs shrink-0">
                              {t("reorder.needQty", {
                                qty: suggested,
                                unit: unitLabel,
                              })}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-stone-200">
                  <button
                    type="button"
                    onClick={handleShareReorderWhatsApp}
                    className="min-h-[52px] px-4 rounded-2xl bg-[#25D366] text-stone-950 font-bold text-base flex items-center justify-center gap-2 shadow-sm"
                  >
                    <MessageCircle className="w-5 h-5 shrink-0" />
                    <span>{t("reorder.shareWhatsapp")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyReorder()}
                    className="min-h-[52px] px-4 rounded-2xl border-2 border-stone-300 bg-stone-50 text-stone-900 font-bold text-base flex items-center justify-center gap-2"
                  >
                    <Copy className="w-5 h-5 shrink-0" />
                    <span>{t("reorder.copyList")}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ================= RECENT ACTIVITY MODAL ================= */}
      {modal === "activity" && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 space-y-3.5 max-h-[88vh] flex flex-col pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-stone-900">
                {t("dashboard.recentActivityTitle")}
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="min-h-[48px] min-w-[48px] rounded-2xl bg-stone-100 flex items-center justify-center"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {recentLogs.length === 0 ? (
              <p className="text-lg text-stone-600 py-6 text-center">
                {t("dashboard.recentActivityEmpty")}
              </p>
            ) : (
              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {recentLogs.map((log) => {
                  const item = itemById.get(log.item_id);
                  const who =
                    (log.created_by ? memberNames[log.created_by] : null) ??
                    t("items.unknownUser");
                  const itemName = item
                    ? lang === "hi"
                      ? item.name_hi
                      : item.name_en
                    : t("items.title");
                  const unitLabel = item
                    ? t(`items.units.${item.unit}`)
                    : "";
                  return (
                    <div
                      key={log.id}
                      className="p-3 rounded-2xl border border-stone-200 bg-[#FFFBF5] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-base text-stone-900 truncate">
                          {itemName}
                        </div>
                        <div className="text-xs sm:text-sm text-stone-600">
                          {who} • {t(`items.reasons.${log.reason}`)} •{" "}
                          {new Date(log.created_at).toLocaleString(
                            lang === "hi" ? "hi-IN" : "en-IN",
                            {
                              day: "numeric",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            },
                          )}
                        </div>
                      </div>
                      <span
                        className={`text-base font-bold shrink-0 ${
                          log.change > 0 ? "text-emerald-700" : "text-red-700"
                        }`}
                      >
                        {log.change > 0 ? `+${log.change}` : log.change}{" "}
                        {unitLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= DAILY SALES ESTIMATE + WASTAGE MODAL ================= */}
      {modal === "sales" && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 space-y-3.5 max-h-[88vh] flex flex-col pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-stone-900">
                {t("dashboard.salesDrawerTitle")}
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="min-h-[48px] min-w-[48px] rounded-2xl bg-stone-100 flex items-center justify-center"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="bg-emerald-50 border-2 border-emerald-300 rounded-2xl p-3.5 flex items-center justify-between">
              <span className="text-base font-bold text-emerald-950">
                {t("dashboard.todaySalesEstimate")}
              </span>
              <span className="text-2xl font-bold text-emerald-800">
                {t("app.rupee")}
                {formatINR(todaySalesTotal)}
              </span>
            </div>

            <p className="text-xs sm:text-sm text-stone-600">
              {t("dashboard.salesEstimateNote")}
            </p>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {todaySoldLines.length === 0 ? (
                <p className="text-base text-stone-500 py-3 text-center">
                  {t("dashboard.noSalesToday")}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {todaySoldLines.map((line) => (
                    <div
                      key={line.itemId}
                      className="p-3 rounded-2xl border border-stone-200 bg-[#FFFBF5] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-base text-stone-900 truncate">
                          {line.item
                            ? lang === "hi"
                              ? line.item.name_hi
                              : line.item.name_en
                            : t("items.title")}
                        </div>
                        <div className="text-xs text-stone-600">
                          {formatQty(line.qty)}{" "}
                          {line.item ? t(`items.units.${line.item.unit}`) : ""}
                        </div>
                      </div>
                      <span className="text-base font-bold text-emerald-800 shrink-0">
                        ~{t("app.rupee")}
                        {formatINR(line.value)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-stone-200 space-y-1.5">
                <h4 className="text-base font-bold text-stone-900 flex items-center gap-1.5">
                  <Trash2 className="w-4 h-4 text-red-700" />
                  <span>{t("dashboard.wastageDrawerTitle")}</span>
                </h4>
                {todayWastedLines.length === 0 ? (
                  <p className="text-sm text-stone-500">
                    {t("dashboard.noWastageToday")}
                  </p>
                ) : (
                  todayWastedLines.map((line) => (
                    <div
                      key={line.itemId}
                      className="p-2.5 rounded-2xl border border-red-200 bg-red-50 flex items-center justify-between gap-2"
                    >
                      <span className="font-bold text-sm text-stone-900 truncate">
                        {line.item
                          ? lang === "hi"
                            ? line.item.name_hi
                            : line.item.name_en
                          : t("items.title")}
                      </span>
                      <span className="text-sm font-bold text-red-800 shrink-0">
                        -{formatQty(line.qty)}{" "}
                        {line.item ? t(`items.units.${line.item.unit}`) : ""} (~
                        {t("app.rupee")}
                        {formatINR(line.value)})
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
