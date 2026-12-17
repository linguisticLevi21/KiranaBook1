"use client";

import React, { useMemo, useState } from "react";
import {
  Search,
  Plus,
  Pencil,
  Sparkles,
  AlertTriangle,
  X,
  Trash2,
  Delete,
  RefreshCw,
  Clock,
  ChevronRight,
} from "lucide-react";
import { useTranslation } from "@/i18n/LanguageProvider";
import { useShop, type ItemFormInput } from "@/context/ShopContext";
import { triggerTapFeedback } from "@/lib/preferences";
import { OwnerDashboard } from "./OwnerDashboard";
import type { Category, Item, ItemUnit } from "@/types/database";

const UNITS: ItemUnit[] = ["kg", "g", "piece", "packet", "dozen", "litre"];
const DECIMAL_UNITS = new Set<ItemUnit>(["kg", "g", "litre"]);

function formatQty(qty: number): string {
  return Number.isInteger(qty) ? String(qty) : String(Number(qty.toFixed(3)));
}

function isBakeryCategory(cat: Category): boolean {
  const en = cat.name_en.toLowerCase();
  return (
    en.includes("bread") ||
    en.includes("bakery") ||
    en.includes("cake") ||
    cat.sort_order >= 6
  );
}

function formatRelativeTime(
  iso: string,
  lang: "hi" | "en",
  t: (key: string, vars?: Record<string, string | number>) => string,
): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffMin = Math.max(0, Math.floor(diffMs / 60000));
  if (diffMin < 1) return t("items.justNow");
  if (diffMin < 60) return t("items.minutesAgo", { n: diffMin });
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return t("items.hoursAgo", { n: diffHours });
  return new Date(iso).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", {
    day: "numeric",
    month: "short",
  });
}

/**
 * Core Items & Stock screen ("सामान"):
 * - Instant bilingual search & category/group/low-stock filters
 * - Big readable cards with green/yellow/red stock status & last updated metadata
 * - Tap-to-open bottom sheet with quick chips (+1/+5/+10/+50), keypad,
 *   "+ माल आया" / "- बिका" actions, last 10 stock changes, and Owner-only controls.
 */
function todayDateStr(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function ItemsTab({ onGoToKhata }: { onGoToKhata?: () => void }) {
  const { t, lang } = useTranslation();
  const {
    membership,
    dataLoading,
    dataError,
    categories,
    items,
    stockLogs,
    memberNames,
    refreshShopData,
    adjustStock,
    saveItem,
    removeItem,
    loadStarterItems,
  } = useShop();

  const isOwner = membership?.role === "owner";

  const [search, setSearch] = useState("");
  // Filter can be "all", "kirana", "bakery", or a specific category UUID
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<{
    text: string;
    tone: "ok" | "err";
  } | null>(null);

  // Selected item ID for Bottom Sheet (derives live item from `items` so Realtime updates reflect immediately)
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [keypadValue, setKeypadValue] = useState<string>("1");
  const [adjustNote, setAdjustNote] = useState<string>("");
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [sheetBusy, setSheetBusy] = useState(false);

  // Owner-only Add/Edit Item modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [formState, setFormState] = useState<ItemFormInput>({
    name_hi: "",
    name_en: "",
    category_id: null,
    unit: "packet",
    price: 0,
    quantity: 0,
    low_stock_threshold: 5,
    photo_url: "",
    made_on: "",
    sell_by_date: "",
  });
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of categories) {
      map.set(c.id, c);
    }
    return map;
  }, [categories]);

  const activeItem = useMemo(
    () => items.find((i) => i.id === activeItemId) ?? null,
    [activeItemId, items],
  );

  const activeItemLogs = useMemo(() => {
    if (!activeItem) return [];
    return stockLogs.filter((l) => l.item_id === activeItem.id).slice(0, 10);
  }, [activeItem, stockLogs]);

  const lowOrOutCount = useMemo(
    () => items.filter((i) => i.quantity <= i.low_stock_threshold).length,
    [items],
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter === "kirana") {
        const cat = item.category_id ? categoryMap.get(item.category_id) : null;
        if (cat && isBakeryCategory(cat)) return false;
      } else if (categoryFilter === "bakery") {
        const cat = item.category_id ? categoryMap.get(item.category_id) : null;
        if (!cat || !isBakeryCategory(cat)) return false;
      } else if (categoryFilter !== "all") {
        if (item.category_id !== categoryFilter) return false;
      }

      if (lowStockOnly && item.quantity > item.low_stock_threshold) {
        return false;
      }

      if (!q) return true;
      return (
        item.name_hi.toLowerCase().includes(q) ||
        item.name_en.toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, categoryMap, items, lowStockOnly, search]);

  function showToast(text: string, tone: "ok" | "err" = "ok") {
    setToast({ text, tone });
    setTimeout(() => setToast(null), 3200);
  }

  function openItemSheet(item: Item) {
    setActiveItemId(item.id);
    setKeypadValue(DECIMAL_UNITS.has(item.unit) ? "0.5" : "1");
    setAdjustNote("");
    setSheetError(null);
  }

  function handleKeypadPress(key: string) {
    setSheetError(null);
    setKeypadValue((prev) => {
      if (key === "clear") return "0";
      if (key === "backspace") {
        const next = prev.slice(0, -1);
        return next.length === 0 ? "0" : next;
      }
      if (key === ".") {
        if (prev.includes(".")) return prev;
        return prev === "" ? "0." : `${prev}.`;
      }
      if (prev === "0") return key;
      if (prev.length >= 7) return prev;
      return `${prev}${key}`;
    });
  }

  function handleQuickChip(chipAmount: number) {
    setSheetError(null);
    setKeypadValue((prev) => {
      const current = Number(prev);
      const base = Number.isFinite(current) ? current : 0;
      const sum = Math.round((base + chipAmount) * 1000) / 1000;
      return String(sum);
    });
  }

  async function handleStockAction(direction: "in" | "out" | "wasted") {
    if (!activeItem) return;
    triggerTapFeedback();
    setSheetError(null);

    const parsed = Number(keypadValue);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setSheetError(t("items.adjustModal.invalidAmount"));
      return;
    }

    if (direction !== "in") {
      const projected = Math.round((activeItem.quantity - parsed) * 1000) / 1000;
      if (projected < 0) {
        const unitLabel = t(`items.units.${activeItem.unit}`);
        setSheetError(
          t("items.cannotGoBelowZero", {
            qty: formatQty(activeItem.quantity),
            unit: unitLabel,
          }),
        );
        return;
      }
    }

    const signedChange = direction === "in" ? parsed : -parsed;
    const reason =
      direction === "in"
        ? "purchased"
        : direction === "wasted"
          ? "wasted"
          : "sold";

    setSheetBusy(true);
    try {
      await adjustStock(activeItem.id, signedChange, reason, adjustNote);
      setAdjustNote("");
      showToast(
        direction === "wasted"
          ? t("bakery.wastageRecorded")
          : t("items.stockUpdated"),
        "ok",
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("INSUFFICIENT_STOCK")) {
        const unitLabel = t(`items.units.${activeItem.unit}`);
        const text = t("items.cannotGoBelowZero", {
          qty: formatQty(activeItem.quantity),
          unit: unitLabel,
        });
        setSheetError(text);
        showToast(text, "err");
      } else {
        setSheetError(t("items.updateFailedRolledBack"));
        showToast(t("items.updateFailedRolledBack"), "err");
      }
    } finally {
      setSheetBusy(false);
    }
  }

  function openCreateItem() {
    if (!isOwner) return;
    setEditingItem(null);
    setFormState({
      name_hi: "",
      name_en: "",
      category_id: categories[0]?.id ?? null,
      unit: "packet",
      price: 20,
      quantity: 10,
      low_stock_threshold: 5,
      photo_url: "",
      made_on: "",
      sell_by_date: "",
    });
    setFormError(null);
    setItemModalOpen(true);
  }

  function openEditItem(item: Item) {
    if (!isOwner) return;
    setEditingItem(item);
    setFormState({
      name_hi: item.name_hi,
      name_en: item.name_en,
      category_id: item.category_id,
      unit: item.unit,
      price: item.price,
      quantity: item.quantity,
      low_stock_threshold: item.low_stock_threshold,
      photo_url: item.photo_url ?? "",
      made_on: item.made_on ?? "",
      sell_by_date: item.sell_by_date ?? "",
    });
    setFormError(null);
    setItemModalOpen(true);
  }

  async function handleSaveItem(e: React.FormEvent) {
    e.preventDefault();
    if (!isOwner) return;
    setFormError(null);
    if (!formState.name_hi.trim() || !formState.name_en.trim()) {
      setFormError(t("app.errorGeneric"));
      return;
    }
    setFormBusy(true);
    try {
      await saveItem(formState, editingItem?.id);
      setItemModalOpen(false);
    } catch {
      setFormError(t("app.errorGeneric"));
      showToast(t("app.errorGeneric"), "err");
    } finally {
      setFormBusy(false);
    }
  }

  async function handleDeleteItem(item: Item) {
    if (!isOwner) return;
    if (!window.confirm(t("items.confirmDeleteItem"))) return;
    setFormBusy(true);
    try {
      await removeItem(item.id);
      setItemModalOpen(false);
      if (activeItemId === item.id) {
        setActiveItemId(null);
      }
    } catch {
      showToast(t("app.errorGeneric"), "err");
    } finally {
      setFormBusy(false);
    }
  }

  async function handleLoadStarter() {
    if (!isOwner) return;
    setSeeding(true);
    try {
      await loadStarterItems();
      showToast(t("items.starterPackDone"), "ok");
    } catch {
      showToast(t("app.errorGeneric"), "err");
    } finally {
      setSeeding(false);
    }
  }

  function getStatusMeta(item: Item) {
    if (item.quantity <= 0) {
      return {
        label: t("items.outOfStockBadge"),
        badgeClass: "bg-red-100 text-red-900 border-red-400",
        cardBorder: "border-red-300",
        qtyClass: "text-red-800",
      };
    }
    if (item.quantity <= item.low_stock_threshold) {
      return {
        label: t("items.lowStockBadge"),
        badgeClass: "bg-amber-100 text-amber-950 border-amber-400",
        cardBorder: "border-amber-300",
        qtyClass: "text-amber-800",
      };
    }
    return {
      label: t("items.inStockBadge"),
      badgeClass: "bg-emerald-100 text-emerald-900 border-emerald-400",
      cardBorder: "border-stone-200",
      qtyClass: "text-emerald-800",
    };
  }

  const allowDecimals = activeItem ? DECIMAL_UNITS.has(activeItem.unit) : true;
  const quickChips = allowDecimals ? [0.5, 1, 5, 10, 50] : [1, 5, 10, 50];

  return (
    <div className="space-y-3.5">
      {/* Floating Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed top-16 left-3 right-3 z-50 max-w-lg mx-auto px-4 py-3 rounded-2xl text-base font-bold shadow-lg text-center ${
            toast.tone === "err"
              ? "bg-red-800 text-white"
              : "bg-stone-900 text-white"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Owner Summary Card (Low stock, Out of stock, Pending Khata, Daily Sales Estimate & Recent Activity) */}
      {isOwner && onGoToKhata && (
        <OwnerDashboard onGoToKhata={onGoToKhata} />
      )}

      {/* Big Top Search Bar */}
      <div className="relative">
        <Search className="w-5 h-5 text-stone-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("items.searchPlaceholder")}
          className="w-full min-h-[54px] pl-11 pr-12 rounded-2xl border-2 border-amber-300 bg-white text-stone-900 text-lg font-medium focus:outline-none focus:border-amber-700"
        />
        {search.length > 0 && (
          <button
            type="button"
            onClick={() => setSearch("")}
            aria-label={t("items.clearFilters")}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] rounded-xl text-stone-600 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Reorder (Low/Out) Quick Filter + Owner Add Button */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setLowStockOnly((v) => !v)}
          className={`min-h-[48px] px-3.5 rounded-2xl border-2 font-bold text-base flex items-center gap-2 transition-colors ${
            lowStockOnly
              ? "bg-red-700 text-white border-red-800"
              : "bg-white text-stone-800 border-stone-300"
          }`}
        >
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>
            {t("items.lowStockOnly")} ({lowOrOutCount})
          </span>
        </button>

        {isOwner && (
          <button
            type="button"
            onClick={openCreateItem}
            className="ml-auto min-h-[48px] px-3.5 rounded-2xl bg-amber-700 hover:bg-amber-800 text-white font-bold text-base flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-5 h-5 shrink-0" />
            <span>{t("items.addItem")}</span>
          </button>
        )}
      </div>

      {/* Horizontal Category Filter Chips: All, Kirana, Bakery, + Subcategories */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setCategoryFilter("all")}
          className={`min-h-[48px] px-4 rounded-2xl border-2 font-bold text-base whitespace-nowrap shrink-0 ${
            categoryFilter === "all"
              ? "bg-amber-800 text-white border-amber-900"
              : "bg-white text-stone-800 border-stone-300"
          }`}
        >
          {t("app.all")} ({items.length})
        </button>

        <button
          type="button"
          onClick={() => setCategoryFilter("kirana")}
          className={`min-h-[48px] px-4 rounded-2xl border-2 font-bold text-base whitespace-nowrap shrink-0 ${
            categoryFilter === "kirana"
              ? "bg-amber-800 text-white border-amber-900"
              : "bg-white text-stone-800 border-stone-300"
          }`}
        >
          {t("items.kiranaGroup")}
        </button>

        <button
          type="button"
          onClick={() => setCategoryFilter("bakery")}
          className={`min-h-[48px] px-4 rounded-2xl border-2 font-bold text-base whitespace-nowrap shrink-0 ${
            categoryFilter === "bakery"
              ? "bg-amber-800 text-white border-amber-900"
              : "bg-white text-stone-800 border-stone-300"
          }`}
        >
          {t("items.bakeryGroup")}
        </button>

        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategoryFilter(cat.id)}
            className={`min-h-[48px] px-4 rounded-2xl border-2 font-bold text-base whitespace-nowrap shrink-0 ${
              categoryFilter === cat.id
                ? "bg-amber-800 text-white border-amber-900"
                : "bg-white text-stone-800 border-stone-300"
            }`}
          >
            {lang === "hi" ? cat.name_hi : cat.name_en}
          </button>
        ))}
      </div>

      {/* Inline Data Error Banner */}
      {dataError && (
        <div className="bg-red-50 border-2 border-red-300 rounded-3xl p-4 flex items-center justify-between gap-3">
          <p className="text-base font-bold text-red-900">
            {t("items.loadError")}
          </p>
          <button
            type="button"
            onClick={() => void refreshShopData()}
            className="min-h-[48px] px-4 rounded-2xl bg-red-700 text-white font-bold text-base flex items-center gap-1.5 shrink-0"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{t("app.retry")}</span>
          </button>
        </div>
      )}

      {/* Loading Skeletons */}
      {dataLoading && items.length === 0 && (
        <div className="space-y-3" aria-busy="true">
          {[1, 2, 3, 4, 5].map((n) => (
            <div
              key={n}
              className="bg-white rounded-3xl border-2 border-stone-200 p-4 space-y-3 animate-pulse"
            >
              <div className="flex justify-between gap-3">
                <div className="h-6 w-2/3 bg-stone-200 rounded-lg" />
                <div className="h-6 w-20 bg-stone-200 rounded-full" />
              </div>
              <div className="h-4 w-1/2 bg-stone-100 rounded-lg" />
              <div className="h-10 w-full bg-amber-50 rounded-2xl" />
            </div>
          ))}
        </div>
      )}

      {/* Empty Shop State (Owner can seed 60 items in 1 tap) */}
      {!dataLoading && items.length === 0 && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-3xl p-5 text-center space-y-3">
          <p className="text-lg font-bold text-stone-900">
            {t("items.noItems")}
          </p>
          {isOwner && (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleLoadStarter()}
              className="w-full min-h-[56px] rounded-2xl bg-amber-700 text-white font-bold text-lg flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
            >
              <Sparkles className="w-6 h-6" />
              <span>
                {seeding
                  ? t("items.loadingStarterPack")
                  : t("items.loadStarterPack")}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Empty Filtered State */}
      {!dataLoading && items.length > 0 && filteredItems.length === 0 && (
        <div className="bg-white border-2 border-stone-200 rounded-3xl p-6 text-center space-y-3">
          <p className="text-lg font-semibold text-stone-700">
            {t("items.noItemsFiltered")}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setCategoryFilter("all");
              setLowStockOnly(false);
            }}
            className="min-h-[48px] px-5 rounded-2xl bg-amber-100 border-2 border-amber-400 text-amber-950 font-bold text-base"
          >
            {t("items.clearFilters")}
          </button>
        </div>
      )}

      {/* Item Cards List */}
      <div className="space-y-2.5">
        {filteredItems.map((item) => {
          const status = getStatusMeta(item);
          const primaryName = lang === "hi" ? item.name_hi : item.name_en;
          const secondaryName = lang === "hi" ? item.name_en : item.name_hi;
          const unitLabel = t(`items.units.${item.unit}`);
          const updaterName =
            (item.updated_by ? memberNames[item.updated_by] : null) ??
            t("items.unknownUser");
          const updatedRel = formatRelativeTime(item.updated_at, lang, t);
          const todayIso = todayDateStr();
          const isMadeToday = item.made_on === todayIso;
          const isPastSellBy =
            Boolean(item.sell_by_date) && (item.sell_by_date ?? "") < todayIso;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                triggerTapFeedback();
                openItemSheet(item);
              }}
              className={`w-full text-left bg-white rounded-3xl border-2 ${status.cardBorder} p-3.5 sm:p-4 shadow-sm active:scale-[0.99] transition-transform space-y-2.5`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  {item.photo_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.photo_url}
                      alt={primaryName}
                      className="w-12 h-12 rounded-2xl object-cover border border-stone-200 shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <h3 className="text-lg sm:text-xl font-bold text-stone-900 leading-snug break-words">
                      {primaryName}
                    </h3>
                    <p className="text-sm sm:text-base text-stone-600 truncate">
                      {secondaryName}
                    </p>
                  </div>
                </div>

                <span
                  className={`px-2.5 py-1 rounded-full border text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 ${status.badgeClass}`}
                >
                  {status.label}
                </span>
              </div>

              {(isMadeToday || item.sell_by_date) && (
                <div className="flex flex-wrap gap-1.5">
                  {isMadeToday && (
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold">
                      {t("bakery.madeTodayBadge")}
                    </span>
                  )}
                  {item.sell_by_date && (
                    <span
                      className={`px-2 py-0.5 rounded-lg border text-xs font-bold ${
                        isPastSellBy
                          ? "bg-red-50 border-red-300 text-red-900"
                          : "bg-amber-50 border-amber-300 text-amber-950"
                      }`}
                    >
                      {isPastSellBy
                        ? t("bakery.expiredBadge")
                        : t("bakery.sellByBadge", { date: item.sell_by_date })}
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 bg-[#FFFBF5] rounded-2xl px-3 py-2 border border-amber-200">
                <span className="text-lg font-bold text-stone-900">
                  {t("items.pricePerUnit", {
                    price: item.price,
                    unit: unitLabel,
                  })}
                </span>
                <span className={`text-lg font-bold ${status.qtyClass}`}>
                  {t("items.inStock", {
                    qty: formatQty(item.quantity),
                    unit: unitLabel,
                  })}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs sm:text-sm text-stone-500">
                <span className="inline-flex items-center gap-1 truncate">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {t("items.lastUpdatedBy", {
                      name: updaterName,
                      time: updatedRel,
                    })}
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-amber-800 shrink-0" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Item Detail + Quick Keypad Bottom Sheet */}
      {activeItem && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setActiveItemId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 space-y-3.5 max-h-[92vh] overflow-y-auto pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-3 min-w-0">
                {activeItem.photo_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activeItem.photo_url}
                    alt={
                      lang === "hi" ? activeItem.name_hi : activeItem.name_en
                    }
                    className="w-14 h-14 rounded-2xl object-cover border border-stone-200 shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <h3 className="text-xl font-bold text-stone-900 leading-snug">
                    {lang === "hi" ? activeItem.name_hi : activeItem.name_en}
                  </h3>
                  <p className="text-base text-stone-600">
                    {lang === "hi" ? activeItem.name_en : activeItem.name_hi}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveItemId(null)}
                aria-label={t("app.close")}
                className="min-h-[48px] min-w-[48px] rounded-2xl bg-stone-100 text-stone-800 flex items-center justify-center shrink-0"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Full Item Details Card */}
            {(() => {
              const status = getStatusMeta(activeItem);
              const unitLabel = t(`items.units.${activeItem.unit}`);
              const cat = activeItem.category_id
                ? categoryMap.get(activeItem.category_id)
                : null;
              const updaterName =
                (activeItem.updated_by
                  ? memberNames[activeItem.updated_by]
                  : null) ?? t("items.unknownUser");

              return (
                <div className="bg-[#FFFBF5] border-2 border-amber-200 rounded-2xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xl font-bold text-stone-900">
                      {t("items.pricePerUnit", {
                        price: activeItem.price,
                        unit: unitLabel,
                      })}
                    </span>
                    <span
                      className={`px-3 py-1 rounded-full border text-sm font-bold ${status.badgeClass}`}
                    >
                      {status.label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-base">
                    <span className={`font-bold text-lg ${status.qtyClass}`}>
                      {t("items.stockLeftLabel")}:{" "}
                      {formatQty(activeItem.quantity)} {unitLabel}
                    </span>
                    <span className="text-sm text-stone-600 font-medium">
                      {t("items.thresholdLabel")}:{" "}
                      {formatQty(activeItem.low_stock_threshold)} {unitLabel}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1 text-xs sm:text-sm text-stone-600 pt-1 border-t border-amber-200/70">
                    {cat && (
                      <span className="font-semibold text-amber-900">
                        {lang === "hi" ? cat.name_hi : cat.name_en}
                      </span>
                    )}
                    <span>
                      {t("items.lastUpdatedBy", {
                        name: updaterName,
                        time: formatRelativeTime(
                          activeItem.updated_at,
                          lang,
                          t,
                        ),
                      })}
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* OWNER-ONLY Edit / Delete controls */}
            {isOwner && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => openEditItem(activeItem)}
                  className="min-h-[48px] rounded-2xl border-2 border-amber-400 bg-amber-50 text-amber-950 font-bold text-base flex items-center justify-center gap-1.5"
                >
                  <Pencil className="w-4 h-4" />
                  <span>{t("items.editItem")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteItem(activeItem)}
                  className="min-h-[48px] rounded-2xl border-2 border-red-300 bg-red-50 text-red-900 font-bold text-base flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{t("items.deactivateItem")}</span>
                </button>
              </div>
            )}

            {/* Quick Amount Display + Clear */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-base font-bold text-stone-800">
                  {t("items.adjustModal.amountLabel")} (
                  {t(`items.units.${activeItem.unit}`)})
                </span>
                <button
                  type="button"
                  onClick={() => handleKeypadPress("clear")}
                  className="min-h-[40px] px-3 rounded-xl bg-stone-100 text-stone-700 font-bold text-sm"
                >
                  {t("items.adjustModal.clearKey")}
                </button>
              </div>

              <div className="w-full min-h-[56px] px-4 rounded-2xl border-2 border-amber-400 bg-amber-50/60 flex items-center justify-between">
                <span className="text-3xl font-bold text-stone-900 tracking-wide">
                  {keypadValue}
                </span>
                <span className="text-base font-bold text-amber-900">
                  {t(`items.units.${activeItem.unit}`)}
                </span>
              </div>

              {/* Quick Chips (+0.5 for decimals, +1, +5, +10, +50) */}
              <div className="flex flex-wrap gap-1.5">
                {quickChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleQuickChip(chip)}
                    className="min-h-[48px] flex-1 min-w-[56px] rounded-2xl border-2 border-amber-300 bg-amber-50 hover:bg-amber-100 active:scale-95 font-bold text-base text-amber-950 transition-transform"
                  >
                    +{chip}
                  </button>
                ))}
              </div>

              {/* Big Finger-Friendly Number Keypad */}
              <div className="grid grid-cols-3 gap-1.5">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    onClick={() => handleKeypadPress(digit)}
                    className="min-h-[48px] rounded-2xl border border-stone-300 bg-stone-50 active:bg-stone-200 font-bold text-xl text-stone-900"
                  >
                    {digit}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={!allowDecimals}
                  onClick={() => handleKeypadPress(".")}
                  className="min-h-[48px] rounded-2xl border border-stone-300 bg-stone-50 active:bg-stone-200 font-bold text-2xl text-stone-900 disabled:opacity-35"
                >
                  .
                </button>
                <button
                  type="button"
                  onClick={() => handleKeypadPress("0")}
                  className="min-h-[48px] rounded-2xl border border-stone-300 bg-stone-50 active:bg-stone-200 font-bold text-xl text-stone-900"
                >
                  0
                </button>
                <button
                  type="button"
                  aria-label="Backspace"
                  onClick={() => handleKeypadPress("backspace")}
                  className="min-h-[48px] rounded-2xl border border-stone-300 bg-stone-100 active:bg-stone-200 font-bold text-stone-800 flex items-center justify-center"
                >
                  <Delete className="w-6 h-6" />
                </button>
              </div>
            </div>

            {/* Optional Note */}
            <input
              type="text"
              value={adjustNote}
              onChange={(e) => setAdjustNote(e.target.value)}
              placeholder={t("items.adjustModal.notePlaceholder")}
              className="w-full min-h-[48px] px-3.5 rounded-2xl border-2 border-stone-300 bg-stone-50 text-base text-stone-900 focus:outline-none focus:border-amber-700"
            />

            {sheetError && (
              <div className="p-3 rounded-2xl bg-red-50 border-2 border-red-300 text-red-900 font-bold text-base">
                {sheetError}
              </div>
            )}

            {/* Big Stock Out / Stock In / End-of-Day Wastage Buttons */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={sheetBusy}
                onClick={() => void handleStockAction("out")}
                className="min-h-[56px] rounded-2xl bg-red-700 hover:bg-red-800 active:scale-[0.98] text-white font-bold text-lg shadow-sm disabled:opacity-50 transition-all"
              >
                {t("items.stockOutButton")}
              </button>
              <button
                type="button"
                disabled={sheetBusy}
                onClick={() => void handleStockAction("in")}
                className="min-h-[56px] rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.98] text-white font-bold text-lg shadow-sm disabled:opacity-50 transition-all"
              >
                {t("items.stockInButton")}
              </button>
            </div>

            <button
              type="button"
              disabled={sheetBusy}
              onClick={() => void handleStockAction("wasted")}
              className="w-full min-h-[48px] rounded-2xl border-2 border-amber-400 bg-amber-50 hover:bg-amber-100 active:scale-[0.98] text-amber-950 font-bold text-base flex items-center justify-center gap-2 disabled:opacity-50 transition-all"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>{t("bakery.wastageButton")}</span>
            </button>

            {/* Last 10 Stock Changes */}
            <div className="pt-2 border-t border-stone-200 space-y-2">
              <h4 className="text-base font-bold text-stone-900">
                {t("items.historyModal.title")}
              </h4>
              {activeItemLogs.length === 0 ? (
                <p className="text-sm text-stone-500 py-2">
                  {t("items.historyModal.empty")}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {activeItemLogs.map((log) => {
                    const who =
                      (log.created_by ? memberNames[log.created_by] : null) ??
                      t("items.unknownUser");
                    return (
                      <div
                        key={log.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-stone-50 border border-stone-200"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-stone-900">
                            {t(`items.reasons.${log.reason}`)} • {who}
                          </div>
                          {log.note && (
                            <div className="text-xs text-stone-600 truncate">
                              {log.note}
                            </div>
                          )}
                          <div className="text-xs text-stone-500">
                            {formatRelativeTime(log.created_at, lang, t)}
                          </div>
                        </div>
                        <div
                          className={`text-base font-bold shrink-0 ${
                            log.change > 0
                              ? "text-emerald-700"
                              : "text-red-700"
                          }`}
                        >
                          {log.change > 0 ? `+${log.change}` : log.change}{" "}
                          {t(`items.units.${activeItem.unit}`)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Owner Add/Edit Item Modal */}
      {itemModalOpen && isOwner && (
        <div className="fixed inset-0 z-[60] bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-stone-900">
                {editingItem ? t("items.editItem") : t("items.addItem")}
              </h3>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="min-h-[48px] min-w-[48px] rounded-2xl bg-stone-100 flex items-center justify-center"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="space-y-3.5">
              <div>
                <label className="block text-base font-bold text-stone-800 mb-1">
                  {t("items.itemNameHi")}
                </label>
                <input
                  type="text"
                  required
                  value={formState.name_hi}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, name_hi: e.target.value }))
                  }
                  placeholder={t("items.itemNameHiPlaceholder")}
                  className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-stone-300 bg-stone-50 text-lg"
                />
              </div>

              <div>
                <label className="block text-base font-bold text-stone-800 mb-1">
                  {t("items.itemNameEn")}
                </label>
                <input
                  type="text"
                  required
                  value={formState.name_en}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, name_en: e.target.value }))
                  }
                  placeholder={t("items.itemNameEnPlaceholder")}
                  className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-stone-300 bg-stone-50 text-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-sm font-bold text-stone-800 mb-1">
                    {t("items.category")}
                  </label>
                  <select
                    value={formState.category_id ?? ""}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        category_id: e.target.value || null,
                      }))
                    }
                    className="w-full min-h-[52px] px-3 rounded-2xl border-2 border-stone-300 bg-stone-50 text-base"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {lang === "hi" ? c.name_hi : c.name_en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-bold text-stone-800 mb-1">
                    {t("items.unit")}
                  </label>
                  <select
                    value={formState.unit}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        unit: e.target.value as ItemUnit,
                      }))
                    }
                    className="w-full min-h-[52px] px-3 rounded-2xl border-2 border-stone-300 bg-stone-50 text-base"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {t(`items.units.${u}`)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs sm:text-sm font-bold text-stone-800 mb-1">
                    {t("items.price")}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    inputMode="decimal"
                    value={formState.price}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        price: Number(e.target.value),
                      }))
                    }
                    className="w-full min-h-[52px] px-2.5 rounded-2xl border-2 border-stone-300 bg-stone-50 text-lg font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-bold text-stone-800 mb-1">
                    {t("items.quantity")}
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    inputMode="decimal"
                    value={formState.quantity}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        quantity: Number(e.target.value),
                      }))
                    }
                    className="w-full min-h-[52px] px-2.5 rounded-2xl border-2 border-stone-300 bg-stone-50 text-lg font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-bold text-stone-800 mb-1">
                    {t("items.lowStockThreshold")}
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    inputMode="decimal"
                    value={formState.low_stock_threshold}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        low_stock_threshold: Number(e.target.value),
                      }))
                    }
                    className="w-full min-h-[52px] px-2.5 rounded-2xl border-2 border-stone-300 bg-stone-50 text-lg font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-stone-800 mb-1">
                  {t("items.photoUrlLabel")}
                </label>
                <input
                  type="url"
                  value={formState.photo_url ?? ""}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, photo_url: e.target.value }))
                  }
                  placeholder={t("items.photoUrlPlaceholder")}
                  className="w-full min-h-[48px] px-3.5 rounded-2xl border-2 border-stone-300 bg-stone-50 text-base"
                />
              </div>

              {/* Bakery Freshness Dates (Optional) */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs sm:text-sm font-bold text-stone-800">
                      {t("bakery.madeOnLabel")}
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setFormState((s) => ({ ...s, made_on: todayDateStr() }))
                      }
                      className="text-xs font-bold text-amber-800 underline"
                    >
                      {t("bakery.madeTodayShortcut")}
                    </button>
                  </div>
                  <input
                    type="date"
                    value={formState.made_on ?? ""}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, made_on: e.target.value }))
                    }
                    className="w-full min-h-[48px] px-2.5 rounded-2xl border-2 border-stone-300 bg-stone-50 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-bold text-stone-800 mb-1">
                    {t("bakery.sellByLabel")}
                  </label>
                  <input
                    type="date"
                    value={formState.sell_by_date ?? ""}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        sell_by_date: e.target.value,
                      }))
                    }
                    className="w-full min-h-[48px] px-2.5 rounded-2xl border-2 border-stone-300 bg-stone-50 text-sm"
                  />
                </div>
              </div>

              {formError && (
                <div className="p-3 rounded-2xl bg-red-50 border-2 border-red-300 text-red-900 font-semibold">
                  {formError}
                </div>
              )}

              <div className="flex gap-2">
                {editingItem && (
                  <button
                    type="button"
                    disabled={formBusy}
                    onClick={() => void handleDeleteItem(editingItem)}
                    className="min-h-[56px] px-4 rounded-2xl border-2 border-red-300 bg-red-50 text-red-800 font-bold flex items-center justify-center gap-1.5"
                  >
                    <Trash2 className="w-5 h-5" />
                    <span>{t("items.deactivateItem")}</span>
                  </button>
                )}

                <button
                  type="submit"
                  disabled={formBusy}
                  className="flex-1 min-h-[56px] rounded-2xl bg-amber-700 text-white font-bold text-lg shadow-sm disabled:opacity-60"
                >
                  {formBusy ? t("app.saving") : t("items.saveItem")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
