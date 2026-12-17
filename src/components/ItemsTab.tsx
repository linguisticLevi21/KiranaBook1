"use client";

import React, { useMemo, useState } from "react";
import {
  Search,
  Plus,
  Minus,
  SlidersHorizontal,
  History,
  Pencil,
  Sparkles,
  AlertTriangle,
  X,
  Trash2,
} from "lucide-react";
import { useTranslation } from "@/i18n/LanguageProvider";
import { useShop, type ItemFormInput } from "@/context/ShopContext";
import type { Item, ItemUnit, StockReason } from "@/types/database";

const UNITS: ItemUnit[] = ["kg", "g", "piece", "packet", "dozen", "litre"];
const REASONS: StockReason[] = ["sold", "purchased", "correction", "wasted"];

function formatQty(qty: number): string {
  return Number.isInteger(qty) ? String(qty) : String(Number(qty.toFixed(3)));
}

/**
 * Main Items & Stock tab: one-hand stock adjustment for Owner & Staff,
 * plus Owner-only item creation, editing, and price control.
 */
export function ItemsTab() {
  const { t, lang } = useTranslation();
  const {
    membership,
    categories,
    items,
    stockLogs,
    adjustStock,
    saveItem,
    removeItem,
    loadStarterItems,
  } = useShop();

  const isOwner = membership?.role === "owner";

  const [search, setSearch] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Stock adjustment modal state
  const [adjustItem, setAdjustItem] = useState<Item | null>(null);
  const [adjustMode, setAdjustMode] = useState<"subtract" | "add">("subtract");
  const [adjustAmount, setAdjustAmount] = useState("1");
  const [adjustReason, setAdjustReason] = useState<StockReason>("sold");
  const [adjustNote, setAdjustNote] = useState("");
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [adjustBusy, setAdjustBusy] = useState(false);

  // Item add/edit modal state (Owner only)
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
  });
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Stock history modal state
  const [historyItem, setHistoryItem] = useState<Item | null>(null);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.id, lang === "hi" ? c.name_hi : c.name_en);
    }
    return map;
  }, [categories, lang]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategoryId !== "all" && item.category_id !== selectedCategoryId) {
        return false;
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
  }, [items, lowStockOnly, search, selectedCategoryId]);

  const lowStockCount = useMemo(
    () => items.filter((i) => i.quantity <= i.low_stock_threshold).length,
    [items],
  );

  function showToast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  }

  async function handleQuickStep(item: Item, delta: number) {
    setBusyItemId(item.id);
    try {
      await adjustStock(
        item.id,
        delta,
        delta < 0 ? "sold" : "purchased",
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("INSUFFICIENT_STOCK")) {
        showToast(t("items.adjustModal.insufficientStock"));
      } else {
        showToast(t("app.errorGeneric"));
      }
    } finally {
      setBusyItemId(null);
    }
  }

  function openAdjustModal(item: Item) {
    setAdjustItem(item);
    setAdjustMode("subtract");
    setAdjustAmount(item.unit === "kg" || item.unit === "litre" ? "0.5" : "1");
    setAdjustReason("sold");
    setAdjustNote("");
    setAdjustError(null);
  }

  async function handleSubmitAdjust(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustItem) return;
    setAdjustError(null);

    const parsed = Number(adjustAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setAdjustError(t("items.adjustModal.invalidAmount"));
      return;
    }

    const signedChange = adjustMode === "subtract" ? -parsed : parsed;
    setAdjustBusy(true);
    try {
      await adjustStock(adjustItem.id, signedChange, adjustReason, adjustNote);
      setAdjustItem(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("INSUFFICIENT_STOCK")) {
        setAdjustError(t("items.adjustModal.insufficientStock"));
      } else {
        setAdjustError(t("app.errorGeneric"));
      }
    } finally {
      setAdjustBusy(false);
    }
  }

  function openCreateItem() {
    setEditingItem(null);
    setFormState({
      name_hi: "",
      name_en: "",
      category_id: categories[0]?.id ?? null,
      unit: "packet",
      price: 20,
      quantity: 10,
      low_stock_threshold: 5,
    });
    setFormError(null);
    setItemModalOpen(true);
  }

  function openEditItem(item: Item) {
    setEditingItem(item);
    setFormState({
      name_hi: item.name_hi,
      name_en: item.name_en,
      category_id: item.category_id,
      unit: item.unit,
      price: item.price,
      quantity: item.quantity,
      low_stock_threshold: item.low_stock_threshold,
    });
    setFormError(null);
    setItemModalOpen(true);
  }

  async function handleSaveItem(e: React.FormEvent) {
    e.preventDefault();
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
    } finally {
      setFormBusy(false);
    }
  }

  async function handleDeleteEditingItem() {
    if (!editingItem) return;
    if (!window.confirm(t("items.confirmDeleteItem"))) return;
    setFormBusy(true);
    try {
      await removeItem(editingItem.id);
      setItemModalOpen(false);
    } finally {
      setFormBusy(false);
    }
  }

  async function handleLoadStarter() {
    setSeeding(true);
    try {
      await loadStarterItems();
      showToast(t("items.starterPackDone"));
    } catch {
      showToast(t("app.errorGeneric"));
    } finally {
      setSeeding(false);
    }
  }

  const itemHistoryLogs = useMemo(() => {
    if (!historyItem) return [];
    return stockLogs.filter((l) => l.item_id === historyItem.id).slice(0, 25);
  }, [historyItem, stockLogs]);

  return (
    <div className="space-y-4">
      {toastMsg && (
        <div className="fixed top-16 left-4 right-4 z-50 max-w-lg mx-auto bg-stone-900 text-white px-4 py-3 rounded-2xl text-base font-semibold shadow-lg text-center">
          {toastMsg}
        </div>
      )}

      {/* Search + Low Stock + Add button */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-5 h-5 text-stone-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("items.searchPlaceholder")}
            className="w-full min-h-[52px] pl-12 pr-4 rounded-2xl border-2 border-amber-300 bg-white text-stone-900 text-lg focus:outline-none focus:border-amber-700"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setLowStockOnly((v) => !v)}
            className={`min-h-[48px] px-4 rounded-2xl border-2 font-bold text-base flex items-center gap-2 transition-colors ${
              lowStockOnly
                ? "bg-red-700 text-white border-red-800"
                : "bg-white text-stone-800 border-stone-300"
            }`}
          >
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>
              {t("items.lowStockOnly")} ({lowStockCount})
            </span>
          </button>

          {isOwner && (
            <button
              type="button"
              onClick={openCreateItem}
              className="ml-auto min-h-[48px] px-4 rounded-2xl bg-amber-700 hover:bg-amber-800 text-white font-bold text-base flex items-center gap-2 shadow-sm"
            >
              <Plus className="w-5 h-5 shrink-0" />
              <span>{t("items.addItem")}</span>
            </button>
          )}
        </div>

        {/* Category filter chips */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategoryId("all")}
            className={`min-h-[48px] px-4 rounded-2xl border-2 font-bold text-base whitespace-nowrap shrink-0 ${
              selectedCategoryId === "all"
                ? "bg-amber-800 text-white border-amber-900"
                : "bg-white text-stone-800 border-stone-300"
            }`}
          >
            {t("app.all")} ({items.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategoryId(cat.id)}
              className={`min-h-[48px] px-4 rounded-2xl border-2 font-bold text-base whitespace-nowrap shrink-0 ${
                selectedCategoryId === cat.id
                  ? "bg-amber-800 text-white border-amber-900"
                  : "bg-white text-stone-800 border-stone-300"
              }`}
            >
              {lang === "hi" ? cat.name_hi : cat.name_en}
            </button>
          ))}
        </div>
      </div>

      {/* Starter pack helper when shop has no items yet */}
      {items.length === 0 && isOwner && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-3xl p-5 text-center space-y-3">
          <p className="text-lg font-bold text-stone-900">{t("items.noItems")}</p>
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
        </div>
      )}

      {items.length > 0 && filteredItems.length === 0 && (
        <div className="bg-white border-2 border-stone-200 rounded-3xl p-6 text-center text-lg font-semibold text-stone-600">
          {t("items.noItems")}
        </div>
      )}

      {/* Item cards */}
      <div className="space-y-3">
        {filteredItems.map((item) => {
          const isOut = item.quantity <= 0;
          const isLow = item.quantity > 0 && item.quantity <= item.low_stock_threshold;
          const primaryName = lang === "hi" ? item.name_hi : item.name_en;
          const secondaryName = lang === "hi" ? item.name_en : item.name_hi;
          const unitLabel = t(`items.units.${item.unit}`);
          const catName = item.category_id
            ? categoryMap.get(item.category_id)
            : null;
          const busy = busyItemId === item.id;

          return (
            <div
              key={item.id}
              className={`bg-white rounded-3xl border-2 p-4 shadow-sm space-y-3 ${
                isOut
                  ? "border-red-400"
                  : isLow
                    ? "border-amber-400"
                    : "border-stone-200"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xl font-bold text-stone-900 leading-snug">
                      {primaryName}
                    </h3>
                    {isOut && (
                      <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-900 border border-red-300 text-sm font-bold">
                        {t("items.outOfStockBadge")}
                      </span>
                    )}
                    {isLow && (
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-950 border border-amber-400 text-sm font-bold">
                        {t("items.lowStockBadge")}
                      </span>
                    )}
                  </div>
                  <p className="text-base text-stone-600">{secondaryName}</p>
                  {catName && (
                    <span className="inline-block mt-1 text-sm font-semibold text-amber-900 bg-amber-50 px-2.5 py-0.5 rounded-lg border border-amber-200">
                      {catName}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setHistoryItem(item)}
                    aria-label={t("items.viewHistory")}
                    className="min-h-[48px] min-w-[48px] rounded-2xl border-2 border-stone-200 bg-stone-50 text-stone-700 flex items-center justify-center"
                  >
                    <History className="w-5 h-5" />
                  </button>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => openEditItem(item)}
                      aria-label={t("items.editItem")}
                      className="min-h-[48px] min-w-[48px] rounded-2xl border-2 border-amber-300 bg-amber-50 text-amber-900 flex items-center justify-center"
                    >
                      <Pencil className="w-5 h-5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Price and Current Stock */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FFFBF5] rounded-2xl px-3.5 py-2.5 border border-amber-200">
                <div className="text-lg font-bold text-stone-900">
                  {t("items.pricePerUnit", {
                    price: item.price,
                    unit: unitLabel,
                  })}
                </div>
                <div
                  className={`text-lg font-bold ${
                    isOut
                      ? "text-red-800"
                      : isLow
                        ? "text-amber-800"
                        : "text-emerald-800"
                  }`}
                >
                  {t("items.inStock", {
                    qty: formatQty(item.quantity),
                    unit: unitLabel,
                  })}
                </div>
              </div>

              {/* Big One-Hand Action Buttons */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={busy || item.quantity <= 0}
                  onClick={() => void handleQuickStep(item, -1)}
                  className="min-h-[52px] rounded-2xl bg-red-50 hover:bg-red-100 active:scale-95 border-2 border-red-300 text-red-900 font-bold text-base flex items-center justify-center gap-1 disabled:opacity-40 transition-all"
                >
                  <Minus className="w-5 h-5 shrink-0" />
                  <span>1</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleQuickStep(item, 1)}
                  className="min-h-[52px] rounded-2xl bg-emerald-50 hover:bg-emerald-100 active:scale-95 border-2 border-emerald-400 text-emerald-900 font-bold text-base flex items-center justify-center gap-1 disabled:opacity-40 transition-all"
                >
                  <Plus className="w-5 h-5 shrink-0" />
                  <span>1</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => openAdjustModal(item)}
                  className="min-h-[52px] rounded-2xl bg-amber-100 hover:bg-amber-200 active:scale-95 border-2 border-amber-400 text-amber-950 font-bold text-base flex items-center justify-center gap-1.5 px-2 transition-all"
                >
                  <SlidersHorizontal className="w-5 h-5 shrink-0" />
                  <span className="truncate">{t("items.customAdjust")}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Adjust Stock Modal (Owner & Staff) */}
      {adjustItem && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-stone-900">
                {t("items.adjustModal.title")}
              </h3>
              <button
                type="button"
                onClick={() => setAdjustItem(null)}
                className="min-h-[48px] min-w-[48px] rounded-2xl bg-stone-100 flex items-center justify-center"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5">
              <div className="font-bold text-lg text-stone-900">
                {lang === "hi" ? adjustItem.name_hi : adjustItem.name_en}
              </div>
              <div className="text-base text-stone-700">
                {t("items.adjustModal.currentStock")}:{" "}
                <strong>
                  {formatQty(adjustItem.quantity)}{" "}
                  {t(`items.units.${adjustItem.unit}`)}
                </strong>
              </div>
            </div>

            <form onSubmit={handleSubmitAdjust} className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setAdjustMode("subtract");
                    setAdjustReason("sold");
                  }}
                  className={`min-h-[52px] rounded-2xl border-2 font-bold text-base ${
                    adjustMode === "subtract"
                      ? "bg-red-700 text-white border-red-800"
                      : "bg-white text-stone-800 border-stone-300"
                  }`}
                >
                  {t("items.adjustModal.modeSubtract")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdjustMode("add");
                    setAdjustReason("purchased");
                  }}
                  className={`min-h-[52px] rounded-2xl border-2 font-bold text-base ${
                    adjustMode === "add"
                      ? "bg-emerald-700 text-white border-emerald-800"
                      : "bg-white text-stone-800 border-stone-300"
                  }`}
                >
                  {t("items.adjustModal.modeAdd")}
                </button>
              </div>

              <div>
                <label className="block text-base font-bold text-stone-800 mb-1.5">
                  {t("items.adjustModal.amountLabel")} (
                  {t(`items.units.${adjustItem.unit}`)})
                </label>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  inputMode="decimal"
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  className="w-full min-h-[56px] px-4 rounded-2xl border-2 border-stone-300 bg-stone-50 text-2xl font-bold text-stone-900 focus:outline-none focus:border-amber-700"
                />
                <div className="flex gap-2 mt-2">
                  {["0.25", "0.5", "1", "2", "5"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAdjustAmount(preset)}
                      className="min-h-[48px] flex-1 rounded-xl border border-amber-300 bg-amber-50 font-bold text-base text-amber-950"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-base font-bold text-stone-800 mb-1.5">
                  {t("items.adjustModal.reasonLabel")}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {REASONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setAdjustReason(r)}
                      className={`min-h-[48px] px-3 rounded-2xl border-2 font-bold text-base ${
                        adjustReason === r
                          ? "bg-amber-700 text-white border-amber-800"
                          : "bg-white text-stone-800 border-stone-300"
                      }`}
                    >
                      {t(`items.reasons.${r}`)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-base font-bold text-stone-800 mb-1.5">
                  {t("items.adjustModal.noteLabel")}
                </label>
                <input
                  type="text"
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                  placeholder={t("items.adjustModal.notePlaceholder")}
                  className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-stone-300 bg-stone-50 text-lg text-stone-900 focus:outline-none focus:border-amber-700"
                />
              </div>

              {adjustError && (
                <div className="p-3.5 rounded-2xl bg-red-50 border-2 border-red-300 text-red-900 font-semibold">
                  {adjustError}
                </div>
              )}

              <button
                type="submit"
                disabled={adjustBusy}
                className="w-full min-h-[56px] rounded-2xl bg-amber-700 text-white font-bold text-lg shadow-sm disabled:opacity-60"
              >
                {adjustBusy
                  ? t("app.saving")
                  : t("items.adjustModal.submit")}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Owner Add/Edit Item Modal */}
      {itemModalOpen && isOwner && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[92vh] overflow-y-auto">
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

            <form onSubmit={handleSaveItem} className="space-y-4">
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-base font-bold text-stone-800 mb-1">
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
                  <label className="block text-base font-bold text-stone-800 mb-1">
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

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-sm font-bold text-stone-800 mb-1">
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
                    className="w-full min-h-[52px] px-3 rounded-2xl border-2 border-stone-300 bg-stone-50 text-lg font-bold"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-stone-800 mb-1">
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
                    className="w-full min-h-[52px] px-3 rounded-2xl border-2 border-stone-300 bg-stone-50 text-lg font-bold"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-stone-800 mb-1">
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
                    className="w-full min-h-[52px] px-3 rounded-2xl border-2 border-stone-300 bg-stone-50 text-lg font-bold"
                  />
                </div>
              </div>

              {formError && (
                <div className="p-3 rounded-2xl bg-red-50 border-2 border-red-300 text-red-900 font-semibold">
                  {formError}
                </div>
              )}

              <div className="flex gap-2.5">
                {editingItem && (
                  <button
                    type="button"
                    disabled={formBusy}
                    onClick={() => void handleDeleteEditingItem()}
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

      {/* Stock History Modal */}
      {historyItem && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-stone-900">
                  {t("items.historyModal.title")}
                </h3>
                <p className="text-base text-stone-600">
                  {lang === "hi" ? historyItem.name_hi : historyItem.name_en}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryItem(null)}
                className="min-h-[48px] min-w-[48px] rounded-2xl bg-stone-100 flex items-center justify-center"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {itemHistoryLogs.length === 0 ? (
              <p className="text-lg text-stone-600 py-4 text-center">
                {t("items.historyModal.empty")}
              </p>
            ) : (
              <div className="space-y-2.5">
                {itemHistoryLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between p-3.5 rounded-2xl border border-stone-200 bg-[#FFFBF5]"
                  >
                    <div>
                      <div className="font-bold text-base text-stone-900">
                        {t(`items.reasons.${log.reason}`)}
                      </div>
                      {log.note && (
                        <div className="text-sm text-stone-600">{log.note}</div>
                      )}
                      <div className="text-sm text-stone-500">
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
                    <div
                      className={`text-xl font-bold ${
                        log.change > 0 ? "text-emerald-700" : "text-red-700"
                      }`}
                    >
                      {log.change > 0 ? `+${log.change}` : log.change}{" "}
                      {t(`items.units.${historyItem.unit}`)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
