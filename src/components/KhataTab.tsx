"use client";

import React, { useMemo, useState } from "react";
import {
  Search,
  UserPlus,
  ArrowLeft,
  Phone,
  PlusCircle,
  MinusCircle,
  X,
  Lock,
  Pencil,
  Trash2,
  Delete,
  MessageCircle,
  Share2,
  Printer,
  ShoppingBag,
  Plus,
  Minus,
} from "lucide-react";
import { useTranslation } from "@/i18n/LanguageProvider";
import { useShop } from "@/context/ShopContext";
import type { Customer, KhataEntry, KhataEntryType } from "@/types/database";

function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(amount);
}

function normalizeIndianPhoneForWhatsApp(rawPhone: string): string | null {
  const digits = rawPhone.replace(/\D/g, "");
  if (!digits) return null;
  const trimmed = digits.replace(/^0+/, "");
  if (trimmed.length === 10) return `91${trimmed}`;
  if (trimmed.length === 12 && trimmed.startsWith("91")) return trimmed;
  if (trimmed.length >= 10) return trimmed;
  return null;
}

function toDateInputValue(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function dateInputToIso(dateStr: string, existingIso?: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return new Date().toISOString();
  const base = existingIso ? new Date(existingIso) : new Date();
  const combined = new Date(
    y,
    m - 1,
    d,
    base.getHours(),
    base.getMinutes(),
    base.getSeconds(),
  );
  return combined.toISOString();
}

interface EntryWithRunningBalance extends KhataEntry {
  runningBalance: number;
}

/**
 * Owner-only Customer Khata (credit/udhar & payment/jama ledger).
 * Balances are derived from the `customer_balances` SQL view and khata_entries.
 */
export function KhataTab() {
  const { t, lang } = useTranslation();
  const {
    shop,
    membership,
    items,
    customers,
    customerBalances,
    khataEntries,
    addCustomer,
    updateCustomer,
    addKhataEntry,
    updateKhataEntry,
    deleteKhataEntry,
    quickSaleOnUdhar,
  } = useShop();

  const [search, setSearch] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    null,
  );
  const [toast, setToast] = useState<string | null>(null);

  // Add / Edit customer modal
  const [custModalOpen, setCustModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [custName, setCustName] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [custBusy, setCustBusy] = useState(false);
  const [custError, setCustError] = useState<string | null>(null);

  // Add / Edit khata entry sheet with keypad + date
  const [entrySheetOpen, setEntrySheetOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<KhataEntry | null>(null);
  const [entryType, setEntryType] = useState<KhataEntryType>("udhar");
  const [keypadAmount, setKeypadAmount] = useState("0");
  const [entryNote, setEntryNote] = useState("");
  const [entryDate, setEntryDate] = useState(toDateInputValue());
  const [entryBusy, setEntryBusy] = useState(false);
  const [entryError, setEntryError] = useState<string | null>(null);

  // Quick Sale on Udhar modal
  const [quickSaleOpen, setQuickSaleOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState("");
  const [quickCart, setQuickCart] = useState<Record<string, number>>({});
  const [quickNote, setQuickNote] = useState("");
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }

  // Merge SQL view balances with customer list (SQL view is authoritative; fallback protects initial render)
  const balanceMap = useMemo(() => {
    const map = new Map<string, number>();
    if (customerBalances.length > 0) {
      for (const row of customerBalances) {
        map.set(row.customer_id, row.balance);
      }
      return map;
    }
    for (const entry of khataEntries) {
      const prev = map.get(entry.customer_id) ?? 0;
      map.set(
        entry.customer_id,
        prev + (entry.type === "udhar" ? entry.amount : -entry.amount),
      );
    }
    return map;
  }, [customerBalances, khataEntries]);

  const { totalDue, owingCount, totalAdvance } = useMemo(() => {
    let due = 0;
    let count = 0;
    let adv = 0;
    for (const customer of customers) {
      const bal = balanceMap.get(customer.id) ?? 0;
      if (bal > 0) {
        due += bal;
        count += 1;
      } else if (bal < 0) {
        adv += Math.abs(bal);
      }
    }
    return { totalDue: due, owingCount: count, totalAdvance: adv };
  }, [balanceMap, customers]);

  // Sort customers by highest pending balance first
  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? customers.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            (c.phone ?? "").toLowerCase().includes(q),
        )
      : customers;

    return [...list].sort((a, b) => {
      const balA = balanceMap.get(a.id) ?? 0;
      const balB = balanceMap.get(b.id) ?? 0;
      if (balB !== balA) return balB - balA;
      return a.name.localeCompare(b.name);
    });
  }, [balanceMap, customers, search]);

  const selectedCustomer: Customer | null = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId],
  );

  // Compute running balance chronologically (oldest -> newest), then reverse to newest first
  const selectedEntriesWithRunning: EntryWithRunningBalance[] = useMemo(() => {
    if (!selectedCustomer) return [];
    const custEntries = khataEntries.filter(
      (e) => e.customer_id === selectedCustomer.id,
    );
    const chronological = [...custEntries].sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
    let running = 0;
    const withRunning = chronological.map((entry) => {
      running += entry.type === "udhar" ? entry.amount : -entry.amount;
      return {
        ...entry,
        runningBalance: Math.round(running * 100) / 100,
      };
    });
    return withRunning.reverse();
  }, [khataEntries, selectedCustomer]);

  const filteredQuickItems = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (item.quantity <= 0) return false;
      if (!q) return true;
      return (
        item.name_hi.toLowerCase().includes(q) ||
        item.name_en.toLowerCase().includes(q)
      );
    });
  }, [items, quickSearch]);

  const { quickTotal, quickCount } = useMemo(() => {
    let total = 0;
    let count = 0;
    for (const [itemId, qty] of Object.entries(quickCart)) {
      if (qty <= 0) continue;
      const item = items.find((i) => i.id === itemId);
      if (!item) continue;
      total += item.price * qty;
      count += 1;
    }
    return {
      quickTotal: Math.round(total * 100) / 100,
      quickCount: count,
    };
  }, [items, quickCart]);

  if (membership?.role !== "owner") {
    return (
      <div className="bg-white rounded-3xl border-2 border-amber-300 p-6 text-center space-y-3">
        <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-900 mx-auto flex items-center justify-center">
          <Lock className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold text-stone-900">
          {t("khata.ownerOnlyTitle")}
        </h2>
        <p className="text-base text-stone-600">{t("khata.ownerOnlyDesc")}</p>
      </div>
    );
  }

  function openAddCustomerModal() {
    setEditingCustomer(null);
    setCustName("");
    setCustPhone("");
    setCustError(null);
    setCustModalOpen(true);
  }

  function openEditCustomerModal(customer: Customer) {
    setEditingCustomer(customer);
    setCustName(customer.name);
    setCustPhone(customer.phone ?? "");
    setCustError(null);
    setCustModalOpen(true);
  }

  async function handleSaveCustomer(e: React.FormEvent) {
    e.preventDefault();
    setCustError(null);
    if (!custName.trim()) {
      setCustError(t("app.errorGeneric"));
      return;
    }
    setCustBusy(true);
    try {
      if (editingCustomer) {
        await updateCustomer(editingCustomer.id, custName, custPhone);
      } else {
        const created = await addCustomer(custName, custPhone);
        setSelectedCustomerId(created.id);
      }
      setCustModalOpen(false);
    } catch {
      setCustError(t("app.errorGeneric"));
    } finally {
      setCustBusy(false);
    }
  }

  function openNewEntrySheet(type: KhataEntryType) {
    setEditingEntry(null);
    setEntryType(type);
    setKeypadAmount("0");
    setEntryNote("");
    setEntryDate(toDateInputValue());
    setEntryError(null);
    setEntrySheetOpen(true);
  }

  function openEditEntrySheet(entry: KhataEntry) {
    setEditingEntry(entry);
    setEntryType(entry.type);
    setKeypadAmount(String(entry.amount));
    setEntryNote(entry.note ?? "");
    setEntryDate(toDateInputValue(entry.created_at));
    setEntryError(null);
    setEntrySheetOpen(true);
  }

  function handleKeypadPress(key: string) {
    setEntryError(null);
    setKeypadAmount((prev) => {
      if (key === "clear") return "0";
      if (key === "backspace") {
        const next = prev.slice(0, -1);
        return next.length === 0 ? "0" : next;
      }
      if (key === ".") {
        if (prev.includes(".")) return prev;
        return `${prev}.`;
      }
      if (prev === "0") return key;
      if (prev.length >= 9) return prev;
      return `${prev}${key}`;
    });
  }

  function handleQuickAmountChip(delta: number) {
    setEntryError(null);
    setKeypadAmount((prev) => {
      const current = Number(prev);
      const base = Number.isFinite(current) ? current : 0;
      return String(Math.round((base + delta) * 100) / 100);
    });
  }

  async function handleSaveEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCustomer) return;
    setEntryError(null);
    const amount = Number(keypadAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setEntryError(t("khata.invalidAmount"));
      return;
    }

    const isoDate = dateInputToIso(entryDate, editingEntry?.created_at);
    setEntryBusy(true);
    try {
      if (editingEntry) {
        await updateKhataEntry(
          editingEntry.id,
          entryType,
          amount,
          entryNote,
          isoDate,
        );
        showToast(t("khata.entryUpdated"));
      } else {
        await addKhataEntry(
          selectedCustomer.id,
          entryType,
          amount,
          entryNote,
          isoDate,
        );
        showToast(t("khata.entrySaved"));
      }
      setEntrySheetOpen(false);
    } catch {
      setEntryError(t("app.errorGeneric"));
    } finally {
      setEntryBusy(false);
    }
  }

  async function handleDeleteEntry(entryId: string) {
    if (!window.confirm(t("khata.confirmDeleteEntry"))) return;
    try {
      await deleteKhataEntry(entryId);
      showToast(t("khata.entryDeleted"));
    } catch {
      showToast(t("app.errorGeneric"));
    }
  }

  function handleWhatsAppReminder(customer: Customer, balance: number) {
    if (!customer.phone) return;
    const normalized = normalizeIndianPhoneForWhatsApp(customer.phone);
    if (!normalized) return;

    const amountText = `${t("app.rupee")}${formatINR(Math.max(0, balance))}`;
    const msg = t("khata.whatsappMessage", {
      name: customer.name,
      shop: shop?.name ?? t("app.name"),
      amount: amountText,
    });
    const url = `https://wa.me/${normalized}?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function buildStatementText(customer: Customer, balance: number): string {
    const lines: string[] = [
      t("khata.statementHeader", { shop: shop?.name ?? t("app.name") }),
      t("khata.statementCustomer", { name: customer.name }),
      ...(customer.phone
        ? [t("khata.statementPhone", { phone: customer.phone })]
        : []),
      t("khata.statementDate", {
        date: new Date().toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN"),
      }),
      t("khata.statementBalance", {
        amount: `${t("app.rupee")}${formatINR(Math.abs(balance))} (${
          balance > 0
            ? t("khata.balanceDue")
            : balance < 0
              ? t("khata.balanceAdvance")
              : t("khata.balanceSettled")
        })`,
      }),
      "--------------------------------",
    ];

    for (const entry of selectedEntriesWithRunning) {
      const dateLabel = new Date(entry.created_at).toLocaleDateString(
        lang === "hi" ? "hi-IN" : "en-IN",
        { day: "numeric", month: "short", year: "2-digit" },
      );
      const sign = entry.type === "udhar" ? "+" : "-";
      const notePart = entry.note ? ` (${entry.note})` : "";
      lines.push(
        `${dateLabel}: ${sign}${t("app.rupee")}${formatINR(entry.amount)}${notePart} | ${t("khata.runningBalance", { amount: `${t("app.rupee")}${formatINR(entry.runningBalance)}` })}`,
      );
    }

    return lines.join("\n");
  }

  async function handleShareStatement(customer: Customer, balance: number) {
    const text = buildStatementText(customer, balance);
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: t("khata.statementHeader", {
            shop: shop?.name ?? t("app.name"),
          }),
          text,
        });
        return;
      } catch {
        // Fallback to clipboard if user cancels or share unavailable
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast(t("khata.statementCopied"));
    } catch {
      // Ignore clipboard failures
    }
  }

  function handlePrintStatement() {
    window.print();
  }

  function adjustQuickCart(itemId: string, delta: number, maxStock: number) {
    setQuickError(null);
    setQuickCart((prev) => {
      const current = prev[itemId] ?? 0;
      const next = Math.round((current + delta) * 1000) / 1000;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      if (next > maxStock) return prev;
      return { ...prev, [itemId]: next };
    });
  }

  async function handleSubmitQuickSale(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCustomer) return;
    setQuickError(null);
    const lines = Object.entries(quickCart)
      .filter(([, qty]) => qty > 0)
      .map(([item_id, quantity]) => ({ item_id, quantity }));

    if (lines.length === 0) {
      setQuickError(t("khata.quickSaleEmpty"));
      return;
    }

    setQuickBusy(true);
    try {
      await quickSaleOnUdhar(selectedCustomer.id, lines, quickNote);
      setQuickSaleOpen(false);
      setQuickCart({});
      setQuickNote("");
      showToast(t("khata.quickSaleDone"));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("INSUFFICIENT_STOCK")) {
        setQuickError(t("items.adjustModal.insufficientStock"));
      } else {
        setQuickError(t("app.errorGeneric"));
      }
    } finally {
      setQuickBusy(false);
    }
  }

  // ==================== CUSTOMER DETAIL SCREEN ====================
  if (selectedCustomer) {
    const balance = balanceMap.get(selectedCustomer.id) ?? 0;
    const waReady = Boolean(
      selectedCustomer.phone &&
        normalizeIndianPhoneForWhatsApp(selectedCustomer.phone),
    );

    return (
      <div className="space-y-3.5">
        {toast && (
          <div className="no-print fixed top-16 left-3 right-3 z-50 max-w-lg mx-auto bg-stone-900 text-white px-4 py-3 rounded-2xl text-base font-bold shadow-lg text-center">
            {toast}
          </div>
        )}

        {/* Top Navigation Row */}
        <div className="no-print flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedCustomerId(null)}
            className="min-h-[48px] px-3.5 rounded-2xl border-2 border-stone-300 bg-white font-bold text-stone-900 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>{t("app.back")}</span>
          </button>

          <button
            type="button"
            onClick={() => openEditCustomerModal(selectedCustomer)}
            className="min-h-[48px] px-3.5 rounded-2xl border-2 border-amber-300 bg-amber-50 font-bold text-amber-950 flex items-center gap-1.5"
          >
            <Pencil className="w-4 h-4" />
            <span>{t("khata.editCustomer")}</span>
          </button>
        </div>

        {/* Balance Card (also prints cleanly for PDF statement) */}
        <div className="bg-white rounded-3xl border-2 border-amber-300 p-4 sm:p-5 space-y-3 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-2xl font-bold text-stone-900 break-words">
                {selectedCustomer.name}
              </h2>
              {selectedCustomer.phone && (
                <a
                  href={`tel:${selectedCustomer.phone}`}
                  className="inline-flex items-center gap-1.5 text-base font-semibold text-amber-800 mt-1"
                >
                  <Phone className="w-4 h-4" />
                  <span>{selectedCustomer.phone}</span>
                </a>
              )}
            </div>

            <div className="text-right shrink-0">
              <div className="text-xs sm:text-sm font-bold text-stone-600">
                {balance > 0
                  ? t("khata.balanceDue")
                  : balance < 0
                    ? t("khata.balanceAdvance")
                    : t("khata.balanceSettled")}
              </div>
              <div
                className={`text-2xl sm:text-3xl font-bold ${
                  balance > 0 ? "text-red-700" : "text-emerald-700"
                }`}
              >
                {t("app.rupee")}
                {formatINR(Math.abs(balance))}
              </div>
            </div>
          </div>

          {/* Primary Udhar / Jama Buttons */}
          <div className="no-print grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => openNewEntrySheet("udhar")}
              className="min-h-[56px] rounded-2xl bg-red-700 hover:bg-red-800 active:scale-[0.98] text-white font-bold text-base sm:text-lg flex items-center justify-center gap-1.5 shadow-sm transition-all"
            >
              <PlusCircle className="w-5 h-5 shrink-0" />
              <span>{t("khata.giveUdhar")}</span>
            </button>

            <button
              type="button"
              onClick={() => openNewEntrySheet("jama")}
              className="min-h-[56px] rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.98] text-white font-bold text-base sm:text-lg flex items-center justify-center gap-1.5 shadow-sm transition-all"
            >
              <MinusCircle className="w-5 h-5 shrink-0" />
              <span>{t("khata.takeJama")}</span>
            </button>
          </div>

          {/* Quick Sale on Udhar Shortcut */}
          <button
            type="button"
            onClick={() => {
              setQuickCart({});
              setQuickSearch("");
              setQuickNote("");
              setQuickError(null);
              setQuickSaleOpen(true);
            }}
            className="no-print w-full min-h-[50px] rounded-2xl border-2 border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-950 font-bold text-base flex items-center justify-center gap-2"
          >
            <ShoppingBag className="w-5 h-5" />
            <span>{t("khata.quickSaleButton")}</span>
          </button>

          {/* WhatsApp Reminder + Share Statement + PDF/Print */}
          <div className="no-print flex flex-wrap gap-2">
            {waReady && (
              <button
                type="button"
                onClick={() => handleWhatsAppReminder(selectedCustomer, balance)}
                className="flex-1 min-w-[140px] min-h-[48px] px-3 rounded-2xl bg-[#25D366] hover:bg-[#1EBE5D] text-stone-950 font-bold text-sm sm:text-base flex items-center justify-center gap-1.5 shadow-sm"
              >
                <MessageCircle className="w-5 h-5 shrink-0" />
                <span>{t("khata.whatsappReminder")}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                void handleShareStatement(selectedCustomer, balance)
              }
              className="flex-1 min-w-[130px] min-h-[48px] px-3 rounded-2xl border-2 border-stone-300 bg-stone-50 text-stone-900 font-bold text-sm sm:text-base flex items-center justify-center gap-1.5"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>{t("khata.shareStatement")}</span>
            </button>

            <button
              type="button"
              onClick={handlePrintStatement}
              className="min-h-[48px] px-3 rounded-2xl border-2 border-stone-300 bg-stone-50 text-stone-900 font-bold text-sm sm:text-base flex items-center justify-center gap-1.5"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>{t("khata.printStatement")}</span>
            </button>
          </div>
        </div>

        <h3 className="text-lg font-bold text-stone-900 px-1">
          {t("khata.entriesTitle")} ({selectedEntriesWithRunning.length})
        </h3>

        {selectedEntriesWithRunning.length === 0 ? (
          <div className="bg-white rounded-3xl border-2 border-stone-200 p-6 text-center text-stone-600 text-lg">
            {t("khata.noEntries")}
          </div>
        ) : (
          <div className="space-y-2.5">
            {selectedEntriesWithRunning.map((entry) => {
              const isUdhar = entry.type === "udhar";
              return (
                <div
                  key={entry.id}
                  className="bg-white rounded-2xl border-2 border-stone-200 p-3.5 sm:p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div
                        className={`font-bold text-base ${
                          isUdhar ? "text-red-800" : "text-emerald-800"
                        }`}
                      >
                        {isUdhar ? t("khata.udharLabel") : t("khata.jamaLabel")}
                      </div>
                      {entry.note && (
                        <div className="text-base text-stone-800 mt-0.5 break-words">
                          {entry.note}
                        </div>
                      )}
                      <div className="text-xs sm:text-sm text-stone-500 mt-0.5">
                        {new Date(entry.created_at).toLocaleString(
                          lang === "hi" ? "hi-IN" : "en-IN",
                          {
                            day: "numeric",
                            month: "short",
                            year: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                          },
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`text-xl font-bold ${
                          isUdhar ? "text-red-700" : "text-emerald-700"
                        }`}
                      >
                        {isUdhar ? "+" : "-"}
                        {t("app.rupee")}
                        {formatINR(entry.amount)}
                      </div>
                      <div
                        className={`text-xs sm:text-sm font-bold ${
                          entry.runningBalance > 0
                            ? "text-red-700"
                            : "text-emerald-700"
                        }`}
                      >
                        {t("khata.runningBalance", {
                          amount: `${t("app.rupee")}${formatINR(
                            Math.abs(entry.runningBalance),
                          )}`,
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Audit-safe Edit & Delete */}
                  <div className="no-print flex justify-end gap-2 pt-1 border-t border-stone-100">
                    <button
                      type="button"
                      onClick={() => openEditEntrySheet(entry)}
                      className="min-h-[40px] px-3 rounded-xl border border-stone-300 bg-stone-50 text-stone-800 text-sm font-bold flex items-center gap-1"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{t("app.edit")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteEntry(entry.id)}
                      className="min-h-[40px] px-3 rounded-xl border border-red-200 bg-red-50 text-red-800 text-sm font-bold flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t("app.delete")}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Udhar / Jama Entry Bottom Sheet with Keypad & Date */}
        {entrySheetOpen && (
          <div className="no-print fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 space-y-3.5 max-h-[92vh] overflow-y-auto pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-stone-900">
                  {editingEntry
                    ? t("khata.editEntry")
                    : entryType === "udhar"
                      ? t("khata.giveUdhar")
                      : t("khata.takeJama")}
                </h3>
                <button
                  type="button"
                  onClick={() => setEntrySheetOpen(false)}
                  className="min-h-[48px] min-w-[48px] rounded-2xl bg-stone-100 flex items-center justify-center"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <form onSubmit={handleSaveEntry} className="space-y-3">
                {/* Type toggle when editing */}
                {editingEntry && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEntryType("udhar")}
                      className={`min-h-[48px] rounded-2xl border-2 font-bold ${
                        entryType === "udhar"
                          ? "bg-red-700 text-white border-red-800"
                          : "bg-white text-stone-800 border-stone-300"
                      }`}
                    >
                      {t("khata.giveUdhar")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEntryType("jama")}
                      className={`min-h-[48px] rounded-2xl border-2 font-bold ${
                        entryType === "jama"
                          ? "bg-emerald-700 text-white border-emerald-800"
                          : "bg-white text-stone-800 border-stone-300"
                      }`}
                    >
                      {t("khata.takeJama")}
                    </button>
                  </div>
                )}

                {/* Amount Display */}
                <div className="flex items-center justify-between">
                  <span className="text-base font-bold text-stone-800">
                    {t("khata.amountLabel")}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleKeypadPress("clear")}
                    className="min-h-[40px] px-3 rounded-xl bg-stone-100 text-stone-700 font-bold text-sm"
                  >
                    {t("items.adjustModal.clearKey")}
                  </button>
                </div>

                <div
                  className={`w-full min-h-[58px] px-4 rounded-2xl border-2 flex items-center justify-between ${
                    entryType === "udhar"
                      ? "border-red-400 bg-red-50/50"
                      : "border-emerald-400 bg-emerald-50/50"
                  }`}
                >
                  <span className="text-3xl font-bold text-stone-900">
                    {t("app.rupee")}
                    {keypadAmount}
                  </span>
                </div>

                {/* Quick Amount Chips */}
                <div className="grid grid-cols-4 gap-1.5">
                  {[50, 100, 500, 1000].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => handleQuickAmountChip(chip)}
                      className="min-h-[46px] rounded-xl border border-amber-300 bg-amber-50 font-bold text-sm sm:text-base text-amber-950"
                    >
                      +{t("app.rupee")}
                      {chip}
                    </button>
                  ))}
                </div>

                {/* Numeric Keypad */}
                <div className="grid grid-cols-3 gap-1.5">
                  {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleKeypadPress(d)}
                      className="min-h-[48px] rounded-2xl border border-stone-300 bg-stone-50 active:bg-stone-200 font-bold text-xl text-stone-900"
                    >
                      {d}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => handleKeypadPress(".")}
                    className="min-h-[48px] rounded-2xl border border-stone-300 bg-stone-50 active:bg-stone-200 font-bold text-2xl text-stone-900"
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
                    className="min-h-[48px] rounded-2xl border border-stone-300 bg-stone-100 active:bg-stone-200 flex items-center justify-center text-stone-800"
                  >
                    <Delete className="w-6 h-6" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-sm font-bold text-stone-800 mb-1">
                      {t("khata.dateLabel")}
                    </label>
                    <input
                      type="date"
                      value={entryDate}
                      onChange={(e) => setEntryDate(e.target.value)}
                      className="w-full min-h-[48px] px-3 rounded-2xl border-2 border-stone-300 bg-stone-50 text-base"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-stone-800 mb-1">
                      {t("khata.noteLabel")}
                    </label>
                    <input
                      type="text"
                      value={entryNote}
                      onChange={(e) => setEntryNote(e.target.value)}
                      placeholder={t("khata.notePlaceholder")}
                      className="w-full min-h-[48px] px-3 rounded-2xl border-2 border-stone-300 bg-stone-50 text-base"
                    />
                  </div>
                </div>

                {entryError && (
                  <div className="p-3 rounded-2xl bg-red-50 border-2 border-red-300 text-red-900 font-semibold">
                    {entryError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={entryBusy}
                  className={`w-full min-h-[56px] rounded-2xl text-white font-bold text-lg shadow-sm disabled:opacity-60 ${
                    entryType === "udhar" ? "bg-red-700" : "bg-emerald-700"
                  }`}
                >
                  {entryBusy ? t("app.saving") : t("khata.saveEntry")}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Quick Sale on Udhar Modal */}
        {quickSaleOpen && (
          <div className="no-print fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 space-y-3.5 max-h-[92vh] flex flex-col">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-bold text-stone-900">
                    {t("khata.quickSaleTitle")}
                  </h3>
                  <p className="text-sm text-stone-600">
                    {selectedCustomer.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setQuickSaleOpen(false)}
                  className="min-h-[48px] min-w-[48px] rounded-2xl bg-stone-100 flex items-center justify-center"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="relative">
                <Search className="w-5 h-5 text-stone-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder={t("khata.quickSaleSearch")}
                  className="w-full min-h-[48px] pl-11 pr-4 rounded-2xl border-2 border-amber-300 bg-stone-50 text-base"
                />
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 min-h-[180px] pr-1">
                {filteredQuickItems.map((item) => {
                  const qty = quickCart[item.id] ?? 0;
                  const step =
                    item.unit === "kg" || item.unit === "litre" ? 0.5 : 1;
                  return (
                    <div
                      key={item.id}
                      className={`p-3 rounded-2xl border-2 flex items-center justify-between gap-2 ${
                        qty > 0
                          ? "border-amber-500 bg-amber-50/60"
                          : "border-stone-200 bg-white"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-base text-stone-900 truncate">
                          {lang === "hi" ? item.name_hi : item.name_en}
                        </div>
                        <div className="text-sm text-stone-600">
                          {t("app.rupee")}
                          {item.price} / {t(`items.units.${item.unit}`)} •{" "}
                          {item.quantity}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={qty <= 0}
                          onClick={() =>
                            adjustQuickCart(item.id, -step, item.quantity)
                          }
                          className="min-h-[44px] min-w-[44px] rounded-xl border border-stone-300 bg-white flex items-center justify-center disabled:opacity-35"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="min-w-[36px] text-center font-bold text-base">
                          {qty}
                        </span>
                        <button
                          type="button"
                          disabled={qty + step > item.quantity}
                          onClick={() =>
                            adjustQuickCart(item.id, step, item.quantity)
                          }
                          className="min-h-[44px] min-w-[44px] rounded-xl border border-amber-500 bg-amber-100 flex items-center justify-center disabled:opacity-35"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleSubmitQuickSale} className="space-y-2.5 pt-1 border-t border-stone-200">
                <input
                  type="text"
                  value={quickNote}
                  onChange={(e) => setQuickNote(e.target.value)}
                  placeholder={t("khata.notePlaceholder")}
                  className="w-full min-h-[48px] px-3.5 rounded-2xl border-2 border-stone-300 bg-stone-50 text-base"
                />

                <div className="flex items-center justify-between bg-red-50 border border-red-200 rounded-2xl px-4 py-2.5">
                  <div>
                    <div className="text-sm font-bold text-red-900">
                      {t("khata.quickSaleTotal")}
                    </div>
                    <div className="text-xs text-red-800">
                      {t("khata.quickSaleSelectedCount", { count: quickCount })}
                    </div>
                  </div>
                  <div className="text-2xl font-bold text-red-800">
                    {t("app.rupee")}
                    {formatINR(quickTotal)}
                  </div>
                </div>

                {quickError && (
                  <div className="p-2.5 rounded-2xl bg-red-50 border border-red-300 text-red-900 font-bold text-sm">
                    {quickError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={quickBusy || quickTotal <= 0}
                  className="w-full min-h-[54px] rounded-2xl bg-red-700 text-white font-bold text-lg disabled:opacity-50"
                >
                  {quickBusy ? t("app.saving") : t("khata.quickSaleSubmit")}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Shared Add/Edit Customer Modal */}
        {custModalOpen && (
          <CustomerModal
            title={
              editingCustomer
                ? t("khata.editCustomer")
                : t("khata.addCustomer")
            }
            custName={custName}
            setCustName={setCustName}
            custPhone={custPhone}
            setCustPhone={setCustPhone}
            custError={custError}
            custBusy={custBusy}
            onClose={() => setCustModalOpen(false)}
            onSubmit={handleSaveCustomer}
            t={t}
          />
        )}
      </div>
    );
  }

  // ==================== CUSTOMER LIST VIEW ====================
  return (
    <div className="space-y-3.5">
      {toast && (
        <div className="fixed top-16 left-3 right-3 z-50 max-w-lg mx-auto bg-stone-900 text-white px-4 py-3 rounded-2xl text-base font-bold shadow-lg text-center">
          {toast}
        </div>
      )}

      {/* Top Summary Card */}
      <div className="bg-red-50 border-2 border-red-300 rounded-3xl p-4 sm:p-5 space-y-2 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-sm font-bold text-red-900">
              {t("khata.totalToCollect")}
            </div>
            <div className="text-3xl font-bold text-red-800 mt-0.5">
              {t("app.rupee")}
              {formatINR(totalDue)}
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-white border border-red-300 text-red-900 font-bold text-sm">
            {t("khata.customersOwingCount", { count: owingCount })}
          </span>
        </div>

        {totalAdvance > 0 && (
          <div className="text-sm font-bold text-emerald-800 pt-1 border-t border-red-200">
            {t("khata.totalAdvance")}: {t("app.rupee")}
            {formatINR(totalAdvance)}
          </div>
        )}
      </div>

      {/* Search + Add Customer */}
      <div className="relative">
        <Search className="w-5 h-5 text-stone-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("khata.searchCustomerPlaceholder")}
          className="w-full min-h-[52px] pl-11 pr-12 rounded-2xl border-2 border-amber-300 bg-white text-stone-900 text-lg focus:outline-none focus:border-amber-700"
        />
        {search.length > 0 && (
          <button
            type="button"
            onClick={() => setSearch("")}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] rounded-xl text-stone-600 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={openAddCustomerModal}
        className="w-full min-h-[54px] rounded-2xl bg-amber-700 hover:bg-amber-800 text-white font-bold text-lg flex items-center justify-center gap-2 shadow-sm"
      >
        <UserPlus className="w-6 h-6" />
        <span>{t("khata.addCustomer")}</span>
      </button>

      {customers.length === 0 ? (
        <div className="bg-white rounded-3xl border-2 border-stone-200 p-6 text-center text-lg text-stone-600">
          {t("khata.noCustomers")}
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="bg-white rounded-3xl border-2 border-stone-200 p-6 text-center text-lg text-stone-600">
          {t("khata.noCustomersFiltered")}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredCustomers.map((customer) => {
            const bal = balanceMap.get(customer.id) ?? 0;
            return (
              <button
                key={customer.id}
                type="button"
                onClick={() => setSelectedCustomerId(customer.id)}
                className="w-full text-left bg-white rounded-3xl border-2 border-stone-200 hover:border-amber-400 p-4 flex items-center justify-between gap-3 active:scale-[0.99] transition-transform shadow-sm"
              >
                <div className="min-w-0">
                  <div className="text-xl font-bold text-stone-900 truncate">
                    {customer.name}
                  </div>
                  {customer.phone && (
                    <div className="text-base text-stone-600">
                      {customer.phone}
                    </div>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <div
                    className={`text-xl font-bold ${
                      bal > 0 ? "text-red-700" : "text-emerald-700"
                    }`}
                  >
                    {t("app.rupee")}
                    {formatINR(Math.abs(bal))}
                  </div>
                  <div className="text-sm font-semibold text-stone-600">
                    {bal > 0
                      ? t("khata.balanceDue")
                      : bal < 0
                        ? t("khata.balanceAdvance")
                        : t("khata.balanceSettled")}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {custModalOpen && (
        <CustomerModal
          title={
            editingCustomer ? t("khata.editCustomer") : t("khata.addCustomer")
          }
          custName={custName}
          setCustName={setCustName}
          custPhone={custPhone}
          setCustPhone={setCustPhone}
          custError={custError}
          custBusy={custBusy}
          onClose={() => setCustModalOpen(false)}
          onSubmit={handleSaveCustomer}
          t={t}
        />
      )}
    </div>
  );
}

interface CustomerModalProps {
  title: string;
  custName: string;
  setCustName: (v: string) => void;
  custPhone: string;
  setCustPhone: (v: string) => void;
  custError: string | null;
  custBusy: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  t: (key: string) => string;
}

function CustomerModal({
  title,
  custName,
  setCustName,
  custPhone,
  setCustPhone,
  custError,
  custBusy,
  onClose,
  onSubmit,
  t,
}: CustomerModalProps) {
  return (
    <div className="no-print fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold text-stone-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] min-w-[48px] rounded-2xl bg-stone-100 flex items-center justify-center"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="block text-base font-bold text-stone-800 mb-1.5">
              {t("khata.customerName")}
            </label>
            <input
              type="text"
              required
              value={custName}
              onChange={(e) => setCustName(e.target.value)}
              placeholder={t("khata.customerNamePlaceholder")}
              className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-stone-300 bg-stone-50 text-lg text-stone-900 focus:outline-none focus:border-amber-700"
            />
          </div>

          <div>
            <label className="block text-base font-bold text-stone-800 mb-1.5">
              {t("khata.customerPhone")}
            </label>
            <input
              type="tel"
              inputMode="tel"
              value={custPhone}
              onChange={(e) => setCustPhone(e.target.value)}
              placeholder={t("khata.customerPhonePlaceholder")}
              className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-stone-300 bg-stone-50 text-lg text-stone-900 focus:outline-none focus:border-amber-700"
            />
          </div>

          {custError && (
            <div className="p-3 rounded-2xl bg-red-50 border-2 border-red-300 text-red-900 font-semibold">
              {custError}
            </div>
          )}

          <button
            type="submit"
            disabled={custBusy}
            className="w-full min-h-[56px] rounded-2xl bg-amber-700 text-white font-bold text-lg shadow-sm disabled:opacity-60"
          >
            {custBusy ? t("app.saving") : t("khata.saveCustomer")}
          </button>
        </form>
      </div>
    </div>
  );
}
