"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { SEED_CATEGORIES, SEED_ITEMS } from "@/lib/seedData";
import {
  clearShopCache,
  enqueueOfflineMutation,
  generateIdempotencyKey,
  getOfflineQueue,
  readShopCache,
  removeOfflineMutation,
  saveShopCache,
} from "@/lib/offlineDb";
import { logAppError } from "@/lib/errorLogger";
import type { ImportedItemRow } from "@/lib/backupExportImport";
import type {
  Category,
  Customer,
  CustomerBalance,
  Item,
  ItemUnit,
  KhataEntry,
  KhataEntryType,
  Shop,
  ShopMember,
  StockLog,
  StockReason,
} from "@/types/database";

export interface QuickSaleLine {
  item_id: string;
  quantity: number;
}

export interface ItemFormInput {
  name_hi: string;
  name_en: string;
  category_id: string | null;
  unit: ItemUnit;
  price: number;
  quantity: number;
  low_stock_threshold: number;
  photo_url?: string | null;
  made_on?: string | null;
  sell_by_date?: string | null;
}

export interface ShopContextValue {
  user: User | null;
  authLoading: boolean;
  dataLoading: boolean;
  dataError: string | null;
  isOnline: boolean;
  pendingSyncCount: number;
  syncStatus: "idle" | "syncing" | "error";
  shop: Shop | null;
  membership: ShopMember | null;
  deactivated: boolean;
  needsOnboarding: boolean;
  categories: Category[];
  items: Item[];
  stockLogs: StockLog[];
  members: ShopMember[];
  memberNames: Record<string, string>;
  customers: Customer[];
  customerBalances: CustomerBalance[];
  khataEntries: KhataEntry[];
  refreshShopData: () => Promise<void>;
  flushOfflineQueue: () => Promise<void>;
  adjustStock: (
    itemId: string,
    change: number,
    reason: StockReason,
    note?: string,
  ) => Promise<void>;
  saveItem: (input: ItemFormInput, itemId?: string) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
  loadStarterItems: () => Promise<number>;
  importItemsBatch: (rows: ImportedItemRow[]) => Promise<number>;
  addCustomer: (name: string, phone?: string) => Promise<Customer>;
  updateCustomer: (
    customerId: string,
    name: string,
    phone?: string,
  ) => Promise<void>;
  addKhataEntry: (
    customerId: string,
    type: KhataEntryType,
    amount: number,
    note?: string,
    entryDateIso?: string,
  ) => Promise<void>;
  updateKhataEntry: (
    entryId: string,
    type: KhataEntryType,
    amount: number,
    note?: string,
    entryDateIso?: string,
  ) => Promise<void>;
  deleteKhataEntry: (entryId: string) => Promise<void>;
  quickSaleOnUdhar: (
    customerId: string,
    lines: QuickSaleLine[],
    note?: string,
    entryDateIso?: string,
  ) => Promise<void>;
  toggleMemberActive: (memberId: string, nextActive: boolean) => Promise<void>;
  regenerateJoinCode: () => Promise<string>;
  signOut: () => Promise<void>;
}

const ShopContext = createContext<ShopContextValue | null>(null);

function normalizeItem(raw: Item): Item {
  return {
    ...raw,
    price: Number(raw.price),
    quantity: Number(raw.quantity),
    low_stock_threshold: Number(raw.low_stock_threshold),
  };
}

function normalizeKhata(raw: KhataEntry): KhataEntry {
  return {
    ...raw,
    amount: Number(raw.amount),
  };
}

function normalizeLog(raw: StockLog): StockLog {
  return {
    ...raw,
    change: Number(raw.change),
  };
}

function normalizeBalance(raw: CustomerBalance): CustomerBalance {
  return {
    ...raw,
    total_udhar: Number(raw.total_udhar),
    total_jama: Number(raw.total_jama),
    balance: Number(raw.balance),
  };
}

function isNetworkError(err: unknown): boolean {
  if (typeof window !== "undefined" && !window.navigator.onLine) return true;
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("load failed") ||
    msg.includes("fetch") ||
    msg.includes("timeout") ||
    msg.includes("network")
  );
}

/**
 * Manages Supabase auth session, active shop membership, IndexedDB offline cache/queue, and Realtime sync.
 */
export function ShopProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "error">(
    "idle",
  );
  const flushingRef = useRef(false);

  const isOnline = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("online", onStoreChange);
      window.addEventListener("offline", onStoreChange);
      return () => {
        window.removeEventListener("online", onStoreChange);
        window.removeEventListener("offline", onStoreChange);
      };
    },
    () => window.navigator.onLine,
    () => true,
  );

  const [shop, setShop] = useState<Shop | null>(null);
  const [membership, setMembership] = useState<ShopMember | null>(null);
  const [deactivated, setDeactivated] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [stockLogs, setStockLogs] = useState<StockLog[]>([]);
  const [members, setMembers] = useState<ShopMember[]>([]);
  const [memberNames, setMemberNames] = useState<Record<string, string>>({});
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerBalances, setCustomerBalances] = useState<CustomerBalance[]>(
    [],
  );
  const [khataEntries, setKhataEntries] = useState<KhataEntry[]>([]);

  const clearShopState = useCallback(() => {
    setShop(null);
    setMembership(null);
    setDeactivated(false);
    setDataError(null);
    setCategories([]);
    setItems([]);
    setStockLogs([]);
    setMembers([]);
    setMemberNames({});
    setCustomers([]);
    setCustomerBalances([]);
    setKhataEntries([]);
  }, []);

  const refreshCustomerBalances = useCallback(
    async (shopId: string) => {
      const { data, error } = await supabase
        .from("customer_balances")
        .select("*")
        .eq("shop_id", shopId);
      if (!error && data) {
        setCustomerBalances((data as CustomerBalance[]).map(normalizeBalance));
      }
    },
    [supabase],
  );

  const loadShopData = useCallback(
    async (activeUser: User | null) => {
      if (!activeUser) {
        clearShopState();
        setDataLoading(false);
        return;
      }

      setDataLoading(true);
      setDataError(null);

      // 1. Hydrate immediately from IndexedDB cache for instant offline/3G startup
      let hydratedFromCache = false;
      const cached = await readShopCache();
      if (cached && cached.userId === activeUser.id) {
        hydratedFromCache = true;
        setShop(cached.shop);
        setMembership(cached.membership);
        setDeactivated(!cached.membership.is_active);
        setCategories(cached.categories);
        setItems(cached.items);
        setStockLogs(cached.stockLogs);
        setMemberNames(cached.memberNames);
        setMembers(cached.members);
        setCustomers(cached.customers);
        setCustomerBalances(cached.customerBalances);
        setKhataEntries(cached.khataEntries);

        const q = await getOfflineQueue(cached.shop.id);
        setPendingSyncCount(q.length);

        if (typeof window !== "undefined" && !window.navigator.onLine) {
          setDataLoading(false);
          return;
        }
      }

      try {
        const { data: memberRows, error: memberErr } = await supabase
          .from("shop_members")
          .select("*")
          .eq("user_id", activeUser.id)
          .order("created_at", { ascending: false })
          .limit(1);

        if (memberErr) throw memberErr;

        const member = (memberRows?.[0] as ShopMember | undefined) ?? null;
        if (!member) {
          clearShopState();
          return;
        }

        setMembership(member);
        if (!member.is_active) {
          setDeactivated(true);
          setShop(null);
          return;
        }
        setDeactivated(false);

        const [shopRes, catRes, itemRes, logRes, namesRes] = await Promise.all([
          supabase
            .from("shops")
            .select("*")
            .eq("id", member.shop_id)
            .single(),
          supabase
            .from("categories")
            .select("*")
            .eq("shop_id", member.shop_id)
            .order("sort_order", { ascending: true }),
          supabase
            .from("items")
            .select("*")
            .eq("shop_id", member.shop_id)
            .eq("is_active", true)
            .order("name_hi", { ascending: true }),
          supabase
            .from("stock_logs")
            .select("*")
            .eq("shop_id", member.shop_id)
            .order("created_at", { ascending: false })
            .limit(200),
          supabase.rpc("get_shop_member_names", {
            p_shop_id: member.shop_id,
          }),
        ]);

        if (shopRes.error) throw shopRes.error;
        if (catRes.error) throw catRes.error;
        if (itemRes.error) throw itemRes.error;
        if (logRes.error) throw logRes.error;

        const loadedShop = shopRes.data as Shop;
        const loadedCats = (catRes.data ?? []) as Category[];
        const loadedItems = ((itemRes.data ?? []) as Item[]).map(normalizeItem);
        const loadedLogs = ((logRes.data ?? []) as StockLog[]).map(normalizeLog);

        setShop(loadedShop);
        setCategories(loadedCats);
        setItems(loadedItems);
        setStockLogs(loadedLogs);

        const nameMap: Record<string, string> = {
          [member.user_id]: member.display_name,
        };
        if (Array.isArray(namesRes.data)) {
          for (const row of namesRes.data as {
            user_id: string;
            display_name: string;
          }[]) {
            nameMap[row.user_id] = row.display_name;
          }
        }
        setMemberNames(nameMap);

        let loadedMembers: ShopMember[] = [];
        let loadedCustomers: Customer[] = [];
        let loadedEntries: KhataEntry[] = [];
        let loadedBalances: CustomerBalance[] = [];

        // Only owner can read team roster, customers, customer_balances, and khata_entries (enforced by RLS too)
        if (member.role === "owner") {
          const [membersRes, custRes, khataRes, balRes] = await Promise.all([
            supabase
              .from("shop_members")
              .select("*")
              .eq("shop_id", member.shop_id)
              .order("created_at", { ascending: true }),
            supabase
              .from("customers")
              .select("*")
              .eq("shop_id", member.shop_id)
              .order("name", { ascending: true }),
            supabase
              .from("khata_entries")
              .select("*")
              .eq("shop_id", member.shop_id)
              .order("created_at", { ascending: false }),
            supabase
              .from("customer_balances")
              .select("*")
              .eq("shop_id", member.shop_id),
          ]);

          loadedMembers = (membersRes.data ?? []) as ShopMember[];
          loadedCustomers = (custRes.data ?? []) as Customer[];
          loadedEntries = ((khataRes.data ?? []) as KhataEntry[]).map(
            normalizeKhata,
          );
          if (!balRes.error && balRes.data) {
            loadedBalances = (balRes.data as CustomerBalance[]).map(
              normalizeBalance,
            );
          }

          setMembers(loadedMembers);
          setCustomers(loadedCustomers);
          setKhataEntries(loadedEntries);
          setCustomerBalances(loadedBalances);
        } else {
          setMembers([]);
          setCustomers([]);
          setCustomerBalances([]);
          setKhataEntries([]);
        }

        const q = await getOfflineQueue(member.shop_id);
        setPendingSyncCount(q.length);

        // Persist fresh snapshot in IndexedDB for offline access
        await saveShopCache({
          userId: activeUser.id,
          shop: loadedShop,
          membership: member,
          categories: loadedCats,
          items: loadedItems,
          stockLogs: loadedLogs,
          memberNames: nameMap,
          members: loadedMembers,
          customers: loadedCustomers,
          customerBalances: loadedBalances,
          khataEntries: loadedEntries,
        });
      } catch (err) {
        if (!hydratedFromCache || !isNetworkError(err)) {
          setDataError(err instanceof Error ? err.message : "LOAD_ERROR");
          void logAppError("loadShopData", err, { userId: activeUser.id });
        }
      } finally {
        setDataLoading(false);
      }
    },
    [clearShopState, supabase],
  );

  // Initialize and subscribe to Supabase Auth session
  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const currentUser = data.session?.user ?? null;
      setUser(currentUser);
      setAuthLoading(false);
      void loadShopData(currentUser);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      setAuthLoading(false);
      void loadShopData(nextUser);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadShopData, supabase]);

  // Real-time Postgres sync across all connected phones
  useEffect(() => {
    if (!shop?.id || !membership?.is_active) return;

    const shopId = shop.id;
    const isOwner = membership.role === "owner";

    const channel = supabase
      .channel(`shop-sync-${shopId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "items",
          filter: `shop_id=eq.${shopId}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const oldId = (payload.old as { id?: string }).id;
            if (oldId) {
              setItems((prev) => prev.filter((item) => item.id !== oldId));
            }
            return;
          }
          const incoming = normalizeItem(payload.new as Item);
          setItems((prev) => {
            if (!incoming.is_active) {
              return prev.filter((item) => item.id !== incoming.id);
            }
            const exists = prev.some((item) => item.id === incoming.id);
            const next = exists
              ? prev.map((item) => (item.id === incoming.id ? incoming : item))
              : [...prev, incoming];
            return [...next].sort((a, b) => a.name_hi.localeCompare(b.name_hi));
          });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "categories",
          filter: `shop_id=eq.${shopId}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const oldId = (payload.old as { id?: string }).id;
            if (oldId) {
              setCategories((prev) => prev.filter((c) => c.id !== oldId));
            }
            return;
          }
          const incoming = payload.new as Category;
          setCategories((prev) => {
            const exists = prev.some((c) => c.id === incoming.id);
            const next = exists
              ? prev.map((c) => (c.id === incoming.id ? incoming : c))
              : [...prev, incoming];
            return [...next].sort((a, b) => a.sort_order - b.sort_order);
          });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "stock_logs",
          filter: `shop_id=eq.${shopId}`,
        },
        (payload) => {
          const incoming = normalizeLog(payload.new as StockLog);
          setStockLogs((prev) => {
            if (prev.some((l) => l.id === incoming.id)) return prev;
            return [incoming, ...prev].slice(0, 100);
          });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "shop_members",
          filter: `shop_id=eq.${shopId}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const oldId = (payload.old as { id?: string }).id;
            if (oldId) {
              setMembers((prev) => prev.filter((m) => m.id !== oldId));
            }
            return;
          }
          const incoming = payload.new as ShopMember;
          setMemberNames((prev) => ({
            ...prev,
            [incoming.user_id]: incoming.display_name,
          }));
          if (incoming.user_id === user?.id) {
            setMembership(incoming);
            setDeactivated(!incoming.is_active);
          }
          if (isOwner) {
            setMembers((prev) => {
              const exists = prev.some((m) => m.id === incoming.id);
              return exists
                ? prev.map((m) => (m.id === incoming.id ? incoming : m))
                : [...prev, incoming];
            });
          }
        },
      );

    if (isOwner) {
      channel
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "customers",
            filter: `shop_id=eq.${shopId}`,
          },
          (payload) => {
            if (payload.eventType === "DELETE") {
              const oldId = (payload.old as { id?: string }).id;
              if (oldId) {
                setCustomers((prev) => prev.filter((c) => c.id !== oldId));
              }
              void refreshCustomerBalances(shopId);
              return;
            }
            const incoming = payload.new as Customer;
            setCustomers((prev) => {
              const exists = prev.some((c) => c.id === incoming.id);
              const next = exists
                ? prev.map((c) => (c.id === incoming.id ? incoming : c))
                : [...prev, incoming];
              return [...next].sort((a, b) => a.name.localeCompare(b.name));
            });
            void refreshCustomerBalances(shopId);
          },
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "khata_entries",
            filter: `shop_id=eq.${shopId}`,
          },
          (payload) => {
            if (payload.eventType === "DELETE") {
              const oldId = (payload.old as { id?: string }).id;
              if (oldId) {
                setKhataEntries((prev) => prev.filter((e) => e.id !== oldId));
              }
              void refreshCustomerBalances(shopId);
              return;
            }
            const incoming = normalizeKhata(payload.new as KhataEntry);
            setKhataEntries((prev) => {
              const exists = prev.some((e) => e.id === incoming.id);
              const next = exists
                ? prev.map((e) => (e.id === incoming.id ? incoming : e))
                : [incoming, ...prev];
              return [...next].sort(
                (a, b) =>
                  new Date(b.created_at).getTime() -
                  new Date(a.created_at).getTime(),
              );
            });
            void refreshCustomerBalances(shopId);
          },
        );
    }

    channel.subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [
    membership?.is_active,
    membership?.role,
    refreshCustomerBalances,
    shop?.id,
    supabase,
    user?.id,
  ]);

  const refreshShopData = useCallback(async () => {
    await loadShopData(user);
  }, [loadShopData, user]);

  // Keep IndexedDB snapshot fresh whenever local items or khata state changes
  useEffect(() => {
    if (!user || !shop || !membership || !membership.is_active) return;
    void saveShopCache({
      userId: user.id,
      shop,
      membership,
      categories,
      items,
      stockLogs,
      memberNames,
      members,
      customers,
      customerBalances,
      khataEntries,
    });
  }, [
    categories,
    customerBalances,
    customers,
    items,
    khataEntries,
    memberNames,
    members,
    membership,
    shop,
    stockLogs,
    user,
  ]);

  // Replay offline-queued stock & khata mutations in strict FIFO order with idempotency keys
  const flushOfflineQueue = useCallback(async () => {
    if (flushingRef.current) return;
    if (!shop || !user) return;
    if (typeof window !== "undefined" && !window.navigator.onLine) return;

    const queue = await getOfflineQueue(shop.id);
    setPendingSyncCount(queue.length);
    if (queue.length === 0) {
      setSyncStatus("idle");
      return;
    }

    flushingRef.current = true;
    setSyncStatus("syncing");
    try {
      for (const entry of queue) {
        if (entry.kind === "adjust_stock") {
          const { error } = await supabase.rpc("adjust_stock", {
            p_item_id: entry.payload.itemId,
            p_change: entry.payload.change,
            p_reason: entry.payload.reason,
            p_note: entry.payload.note ?? null,
            p_idempotency_key: entry.idempotencyKey,
          });
          if (error) {
            if (isNetworkError(error)) throw error;
            // Non-retryable domain error (e.g., item deleted or insufficient stock): log and dequeue
            void logAppError("flushOfflineQueue.adjust_stock", error, {
              shopId: shop.id,
              userId: user.id,
              extra: { idempotencyKey: entry.idempotencyKey },
            });
          }
        } else if (entry.kind === "add_khata_entry") {
          const { error } = await supabase.from("khata_entries").insert({
            shop_id: shop.id,
            customer_id: entry.payload.customerId,
            type: entry.payload.type,
            amount: entry.payload.amount,
            note: entry.payload.note?.trim() || null,
            created_by: user.id,
            idempotency_key: entry.idempotencyKey,
            ...(entry.payload.entryDateIso
              ? { created_at: entry.payload.entryDateIso }
              : {}),
          });
          // Ignore duplicate key (23505) because idempotency_key guarantees single-apply
          if (error && error.code !== "23505") {
            if (isNetworkError(error)) throw error;
            void logAppError("flushOfflineQueue.add_khata_entry", error, {
              shopId: shop.id,
              userId: user.id,
              extra: { idempotencyKey: entry.idempotencyKey },
            });
          }
        }

        if (entry.seq !== undefined) {
          await removeOfflineMutation(entry.seq);
        }
        const remaining = await getOfflineQueue(shop.id);
        setPendingSyncCount(remaining.length);
      }

      setSyncStatus("idle");
      await loadShopData(user);
    } catch (err) {
      setSyncStatus("error");
      void logAppError("flushOfflineQueue", err, {
        shopId: shop.id,
        userId: user.id,
      });
    } finally {
      flushingRef.current = false;
    }
  }, [loadShopData, shop, supabase, user]);

  // Auto-flush offline queue whenever network returns or shop becomes ready
  useEffect(() => {
    if (!isOnline || !shop || !user) return;
    const timer = window.setTimeout(() => {
      void flushOfflineQueue();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [flushOfflineQueue, isOnline, shop, user]);

  const adjustStock = useCallback(
    async (
      itemId: string,
      change: number,
      reason: StockReason,
      note?: string,
    ) => {
      const target = items.find((i) => i.id === itemId);
      if (!target || !shop || !user) {
        throw new Error("ITEM_NOT_FOUND");
      }

      if (!Number.isFinite(change) || change === 0 || Math.abs(change) > 10000) {
        throw new Error("INVALID_CHANGE");
      }

      const nextQty = Math.round((target.quantity + change) * 1000) / 1000;
      if (nextQty < 0) {
        throw new Error("INSUFFICIENT_STOCK");
      }
      if (nextQty > 100000) {
        throw new Error("QUANTITY_TOO_LARGE");
      }

      const prevItems = items;
      const prevLogs = stockLogs;
      const nowIso = new Date().toISOString();
      const idempotencyKey = generateIdempotencyKey();
      const optimisticLogId = `optimistic-${idempotencyKey}`;

      // Optimistic update for instant mobile feedback
      setItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? {
                ...item,
                quantity: nextQty,
                updated_at: nowIso,
                updated_by: user.id,
              }
            : item,
        ),
      );
      setStockLogs((prev) => [
        {
          id: optimisticLogId,
          shop_id: shop.id,
          item_id: itemId,
          change,
          reason,
          note: note?.trim() || null,
          created_by: user.id,
          created_at: nowIso,
        },
        ...prev,
      ]);

      // Queue directly when offline
      if (typeof window !== "undefined" && !window.navigator.onLine) {
        await enqueueOfflineMutation({
          idempotencyKey,
          shopId: shop.id,
          userId: user.id,
          kind: "adjust_stock",
          createdAt: nowIso,
          payload: { itemId, change, reason, note },
        });
        const q = await getOfflineQueue(shop.id);
        setPendingSyncCount(q.length);
        return;
      }

      try {
        const { data, error } = await supabase.rpc("adjust_stock", {
          p_item_id: itemId,
          p_change: change,
          p_reason: reason,
          p_note: note ?? null,
          p_idempotency_key: idempotencyKey,
        });
        if (error) throw error;
        if (data) {
          const updated = normalizeItem(data as Item);
          setItems((prev) =>
            prev.map((item) => (item.id === updated.id ? updated : item)),
          );
        }
        const { data: latestLogs } = await supabase
          .from("stock_logs")
          .select("*")
          .eq("shop_id", shop.id)
          .order("created_at", { ascending: false })
          .limit(200);
        if (latestLogs) {
          setStockLogs((latestLogs as StockLog[]).map(normalizeLog));
        }
      } catch (err) {
        // If failure was due to flaky/lost internet, keep optimistic change & queue for sync!
        if (isNetworkError(err)) {
          await enqueueOfflineMutation({
            idempotencyKey,
            shopId: shop.id,
            userId: user.id,
            kind: "adjust_stock",
            createdAt: nowIso,
            payload: { itemId, change, reason, note },
          });
          const q = await getOfflineQueue(shop.id);
          setPendingSyncCount(q.length);
          return;
        }
        // Rollback on server validation/permission error
        setItems(prevItems);
        setStockLogs(prevLogs);
        void logAppError("adjustStock", err, { shopId: shop.id, userId: user.id });
        throw err;
      }
    },
    [items, shop, stockLogs, supabase, user],
  );

  const saveItem = useCallback(
    async (input: ItemFormInput, itemId?: string) => {
      if (!shop || !user) return;
      if (
        !Number.isFinite(input.price) ||
        input.price < 0 ||
        input.price > 1000000 ||
        !Number.isFinite(input.quantity) ||
        input.quantity < 0 ||
        input.quantity > 100000
      ) {
        throw new Error("INVALID_ITEM_BOUNDS");
      }
      const cleanPhoto = input.photo_url?.trim() || null;
      const cleanMadeOn = input.made_on?.trim() || null;
      const cleanSellBy = input.sell_by_date?.trim() || null;

      if (itemId) {
        const prevItems = items;
        const nowIso = new Date().toISOString();

        // Optimistic update when editing existing item
        setItems((prev) =>
          prev
            .map((item) =>
              item.id === itemId
                ? {
                    ...item,
                    name_hi: input.name_hi.trim(),
                    name_en: input.name_en.trim(),
                    category_id: input.category_id,
                    unit: input.unit,
                    price: input.price,
                    quantity: input.quantity,
                    low_stock_threshold: input.low_stock_threshold,
                    photo_url: cleanPhoto,
                    made_on: cleanMadeOn,
                    sell_by_date: cleanSellBy,
                    updated_at: nowIso,
                    updated_by: user.id,
                  }
                : item,
            )
            .sort((a, b) => a.name_hi.localeCompare(b.name_hi)),
        );

        try {
          const { data, error } = await supabase
            .from("items")
            .update({
              name_hi: input.name_hi.trim(),
              name_en: input.name_en.trim(),
              category_id: input.category_id,
              unit: input.unit,
              price: input.price,
              quantity: input.quantity,
              low_stock_threshold: input.low_stock_threshold,
              photo_url: cleanPhoto,
              made_on: cleanMadeOn,
              sell_by_date: cleanSellBy,
              updated_at: nowIso,
              updated_by: user.id,
            })
            .eq("id", itemId)
            .select("*")
            .single();
          if (error) throw error;
          if (data) {
            const normalized = normalizeItem(data as Item);
            setItems((prev) =>
              prev.map((item) => (item.id === normalized.id ? normalized : item)),
            );
          }
        } catch (err) {
          setItems(prevItems);
          throw err;
        }
      } else {
        const { data, error } = await supabase
          .from("items")
          .insert({
            shop_id: shop.id,
            name_hi: input.name_hi.trim(),
            name_en: input.name_en.trim(),
            category_id: input.category_id,
            unit: input.unit,
            price: input.price,
            quantity: input.quantity,
            low_stock_threshold: input.low_stock_threshold,
            photo_url: cleanPhoto,
            made_on: cleanMadeOn,
            sell_by_date: cleanSellBy,
            is_active: true,
            updated_by: user.id,
          })
          .select("*")
          .single();
        if (error) throw error;
        if (data) {
          const normalized = normalizeItem(data as Item);
          setItems((prev) =>
            [...prev, normalized].sort((a, b) =>
              a.name_hi.localeCompare(b.name_hi),
            ),
          );
        }
      }
    },
    [items, shop, supabase, user],
  );

  const removeItem = useCallback(
    async (itemId: string) => {
      if (!user) return;
      const prevItems = items;
      setItems((prev) => prev.filter((item) => item.id !== itemId));

      try {
        const { error } = await supabase
          .from("items")
          .update({
            is_active: false,
            updated_at: new Date().toISOString(),
            updated_by: user.id,
          })
          .eq("id", itemId);
        if (error) throw error;
      } catch (err) {
        setItems(prevItems);
        throw err;
      }
    },
    [items, supabase, user],
  );

  const loadStarterItems = useCallback(async () => {
    if (!shop || !user) return 0;

    // Ensure categories exist and map by name_en
    const catMap = new Map<string, string>();
    for (const cat of categories) {
      catMap.set(cat.name_en.toLowerCase(), cat.id);
    }

    const missingCategories = SEED_CATEGORIES.filter(
      (c) => !catMap.has(c.name_en.toLowerCase()),
    );

    if (missingCategories.length > 0) {
      const { data: insertedCats, error: catErr } = await supabase
        .from("categories")
        .insert(
          missingCategories.map((c) => ({
            shop_id: shop.id,
            name_hi: c.name_hi,
            name_en: c.name_en,
            sort_order: c.sort_order,
          })),
        )
        .select("*");
      if (catErr) throw catErr;
      for (const c of (insertedCats ?? []) as Category[]) {
        catMap.set(c.name_en.toLowerCase(), c.id);
      }
    }

    const existingNames = new Set(items.map((i) => i.name_en.toLowerCase()));
    const keyToCatName = new Map(
      SEED_CATEGORIES.map((c) => [c.key, c.name_en.toLowerCase()]),
    );

    const toInsert = SEED_ITEMS.filter(
      (item) => !existingNames.has(item.name_en.toLowerCase()),
    ).map((item) => ({
      shop_id: shop.id,
      name_hi: item.name_hi,
      name_en: item.name_en,
      category_id: catMap.get(keyToCatName.get(item.categoryKey) ?? "") ?? null,
      unit: item.unit,
      price: item.price,
      quantity: item.quantity,
      low_stock_threshold: item.low_stock_threshold,
      is_active: true,
      updated_by: user.id,
    }));

    if (toInsert.length === 0) return 0;

    const { error: insertErr } = await supabase.from("items").insert(toInsert);
    if (insertErr) throw insertErr;

    await loadShopData(user);
    return toInsert.length;
  }, [categories, items, loadShopData, shop, supabase, user]);

  const importItemsBatch = useCallback(
    async (rows: ImportedItemRow[]) => {
      if (!shop || !user || rows.length === 0) return 0;

      // Create any categories referenced in CSV/Excel that do not exist yet
      const catMap = new Map<string, string>();
      for (const c of categories) {
        catMap.set(c.name_en.toLowerCase().trim(), c.id);
        catMap.set(c.name_hi.toLowerCase().trim(), c.id);
      }

      const missingCatNames = Array.from(
        new Set(
          rows
            .filter((r) => !r.categoryId && !catMap.has(r.categoryName.toLowerCase()))
            .map((r) => r.categoryName),
        ),
      );

      if (missingCatNames.length > 0) {
        const { data: createdCats, error: catErr } = await supabase
          .from("categories")
          .insert(
            missingCatNames.map((name, idx) => ({
              shop_id: shop.id,
              name_hi: name,
              name_en: name,
              sort_order: categories.length + idx + 1,
            })),
          )
          .select("*");
        if (catErr) throw catErr;
        for (const c of (createdCats ?? []) as Category[]) {
          catMap.set(c.name_en.toLowerCase().trim(), c.id);
        }
      }

      const payload = rows.map((r) => ({
        shop_id: shop.id,
        name_hi: r.name_hi,
        name_en: r.name_en,
        category_id:
          r.categoryId ?? catMap.get(r.categoryName.toLowerCase()) ?? null,
        unit: r.unit,
        price: r.price,
        quantity: r.quantity,
        low_stock_threshold: 5,
        is_active: true,
        updated_by: user.id,
      }));

      const { error } = await supabase.from("items").insert(payload);
      if (error) throw error;

      await loadShopData(user);
      return payload.length;
    },
    [categories, loadShopData, shop, supabase, user],
  );

  const addCustomer = useCallback(
    async (name: string, phone?: string) => {
      if (!shop) throw new Error("NO_SHOP");
      const { data, error } = await supabase
        .from("customers")
        .insert({
          shop_id: shop.id,
          name: name.trim(),
          phone: phone?.trim() || null,
        })
        .select("*")
        .single();
      if (error) throw error;
      const created = data as Customer;
      setCustomers((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      await refreshCustomerBalances(shop.id);
      return created;
    },
    [refreshCustomerBalances, shop, supabase],
  );

  const updateCustomer = useCallback(
    async (customerId: string, name: string, phone?: string) => {
      if (!shop) throw new Error("NO_SHOP");
      const { data, error } = await supabase
        .from("customers")
        .update({
          name: name.trim(),
          phone: phone?.trim() || null,
        })
        .eq("id", customerId)
        .select("*")
        .single();
      if (error) throw error;
      const updated = data as Customer;
      setCustomers((prev) =>
        prev
          .map((c) => (c.id === updated.id ? updated : c))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
      await refreshCustomerBalances(shop.id);
    },
    [refreshCustomerBalances, shop, supabase],
  );

  const addKhataEntry = useCallback(
    async (
      customerId: string,
      type: KhataEntryType,
      amount: number,
      note?: string,
      entryDateIso?: string,
    ) => {
      if (!shop || !user) throw new Error("NO_SHOP");
      if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) {
        throw new Error("INVALID_AMOUNT");
      }

      const idempotencyKey = generateIdempotencyKey();
      const createdAt = entryDateIso ?? new Date().toISOString();
      const optimisticEntry: KhataEntry = {
        id: `optimistic-${idempotencyKey}`,
        shop_id: shop.id,
        customer_id: customerId,
        type,
        amount,
        note: note?.trim() || null,
        created_by: user.id,
        created_at: createdAt,
      };

      const prevEntries = khataEntries;
      const prevBalances = customerBalances;

      // Optimistic update on both entries list & SQL view balance cache
      setKhataEntries((prev) =>
        [optimisticEntry, ...prev].sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        ),
      );
      setCustomerBalances((prev) =>
        prev.map((b) => {
          if (b.customer_id !== customerId) return b;
          const nextUdhar =
            type === "udhar" ? b.total_udhar + amount : b.total_udhar;
          const nextJama =
            type === "jama" ? b.total_jama + amount : b.total_jama;
          return {
            ...b,
            total_udhar: nextUdhar,
            total_jama: nextJama,
            balance: nextUdhar - nextJama,
          };
        }),
      );

      if (typeof window !== "undefined" && !window.navigator.onLine) {
        await enqueueOfflineMutation({
          idempotencyKey,
          shopId: shop.id,
          userId: user.id,
          kind: "add_khata_entry",
          createdAt,
          payload: { customerId, type, amount, note, entryDateIso: createdAt },
        });
        const q = await getOfflineQueue(shop.id);
        setPendingSyncCount(q.length);
        return;
      }

      try {
        const { data, error } = await supabase
          .from("khata_entries")
          .insert({
            shop_id: shop.id,
            customer_id: customerId,
            type,
            amount,
            note: note?.trim() || null,
            created_by: user.id,
            idempotency_key: idempotencyKey,
            created_at: createdAt,
          })
          .select("*")
          .single();
        if (error) throw error;
        const created = normalizeKhata(data as KhataEntry);
        setKhataEntries((prev) =>
          [
            created,
            ...prev.filter((e) => e.id !== optimisticEntry.id && e.id !== created.id),
          ].sort(
            (a, b) =>
              new Date(b.created_at).getTime() -
              new Date(a.created_at).getTime(),
          ),
        );
        await refreshCustomerBalances(shop.id);
      } catch (err) {
        if (isNetworkError(err)) {
          await enqueueOfflineMutation({
            idempotencyKey,
            shopId: shop.id,
            userId: user.id,
            kind: "add_khata_entry",
            createdAt,
            payload: { customerId, type, amount, note, entryDateIso: createdAt },
          });
          const q = await getOfflineQueue(shop.id);
          setPendingSyncCount(q.length);
          return;
        }
        setKhataEntries(prevEntries);
        setCustomerBalances(prevBalances);
        void logAppError("addKhataEntry", err, {
          shopId: shop.id,
          userId: user.id,
        });
        throw err;
      }
    },
    [
      customerBalances,
      khataEntries,
      refreshCustomerBalances,
      shop,
      supabase,
      user,
    ],
  );

  const updateKhataEntry = useCallback(
    async (
      entryId: string,
      type: KhataEntryType,
      amount: number,
      note?: string,
      entryDateIso?: string,
    ) => {
      if (!shop || !user) throw new Error("NO_SHOP");
      const { data, error } = await supabase
        .from("khata_entries")
        .update({
          type,
          amount,
          note: note?.trim() || null,
          updated_at: new Date().toISOString(),
          updated_by: user.id,
          ...(entryDateIso ? { created_at: entryDateIso } : {}),
        })
        .eq("id", entryId)
        .select("*")
        .single();
      if (error) throw error;
      const updated = normalizeKhata(data as KhataEntry);
      setKhataEntries((prev) =>
        prev
          .map((e) => (e.id === updated.id ? updated : e))
          .sort(
            (a, b) =>
              new Date(b.created_at).getTime() -
              new Date(a.created_at).getTime(),
          ),
      );
      await refreshCustomerBalances(shop.id);
    },
    [refreshCustomerBalances, shop, supabase, user],
  );

  const deleteKhataEntry = useCallback(
    async (entryId: string) => {
      if (!shop) throw new Error("NO_SHOP");
      const { error } = await supabase
        .from("khata_entries")
        .delete()
        .eq("id", entryId);
      if (error) throw error;
      setKhataEntries((prev) => prev.filter((e) => e.id !== entryId));
      await refreshCustomerBalances(shop.id);
    },
    [refreshCustomerBalances, shop, supabase],
  );

  const quickSaleOnUdhar = useCallback(
    async (
      customerId: string,
      lines: QuickSaleLine[],
      note?: string,
      entryDateIso?: string,
    ) => {
      if (!shop || !user) throw new Error("NO_SHOP");
      const { data, error } = await supabase.rpc("quick_sale_on_udhar", {
        p_customer_id: customerId,
        p_items: lines,
        p_note: note ?? null,
        p_entry_date: entryDateIso ?? new Date().toISOString(),
      });
      if (error) throw error;
      if (data) {
        const created = normalizeKhata(data as KhataEntry);
        setKhataEntries((prev) =>
          [created, ...prev].sort(
            (a, b) =>
              new Date(b.created_at).getTime() -
              new Date(a.created_at).getTime(),
          ),
        );
      }
      await loadShopData(user);
    },
    [loadShopData, shop, supabase, user],
  );

  const toggleMemberActive = useCallback(
    async (memberId: string, nextActive: boolean) => {
      const { data, error } = await supabase
        .from("shop_members")
        .update({ is_active: nextActive })
        .eq("id", memberId)
        .select("*")
        .single();
      if (error) throw error;
      const updated = data as ShopMember;
      setMembers((prev) =>
        prev.map((m) => (m.id === updated.id ? updated : m)),
      );
    },
    [supabase],
  );

  const regenerateJoinCode = useCallback(async () => {
    if (!shop) throw new Error("NO_SHOP");
    const { data, error } = await supabase.rpc("regenerate_join_code", {
      p_shop_id: shop.id,
    });
    if (error) throw error;
    const newCode = String(data);
    setShop((prev) => (prev ? { ...prev, staff_join_code: newCode } : prev));
    return newCode;
  }, [shop, supabase]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    await clearShopCache();
    clearShopState();
  }, [clearShopState, supabase]);

  const needsOnboarding = Boolean(user && !membership && !dataLoading);

  const value = useMemo<ShopContextValue>(
    () => ({
      user,
      authLoading,
      dataLoading,
      dataError,
      isOnline,
      pendingSyncCount,
      syncStatus,
      shop,
      membership,
      deactivated,
      needsOnboarding,
      categories,
      items,
      stockLogs,
      members,
      memberNames,
      customers,
      customerBalances,
      khataEntries,
      refreshShopData,
      flushOfflineQueue,
      adjustStock,
      saveItem,
      removeItem,
      loadStarterItems,
      importItemsBatch,
      addCustomer,
      updateCustomer,
      addKhataEntry,
      updateKhataEntry,
      deleteKhataEntry,
      quickSaleOnUdhar,
      toggleMemberActive,
      regenerateJoinCode,
      signOut,
    }),
    [
      user,
      authLoading,
      dataLoading,
      dataError,
      isOnline,
      pendingSyncCount,
      syncStatus,
      shop,
      membership,
      deactivated,
      needsOnboarding,
      categories,
      items,
      stockLogs,
      members,
      memberNames,
      customers,
      customerBalances,
      khataEntries,
      refreshShopData,
      flushOfflineQueue,
      adjustStock,
      saveItem,
      removeItem,
      loadStarterItems,
      importItemsBatch,
      addCustomer,
      updateCustomer,
      addKhataEntry,
      updateKhataEntry,
      deleteKhataEntry,
      quickSaleOnUdhar,
      toggleMemberActive,
      regenerateJoinCode,
      signOut,
    ],
  );

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop() {
  const ctx = useContext(ShopContext);
  if (!ctx) {
    throw new Error("useShop must be used within ShopProvider");
  }
  return ctx;
}
