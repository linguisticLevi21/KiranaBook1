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
} from "lucide-react";
import { useTranslation } from "@/i18n/LanguageProvider";
import { useShop } from "@/context/ShopContext";
import type { Customer, KhataEntryType } from "@/types/database";

/**
 * Owner-only Customer Khata (credit/udhar & payment/jama ledger).
 */
export function KhataTab() {
  const { t, lang } = useTranslation();
  const {
    membership,
    customers,
    khataEntries,
    addCustomer,
    addKhataEntry,
  } = useShop();

  const [search, setSearch] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    null,
  );

  // Add customer modal
  const [addCustOpen, setAddCustOpen] = useState(false);
  const [custName, setCustName] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [custBusy, setCustBusy] = useState(false);
  const [custError, setCustError] = useState<string | null>(null);

  // Add khata entry modal
  const [entryModalType, setEntryModalType] = useState<KhataEntryType | null>(
    null,
  );
  const [entryAmount, setEntryAmount] = useState("");
  const [entryNote, setEntryNote] = useState("");
  const [entryBusy, setEntryBusy] = useState(false);
  const [entryError, setEntryError] = useState<string | null>(null);

  // Compute net balance per customer (udhar = +owed, jama = -paid)
  const balanceByCustomer = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of khataEntries) {
      const prev = map.get(entry.customer_id) ?? 0;
      const delta = entry.type === "udhar" ? entry.amount : -entry.amount;
      map.set(entry.customer_id, prev + delta);
    }
    return map;
  }, [khataEntries]);

  const { totalDue, totalAdvance } = useMemo(() => {
    let due = 0;
    let adv = 0;
    for (const bal of balanceByCustomer.values()) {
      if (bal > 0) due += bal;
      else if (bal < 0) adv += Math.abs(bal);
    }
    return { totalDue: due, totalAdvance: adv };
  }, [balanceByCustomer]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone ?? "").toLowerCase().includes(q),
    );
  }, [customers, search]);

  const selectedCustomer: Customer | null = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId],
  );

  const selectedEntries = useMemo(() => {
    if (!selectedCustomer) return [];
    return khataEntries.filter((e) => e.customer_id === selectedCustomer.id);
  }, [khataEntries, selectedCustomer]);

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

  async function handleCreateCustomer(e: React.FormEvent) {
    e.preventDefault();
    setCustError(null);
    if (!custName.trim()) {
      setCustError(t("app.errorGeneric"));
      return;
    }
    setCustBusy(true);
    try {
      const created = await addCustomer(custName, custPhone);
      setCustName("");
      setCustPhone("");
      setAddCustOpen(false);
      setSelectedCustomerId(created.id);
    } catch {
      setCustError(t("app.errorGeneric"));
    } finally {
      setCustBusy(false);
    }
  }

  async function handleCreateEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCustomer || !entryModalType) return;
    setEntryError(null);
    const amount = Number(entryAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setEntryError(t("khata.invalidAmount"));
      return;
    }
    setEntryBusy(true);
    try {
      await addKhataEntry(selectedCustomer.id, entryModalType, amount, entryNote);
      setEntryModalType(null);
      setEntryAmount("");
      setEntryNote("");
    } catch {
      setEntryError(t("app.errorGeneric"));
    } finally {
      setEntryBusy(false);
    }
  }

  // Customer Ledger Detail View
  if (selectedCustomer) {
    const balance = balanceByCustomer.get(selectedCustomer.id) ?? 0;

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedCustomerId(null)}
          className="min-h-[48px] px-4 rounded-2xl border-2 border-stone-300 bg-white font-bold text-stone-900 flex items-center gap-2"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>{t("app.back")}</span>
        </button>

        <div className="bg-white rounded-3xl border-2 border-amber-300 p-5 space-y-3 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-stone-900">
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

            <div className="text-right">
              <div className="text-sm font-bold text-stone-600">
                {balance > 0
                  ? t("khata.balanceDue")
                  : balance < 0
                    ? t("khata.balanceAdvance")
                    : t("khata.balanceSettled")}
              </div>
              <div
                className={`text-2xl font-bold ${
                  balance > 0
                    ? "text-red-700"
                    : balance < 0
                      ? "text-emerald-700"
                      : "text-stone-800"
                }`}
              >
                {t("app.rupee")}
                {Math.abs(balance).toFixed(0)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setEntryModalType("udhar");
                setEntryAmount("");
                setEntryNote("");
                setEntryError(null);
              }}
              className="min-h-[56px] rounded-2xl bg-red-700 hover:bg-red-800 text-white font-bold text-base flex items-center justify-center gap-2 shadow-sm"
            >
              <PlusCircle className="w-5 h-5 shrink-0" />
              <span>{t("khata.giveUdhar")}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEntryModalType("jama");
                setEntryAmount("");
                setEntryNote("");
                setEntryError(null);
              }}
              className="min-h-[56px] rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-base flex items-center justify-center gap-2 shadow-sm"
            >
              <MinusCircle className="w-5 h-5 shrink-0" />
              <span>{t("khata.takeJama")}</span>
            </button>
          </div>
        </div>

        <h3 className="text-lg font-bold text-stone-900 px-1">
          {t("khata.entriesTitle")}
        </h3>

        {selectedEntries.length === 0 ? (
          <div className="bg-white rounded-3xl border-2 border-stone-200 p-6 text-center text-stone-600 text-lg">
            {t("khata.noEntries")}
          </div>
        ) : (
          <div className="space-y-2.5">
            {selectedEntries.map((entry) => {
              const isUdhar = entry.type === "udhar";
              return (
                <div
                  key={entry.id}
                  className="bg-white rounded-2xl border-2 border-stone-200 p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <div
                      className={`font-bold text-base ${
                        isUdhar ? "text-red-800" : "text-emerald-800"
                      }`}
                    >
                      {isUdhar ? t("khata.udharLabel") : t("khata.jamaLabel")}
                    </div>
                    {entry.note && (
                      <div className="text-base text-stone-700 mt-0.5">
                        {entry.note}
                      </div>
                    )}
                    <div className="text-sm text-stone-500 mt-0.5">
                      {new Date(entry.created_at).toLocaleString(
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
                    className={`text-2xl font-bold shrink-0 ${
                      isUdhar ? "text-red-700" : "text-emerald-700"
                    }`}
                  >
                    {isUdhar ? "+" : "-"}
                    {t("app.rupee")}
                    {entry.amount}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Udhar / Jama Entry Modal */}
        {entryModalType && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-stone-900">
                  {entryModalType === "udhar"
                    ? t("khata.giveUdhar")
                    : t("khata.takeJama")}
                </h3>
                <button
                  type="button"
                  onClick={() => setEntryModalType(null)}
                  className="min-h-[48px] min-w-[48px] rounded-2xl bg-stone-100 flex items-center justify-center"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <form onSubmit={handleCreateEntry} className="space-y-4">
                <div>
                  <label className="block text-base font-bold text-stone-800 mb-1.5">
                    {t("khata.amountLabel")}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    inputMode="decimal"
                    autoFocus
                    value={entryAmount}
                    onChange={(e) => setEntryAmount(e.target.value)}
                    className="w-full min-h-[60px] px-4 rounded-2xl border-2 border-stone-300 bg-stone-50 text-2xl font-bold text-stone-900 focus:outline-none focus:border-amber-700"
                  />
                </div>

                <div>
                  <label className="block text-base font-bold text-stone-800 mb-1.5">
                    {t("khata.noteLabel")}
                  </label>
                  <input
                    type="text"
                    value={entryNote}
                    onChange={(e) => setEntryNote(e.target.value)}
                    placeholder={t("khata.notePlaceholder")}
                    className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-stone-300 bg-stone-50 text-lg text-stone-900 focus:outline-none focus:border-amber-700"
                  />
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
                    entryModalType === "udhar"
                      ? "bg-red-700"
                      : "bg-emerald-700"
                  }`}
                >
                  {entryBusy ? t("app.saving") : t("khata.saveEntry")}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Customer List View
  return (
    <div className="space-y-4">
      {/* Totals Summary */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-red-50 border-2 border-red-300 rounded-3xl p-4">
          <div className="text-sm font-bold text-red-900">
            {t("khata.totalToCollect")}
          </div>
          <div className="text-2xl font-bold text-red-800 mt-1">
            {t("app.rupee")}
            {totalDue.toFixed(0)}
          </div>
        </div>
        <div className="bg-emerald-50 border-2 border-emerald-300 rounded-3xl p-4">
          <div className="text-sm font-bold text-emerald-900">
            {t("khata.totalAdvance")}
          </div>
          <div className="text-2xl font-bold text-emerald-800 mt-1">
            {t("app.rupee")}
            {totalAdvance.toFixed(0)}
          </div>
        </div>
      </div>

      {/* Search + Add Customer */}
      <div className="relative">
        <Search className="w-5 h-5 text-stone-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("khata.searchCustomerPlaceholder")}
          className="w-full min-h-[52px] pl-12 pr-4 rounded-2xl border-2 border-amber-300 bg-white text-stone-900 text-lg focus:outline-none focus:border-amber-700"
        />
      </div>

      <button
        type="button"
        onClick={() => {
          setAddCustOpen(true);
          setCustError(null);
        }}
        className="w-full min-h-[54px] rounded-2xl bg-amber-700 hover:bg-amber-800 text-white font-bold text-lg flex items-center justify-center gap-2 shadow-sm"
      >
        <UserPlus className="w-6 h-6" />
        <span>{t("khata.addCustomer")}</span>
      </button>

      {filteredCustomers.length === 0 ? (
        <div className="bg-white rounded-3xl border-2 border-stone-200 p-6 text-center text-lg text-stone-600">
          {t("khata.noCustomers")}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredCustomers.map((customer) => {
            const bal = balanceByCustomer.get(customer.id) ?? 0;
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
                      bal > 0
                        ? "text-red-700"
                        : bal < 0
                          ? "text-emerald-700"
                          : "text-stone-600"
                    }`}
                  >
                    {t("app.rupee")}
                    {Math.abs(bal).toFixed(0)}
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

      {/* Add Customer Modal */}
      {addCustOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-stone-900">
                {t("khata.addCustomer")}
              </h3>
              <button
                type="button"
                onClick={() => setAddCustOpen(false)}
                className="min-h-[48px] min-w-[48px] rounded-2xl bg-stone-100 flex items-center justify-center"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomer} className="space-y-4">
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
      )}
    </div>
  );
}
