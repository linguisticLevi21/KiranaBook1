"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { SEED_CATEGORIES, SEED_ITEMS } from "@/lib/seedData";
import type {
  Category,
  Customer,
  Item,
  ItemUnit,
  KhataEntry,
  KhataEntryType,
  Shop,
  ShopMember,
  StockLog,
  StockReason,
} from "@/types/database";

export interface ItemFormInput {
  name_hi: string;
  name_en: string;
  category_id: string | null;
  unit: ItemUnit;
  price: number;
  quantity: number;
  low_stock_threshold: number;
  photo_url?: string | null;
}

interface ShopContextValue {
  user: User | null;
  authLoading: boolean;
  dataLoading: boolean;
  dataError: string | null;
  isOnline: boolean;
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
  khataEntries: KhataEntry[];
  refreshShopData: () => Promise<void>;
  adjustStock: (
    itemId: string,
    change: number,
    reason: StockReason,
    note?: string,
  ) => Promise<void>;
  saveItem: (input: ItemFormInput, itemId?: string) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
  loadStarterItems: () => Promise<number>;
  addCustomer: (name: string, phone?: string) => Promise<Customer>;
  addKhataEntry: (
    customerId: string,
    type: KhataEntryType,
    amount: number,
    note?: string,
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

/**
 * Manages Supabase auth session, active shop membership, and Realtime sync across phones.
 */
export function ShopProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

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
    setKhataEntries([]);
  }, []);

  const loadShopData = useCallback(
    async (activeUser: User | null) => {
      if (!activeUser) {
        clearShopState();
        setDataLoading(false);
        return;
      }

      setDataLoading(true);
      setDataError(null);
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

        if (shopRes.data) setShop(shopRes.data as Shop);
        if (catRes.data) setCategories(catRes.data as Category[]);
        if (itemRes.data) {
          setItems((itemRes.data as Item[]).map(normalizeItem));
        }
        if (logRes.data) {
          setStockLogs((logRes.data as StockLog[]).map(normalizeLog));
        }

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

        // Only owner can read team roster, customers, and khata_entries (enforced by RLS too)
        if (member.role === "owner") {
          const [membersRes, custRes, khataRes] = await Promise.all([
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
          ]);

          if (membersRes.data) setMembers(membersRes.data as ShopMember[]);
          if (custRes.data) setCustomers(custRes.data as Customer[]);
          if (khataRes.data) {
            setKhataEntries((khataRes.data as KhataEntry[]).map(normalizeKhata));
          }
        } else {
          setMembers([]);
          setCustomers([]);
          setKhataEntries([]);
        }
      } catch (err) {
        setDataError(err instanceof Error ? err.message : "LOAD_ERROR");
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
              return;
            }
            const incoming = normalizeKhata(payload.new as KhataEntry);
            setKhataEntries((prev) => {
              const exists = prev.some((e) => e.id === incoming.id);
              return exists
                ? prev.map((e) => (e.id === incoming.id ? incoming : e))
                : [incoming, ...prev];
            });
          },
        );
    }

    channel.subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [membership?.is_active, membership?.role, shop?.id, supabase, user?.id]);

  const refreshShopData = useCallback(async () => {
    await loadShopData(user);
  }, [loadShopData, user]);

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

      const nextQty = Math.round((target.quantity + change) * 1000) / 1000;
      if (nextQty < 0) {
        throw new Error("INSUFFICIENT_STOCK");
      }

      const prevItems = items;
      const prevLogs = stockLogs;
      const nowIso = new Date().toISOString();
      const optimisticLogId = `optimistic-${Date.now()}-${Math.random()}`;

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

      try {
        const { data, error } = await supabase.rpc("adjust_stock", {
          p_item_id: itemId,
          p_change: change,
          p_reason: reason,
          p_note: note ?? null,
        });
        if (error) throw error;
        if (data) {
          const updated = normalizeItem(data as Item);
          setItems((prev) =>
            prev.map((item) => (item.id === updated.id ? updated : item)),
          );
        }
        // Reconcile optimistic log with authoritative log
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
        // Rollback on failure
        setItems(prevItems);
        setStockLogs(prevLogs);
        throw err;
      }
    },
    [items, shop, stockLogs, supabase, user],
  );

  const saveItem = useCallback(
    async (input: ItemFormInput, itemId?: string) => {
      if (!shop || !user) return;
      const cleanPhoto = input.photo_url?.trim() || null;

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
      return created;
    },
    [shop, supabase],
  );

  const addKhataEntry = useCallback(
    async (
      customerId: string,
      type: KhataEntryType,
      amount: number,
      note?: string,
    ) => {
      if (!shop || !user) throw new Error("NO_SHOP");
      const { data, error } = await supabase
        .from("khata_entries")
        .insert({
          shop_id: shop.id,
          customer_id: customerId,
          type,
          amount,
          note: note?.trim() || null,
          created_by: user.id,
        })
        .select("*")
        .single();
      if (error) throw error;
      const created = normalizeKhata(data as KhataEntry);
      setKhataEntries((prev) => [created, ...prev]);
    },
    [shop, supabase, user],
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
      khataEntries,
      refreshShopData,
      adjustStock,
      saveItem,
      removeItem,
      loadStarterItems,
      addCustomer,
      addKhataEntry,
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
      khataEntries,
      refreshShopData,
      adjustStock,
      saveItem,
      removeItem,
      loadStarterItems,
      addCustomer,
      addKhataEntry,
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
